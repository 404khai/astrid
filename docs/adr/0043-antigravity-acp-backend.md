# ADR 0043: Antigravity ACP agent backend (`agy acp`)

Date: 2026-12-24
Status: **Accepted 2026-12-24.** The maintainer chose Option A — `agy acp` (terms-compliant subscription route) over a single-turn ADR 0032-style proxy or a per-token Gemini API key adapter.

## Context

The maintainer wants to use their Antigravity / Gemini subscription from Astrid.

Two official Google Antigravity entry points exist:

- **Antigravity Python SDK (`google-antigravity`)** does **not** support Google
  account / consumer subscription sign-in (Pro, Ultra, Free, or Workspace Team).
  It accepts only `GEMINI_API_KEY` (Gemini Developer API), Gemini Enterprise
  Agent Platform API keys or GCP `project`/`location` + ADC (`vertex=True`), or
  local/offline endpoints.
- **Antigravity CLI (`agy`)** authenticates with a Google account /
  subscription (`agy login`, `agy login --status`, `agy usage`, `agy models`)
  and ships a built-in Agent Client Protocol (ACP) stdio server (`agy acp`).

### Terms of Service

Google Antigravity's Additional Terms of Service
(`https://antigravity.google/terms`) draw a clear boundary:

- **Prohibited:**
  - Using Antigravity entitlements or credentials (such as OAuth tokens)
    directly within third-party software outside the official Antigravity
    runtime.
  - Modifying or bypassing the Antigravity runtime, or **repurposing the
    Antigravity harness to act as a raw model proxy for an external agent loop**
    or inference backend.
  - Sharing, pooling, or reselling individual entitlements across multiple
    users.
- **Permitted:**
  - Running the **unmodified** Antigravity harness through supported
    interfaces: wrapping it with a third-party UI via the Agent Client Protocol
    (`agy acp`), calling it as a tool/subagent from another harness, running the
    CLI in headless mode (`agy -p`), or extending it via MCP servers, rules,
    hooks, or custom agents.
- **Enforcement scope:** Antigravity's terms limit harness/product violations
  to Antigravity access only (with an appeal path), rather than automatically
  suspending the broader Google Account (absent severe universal violations).

### Why this differs from ADR 0032

[ADR 0032](0032-claude-agent-sdk-provider.md) turns Claude Code into a
stateless, single-turn `ModelProvider` for Astrid's own external loop
(`maxTurns: 1`, built-in tools off, tool calls denied and returned to Astrid),
and was accepted only after the maintainer explicitly accepted Anthropic's
subscription terms risk. Mirroring that pattern on `agy` would conflict with
Antigravity's prohibition on repurposing the harness as a raw model proxy for an
external agent loop.

## Decision

- **Architecture.** Astrid adds a dedicated ACP client (`src/agy_acp.rs`) that
  drives the unmodified `agy acp --stdio` server over JSON-RPC 2.0
  newline-delimited frames. It is **not** a `ModelProvider`: `agy acp` owns its
  own agent loop, conversation history, context management, Google account
  login, and model calls. Astrid never reads `~/.gemini`, never extracts or
  stores OAuth tokens, and never calls `agy` as a raw inference proxy.
- **Launch flags.** `ASTRID_AGY` overrides the binary path (default `agy`).
  Astrid runs `agy acp --stdio`, passing:
  - `--include-default-customizations=false` unless the user passes
    `--include-default-customizations`;
  - `--disable-telemetry` when requested;
  - `--sandbox` when requested.
- **Handshake and session setup.** Astrid sends `initialize`
  (`protocolVersion: 1`, `clientInfo: {name: "astrid", version}`), then
  `session/new` with the workspace `cwd` and an explicit caller-supplied
  `mcpServers` list (empty by default). Astrid does not silently inject host
  tools or credentials into `agy`.
- **Model selection.**
  - `astrid agy run` uses `agy`'s account default unless `--model <id>` is
    given (validated as a safe identifier).
  - Astrid reads advertised models from `session/new` via `configOptions`
    (category `"model"`) and legacy `models.availableModels`. If a requested
    model is not in an advertised list, startup fails loudly rather than
    silently substituting another model.
  - When setting a model, Astrid prefers `session/set_config_option` and falls
    back to legacy `session/set_model`.
  - **Model IDs pending live confirmation.** During implementation inside a
    sandbox that blocks access to `~/.gemini/antigravity-cli/installation_id`,
    `agy models` could not be executed. Docs-reported IDs (`gemini-4-neon`,
    `gemini-4-carbon`, `gemini-helium`, `gemini-4-hydrogen`,
    `gemini-pro-orchestrator`) are **not** hardcoded or assumed valid; run
    `astrid agy models` (or `agy models`) outside the sandbox to confirm the
    exact IDs available to your account.
- **Permissions.** Every `session/request_permission` request from `agy` is
  gated by Astrid's `PermissionPolicy`:
  - `read`, `search`, and `fetch` tool kinds map to `Capability::Read`.
  - `edit`, `delete`, and `move` map to `Capability::Write`.
  - `execute` and all unknown/unclassified tool kinds map conservatively to
    `Capability::Execute`.
  - `Allow` chooses an `allow_once` option only — never `allow_always`, so
    single-action authority is preserved. If no `allow_once` option is offered,
    Astrid declines rather than escalating to a persistent grant.
  - `Deny` chooses `reject_once` / `reject` (or returns `outcome: "cancelled"`
    when no reject option is offered).
  - `Ask` delegates to Astrid's `PermissionHandler` (interactive terminal
    prompt in the CLI; denied when stdin is not a terminal).
  - Unknown incoming JSON-RPC requests from `agy` receive `-32601 Method not
    found` so the agent cannot hang waiting for an unsupported client feature.
- **Streaming, cancellation, and bounds.**
  - Streams `session/update` notifications (`agent_message_chunk`,
    `agent_thought_chunk`, `tool_call`, `tool_call_update`, `plan`).
  - Cancellation sends `session/cancel`, waits briefly (up to 5 s) for the turn
    to conclude, and kills the child on drop (`kill_on_drop(true)`).
  - Limits: 4 MiB max JSON-RPC line, 30 s per handshake RPC, 15-minute turn
    timeout, bounded 4 KiB stderr tail for startup diagnostics (never deadlocks
    the pipe).
- **CLI surface.**
  - `astrid agy status` — checks whether `agy` is installed and runs
    `agy login --status` (reads no credential files).
  - `astrid agy models` — runs `agy models` directly.
  - `astrid agy run [options] <task>` — runs one task through `agy acp` with
    streaming output and Astrid-gated permissions.
  - `astrid run --model agy` or `--model agy/<id>` rejects explicitly and
    points to `astrid agy run`, because `agy acp` is not a stateless
    `ModelProvider` and does not honor `ModelProvider`-only flags (`--routing`,
    `--context-tokens`, `--notes`, `--look`, `--mail`, `--instabox-machine`).

## Consequences

The maintainer can use their Antigravity / Gemini subscription through Astrid
using Google's officially permitted ACP interface, without risking terms
violations from token extraction or raw model proxying, and without silently
giving `agy` unchecked tool permissions.

Tradeoffs: `agy acp` owns the turn loop, prompt framing, and context history;
Astrid's context meter, routing stages, and token/cost accounting do not apply
to `astrid agy run`.

## Not yet

- Confirming live `agy models` IDs and exact `agy acp` wire payloads outside
  the sandbox.
- Integrating `agy acp` into `astrid presence-ask` and the native desktop app's
  `Providers.swift` selector (intentionally omitted until wired, so Settings
  never offers a model ID that fails).
- Exposing Astrid's local Look, Mail, Calendar, or InstaBox tools to `agy acp`
  as a dedicated MCP server.
- Usage/token reporting from ACP notifications.

Cost of changing later: Low. It is an isolated, opt-in ACP client module.
