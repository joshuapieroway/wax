use std::io::Read;
use std::net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tiny_http::{Header, Method, Response, Server, StatusCode};

use crate::db::{self, Album, Tombstone};

const HTTP_PORT: u16 = 47821;
const DISCOVERY_PORT: u16 = 47822;
const DISCOVERY_MESSAGE: &str = "WAX_DISCOVER_V1";
const CODE_LIFETIME: Duration = Duration::from_secs(120);
const MAX_BODY: usize = 128 * 1024 * 1024;

#[derive(Default)]
pub struct SyncState(pub Mutex<Option<Host>>);

pub struct Host {
    stop: Arc<AtomicBool>,
    code: Arc<Mutex<PairCode>>,
    port: u16,
    name: String,
}

struct PairCode {
    code: String,
    issued: Instant,
    attempts: Vec<Instant>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostStatus {
    pub running: bool,
    pub name: String,
    pub port: u16,
    pub address: Option<String>,
    pub code: Option<String>,
    pub code_expires_in: u64,
    pub paired: i64,
    pub last_sync_at: Option<String>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredHost {
    pub name: String,
    pub address: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairedHost {
    pub token: String,
    pub host: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncReport {
    pub pushed: usize,
    pub pulled: usize,
    pub deleted: usize,
    /// The host change position this device has now applied.
    pub cursor: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PairRequest {
    code: String,
    #[serde(default)]
    name: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SyncRequest {
    /// The host change position this device applied last time.
    #[serde(default)]
    since: i64,
    albums: Vec<Album>,
    tombstones: Vec<Tombstone>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SyncResponse {
    albums: Vec<Album>,
    tombstones: Vec<Tombstone>,
    applied: usize,
    cursor: i64,
}

fn json<T: Serialize>(value: &T) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| "{}".to_string())
}

fn respond(request: tiny_http::Request, status: u16, body: String) {
    let header = Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..])
        .expect("static header");
    let response = Response::from_string(body)
        .with_status_code(StatusCode(status))
        .with_header(header);
    let _ = request.respond(response);
}

fn request_body(request: &mut tiny_http::Request) -> Result<String, String> {
    if let Some(length) = request.body_length() {
        if length > MAX_BODY {
            return Err("That library is too large to sync.".to_string());
        }
    }
    let mut body = String::new();
    request
        .as_reader()
        .take(MAX_BODY as u64 + 1)
        .read_to_string(&mut body)
        .map_err(|error| format!("Could not read the request: {error}"))?;
    if body.len() > MAX_BODY {
        return Err("That library is too large to sync.".to_string());
    }
    Ok(body)
}

fn bearer_token(request: &tiny_http::Request) -> Option<String> {
    request
        .headers()
        .iter()
        .find(|header| header.field.as_str().as_str().eq_ignore_ascii_case("authorization"))
        .and_then(|header| {
            let value = header.value.as_str();
            value
                .strip_prefix("Bearer ")
                .map(|token| token.trim().to_string())
        })
}

fn is_private(addr: &SocketAddr) -> bool {
    match addr.ip() {
        IpAddr::V4(ip) => ip.is_private() || ip.is_loopback() || ip.is_link_local(),
        IpAddr::V6(ip) => ip.is_loopback(),
    }
}

fn make_code() -> String {
    let raw = uuid::Uuid::new_v4().as_u128() as u64;
    format!("{:06}", raw % 1_000_000)
}

fn current_code(state: &Mutex<PairCode>) -> (String, u64) {
    let mut guard = state.lock().expect("pair code lock");
    if guard.issued.elapsed() > CODE_LIFETIME {
        guard.code = make_code();
        guard.issued = Instant::now();
        guard.attempts.clear();
    }
    let remaining = CODE_LIFETIME
        .saturating_sub(guard.issued.elapsed())
        .as_secs();
    (guard.code.clone(), remaining)
}

fn host_name() -> String {
    std::env::var("HOSTNAME")
        .or_else(|_| std::env::var("COMPUTERNAME"))
        .ok()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or_else(|| "Computer".to_string())
}

fn lan_address() -> Option<String> {
    let mut candidates: Vec<Ipv4Addr> = if_addrs::get_if_addrs()
        .ok()?
        .into_iter()
        .filter(|interface| !interface.is_loopback())
        .filter_map(|interface| match interface.ip() {
            IpAddr::V4(ip) => Some(ip),
            IpAddr::V6(_) => None,
        })
        .collect();
    candidates.sort_by_key(|ip| if ip.is_private() { 0 } else { 1 });
    candidates.first().map(|ip| ip.to_string())
}

fn handle_pair(
    connection: &rusqlite::Connection,
    state: &Mutex<PairCode>,
    body: &str,
) -> (u16, String) {
    let parsed: PairRequest = match serde_json::from_str(body) {
        Ok(value) => value,
        Err(_) => return (400, json(&serde_json::json!({ "error": "bad-request" }))),
    };

    let mut guard = state.lock().expect("pair code lock");
    if guard.issued.elapsed() > CODE_LIFETIME {
        guard.code = make_code();
        guard.issued = Instant::now();
        guard.attempts.clear();
    }
    guard.attempts.retain(|attempt| attempt.elapsed() < Duration::from_secs(60));
    if guard.attempts.len() >= 8 {
        return (429, json(&serde_json::json!({ "error": "too-many-attempts" })));
    }

    if parsed.code.trim() != guard.code {
        guard.attempts.push(Instant::now());
        return (403, json(&serde_json::json!({ "error": "bad-code" })));
    }

    let token = format!(
        "{}{}",
        uuid::Uuid::new_v4().simple(),
        uuid::Uuid::new_v4().simple()
    );
    let name = if parsed.name.trim().is_empty() {
        "Wax device".to_string()
    } else {
        parsed.name.trim().to_string()
    };
    if let Err(error) = db::add_peer(connection, &token, &name) {
        return (500, json(&serde_json::json!({ "error": error })));
    }
    guard.attempts.clear();
    (
        200,
        json(&serde_json::json!({ "token": token, "host": host_name() })),
    )
}

fn handle_sync(
    connection: &rusqlite::Connection,
    token: &str,
    body: &str,
    notify: &dyn Fn(),
) -> (u16, String) {
    match db::peer_last_seq(connection, token) {
        Ok(Some(_)) => {}
        Ok(None) => {
            return (
                401,
                json(&serde_json::json!({ "error": "not-paired" })),
            )
        }
        Err(error) => return (500, json(&serde_json::json!({ "error": error }))),
    }

    let payload: SyncRequest = match serde_json::from_str(body) {
        Ok(value) => value,
        Err(_) => return (400, json(&serde_json::json!({ "error": "bad-request" }))),
    };

    // Changes are replayed from the position this device last confirmed it
    // applied, so a dropped connection can never skip a record.
    let current = match db::current_seq(connection) {
        Ok(value) => value,
        Err(error) => return (500, json(&serde_json::json!({ "error": error }))),
    };
    let after = if payload.since > current {
        0
    } else {
        payload.since.max(0)
    };

    let pushed = payload.albums;
    let mut applied = 0usize;
    for album in &pushed {
        match db::apply_album(connection, album.clone(), false) {
            Ok(true) => applied += 1,
            Ok(false) => {}
            Err(error) => return (500, json(&serde_json::json!({ "error": error }))),
        }
    }
    let pushed_tombstones = payload.tombstones;
    for tombstone in &pushed_tombstones {
        match db::apply_tombstone(connection, tombstone.clone(), false) {
            Ok(true) => applied += 1,
            Ok(false) => {}
            Err(error) => return (500, json(&serde_json::json!({ "error": error }))),
        }
    }

    let (mut albums, tombstones, cursor) = match db::changes_since(connection, after) {
        Ok(value) => value,
        Err(error) => return (500, json(&serde_json::json!({ "error": error }))),
    };
    if let Err(error) = db::set_peer_seq(connection, token, after) {
        return (500, json(&serde_json::json!({ "error": error })));
    }

    // A push can lose to a newer record here. Send that record back, or the
    // other device would keep a version this library never accepted.
    let mut echo = |album: Album| {
        if !albums.iter().any(|entry| entry.id == album.id) {
            albums.push(album);
        }
    };
    for album in &pushed {
        let stored = match db::get_album(connection, &album.id) {
            Ok(value) => value,
            Err(error) => return (500, json(&serde_json::json!({ "error": error }))),
        };
        let Some(stored) = stored else { continue };
        let differs = match (db::payload_of(&stored), db::payload_of(album)) {
            (Ok(left), Ok(right)) => left != right,
            _ => false,
        };
        if differs {
            echo(stored);
        }
    }
    for tombstone in &pushed_tombstones {
        // A pushed deletion that lost leaves the live album behind.
        match db::get_album(connection, &tombstone.id) {
            Ok(Some(stored)) => echo(stored),
            Ok(None) => {}
            Err(error) => return (500, json(&serde_json::json!({ "error": error }))),
        }
    }

    if applied > 0 {
        if let Ok(stamp) = db::now(connection) {
            let _ = db::set_meta(connection, "last_sync_at", &stamp);
        }
        notify();
    }

    (
        200,
        json(&SyncResponse {
            albums,
            tombstones,
            applied,
            cursor,
        }),
    )
}

fn serve(
    app: AppHandle,
    server: Server,
    stop: Arc<AtomicBool>,
    code: Arc<Mutex<PairCode>>,
) {
    let path = match db::database_path(&app) {
        Ok(path) => path,
        Err(_) => return,
    };
    let connection = match db::open_path(&path) {
        Ok(connection) => connection,
        Err(_) => return,
    };

    let notify = {
        let app = app.clone();
        move || {
            let _ = app.emit("library-changed", ());
        }
    };
    serve_loop(server, connection, code, stop, notify);
}

fn serve_loop(
    server: Server,
    connection: rusqlite::Connection,
    code: Arc<Mutex<PairCode>>,
    stop: Arc<AtomicBool>,
    notify: impl Fn(),
) {
    let port = server
        .server_addr()
        .to_ip()
        .map(|address| address.port())
        .unwrap_or(HTTP_PORT);
    while !stop.load(Ordering::Relaxed) {
        let mut request = match server.recv_timeout(Duration::from_millis(300)) {
            Ok(Some(request)) => request,
            Ok(None) => continue,
            Err(_) => break,
        };

        if request
            .remote_addr()
            .map(|addr| !is_private(addr))
            .unwrap_or(true)
        {
            respond(request, 403, json(&serde_json::json!({ "error": "forbidden" })));
            continue;
        }

        let path = request.url().split('?').next().unwrap_or("").to_string();
        let method = request.method().clone();

        let result = match (&method, path.as_str()) {
            (Method::Get, "/v1/hello") => Some((200, json(&serde_json::json!({ "app": "wax", "name": host_name(), "port": port })))),
            (Method::Post, "/v1/pair") => match request_body(&mut request) {
                Ok(body) => Some(handle_pair(&connection, &code, &body)),
                Err(error) => Some((413, json(&serde_json::json!({ "error": error })))),
            },
            (Method::Post, "/v1/sync") => {
                let token = bearer_token(&request);
                match (token, request_body(&mut request)) {
                    (Some(token), Ok(body)) => {
                        Some(handle_sync(&connection, &token, &body, &notify))
                    }
                    (None, _) => Some((401, json(&serde_json::json!({ "error": "not-paired" })))),
                    (_, Err(error)) => Some((413, json(&serde_json::json!({ "error": error })))),
                }
            }
            _ => Some((404, json(&serde_json::json!({ "error": "not-found" })))),
        };

        if let Some((status, body)) = result {
            respond(request, status, body);
        }
    }
}

fn announce(socket: UdpSocket, stop: Arc<AtomicBool>, port: u16) {
    let _ = socket.set_read_timeout(Some(Duration::from_millis(300)));
    let mut buffer = [0u8; 256];
    while !stop.load(Ordering::Relaxed) {
        let (size, peer) = match socket.recv_from(&mut buffer) {
            Ok(value) => value,
            Err(_) => continue,
        };
        if &buffer[..size] != DISCOVERY_MESSAGE.as_bytes() {
            continue;
        }
        let reply = json(&serde_json::json!({
            "app": "wax",
            "name": host_name(),
            "port": port,
        }));
        let _ = socket.send_to(reply.as_bytes(), peer);
    }
}

fn status_with(app: &AppHandle, state: &SyncState) -> HostStatus {
    let guard = state.0.lock().expect("sync state lock");
    match guard.as_ref() {
        Some(host) => {
            let (code, expires) = current_code(&host.code);
            let (paired, last_sync_at) = db::database_path(app)
                .and_then(|path| db::open_path(&path))
                .map(|connection| {
                    (
                        db::peer_count(&connection).unwrap_or(0),
                        db::get_meta(&connection, "last_sync_at").ok().flatten(),
                    )
                })
                .unwrap_or((0, None));
            HostStatus {
                running: true,
                name: host.name.clone(),
                port: host.port,
                address: lan_address(),
                code: Some(code),
                code_expires_in: expires,
                paired,
                last_sync_at,
            }
        }
        None => HostStatus {
            running: false,
            name: host_name(),
            port: HTTP_PORT,
            address: lan_address(),
            code: None,
            code_expires_in: 0,
            paired: 0,
            last_sync_at: None,
        },
    }
}

pub fn host_status(app: &AppHandle, state: &SyncState) -> HostStatus {
    status_with(app, state)
}

pub fn host_start(app: &AppHandle, state: &SyncState) -> Result<HostStatus, String> {
    {
        let mut guard = state.0.lock().expect("sync state lock");
        if let Some(previous) = guard.take() {
            previous.stop.store(true, Ordering::Relaxed);
            std::thread::sleep(Duration::from_millis(350));
        }

        // Bind both sockets before reporting success, then hand them to the
        // worker threads so nothing else can take the ports in between.
        let server = Server::http(("0.0.0.0", HTTP_PORT))
            .map_err(|error| format!("Could not start sync on port {HTTP_PORT}: {error}"))?;
        let announce_socket = UdpSocket::bind(("0.0.0.0", DISCOVERY_PORT))
            .map_err(|error| format!("Could not announce sync: {error}"))?;

        let stop = Arc::new(AtomicBool::new(false));
        let code = Arc::new(Mutex::new(PairCode {
            code: make_code(),
            issued: Instant::now(),
            attempts: Vec::new(),
        }));

        let host = Host {
            stop: stop.clone(),
            code: code.clone(),
            port: HTTP_PORT,
            name: host_name(),
        };

        {
            let app = app.clone();
            let stop = stop.clone();
            let code = code.clone();
            std::thread::spawn(move || serve(app, server, stop, code));
        }
        {
            let stop = stop.clone();
            std::thread::spawn(move || announce(announce_socket, stop, HTTP_PORT));
        }

        *guard = Some(host);
    }

    Ok(status_with(app, state))
}

pub fn host_stop(state: &SyncState) {
    let mut guard = state.0.lock().expect("sync state lock");
    if let Some(host) = guard.take() {
        host.stop.store(true, Ordering::Relaxed);
    }
}

fn agent(timeout: Duration) -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(timeout))
        .build()
        .into()
}

fn network_error(error: ureq::Error) -> String {
    match error {
        ureq::Error::StatusCode(401) => {
            "This device is no longer paired. Pair it again.".to_string()
        }
        ureq::Error::StatusCode(code) => format!("The PC answered with status {code}."),
        other => format!("Could not reach the PC: {other}"),
    }
}

pub fn discover() -> Result<Vec<DiscoveredHost>, String> {
    discover_on(DISCOVERY_PORT)
}

const LOCAL_NETWORK_PERMISSION: &str = "android.permission.ACCESS_LOCAL_NETWORK";
const LOCAL_NETWORK_REQUEST: i32 = 47_821;
const LOCAL_NETWORK_SDK: i32 = 37;

/// Android 17 blocks LAN sockets for apps targeting SDK 37 unless the user
/// grants local network access. Check it, show the system prompt when it is
/// missing, and report whether the caller may try the network now.
#[cfg(target_os = "android")]
pub fn ensure_local_network_permission(app: &AppHandle) -> bool {
    use std::sync::mpsc;
    use tauri::Manager;

    let Some(window) = app.get_webview_window("main") else {
        return false;
    };

    let (sender, receiver) = mpsc::channel();
    let dispatched = window.with_webview(move |webview| {
        webview.jni_handle().exec(move |env, activity, _webview| {
            // Older Android versions have no such permission and need none.
            let sdk = android_sdk(env);
            if sdk < LOCAL_NETWORK_SDK {
                let _ = sender.send(true);
                return;
            }
            let granted = has_local_network_permission(env, activity);
            if !granted {
                request_local_network_permission(env, activity);
            }
            let _ = sender.send(granted);
        });
    });
    if dispatched.is_err() {
        return false;
    }

    receiver.recv_timeout(Duration::from_secs(2)).unwrap_or(false)
}

#[cfg(not(target_os = "android"))]
pub fn ensure_local_network_permission(_app: &AppHandle) -> bool {
    true
}

#[cfg(target_os = "android")]
fn android_sdk(env: &mut jni::JNIEnv) -> i32 {
    let Ok(class) = env.find_class("android/os/Build$VERSION") else {
        return 0;
    };
    env.get_static_field(class, "SDK_INT", "I")
        .ok()
        .and_then(|value| value.i().ok())
        .unwrap_or(0)
}

#[cfg(target_os = "android")]
fn has_local_network_permission(env: &mut jni::JNIEnv, activity: &jni::objects::JObject) -> bool {
    use jni::objects::JValue;

    let Ok(permission) = env.new_string(LOCAL_NETWORK_PERMISSION) else {
        return false;
    };
    env.call_method(
        activity,
        "checkSelfPermission",
        "(Ljava/lang/String;)I",
        &[JValue::Object(&permission)],
    )
    .ok()
    .and_then(|value| value.i().ok())
    .is_some_and(|code| code == 0)
}

#[cfg(target_os = "android")]
fn request_local_network_permission(env: &mut jni::JNIEnv, activity: &jni::objects::JObject) {
    use jni::objects::JValue;

    let Ok(permission) = env.new_string(LOCAL_NETWORK_PERMISSION) else {
        return;
    };
    let permission: &jni::objects::JObject = &permission;
    let Ok(permissions) = env.new_object_array(1, "java/lang/String", permission) else {
        return;
    };
    let _ = env.call_method(
        activity,
        "requestPermissions",
        "([Ljava/lang/String;I)V",
        &[
            JValue::Object(&permissions),
            JValue::Int(LOCAL_NETWORK_REQUEST),
        ],
    );
}

fn broadcast_targets(port: u16) -> Vec<SocketAddr> {
    let mut targets = vec![
        SocketAddr::from((Ipv4Addr::BROADCAST, port)),
        SocketAddr::from((Ipv4Addr::LOCALHOST, port)),
    ];
    if let Ok(interfaces) = if_addrs::get_if_addrs() {
        for interface in interfaces {
            let if_addrs::IfAddr::V4(address) = interface.addr else {
                continue;
            };
            let mask = address.netmask.octets();
            let ip = address.ip.octets();
            let directed = address.broadcast.unwrap_or_else(|| {
                Ipv4Addr::new(
                    ip[0] | !mask[0],
                    ip[1] | !mask[1],
                    ip[2] | !mask[2],
                    ip[3] | !mask[3],
                )
            });
            if directed != Ipv4Addr::BROADCAST && !targets.iter().any(|t| t.ip() == directed) {
                targets.push(SocketAddr::from((directed, port)));
            }
        }
    }
    targets
}

fn discover_on(port: u16) -> Result<Vec<DiscoveredHost>, String> {
    let socket = UdpSocket::bind(("0.0.0.0", 0))
        .map_err(|error| format!("Could not open discovery: {error}"))?;
    socket
        .set_broadcast(true)
        .map_err(|error| format!("Could not open discovery: {error}"))?;
    let _ = socket.set_read_timeout(Some(Duration::from_millis(250)));

    for target in broadcast_targets(port) {
        let _ = socket.send_to(DISCOVERY_MESSAGE.as_bytes(), target);
    }

    let deadline = Instant::now() + Duration::from_millis(1400);
    let mut found: Vec<DiscoveredHost> = Vec::new();
    let mut buffer = [0u8; 512];
    while Instant::now() < deadline {
        let (size, peer) = match socket.recv_from(&mut buffer) {
            Ok(value) => value,
            Err(_) => continue,
        };
        let value: serde_json::Value = match serde_json::from_slice(&buffer[..size]) {
            Ok(value) => value,
            Err(_) => continue,
        };
        if value.get("app").and_then(|app| app.as_str()) != Some("wax") {
            continue;
        }
        let name = value
            .get("name")
            .and_then(|name| name.as_str())
            .unwrap_or("Wax")
            .to_string();
        let address = peer.ip().to_string();
        if found.iter().any(|host| host.address == address) {
            continue;
        }
        found.push(DiscoveredHost { name, address });
    }

    Ok(found)
}

fn endpoint(address: &str, path: &str) -> String {
    let host = address
        .trim()
        .trim_start_matches("http://")
        .trim_start_matches("https://")
        .trim_end_matches('/');
    if host.contains(':') {
        format!("http://{host}{path}")
    } else {
        format!("http://{host}:{HTTP_PORT}{path}")
    }
}

pub fn pair(address: &str, code: &str, device_name: &str) -> Result<PairedHost, String> {
    let url = endpoint(address, "/v1/pair");
    let response = agent(Duration::from_secs(8))
        .post(&url)
        .send_json(serde_json::json!({ "code": code, "name": device_name }))
        .map_err(|error| match error {
            ureq::Error::StatusCode(403) => "That pairing code didn't match.".to_string(),
            ureq::Error::StatusCode(429) => {
                "Too many attempts. Wait a minute and try again.".to_string()
            }
            other => format!("Could not reach the PC: {other}"),
        })?
        .into_body()
        .read_json::<PairedHost>()
        .map_err(|error| format!("Could not read the pairing reply: {error}"))?;
    Ok(response)
}

pub fn sync_now(
    app: &AppHandle,
    address: &str,
    token: &str,
    since: i64,
) -> Result<SyncReport, String> {
    let path = db::database_path(app)?;
    let connection = db::open_path(&path)?;

    let albums = db::dirty_albums(&connection)?;
    let tombstones = db::all_tombstones(&connection)?;
    let sent: Vec<(String, String)> = albums
        .iter()
        .map(|album| (album.id.clone(), album.updated_at.clone()))
        .collect();

    let url = endpoint(address, "/v1/sync");
    let response = agent(Duration::from_secs(60))
        .post(&url)
        .header("Authorization", &format!("Bearer {token}"))
        .send_json(SyncRequest {
            since,
            albums,
            tombstones,
        })
        .map_err(network_error)?
        .into_body()
        .read_json::<SyncResponse>()
        .map_err(|error| format!("Could not read the sync reply: {error}"))?;

    let mut pulled = 0usize;
    let mut deleted = 0usize;
    for album in response.albums {
        if db::apply_album(&connection, album, false)? {
            pulled += 1;
        }
    }
    for tombstone in response.tombstones {
        if db::apply_tombstone(&connection, tombstone, false)? {
            deleted += 1;
        }
    }
    for (id, stamp) in &sent {
        db::clear_dirty(&connection, id, stamp)?;
    }

    if pulled > 0 || deleted > 0 {
        let _ = app.emit("library-changed", ());
    }

    Ok(SyncReport {
        pushed: response.applied,
        pulled,
        deleted,
        cursor: response.cursor,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    fn album(id: &str, stamp: &str, title: &str) -> Album {
        Album {
            id: id.to_string(),
            title: title.to_string(),
            artist: "Artist".to_string(),
            year: 2024,
            genres: vec!["Ambient".to_string()],
            format: "Vinyl".to_string(),
            label: String::new(),
            cover: String::new(),
            accent: "#ffffff".to_string(),
            rating: 0.0,
            notes: String::new(),
            added_at: "2026-01-01T00:00:00.000Z".to_string(),
            updated_at: stamp.to_string(),
            tracks: vec![],
        }
    }

    #[test]
    fn pairs_pushes_pulls_and_propagates_deletes() {
        let (address, path, stop, notified) = {
            // Inline version of start_server so the DB path can be shared.
            let path = std::env::temp_dir().join(format!(
                "wax-sync-{}.sqlite3",
                uuid::Uuid::new_v4().simple()
            ));
            {
                let seed = db::open_path(&path).expect("seed db");
                db::apply_album(
                    &seed,
                    album("shared", "2026-12-13T10:00:00.000Z", "On the PC"),
                    false,
                )
                .expect("seed album");
            }
            let server = Server::http(("127.0.0.1", 0)).expect("server");
            let address = server
                .server_addr()
                .to_ip()
                .expect("server address")
                .to_string();
            let stop = Arc::new(AtomicBool::new(false));
            let code = Arc::new(Mutex::new(PairCode {
                code: "123456".to_string(),
                issued: Instant::now(),
                attempts: Vec::new(),
            }));
            let notified = Arc::new(AtomicUsize::new(0));
            let flag = notified.clone();
            let stop_thread = stop.clone();
            let server_path = path.clone();
            std::thread::spawn(move || {
                let connection = db::open_path(&server_path).expect("server db");
                serve_loop(server, connection, code, stop_thread, move || {
                    flag.fetch_add(1, Ordering::Relaxed);
                });
            });
            (address, path, stop, notified)
        };

        let base = format!("http://{address}");
        let paired: PairedHost = ureq::post(&format!("{base}/v1/pair"))
            .send_json(serde_json::json!({ "code": "123456", "name": "Test phone" }))
            .expect("pair")
            .into_body()
            .read_json()
            .expect("pair reply");
        assert!(!paired.token.is_empty());

        let first: SyncResponse = ureq::post(&format!("{base}/v1/sync"))
            .header("Authorization", &format!("Bearer {}", paired.token))
            .send_json(SyncRequest {
                since: 0,
                albums: vec![
                    album("shared", "2026-12-13T12:00:00.000Z", "On the phone"),
                    album("phone-only", "2026-12-13T12:00:00.000Z", "Phone only"),
                ],
                tombstones: vec![],
            })
            .expect("sync")
            .into_body()
            .read_json()
            .expect("sync reply");

        assert_eq!(first.applied, 2);
        assert!(first.albums.iter().any(|entry| entry.id == "shared"
            && entry.title == "On the phone"));
        assert!(first.albums.iter().any(|entry| entry.id == "phone-only"));
        assert_eq!(notified.load(Ordering::Relaxed), 1);

        let stored = db::open_path(&path).expect("verify db");
        let albums = db::get_albums(&stored).expect("albums");
        assert_eq!(albums.len(), 2);
        assert_eq!(
            albums.iter().find(|entry| entry.id == "shared").unwrap().title,
            "On the phone"
        );

        let second: SyncResponse = ureq::post(&format!("{base}/v1/sync"))
            .header("Authorization", &format!("Bearer {}", paired.token))
            .send_json(SyncRequest {
                since: first.cursor,
                albums: vec![],
                tombstones: vec![Tombstone {
                    id: "shared".to_string(),
                    deleted_at: "2026-12-13T13:00:00.000Z".to_string(),
                }],
            })
            .expect("second sync")
            .into_body()
            .read_json()
            .expect("second reply");

        assert_eq!(second.applied, 1);
        assert!(second.tombstones.iter().any(|entry| entry.id == "shared"));
        let albums = db::get_albums(&stored).expect("albums after delete");
        assert!(albums.iter().all(|entry| entry.id != "shared"));

        let unauthorized = ureq::post(&format!("{base}/v1/sync"))
            .header("Authorization", "Bearer nope")
            .send_json(SyncRequest {
                since: 0,
                albums: vec![],
                tombstones: vec![],
            });
        assert!(matches!(unauthorized, Err(ureq::Error::StatusCode(401))));

        stop.store(true, Ordering::Relaxed);
        std::thread::sleep(Duration::from_millis(400));
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn discovery_answers_a_probe() {
        let socket = UdpSocket::bind(("127.0.0.1", 0)).expect("announce socket");
        let port = socket.local_addr().expect("announce address").port();
        let stop = Arc::new(AtomicBool::new(false));
        let stop_thread = stop.clone();
        let handle = std::thread::spawn(move || announce(socket, stop_thread, HTTP_PORT));

        let found = discover_on(port).expect("discovery");
        assert_eq!(found.len(), 1, "one host answered");
        assert_eq!(found[0].address, "127.0.0.1");

        stop.store(true, Ordering::Relaxed);
        handle.join().expect("announce thread");
    }

    fn call_sync(
        base: &str,
        token: &str,
        since: i64,
        albums: Vec<Album>,
        tombstones: Vec<Tombstone>,
    ) -> SyncResponse {
        ureq::post(&format!("{base}/v1/sync"))
            .header("Authorization", &format!("Bearer {token}"))
            .send_json(SyncRequest {
                since,
                albums,
                tombstones,
            })
            .expect("sync")
            .into_body()
            .read_json()
            .expect("sync reply")
    }

    #[test]
    fn rejected_push_is_echoed_and_replay_is_idempotent() {
        let path = std::env::temp_dir().join(format!(
            "wax-sync-{}.sqlite3",
            uuid::Uuid::new_v4().simple()
        ));
        {
            let seed = db::open_path(&path).expect("seed db");
            db::apply_album(
                &seed,
                album("a", "2026-12-13T12:00:00.000Z", "Host wins"),
                false,
            )
            .expect("seed album");
        }
        let server = Server::http(("127.0.0.1", 0)).expect("server");
        let base = format!(
            "http://{}",
            server.server_addr().to_ip().expect("address")
        );
        let stop = Arc::new(AtomicBool::new(false));
        let code = Arc::new(Mutex::new(PairCode {
            code: "654321".to_string(),
            issued: Instant::now(),
            attempts: Vec::new(),
        }));
        let server_path = path.clone();
        let stop_thread = stop.clone();
        std::thread::spawn(move || {
            let connection = db::open_path(&server_path).expect("server db");
            serve_loop(server, connection, code, stop_thread, || {});
        });

        let paired: PairedHost = ureq::post(&format!("{base}/v1/pair"))
            .send_json(serde_json::json!({ "code": "654321", "name": "Phone" }))
            .expect("pair")
            .into_body()
            .read_json()
            .expect("pair reply");

        let initial = call_sync(&base, &paired.token, 0, vec![], vec![]);
        assert_eq!(initial.albums.len(), 1);

        // The pushed copy is older than the host's, so it loses. The host must
        // still hand its record back even though that row predates the cursor.
        let rejected = call_sync(
            &base,
            &paired.token,
            initial.cursor,
            vec![album("a", "2026-12-13T11:00:00.000Z", "Phone edit")],
            vec![],
        );
        assert_eq!(rejected.applied, 0);
        assert!(rejected
            .albums
            .iter()
            .any(|entry| entry.id == "a" && entry.title == "Host wins"));

        // A deletion that loses is answered with the live record as well.
        let deletion = call_sync(
            &base,
            &paired.token,
            rejected.cursor,
            vec![],
            vec![Tombstone {
                id: "a".to_string(),
                deleted_at: "2026-12-13T11:30:00.000Z".to_string(),
            }],
        );
        assert_eq!(deletion.applied, 0);
        assert!(deletion
            .albums
            .iter()
            .any(|entry| entry.id == "a" && entry.title == "Host wins"));

        // Replaying from the confirmed position yields nothing new.
        let quiet = call_sync(&base, &paired.token, deletion.cursor, vec![], vec![]);
        assert!(quiet.albums.is_empty());
        assert!(quiet.tombstones.is_empty());

        stop.store(true, Ordering::Relaxed);
        std::thread::sleep(Duration::from_millis(400));
        let _ = std::fs::remove_file(&path);
    }
}
