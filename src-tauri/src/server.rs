use crate::jdk::{detect_installed_jdks, quiet_cmd};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerPlugin {
    pub name: String,
    pub display_name: String,
    pub enabled: bool,
    pub size_kb: u64,
    pub full_path: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ServerProps {
    pub port: String,
    pub max_players: String,
    pub online_mode: String,
    pub gamemode: String,
    pub motd: String,
    pub view_distance: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInfo {
    pub server_dir: String,
    pub server_name: String,
    pub core_jar: Option<String>,
    pub plugins_count: usize,
    pub plugins: Vec<ServerPlugin>,
    pub eula_accepted: bool,
    pub running: bool,
    pub properties: ServerProps,
    pub recent_errors: Vec<String>,
}

pub struct ServerState {
    pub child: Mutex<Option<Child>>,
}

impl Default for ServerState {
    fn default() -> Self {
        Self { child: Mutex::new(None) }
    }
}

fn parse_properties(raw: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for line in raw.lines() {
        let t = line.trim();
        if t.is_empty() || t.starts_with('#') { continue; }
        if let Some((k, v)) = t.split_once('=') {
            map.insert(k.trim().to_string(), v.trim().to_string());
        }
    }
    map
}

pub fn inspect_server_folder(dir: &Path, running: bool) -> Result<ServerInfo, String> {
    if !dir.exists() {
        return Err("Папка сервера не найдена".into());
    }
    let mut jars = Vec::new();
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            let p = e.path();
            if p.is_file() {
                if let Some(n) = p.file_name().and_then(|s| s.to_str()) {
                    if n.to_lowercase().ends_with(".jar") {
                        jars.push(n.to_string());
                    }
                }
            }
        }
    }
    jars.sort_by_key(|n| {
        let l = n.to_lowercase();
        if l.contains("paper") || l.contains("purpur") || l.contains("spigot") || l.contains("velocity") || l.contains("server") { 0 } else { 1 }
    });
    let core_jar = jars.into_iter().next();

    let mut plugins = Vec::new();
    let plugins_dir = dir.join("plugins");
    if let Ok(rd) = fs::read_dir(&plugins_dir) {
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_file() { continue; }
            let name = match p.file_name().and_then(|s| s.to_str()) { Some(s) => s.to_string(), None => continue };
            let low = name.to_lowercase();
            if low.ends_with(".jar") || low.ends_with(".jar.disabled") {
                let enabled = low.ends_with(".jar");
                let display_name = name.trim_end_matches(".disabled").to_string();
                let size_kb = fs::metadata(&p).map(|m| m.len() / 1024).unwrap_or(0);
                plugins.push(ServerPlugin {
                    name,
                    display_name,
                    enabled,
                    size_kb,
                    full_path: p.to_string_lossy().to_string(),
                });
            }
        }
    }
    plugins.sort_by(|a, b| a.display_name.cmp(&b.display_name));

    let props_raw = fs::read_to_string(dir.join("server.properties")).unwrap_or_default();
    let props = parse_properties(&props_raw);
    let eula_raw = fs::read_to_string(dir.join("eula.txt")).unwrap_or_default();
    let eula_accepted = eula_raw.to_lowercase().contains("eula=true");

    let mut recent_errors = Vec::new();
    if let Ok(log_txt) = fs::read_to_string(dir.join("logs").join("latest.log")) {
        for line in log_txt.lines() {
            if line.contains("ERROR") || line.contains("Exception") || line.contains("Caused by:") {
                recent_errors.push(line.to_string());
            }
        }
        if recent_errors.len() > 15 {
            recent_errors = recent_errors.split_off(recent_errors.len() - 15);
        }
    }

    Ok(ServerInfo {
        server_dir: dir.to_string_lossy().to_string(),
        server_name: dir.file_name().unwrap_or_default().to_string_lossy().to_string(),
        core_jar,
        plugins_count: plugins.len(),
        plugins,
        eula_accepted,
        running,
        properties: ServerProps {
            port: props.get("server-port").cloned().unwrap_or_else(|| "25565".into()),
            max_players: props.get("max-players").cloned().unwrap_or_else(|| "20".into()),
            online_mode: props.get("online-mode").cloned().unwrap_or_else(|| "true".into()),
            gamemode: props.get("gamemode").cloned().unwrap_or_else(|| "survival".into()),
            motd: props.get("motd").cloned().unwrap_or_else(|| "Aetherdev.pro Server".into()),
            view_distance: props.get("view-distance").cloned().unwrap_or_else(|| "10".into()),
        },
        recent_errors,
    })
}

pub fn toggle_plugin_file(dir: &Path, file_name: &str, running: bool) -> Result<ServerInfo, String> {
    let pdir = dir.join("plugins");
    let src = pdir.join(file_name);
    if !src.exists() {
        return Err("Файл плагина не найден".into());
    }
    let next = if file_name.ends_with(".disabled") {
        file_name.trim_end_matches(".disabled").to_string()
    } else {
        format!("{}.disabled", file_name)
    };
    fs::rename(&src, pdir.join(next)).map_err(|e| e.to_string())?;
    inspect_server_folder(dir, running)
}

pub fn save_server_settings(
    dir: &Path,
    eula: Option<bool>,
    props: Option<ServerProps>,
    running: bool,
) -> Result<ServerInfo, String> {
    if let Some(accepted) = eula {
        fs::write(
            dir.join("eula.txt"),
            format!("# Managed by AetherIDE (Aetherdev.pro)\neula={}\n", if accepted { "true" } else { "false" }),
        )
        .map_err(|e| e.to_string())?;
    }
    if let Some(p) = props {
        let ppath = dir.join("server.properties");
        let mut lines: Vec<String> = fs::read_to_string(&ppath)
            .map(|s| s.lines().map(String::from).collect())
            .unwrap_or_else(|_| vec!["# Minecraft server properties".into()]);
        let updates = [
            ("server-port", p.port),
            ("max-players", p.max_players),
            ("online-mode", p.online_mode),
            ("gamemode", p.gamemode),
            ("motd", p.motd),
            ("view-distance", p.view_distance),
        ];
        for (k, v) in updates {
            if v.trim().is_empty() { continue; }
            let prefix = format!("{}=", k);
            if let Some(slot) = lines.iter_mut().find(|l| l.trim().starts_with(&prefix)) {
                *slot = format!("{}={}", k, v);
            } else {
                lines.push(format!("{}={}", k, v));
            }
        }
        fs::write(ppath, lines.join("\n")).map_err(|e| e.to_string())?;
    }
    inspect_server_folder(dir, running)
}

pub fn generate_aikar_script(dir: &Path, core_jar: &str, ram_gb: u32) -> Result<String, String> {
    let fname = if cfg!(target_os = "windows") { "start-aether-server.bat" } else { "start-aether-server.sh" };
    let path = dir.join(fname);
    let flags = format!("-Xms{0}G -Xmx{0}G -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20", ram_gb);
    let body = if cfg!(target_os = "windows") {
        format!("@echo off\r\ntitle Aetherdev Server ({core_jar})\r\njava {flags} -jar \"{core_jar}\" nogui\r\npause\r\n")
    } else {
        format!("#!/usr/bin/env bash\njava {flags} -jar \"{core_jar}\" nogui\n")
    };
    fs::write(&path, body).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

pub fn deploy_jar_to_server(jar_file: &Path, dir: &Path, running: bool) -> Result<serde_json::Value, String> {
    if !jar_file.exists() {
        return Err("JAR файл не найден".into());
    }
    let pdir = dir.join("plugins");
    fs::create_dir_all(&pdir).map_err(|e| e.to_string())?;
    let dest = pdir.join(jar_file.file_name().unwrap_or_default());
    fs::copy(jar_file, &dest).map_err(|e| e.to_string())?;
    let srv = inspect_server_folder(dir, running)?;
    Ok(serde_json::json!({ "dest": dest.to_string_lossy(), "server": srv }))
}

pub fn start_local_server<FL, FE>(
    state: Arc<ServerState>,
    dir: &Path,
    core_jar: &str,
    ram_gb: u32,
    java_major: u32,
    on_log: FL,
    on_exit: FE,
) -> Result<(), String>
where
    FL: Fn(String) + Send + Sync + 'static,
    FE: Fn(i32) + Send + Sync + 'static,
{
    let mut guard = state.child.lock().unwrap();
    if guard.is_some() {
        return Err("Сервер уже запущен".into());
    }
    let jdks = detect_installed_jdks();
    let jdk = jdks.iter().find(|j| j.major == java_major)
        .or_else(|| jdks.iter().find(|j| j.is_default))
        .or_else(|| jdks.first())
        .ok_or("На ПК не найдена установленная Java")?;

    let mem = ram_gb.clamp(1, 16);
    on_log(format!("[AetherServer] Запуск {} на {} (-Xmx{}G)...", core_jar, jdk.label, mem));

    let mut child = quiet_cmd(&jdk.java_path)
        .args(["-Xms1G", &format!("-Xmx{}G", mem), "-jar", core_jar, "nogui"])
        .current_dir(dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    *guard = Some(child);
    drop(guard);

    let log_cb = Arc::new(on_log);
    if let Some(out) = stdout {
        let cb = log_cb.clone();
        thread::spawn(move || {
            for line in BufReader::new(out).lines().flatten() {
                if !line.trim().is_empty() { cb(line); }
            }
        });
    }
    if let Some(err) = stderr {
        let cb = log_cb.clone();
        thread::spawn(move || {
            for line in BufReader::new(err).lines().flatten() {
                if !line.trim().is_empty() { cb(format!("[STDERR] {}", line)); }
            }
        });
    }

    let st = state.clone();
    thread::spawn(move || {
        loop {
            thread::sleep(std::time::Duration::from_millis(400));
            let mut g = st.child.lock().unwrap();
            if let Some(ref mut c) = *g {
                if let Ok(Some(status)) = c.try_wait() {
                    let code = status.code().unwrap_or(0);
                    *g = None;
                    on_exit(code);
                    break;
                }
            } else {
                break;
            }
        }
    });

    Ok(())
}

pub fn send_server_command(state: &ServerState, cmd: &str) -> Result<(), String> {
    let mut g = state.child.lock().unwrap();
    if let Some(ref mut c) = *g {
        if let Some(ref mut stdin) = c.stdin {
            writeln!(stdin, "{}", cmd.trim()).map_err(|e| e.to_string())?;
            let _ = stdin.flush();
            return Ok(());
        }
    }
    Err("Сервер не запущен".into())
}

pub fn stop_local_server(state: &ServerState) {
    let mut g = state.child.lock().unwrap();
    if let Some(ref mut c) = *g {
        if let Some(ref mut stdin) = c.stdin {
            let _ = writeln!(stdin, "stop");
            let _ = stdin.flush();
        } else {
            let _ = c.kill();
        }
    }
}
