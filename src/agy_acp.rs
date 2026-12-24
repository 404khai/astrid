//! Antigravity ACP agent backend (ADR 0043).
//!
//! Runs the unmodified `agy acp --stdio` server over newline-delimited
//! JSON-RPC 2.0. Unlike `claude_code` (ADR 0032), this is NOT a
//! `ModelProvider`: `agy acp` owns its own agent loop, conversation history,
//! Google account login, and model calls. Astrid acts as the ACP client,
//! streams `session/update` notifications, and gates every
//! `session/request_permission` call with Astrid's `PermissionPolicy` and
//! `PermissionHandler`.
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::VecDeque,
    io,
    path::{Path, PathBuf},
    process::Stdio,
    sync::{Arc, Mutex},
    time::Duration,
};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, ChildStdout, Command},
};

use crate::{
    cancellation::Cancellation,
    permissions::{Capability, PermissionAction, PermissionPolicy},
    runtime::PermissionHandler,
    tools::PermissionRequest,
};

pub const PREFIX: &str = "agy/";
pub const PROTOCOL_VERSION: u64 = 1;
const MAX_LINE: u64 = 4 * 1024 * 1024;
const MAX_STDERR_TAIL: usize = 4096;
const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(30);
const TURN_TIMEOUT: Duration = Duration::from_secs(15 * 60);
const CANCEL_GRACE: Duration = Duration::from_secs(5);

#[derive(Debug, thiserror::Error)]
pub enum AgyError {
    #[error("agy binary not available: {0}")]
    Unavailable(String),
    #[error("invalid model identifier: {0:?}")]
    InvalidModel(String),
    #[error("model {requested:?} is not advertised by agy acp (available: {available})")]
    UnsupportedModel {
        requested: String,
        available: String,
    },
    #[error("agy acp handshake/protocol error: {0}")]
    Protocol(String),
    #[error("agy acp error ({code}): {message}")]
    Rpc { code: i64, message: String },
    #[error("agy acp turn cancelled")]
    Cancelled,
    #[error("agy acp timed out after {0:?}")]
    TimedOut(Duration),
    #[error("agy acp I/O error: {0}")]
    Io(#[from] io::Error),
}

/// Validates a model id passed to `agy acp` (no whitespace or control chars).
/// Live model ids are discovered from `session/new` / `agy models`, not hardcoded.
pub fn valid_model_id(model: &str) -> bool {
    !model.is_empty()
        && model.len() <= 128
        && model
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':' | '/'))
}

#[derive(Debug, Clone, Default)]
pub struct LaunchOptions {
    pub sandbox: bool,
    pub disable_telemetry: bool,
    pub include_default_customizations: bool,
}

/// How to spawn the ACP stdio server.
#[derive(Debug, Clone)]
pub struct AgyLaunch {
    pub command: Vec<String>,
}

impl AgyLaunch {
    /// Uses `$ASTRID_AGY` or `agy` from `PATH`, invoking unmodified `agy acp --stdio`.
    pub fn locate(options: &LaunchOptions) -> Self {
        let binary = std::env::var("ASTRID_AGY").unwrap_or_else(|_| "agy".into());
        let mut command = vec![binary, "acp".into(), "--stdio".into()];
        if !options.include_default_customizations {
            command.push("--include-default-customizations=false".into());
        }
        if options.disable_telemetry {
            command.push("--disable-telemetry".into());
        }
        if options.sandbox {
            command.push("--sandbox".into());
        }
        Self { command }
    }

    pub fn custom(command: Vec<String>) -> Self {
        Self { command }
    }
}

/// Environment variable entry for an ACP stdio MCP server descriptor.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct McpEnvVar {
    pub name: String,
    pub value: String,
}

/// Explicit MCP server passed in `session/new` (`mcpServers`). Empty by default.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct McpServerSpec {
    pub name: String,
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub env: Vec<McpEnvVar>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AgyStatus {
    SignedIn,
    SignedOut,
    NotInstalled,
}

/// Checks `agy login --status` without reading `~/.gemini` or any credentials.
pub async fn check_status(binary: &str) -> Result<AgyStatus, AgyError> {
    let output = match Command::new(binary)
        .args(["login", "--status"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .status()
        .await
    {
        Ok(status) => status,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(AgyStatus::NotInstalled),
        Err(err) => return Err(AgyError::Io(err)),
    };
    Ok(if output.success() {
        AgyStatus::SignedIn
    } else {
        AgyStatus::SignedOut
    })
}

/// Runs `agy models` directly, inheriting stdout and stderr.
pub async fn print_models(binary: &str) -> Result<(), AgyError> {
    let status = Command::new(binary)
        .arg("models")
        .stdin(Stdio::null())
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .kill_on_drop(true)
        .status()
        .await
        .map_err(|err| {
            if err.kind() == io::ErrorKind::NotFound {
                AgyError::Unavailable(format!(
                    "{binary:?} not found on PATH; install agy or set ASTRID_AGY"
                ))
            } else {
                AgyError::Io(err)
            }
        })?;
    if status.success() {
        Ok(())
    } else {
        Err(AgyError::Protocol(format!(
            "`{binary} models` exited with status {status}"
        )))
    }
}

/// Streamed events emitted during an ACP prompt turn.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AcpEvent {
    TextDelta(String),
    ThoughtDelta(String),
    ToolCall {
        id: String,
        title: String,
        kind: String,
        status: String,
    },
    Plan(Vec<String>),
    PermissionDecision {
        title: String,
        kind: String,
        allowed: bool,
    },
}

#[async_trait::async_trait]
pub trait AcpSink: Send {
    async fn event(&mut self, event: AcpEvent) -> io::Result<()>;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SessionInfo {
    pub session_id: String,
    pub protocol_version: u64,
    pub agent_name: Option<String>,
    pub available_models: Vec<String>,
    pub active_model: Option<String>,
    pub model_config_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TurnResult {
    pub stop_reason: String,
    pub text: String,
    pub tool_calls: usize,
    pub denied_permissions: usize,
}

/// Maps ACP tool call kinds conservatively onto Astrid's capability boundary.
/// Unknown or uncategorized kinds require `Execute` authority.
pub fn permission_capability(kind: &str) -> Capability {
    match kind {
        "read" | "search" | "fetch" => Capability::Read,
        "edit" | "delete" | "move" => Capability::Write,
        _ => Capability::Execute,
    }
}

/// Selects a single-use ACP permission optionId.
///
/// When `allow` is true, only `allow_once` is accepted so Astrid never
/// silently escalates to a persistent `allow_always` grant.
/// When `allow` is false, prefers `reject_once`, then any reject option.
pub fn select_permission_option(options: &[Value], allow: bool) -> Option<String> {
    fn valid_id(opt: &Value) -> Option<&str> {
        opt["optionId"].as_str().filter(|id| !id.is_empty())
    }
    if allow {
        return options
            .iter()
            .find(|opt| opt["kind"].as_str() == Some("allow_once"))
            .and_then(valid_id)
            .map(str::to_owned);
    }
    options
        .iter()
        .find(|opt| opt["kind"].as_str() == Some("reject_once"))
        .or_else(|| {
            options
                .iter()
                .find(|opt| opt["kind"].as_str() == Some("reject_always"))
        })
        .or_else(|| {
            options.iter().find(|opt| {
                opt["kind"]
                    .as_str()
                    .is_some_and(|k| k.starts_with("reject"))
            })
        })
        .and_then(valid_id)
        .map(str::to_owned)
}

#[derive(Debug, Default)]
struct ModelAdvertisement {
    config_id: Option<String>,
    current: Option<String>,
    available: Vec<String>,
}

/// Extracts model metadata from a `session/new` result, supporting both
/// `configOptions` (category `"model"`) and legacy `models.availableModels`.
fn parse_model_advertisement(result: &Value) -> ModelAdvertisement {
    let mut out = ModelAdvertisement::default();
    if let Some(options) = result["configOptions"].as_array()
        && let Some(model_opt) = options.iter().find(|opt| {
            opt["category"].as_str() == Some("model") || opt["id"].as_str() == Some("model")
        })
    {
        out.config_id = model_opt["id"].as_str().map(str::to_owned);
        out.current = model_opt["currentValue"].as_str().map(str::to_owned);
        if let Some(values) = model_opt["options"].as_array() {
            for entry in values {
                if let Some(value) = entry["value"].as_str() {
                    if !out.available.iter().any(|m| m == value) {
                        out.available.push(value.to_owned());
                    }
                } else if let Some(group) = entry["options"].as_array() {
                    for sub in group {
                        if let Some(value) = sub["value"].as_str()
                            && !out.available.iter().any(|m| m == value)
                        {
                            out.available.push(value.to_owned());
                        }
                    }
                }
            }
        }
    }
    if let Some(models) = result["models"].as_object() {
        if out.current.is_none() {
            out.current = models
                .get("currentModelId")
                .and_then(Value::as_str)
                .map(str::to_owned);
        }
        if let Some(list) = models.get("availableModels").and_then(Value::as_array) {
            for entry in list {
                let id = entry["modelId"]
                    .as_str()
                    .or_else(|| entry["id"].as_str())
                    .or_else(|| entry.as_str());
                if let Some(id) = id
                    && !out.available.iter().any(|m| m == id)
                {
                    out.available.push(id.to_owned());
                }
            }
        }
    }
    out
}

pub struct AgyAcpSession {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
    stderr_tail: Arc<Mutex<VecDeque<u8>>>,
    cwd: PathBuf,
    next_id: u64,
    info: SessionInfo,
    /// Queued notifications received while waiting for a handshake RPC response.
    pending_notifications: VecDeque<Value>,
}

impl AgyAcpSession {
    pub fn info(&self) -> &SessionInfo {
        &self.info
    }

    /// Spawns `agy acp`, performs `initialize` + `session/new`, and optionally
    /// selects `requested_model`.
    pub async fn start(
        launch: &AgyLaunch,
        cwd: &Path,
        mcp_servers: &[McpServerSpec],
        requested_model: Option<&str>,
    ) -> Result<Self, AgyError> {
        if let Some(model) = requested_model
            && !valid_model_id(model)
        {
            return Err(AgyError::InvalidModel(model.to_owned()));
        }
        let (program, args) = launch
            .command
            .split_first()
            .ok_or_else(|| AgyError::Unavailable("empty agy launch command".into()))?;
        let mut child = Command::new(program)
            .args(args)
            .current_dir(cwd)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .map_err(|err| {
                if err.kind() == io::ErrorKind::NotFound {
                    AgyError::Unavailable(format!(
                        "{program:?} not found on PATH; install agy or set ASTRID_AGY"
                    ))
                } else {
                    AgyError::Io(err)
                }
            })?;
        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| AgyError::Protocol("acp stdin unavailable".into()))?;
        let stdout = BufReader::new(
            child
                .stdout
                .take()
                .ok_or_else(|| AgyError::Protocol("acp stdout unavailable".into()))?,
        );
        let stderr_tail = Arc::new(Mutex::new(VecDeque::with_capacity(MAX_STDERR_TAIL)));
        if let Some(mut stderr) = child.stderr.take() {
            let tail = Arc::clone(&stderr_tail);
            tokio::spawn(async move {
                let mut buf = [0u8; 1024];
                loop {
                    match stderr.read(&mut buf).await {
                        Ok(0) | Err(_) => break,
                        Ok(n) => {
                            let mut guard = tail.lock().unwrap_or_else(|e| e.into_inner());
                            for &b in &buf[..n] {
                                if guard.len() == MAX_STDERR_TAIL {
                                    guard.pop_front();
                                }
                                guard.push_back(b);
                            }
                        }
                    }
                }
            });
        }

        let mut session = Self {
            child,
            stdin,
            stdout,
            stderr_tail,
            cwd: cwd.to_path_buf(),
            next_id: 0,
            info: SessionInfo {
                session_id: String::new(),
                protocol_version: 0,
                agent_name: None,
                available_models: Vec::new(),
                active_model: None,
                model_config_id: None,
            },
            pending_notifications: VecDeque::new(),
        };

        let init = session
            .rpc(
                "initialize",
                json!({
                    "protocolVersion": PROTOCOL_VERSION,
                    "clientCapabilities": {},
                    "clientInfo": {
                        "name": "astrid",
                        "version": env!("CARGO_PKG_VERSION"),
                    }
                }),
                HANDSHAKE_TIMEOUT,
            )
            .await?;
        let protocol_version = init["protocolVersion"].as_u64().unwrap_or(0);
        if protocol_version == 0 {
            return Err(AgyError::Protocol(
                "initialize response missing protocolVersion".into(),
            ));
        }
        let agent_name = init["agentInfo"]["name"]
            .as_str()
            .or_else(|| init["agentInfo"]["title"].as_str())
            .map(str::to_owned);

        let created = session
            .rpc(
                "session/new",
                json!({
                    "cwd": cwd.display().to_string(),
                    "mcpServers": mcp_servers,
                }),
                HANDSHAKE_TIMEOUT,
            )
            .await?;
        let session_id = created["sessionId"]
            .as_str()
            .filter(|s| !s.is_empty())
            .ok_or_else(|| AgyError::Protocol("session/new response missing sessionId".into()))?
            .to_owned();
        let advertised = parse_model_advertisement(&created);
        session.info = SessionInfo {
            session_id,
            protocol_version,
            agent_name,
            available_models: advertised.available,
            active_model: advertised.current,
            model_config_id: advertised.config_id,
        };

        if let Some(requested) = requested_model {
            session.set_model(requested).await?;
        }
        Ok(session)
    }

    async fn set_model(&mut self, requested: &str) -> Result<(), AgyError> {
        if !self.info.available_models.is_empty()
            && !self.info.available_models.iter().any(|m| m == requested)
        {
            return Err(AgyError::UnsupportedModel {
                requested: requested.to_owned(),
                available: self.info.available_models.join(", "),
            });
        }
        if let Some(config_id) = self.info.model_config_id.clone() {
            let result = self
                .rpc(
                    "session/set_config_option",
                    json!({
                        "sessionId": self.info.session_id,
                        "configId": config_id,
                        "value": requested,
                    }),
                    HANDSHAKE_TIMEOUT,
                )
                .await?;
            let updated = parse_model_advertisement(&result);
            if !updated.available.is_empty() {
                self.info.available_models = updated.available;
            }
            self.info.active_model = updated.current.or_else(|| Some(requested.to_owned()));
        } else {
            self.rpc(
                "session/set_model",
                json!({
                    "sessionId": self.info.session_id,
                    "modelId": requested,
                }),
                HANDSHAKE_TIMEOUT,
            )
            .await?;
            self.info.active_model = Some(requested.to_owned());
        }
        Ok(())
    }

    /// Runs one prompt turn inside the active ACP session.
    pub async fn prompt(
        &mut self,
        prompt_text: &str,
        policy: PermissionPolicy,
        approver: &mut dyn PermissionHandler,
        cancel: &Cancellation,
        sink: &mut dyn AcpSink,
    ) -> Result<TurnResult, AgyError> {
        let id = self.next_request_id();
        self.send(&json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": "session/prompt",
            "params": {
                "sessionId": self.info.session_id,
                "prompt": [{"type": "text", "text": prompt_text}],
            }
        }))
        .await?;

        let mut text = String::new();
        let mut tool_calls = 0usize;
        let mut denied_permissions = 0usize;
        let mut cancelled_sent = false;
        let mut deadline = tokio::time::Instant::now() + TURN_TIMEOUT;

        while let Some(queued) = self.pending_notifications.pop_front() {
            Self::handle_notification(&queued, &mut text, &mut tool_calls, sink).await?;
        }

        loop {
            let line = tokio::select! {
                biased;
                _ = cancel.cancelled(), if !cancelled_sent => {
                    cancelled_sent = true;
                    let _ = self.send(&json!({
                        "jsonrpc": "2.0",
                        "method": "session/cancel",
                        "params": {"sessionId": self.info.session_id},
                    })).await;
                    deadline = tokio::time::Instant::now() + CANCEL_GRACE;
                    continue;
                }
                _ = tokio::time::sleep_until(deadline) => {
                    if cancelled_sent {
                        return Err(AgyError::Cancelled);
                    }
                    return Err(AgyError::TimedOut(TURN_TIMEOUT));
                }
                read = self.read_message() => read?,
            };
            let Some(message) = line else {
                if cancelled_sent {
                    return Err(AgyError::Cancelled);
                }
                return Err(self.exited_error("during session/prompt"));
            };

            if message.get("id").is_some() && message.get("method").is_none() {
                if message["id"].as_u64() == Some(id) {
                    if let Some(error) = message.get("error") {
                        return Err(rpc_error(error));
                    }
                    let stop_reason = message["result"]["stopReason"]
                        .as_str()
                        .unwrap_or("end_turn")
                        .to_owned();
                    if cancelled_sent || stop_reason == "cancelled" {
                        return Err(AgyError::Cancelled);
                    }
                    return Ok(TurnResult {
                        stop_reason,
                        text,
                        tool_calls,
                        denied_permissions,
                    });
                }
                continue;
            }

            let Some(method) = message["method"].as_str() else {
                continue;
            };
            match method {
                "session/update" => {
                    Self::handle_notification(&message, &mut text, &mut tool_calls, sink).await?;
                }
                "session/request_permission" => {
                    let allowed = self
                        .handle_permission(&message, policy, approver, sink)
                        .await?;
                    if !allowed {
                        denied_permissions += 1;
                    }
                }
                _ => {
                    if let Some(req_id) = message.get("id") {
                        self.send(&json!({
                            "jsonrpc": "2.0",
                            "id": req_id,
                            "error": {
                                "code": -32601,
                                "message": format!("unsupported client method {method:?}"),
                            }
                        }))
                        .await?;
                    }
                }
            }
        }
    }

    /// Gracefully closes stdin and waits briefly before killing the subprocess.
    pub async fn shutdown(mut self) {
        let _ = self.stdin.shutdown().await;
        if tokio::time::timeout(Duration::from_secs(2), self.child.wait())
            .await
            .is_err()
        {
            let _ = self.child.kill().await;
            let _ = self.child.wait().await;
        }
    }

    async fn handle_notification(
        message: &Value,
        text: &mut String,
        tool_calls: &mut usize,
        sink: &mut dyn AcpSink,
    ) -> Result<(), AgyError> {
        let update = &message["params"]["update"];
        match update["sessionUpdate"].as_str() {
            Some("agent_message_chunk") => {
                if let Some(chunk) = update["content"]["text"].as_str() {
                    text.push_str(chunk);
                    sink.event(AcpEvent::TextDelta(chunk.to_owned())).await?;
                }
            }
            Some("agent_thought_chunk") => {
                if let Some(chunk) = update["content"]["text"].as_str() {
                    sink.event(AcpEvent::ThoughtDelta(chunk.to_owned())).await?;
                }
            }
            Some("tool_call") => {
                *tool_calls += 1;
                sink.event(AcpEvent::ToolCall {
                    id: update["toolCallId"].as_str().unwrap_or("").to_owned(),
                    title: update["title"].as_str().unwrap_or("tool call").to_owned(),
                    kind: update["kind"].as_str().unwrap_or("other").to_owned(),
                    status: update["status"].as_str().unwrap_or("pending").to_owned(),
                })
                .await?;
            }
            Some("tool_call_update") => {
                sink.event(AcpEvent::ToolCall {
                    id: update["toolCallId"].as_str().unwrap_or("").to_owned(),
                    title: update["title"].as_str().unwrap_or("").to_owned(),
                    kind: update["kind"].as_str().unwrap_or("other").to_owned(),
                    status: update["status"].as_str().unwrap_or("").to_owned(),
                })
                .await?;
            }
            Some("plan") => {
                let entries = update["entries"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|e| e["content"].as_str().map(str::to_owned))
                    .collect();
                sink.event(AcpEvent::Plan(entries)).await?;
            }
            _ => {}
        }
        Ok(())
    }

    async fn handle_permission(
        &mut self,
        message: &Value,
        policy: PermissionPolicy,
        approver: &mut dyn PermissionHandler,
        sink: &mut dyn AcpSink,
    ) -> Result<bool, AgyError> {
        let req_id = message
            .get("id")
            .ok_or_else(|| AgyError::Protocol("permission request missing id".into()))?
            .clone();
        let params = &message["params"];
        let tool_call = &params["toolCall"];
        let kind = tool_call["kind"]
            .as_str()
            .or_else(|| params["subject"]["kind"].as_str())
            .unwrap_or("other");
        let title = tool_call["title"]
            .as_str()
            .or_else(|| params["title"].as_str())
            .unwrap_or("agy action");
        let options = params["options"]
            .as_array()
            .map(Vec::as_slice)
            .unwrap_or(&[]);

        let capability = permission_capability(kind);
        let requested_allow = match policy.action(capability) {
            PermissionAction::Allow => true,
            PermissionAction::Deny => false,
            PermissionAction::Ask => {
                let summary = json!({
                    "source": "agy_acp",
                    "kind": kind,
                    "title": title,
                    "raw_input": tool_call["rawInput"],
                });
                approver
                    .decide(&PermissionRequest {
                        command: summary.to_string(),
                        workspace: self.cwd.clone(),
                    })
                    .await
                    .unwrap_or(false)
            }
        };

        // Never silently escalate to allow_always when allow_once is absent.
        let selected = select_permission_option(options, requested_allow);
        let allowed = requested_allow && selected.is_some();
        let outcome = if allowed {
            json!({
                "outcome": "selected",
                "optionId": selected.expect("checked Some"),
            })
        } else if let Some(reject_id) = select_permission_option(options, false) {
            json!({
                "outcome": "selected",
                "optionId": reject_id,
            })
        } else {
            json!({ "outcome": "cancelled" })
        };

        self.send(&json!({
            "jsonrpc": "2.0",
            "id": req_id,
            "result": { "outcome": outcome },
        }))
        .await?;
        sink.event(AcpEvent::PermissionDecision {
            title: title.to_owned(),
            kind: kind.to_owned(),
            allowed,
        })
        .await?;
        Ok(allowed)
    }

    async fn rpc(
        &mut self,
        method: &str,
        params: Value,
        timeout: Duration,
    ) -> Result<Value, AgyError> {
        let id = self.next_request_id();
        self.send(&json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
            "params": params,
        }))
        .await?;
        let wait = async {
            loop {
                let Some(message) = self.read_message().await? else {
                    return Err(self.exited_error(&format!("during {method}")));
                };
                if message.get("id").is_some() && message.get("method").is_none() {
                    if message["id"].as_u64() == Some(id) {
                        if let Some(error) = message.get("error") {
                            return Err(rpc_error(error));
                        }
                        return Ok(message["result"].clone());
                    }
                    continue;
                }
                if message["method"].as_str() == Some("session/update") {
                    self.pending_notifications.push_back(message);
                } else if let Some(req_id) = message.get("id") {
                    self.send(&json!({
                        "jsonrpc": "2.0",
                        "id": req_id,
                        "error": {
                            "code": -32601,
                            "message": "client method unavailable during handshake",
                        }
                    }))
                    .await?;
                }
            }
        };
        tokio::time::timeout(timeout, wait)
            .await
            .map_err(|_| AgyError::TimedOut(timeout))?
    }

    fn next_request_id(&mut self) -> u64 {
        self.next_id += 1;
        self.next_id
    }

    async fn send(&mut self, value: &Value) -> Result<(), AgyError> {
        let mut encoded = serde_json::to_vec(value)
            .map_err(|e| AgyError::Protocol(format!("serialize failed: {e}")))?;
        encoded.push(b'\n');
        self.stdin.write_all(&encoded).await?;
        self.stdin.flush().await?;
        Ok(())
    }

    async fn read_message(&mut self) -> Result<Option<Value>, AgyError> {
        loop {
            let mut line = Vec::new();
            let n = (&mut self.stdout)
                .take(MAX_LINE + 1)
                .read_until(b'\n', &mut line)
                .await?;
            if n == 0 {
                return Ok(None);
            }
            if line.len() as u64 > MAX_LINE {
                return Err(AgyError::Protocol("acp line exceeds 4 MiB".into()));
            }
            let trimmed = line.trim_ascii();
            if trimmed.is_empty() {
                continue;
            }
            let value = serde_json::from_slice::<Value>(trimmed)
                .map_err(|e| AgyError::Protocol(format!("invalid JSON-RPC frame: {e}")))?;
            return Ok(Some(value));
        }
    }

    fn exited_error(&self, context: &str) -> AgyError {
        let bytes: Vec<u8> = self
            .stderr_tail
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .iter()
            .copied()
            .collect();
        let tail = String::from_utf8_lossy(&bytes).trim().to_owned();
        if tail.is_empty() {
            AgyError::Protocol(format!("agy acp exited {context} without a response"))
        } else {
            AgyError::Protocol(format!(
                "agy acp exited {context} without a response: {tail}"
            ))
        }
    }
}

fn rpc_error(error: &Value) -> AgyError {
    AgyError::Rpc {
        code: error["code"].as_i64().unwrap_or(-32000),
        message: error["message"]
            .as_str()
            .unwrap_or("unknown ACP error")
            .chars()
            .take(2000)
            .collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    struct RecordingSink {
        events: Vec<AcpEvent>,
    }
    #[async_trait::async_trait]
    impl AcpSink for RecordingSink {
        async fn event(&mut self, event: AcpEvent) -> io::Result<()> {
            self.events.push(event);
            Ok(())
        }
    }

    struct FixedApprover {
        allow: bool,
        requests: Vec<PermissionRequest>,
    }
    #[async_trait::async_trait]
    impl PermissionHandler for FixedApprover {
        async fn decide(&mut self, request: &PermissionRequest) -> io::Result<bool> {
            self.requests.push(request.clone());
            Ok(self.allow)
        }
    }

    fn mock_acp(script: &str) -> (tempfile::TempDir, AgyLaunch) {
        let dir = tempfile::tempdir().expect("tempdir");
        let path = dir.path().join("mock_agy.py");
        let mut file = std::fs::File::create(&path).expect("create mock");
        file.write_all(script.as_bytes()).expect("write mock");
        drop(file);
        let launch = AgyLaunch::custom(vec!["python3".into(), path.display().to_string()]);
        (dir, launch)
    }

    #[test]
    fn capability_and_model_validation_are_conservative() {
        assert_eq!(permission_capability("read"), Capability::Read);
        assert_eq!(permission_capability("search"), Capability::Read);
        assert_eq!(permission_capability("fetch"), Capability::Read);
        assert_eq!(permission_capability("edit"), Capability::Write);
        assert_eq!(permission_capability("delete"), Capability::Write);
        assert_eq!(permission_capability("move"), Capability::Write);
        assert_eq!(permission_capability("execute"), Capability::Execute);
        assert_eq!(permission_capability("unknown_kind"), Capability::Execute);

        assert!(valid_model_id("gemini-helium"));
        assert!(valid_model_id("gemini-4-neon"));
        assert!(!valid_model_id(""));
        assert!(!valid_model_id("bad model"));
        assert!(!valid_model_id("bad\nmodel"));
    }

    #[test]
    fn permission_selection_never_silently_picks_allow_always() {
        let only_always = vec![
            json!({"optionId": "always", "kind": "allow_always"}),
            json!({"optionId": "no", "kind": "reject_once"}),
        ];
        assert_eq!(select_permission_option(&only_always, true), None);
        assert_eq!(
            select_permission_option(&only_always, false),
            Some("no".into())
        );

        let both = vec![
            json!({"optionId": "always", "kind": "allow_always"}),
            json!({"optionId": "once", "kind": "allow_once"}),
            json!({"optionId": "no", "kind": "reject_once"}),
        ];
        assert_eq!(select_permission_option(&both, true), Some("once".into()));
        assert_eq!(select_permission_option(&both, false), Some("no".into()));
    }

    #[tokio::test]
    async fn handshake_model_selection_streaming_and_permission_gating() {
        let (dir, launch) = mock_acp(
            r#"
import json, sys

def send(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()

for line in sys.stdin:
    msg = json.loads(line)
    method = msg.get("method")
    rid = msg.get("id")
    if method == "initialize":
        send({"jsonrpc":"2.0","id":rid,"result":{"protocolVersion":1,"agentInfo":{"name":"MockAgy"}}})
    elif method == "session/new":
        assert msg["params"]["mcpServers"] == [{"name":"notes","command":"notes-mcp","args":["--ro"],"env":[]}]
        send({
            "jsonrpc":"2.0","id":rid,
            "result":{
                "sessionId":"sess_1",
                "configOptions":[{
                    "id":"model_cfg",
                    "category":"model",
                    "currentValue":"default-model",
                    "options":[{"value":"default-model"},{"value":"fast-model"}]
                }]
            }
        })
    elif method == "session/set_config_option":
        assert msg["params"]["configId"] == "model_cfg"
        assert msg["params"]["value"] == "fast-model"
        send({"jsonrpc":"2.0","id":rid,"result":{"configOptions":[{"id":"model_cfg","category":"model","currentValue":"fast-model","options":[{"value":"default-model"},{"value":"fast-model"}]}]}})
    elif method == "session/prompt":
        send({"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"sess_1","update":{"sessionUpdate":"agent_thought_chunk","content":{"type":"text","text":"Checking..."}}}})
        send({"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"sess_1","update":{"sessionUpdate":"tool_call","toolCallId":"t1","title":"Run tests","kind":"execute","status":"pending"}}})
        send({"jsonrpc":"2.0","id":99,"method":"session/request_permission","params":{"sessionId":"sess_1","toolCall":{"toolCallId":"t1","title":"Run tests","kind":"execute","rawInput":{"cmd":"ls"}},"options":[{"optionId":"always","kind":"allow_always"},{"optionId":"once","kind":"allow_once"},{"optionId":"deny","kind":"reject_once"}]}})
        perm_reply = json.loads(sys.stdin.readline())
        assert perm_reply["id"] == 99
        outcome = perm_reply["result"]["outcome"]
        assert outcome == {"outcome":"selected","optionId":"once"}, outcome
        send({"jsonrpc":"2.0","id":100,"method":"session/request_permission","params":{"sessionId":"sess_1","toolCall":{"toolCallId":"t2","title":"Edit README","kind":"edit","rawInput":{}},"options":[{"optionId":"once","kind":"allow_once"},{"optionId":"deny","kind":"reject_once"}]}})
        perm_reply2 = json.loads(sys.stdin.readline())
        assert perm_reply2["result"]["outcome"] == {"outcome":"selected","optionId":"deny"}
        send({"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"sess_1","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"All "}}}})
        send({"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"sess_1","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"done."}}}})
        send({"jsonrpc":"2.0","id":rid,"result":{"stopReason":"end_turn"}})
"#,
        );
        let mcp = vec![McpServerSpec {
            name: "notes".into(),
            command: "notes-mcp".into(),
            args: vec!["--ro".into()],
            env: vec![],
        }];
        let mut session = AgyAcpSession::start(&launch, dir.path(), &mcp, Some("fast-model"))
            .await
            .expect("start");
        assert_eq!(session.info().session_id, "sess_1");
        assert_eq!(session.info().active_model.as_deref(), Some("fast-model"));
        assert_eq!(session.info().agent_name.as_deref(), Some("MockAgy"));

        let policy = PermissionPolicy {
            read: PermissionAction::Allow,
            write: PermissionAction::Deny,
            execute: PermissionAction::Ask,
        };
        let mut approver = FixedApprover {
            allow: true,
            requests: vec![],
        };
        let mut sink = RecordingSink { events: vec![] };
        let result = session
            .prompt(
                "Run checks",
                policy,
                &mut approver,
                &Cancellation::default(),
                &mut sink,
            )
            .await
            .expect("prompt");

        assert_eq!(result.stop_reason, "end_turn");
        assert_eq!(result.text, "All done.");
        assert_eq!(result.tool_calls, 1);
        assert_eq!(result.denied_permissions, 1);
        assert_eq!(approver.requests.len(), 1);
        assert!(approver.requests[0].command.contains("Run tests"));
        assert!(
            sink.events
                .contains(&AcpEvent::ThoughtDelta("Checking...".into()))
        );
        session.shutdown().await;
    }

    #[tokio::test]
    async fn unadvertised_model_and_legacy_models_fallback_are_checked() {
        let (dir, launch) = mock_acp(
            r#"
import json, sys
def send(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()
for line in sys.stdin:
    msg = json.loads(line)
    rid, method = msg.get("id"), msg.get("method")
    if method == "initialize":
        send({"jsonrpc":"2.0","id":rid,"result":{"protocolVersion":1}})
    elif method == "session/new":
        send({"jsonrpc":"2.0","id":rid,"result":{"sessionId":"s2","models":{"currentModelId":"alpha","availableModels":[{"modelId":"alpha"},{"modelId":"beta"}]}}})
    elif method == "session/set_model":
        assert msg["params"]["modelId"] == "beta"
        send({"jsonrpc":"2.0","id":rid,"result":{}})
"#,
        );
        let err = AgyAcpSession::start(&launch, dir.path(), &[], Some("nonexistent"))
            .await
            .err()
            .expect("expected error");
        assert!(matches!(err, AgyError::UnsupportedModel { .. }), "{err}");

        let session = AgyAcpSession::start(&launch, dir.path(), &[], Some("beta"))
            .await
            .expect("legacy set_model");
        assert_eq!(session.info().active_model.as_deref(), Some("beta"));
        session.shutdown().await;
    }

    #[tokio::test]
    async fn cancel_sends_session_cancel_and_returns_cancelled() {
        let (dir, launch) = mock_acp(
            r#"
import json, sys
def send(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()
prompt_id = None
for line in sys.stdin:
    msg = json.loads(line)
    rid, method = msg.get("id"), msg.get("method")
    if method == "initialize":
        send({"jsonrpc":"2.0","id":rid,"result":{"protocolVersion":1}})
    elif method == "session/new":
        send({"jsonrpc":"2.0","id":rid,"result":{"sessionId":"s3"}})
    elif method == "session/prompt":
        prompt_id = rid
        send({"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"s3","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"Working"}}}})
    elif method == "session/cancel":
        send({"jsonrpc":"2.0","id":prompt_id,"result":{"stopReason":"cancelled"}})
"#,
        );
        let mut session = AgyAcpSession::start(&launch, dir.path(), &[], None)
            .await
            .expect("start");
        let cancel = Cancellation::default();
        let cancel_clone = cancel.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(50)).await;
            cancel_clone.cancel();
        });
        let mut approver = FixedApprover {
            allow: false,
            requests: vec![],
        };
        let mut sink = RecordingSink { events: vec![] };
        let err = session
            .prompt(
                "Do something slow",
                PermissionPolicy::read_only(),
                &mut approver,
                &cancel,
                &mut sink,
            )
            .await
            .expect_err("expected cancelled");
        assert!(matches!(err, AgyError::Cancelled), "{err}");
        session.shutdown().await;
    }

    #[tokio::test]
    async fn allow_always_only_option_is_declined_not_escalated() {
        let (dir, launch) = mock_acp(
            r#"
import json, sys
def send(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()
for line in sys.stdin:
    msg = json.loads(line)
    rid, method = msg.get("id"), msg.get("method")
    if method == "initialize":
        send({"jsonrpc":"2.0","id":rid,"result":{"protocolVersion":1}})
    elif method == "session/new":
        send({"jsonrpc":"2.0","id":rid,"result":{"sessionId":"s4"}})
    elif method == "session/prompt":
        send({"jsonrpc":"2.0","id":7,"method":"session/request_permission","params":{"sessionId":"s4","toolCall":{"toolCallId":"t1","title":"Read file","kind":"read"},"options":[{"optionId":"forever","kind":"allow_always"},{"optionId":"no","kind":"reject_once"}]}})
        reply = json.loads(sys.stdin.readline())
        assert reply["result"]["outcome"] == {"outcome":"selected","optionId":"no"}, reply
        send({"jsonrpc":"2.0","id":rid,"result":{"stopReason":"end_turn"}})
"#,
        );
        let mut session = AgyAcpSession::start(&launch, dir.path(), &[], None)
            .await
            .expect("start");
        let mut approver = FixedApprover {
            allow: true,
            requests: vec![],
        };
        let mut sink = RecordingSink { events: vec![] };
        let result = session
            .prompt(
                "Read",
                PermissionPolicy::read_only(),
                &mut approver,
                &Cancellation::default(),
                &mut sink,
            )
            .await
            .expect("prompt");
        assert_eq!(result.denied_permissions, 1);
        session.shutdown().await;
    }

    #[tokio::test]
    async fn unknown_client_method_receives_method_not_found() {
        let (dir, launch) = mock_acp(
            r#"
import json, sys
def send(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()
for line in sys.stdin:
    msg = json.loads(line)
    rid, method = msg.get("id"), msg.get("method")
    if method == "initialize":
        send({"jsonrpc":"2.0","id":rid,"result":{"protocolVersion":1}})
    elif method == "session/new":
        send({"jsonrpc":"2.0","id":rid,"result":{"sessionId":"s5"}})
    elif method == "session/prompt":
        send({"jsonrpc":"2.0","id":42,"method":"fs/write_text_file","params":{"path":"x"}})
        reply = json.loads(sys.stdin.readline())
        assert reply["id"] == 42 and reply["error"]["code"] == -32601, reply
        send({"jsonrpc":"2.0","id":rid,"result":{"stopReason":"end_turn"}})
"#,
        );
        let mut session = AgyAcpSession::start(&launch, dir.path(), &[], None)
            .await
            .expect("start");
        let mut approver = FixedApprover {
            allow: false,
            requests: vec![],
        };
        let mut sink = RecordingSink { events: vec![] };
        let result = session
            .prompt(
                "Test",
                PermissionPolicy::read_only(),
                &mut approver,
                &Cancellation::default(),
                &mut sink,
            )
            .await
            .expect("prompt");
        assert_eq!(result.stop_reason, "end_turn");
        session.shutdown().await;
    }
}
