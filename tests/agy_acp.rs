//! End-to-end CLI tests for `astrid agy` against a mock executable (ADR 0043).
use std::{fs, os::unix::fs::PermissionsExt, process::Command};

fn write_mock_agy(dir: &std::path::Path) -> std::path::PathBuf {
    let path = dir.join("mock-agy");
    let script = r#"#!/usr/bin/env python3
import json, sys

args = sys.argv[1:]
if args == ["login", "--status"]:
    sys.exit(0)
if args == ["models"]:
    print("mock-default\tMock Default")
    print("mock-fast\tMock Fast")
    sys.exit(0)
if args[:2] == ["acp", "--stdio"]:
    def send(obj):
        sys.stdout.write(json.dumps(obj) + "\n")
        sys.stdout.flush()
    for line in sys.stdin:
        msg = json.loads(line)
        rid, method = msg.get("id"), msg.get("method")
        if method == "initialize":
            send({"jsonrpc": "2.0", "id": rid, "result": {"protocolVersion": 1, "agentInfo": {"name": "MockAgy"}}})
        elif method == "session/new":
            send({
                "jsonrpc": "2.0", "id": rid,
                "result": {
                    "sessionId": "cli_sess_1",
                    "configOptions": [{
                        "id": "model",
                        "category": "model",
                        "currentValue": "mock-default",
                        "options": [{"value": "mock-default"}, {"value": "mock-fast"}]
                    }]
                }
            })
        elif method == "session/set_config_option":
            assert msg["params"]["value"] == "mock-fast", msg
            send({"jsonrpc": "2.0", "id": rid, "result": {"configOptions": [{"id": "model", "category": "model", "currentValue": "mock-fast", "options": [{"value": "mock-default"}, {"value": "mock-fast"}]}]}})
        elif method == "session/prompt":
            send({"jsonrpc": "2.0", "method": "session/update", "params": {"sessionId": "cli_sess_1", "update": {"sessionUpdate": "agent_message_chunk", "content": {"type": "text", "text": "Hello from mock agy!"}}}})
            send({"jsonrpc": "2.0", "id": 5, "method": "session/request_permission", "params": {"sessionId": "cli_sess_1", "toolCall": {"toolCallId": "t1", "title": "Write notes", "kind": "edit"}, "options": [{"optionId": "once", "kind": "allow_once"}, {"optionId": "no", "kind": "reject_once"}]}})
            reply = json.loads(sys.stdin.readline())
            assert reply["result"]["outcome"] == {"outcome": "selected", "optionId": "no"}, reply
            send({"jsonrpc": "2.0", "id": rid, "result": {"stopReason": "end_turn"}})
    sys.exit(0)
sys.stderr.write(f"unexpected args: {args}\n")
sys.exit(2)
"#;
    fs::write(&path, script).expect("write mock");
    let mut perms = fs::metadata(&path).expect("meta").permissions();
    perms.set_mode(0o755);
    fs::set_permissions(&path, perms).expect("chmod");
    path
}

#[test]
fn agy_cli_status_models_and_run_work_with_mock_binary() {
    let dir = tempfile::tempdir().expect("tempdir");
    let workspace = dir.path().join("ws");
    fs::create_dir(&workspace).expect("mkdir ws");
    let mock = write_mock_agy(dir.path());
    let bin = env!("CARGO_BIN_EXE_astrid");

    let status = Command::new(bin)
        .args(["agy", "status"])
        .env("ASTRID_AGY", &mock)
        .output()
        .expect("run status");
    assert!(
        status.status.success(),
        "{}",
        String::from_utf8_lossy(&status.stderr)
    );
    assert!(String::from_utf8_lossy(&status.stdout).contains("signed in"));

    let models = Command::new(bin)
        .args(["agy", "models"])
        .env("ASTRID_AGY", &mock)
        .output()
        .expect("run models");
    assert!(
        models.status.success(),
        "{}",
        String::from_utf8_lossy(&models.stderr)
    );
    assert!(String::from_utf8_lossy(&models.stdout).contains("mock-fast"));

    // `--write-policy deny` ensures the mock `edit` permission request is denied.
    let run = Command::new(bin)
        .args([
            "agy",
            "run",
            "--model",
            "agy/mock-fast",
            "--folder",
            workspace.to_str().unwrap(),
            "--write-policy",
            "deny",
            "Say hello",
        ])
        .env("ASTRID_AGY", &mock)
        .output()
        .expect("run agy");
    assert!(
        run.status.success(),
        "stdout={}\nstderr={}",
        String::from_utf8_lossy(&run.stdout),
        String::from_utf8_lossy(&run.stderr)
    );
    assert_eq!(
        String::from_utf8_lossy(&run.stdout).trim(),
        "Hello from mock agy!"
    );
    assert!(String::from_utf8_lossy(&run.stderr).contains("1 denied permission(s)"));
}
