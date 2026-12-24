//! Sequential, observable execution with headless conversational sessions and optional local idle snapshots.

pub mod agent;
pub mod agy_acp;
pub mod anthropic;
pub mod auth;
pub mod cancellation;
pub mod changes;
pub mod claude_code;
pub mod context;
pub mod events;
pub mod file_lookup;
pub mod model;
pub mod native;
pub mod observability;
pub mod openai;
pub mod opencode;
pub mod output;
pub mod permissions;
pub mod routing;
pub mod runtime;
pub mod session_store;
pub mod tools;
pub mod workspace;

pub mod batch_manifest;
pub mod batch_trace;
pub mod scheduler;

pub mod calendar;
pub mod computer;
pub mod computer_png;
pub mod computer_wire;
pub mod desktop;
pub mod instabox;
pub mod keychain;
pub mod mail;
pub mod operator;
pub mod presence;
pub mod remote;

mod visual_upload;
