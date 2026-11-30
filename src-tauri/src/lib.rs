//! Fern backend.
//!
//! Desktop: runs the Mihomo core as a sidecar process ("fern-core"), keeps it idle
//! (so nodes and their latency are always visible) and "connecting" means switching
//! the core's TUN device on through its local REST API.
//!
//! Mobile: the interface works, the tunnel (Android VpnService) is the next milestone.

use std::{fs, path::PathBuf, sync::Mutex, time::Duration};

use rand::{distributions::Alphanumeric, Rng};
use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

const API: &str = "http://127.0.0.1:9097";
const GROUP: &str = "FERN";
const PROVIDER: &str = "sub";
const TEST_URL: &str = "http://www.gstatic.com/generate_204";
const TEST_URL_ENC: &str = "http%3A%2F%2Fwww.gstatic.com%2Fgenerate_204";

#[derive(Default, Serialize, Deserialize, Clone)]
struct Settings {
    subscription: String,
}

#[derive(Default)]
struct Inner {
    settings: Settings,
    secret: String,
    running: bool,
    connected: bool,
    generation: u64,
    #[cfg(desktop)]
    child: Option<tauri_plugin_shell::process::CommandChild>,
}

#[derive(Default)]
struct AppState(Mutex<Inner>);

#[derive(Serialize, Clone)]
struct Node {
    name: String,
    kind: String,
    delay: Option<u32>,
}

#[derive(Serialize)]
struct StateDto {
    connected: bool,
    running: bool,
    subscription: String,
    node: Option<String>,
    nodes: Vec<Node>,
    mobile: bool,
}

fn with<R>(app: &AppHandle, f: impl FnOnce(&mut Inner) -> R) -> R {
    let st = app.state::<AppState>();
    let mut guard = st.0.lock().unwrap();
    let r = f(&mut guard);
    drop(guard);
    r
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn load_settings(app: &AppHandle) -> Settings {
    data_dir(app)
        .ok()
        .and_then(|d| fs::read_to_string(d.join("settings.json")).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_settings_file(app: &AppHandle, s: &Settings) -> Result<(), String> {
    let dir = data_dir(app)?;
    let text = serde_json::to_string_pretty(s).map_err(|e| e.to_string())?;
    fs::write(dir.join("settings.json"), text).map_err(|e| e.to_string())
}

async fn api(app: &AppHandle, method: Method, path: &str, body: Option<Value>) -> Result<Value, String> {
    let secret = with(app, |i| i.secret.clone());
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let mut req = client.request(method, format!("{}{}", API, path)).bearer_auth(secret);
    if let Some(b) = body {
        req = req.json(&b);
    }
    let resp = req.send().await.map_err(|e| e.to_string())?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("ядро ответило {}: {}", status, text));
    }
    Ok(serde_json::from_str(&text).unwrap_or(Value::Null))
}

fn write_config(app: &AppHandle, subscription: &str, secret: &str) -> Result<PathBuf, String> {
    let dir = data_dir(app)?;
    // A JSON string is also a valid YAML double-quoted string, so this escapes safely.
    let url = serde_json::to_string(subscription).map_err(|e| e.to_string())?;
    let sec = serde_json::to_string(secret).map_err(|e| e.to_string())?;
    let yaml = format!(
        r#"mixed-port: 7890
allow-lan: false
mode: rule
log-level: info
ipv6: false
external-controller: 127.0.0.1:9097
secret: {sec}
profile:
  store-selected: true
proxy-providers:
  {provider}:
    type: http
    url: {url}
    interval: 3600
    path: ./sub.yaml
    health-check:
      enable: true
      url: {test}
      interval: 300
proxy-groups:
  - name: {group}
    type: select
    use:
      - {provider}
rules:
  - MATCH,{group}
tun:
  enable: false
  stack: mixed
  auto-route: true
  auto-detect-interface: true
  dns-hijack:
    - any:53
dns:
  enable: true
  ipv6: false
  enhanced-mode: fake-ip
  default-nameserver:
    - 1.1.1.1
    - 8.8.8.8
  nameserver:
    - https://1.1.1.1/dns-query
    - https://8.8.8.8/dns-query
"#,
        sec = sec,
        url = url,
        test = TEST_URL,
        group = GROUP,
        provider = PROVIDER,
    );
    let path = dir.join("config.yaml");
    fs::write(&path, yaml).map_err(|e| e.to_string())?;
    Ok(path)
}

#[cfg(desktop)]
fn stop_core(app: &AppHandle) {
    with(app, |i| {
        i.generation += 1;
        i.running = false;
        i.connected = false;
        if let Some(child) = i.child.take() {
            let _ = child.kill();
        }
    });
}

#[cfg(not(desktop))]
fn stop_core(app: &AppHandle) {
    with(app, |i| {
        i.generation += 1;
        i.running = false;
        i.connected = false;
    });
}

#[cfg(desktop)]
async fn start_core(app: &AppHandle) -> Result<(), String> {
    use tauri_plugin_shell::{process::CommandEvent, ShellExt};

    stop_core(app);
    let subscription = with(app, |i| i.settings.subscription.clone());
    if subscription.is_empty() {
        return Ok(());
    }
    let secret: String = rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(32)
        .map(char::from)
        .collect();
    let generation = with(app, |i| {
        i.secret = secret.clone();
        i.generation
    });
    let dir = data_dir(app)?;
    let cfg = write_config(app, &subscription, &secret)?;

    let (mut rx, child) = app
        .shell()
        .sidecar("fern-core")
        .map_err(|e| e.to_string())?
        .args([
            "-d",
            dir.to_str().unwrap_or("."),
            "-f",
            cfg.to_str().unwrap_or("config.yaml"),
        ])
        .spawn()
        .map_err(|e| e.to_string())?;
    with(app, |i| {
        i.child = Some(child);
        i.running = true;
        i.connected = false;
    });

    let watcher = app.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(ev) = rx.recv().await {
            if let CommandEvent::Terminated(_) = ev {
                break;
            }
        }
        with(&watcher, |i| {
            if i.generation == generation {
                i.running = false;
                i.connected = false;
                i.child = None;
            }
        });
    });

    for _ in 0..50 {
        if api(app, Method::GET, "/version", None).await.is_ok() {
            return Ok(());
        }
        tokio::time::sleep(Duration::from_millis(200)).await;
    }
    Err("ядро не отвечает после запуска".into())
}

#[cfg(not(desktop))]
async fn start_core(_app: &AppHandle) -> Result<(), String> {
    Err("На телефоне туннель появится в следующей версии".into())
}

async fn fetch_nodes(app: &AppHandle) -> Vec<Node> {
    let path = format!("/providers/proxies/{}", PROVIDER);
    let v = api(app, Method::GET, &path, None).await.unwrap_or(Value::Null);
    v["proxies"]
        .as_array()
        .map(|list| {
            list.iter()
                .filter_map(|p| {
                    let name = p["name"].as_str()?.to_string();
                    let kind = p["type"].as_str().unwrap_or("").to_string();
                    let delay = p["history"]
                        .as_array()
                        .and_then(|h| h.last())
                        .and_then(|e| e["delay"].as_u64())
                        .filter(|d| *d > 0)
                        .map(|d| d as u32);
                    Some(Node { name, kind, delay })
                })
                .collect()
        })
        .unwrap_or_default()
}

#[tauri::command]
async fn get_state(app: AppHandle) -> Result<StateDto, String> {
    let (running, connected, subscription) =
        with(&app, |i| (i.running, i.connected, i.settings.subscription.clone()));
    let mut nodes = Vec::new();
    let mut node = None;
    if running {
        nodes = fetch_nodes(&app).await;
        let path = format!("/proxies/{}", GROUP);
        node = api(&app, Method::GET, &path, None)
            .await
            .ok()
            .and_then(|v| v["now"].as_str().map(String::from));
    }
    Ok(StateDto {
        connected,
        running,
        subscription,
        node,
        nodes,
        mobile: cfg!(mobile),
    })
}

#[tauri::command]
async fn save_settings(app: AppHandle, subscription: String) -> Result<(), String> {
    let sub = subscription.trim().to_string();
    if !sub.is_empty() && !(sub.starts_with("http://") || sub.starts_with("https://")) {
        return Err("ссылка должна начинаться с http:// или https://".into());
    }
    let settings = Settings { subscription: sub };
    save_settings_file(&app, &settings)?;
    with(&app, |i| i.settings = settings);
    if with(&app, |i| i.settings.subscription.is_empty()) {
        stop_core(&app);
        return Ok(());
    }
    start_core(&app).await
}

#[tauri::command]
async fn select_node(app: AppHandle, name: String) -> Result<(), String> {
    let path = format!("/proxies/{}", GROUP);
    api(&app, Method::PUT, &path, Some(json!({ "name": name }))).await?;
    Ok(())
}

#[tauri::command]
async fn test_delays(app: AppHandle) -> Result<Vec<Node>, String> {
    let path = format!("/group/{}/delay?url={}&timeout=5000", GROUP, TEST_URL_ENC);
    let result = api(&app, Method::GET, &path, None).await?;
    let mut nodes = fetch_nodes(&app).await;
    if let Some(map) = result.as_object() {
        for n in nodes.iter_mut() {
            if let Some(d) = map.get(&n.name).and_then(|v| v.as_u64()).filter(|d| *d > 0) {
                n.delay = Some(d as u32);
            }
        }
    }
    Ok(nodes)
}

async fn set_tun(app: &AppHandle, enable: bool) -> Result<(), String> {
    if !with(app, |i| i.running) {
        return Err("сначала добавь подписку в настройках".into());
    }
    api(app, Method::PATCH, "/configs", Some(json!({ "tun": { "enable": enable } }))).await?;
    // The core can accept the request and still fail to create the device (no rights).
    let cfg = api(app, Method::GET, "/configs", None).await?;
    let on = cfg["tun"]["enable"].as_bool().unwrap_or(false);
    if on != enable {
        return Err(
            "не удалось изменить туннель: ядру нужны права на создание сетевого интерфейса (см. README, раздел про права)"
                .into(),
        );
    }
    with(app, |i| i.connected = enable);
    Ok(())
}

#[tauri::command]
async fn connect(app: AppHandle) -> Result<(), String> {
    set_tun(&app, true).await
}

#[tauri::command]
async fn disconnect(app: AppHandle) -> Result<(), String> {
    set_tun(&app, false).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_shell::init());
    }
    builder
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            get_state,
            save_settings,
            select_node,
            test_delays,
            connect,
            disconnect
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            let settings = load_settings(&handle);
            with(&handle, |i| i.settings = settings);
            tauri::async_runtime::spawn(async move {
                let _ = start_core(&handle).await;
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Fern")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                stop_core(app);
            }
        });
}
