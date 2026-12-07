#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod builder;
mod github;
mod jar_tools;
mod jdk;
mod music;
mod project;
mod server;
mod updater;

use serde::Deserialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

struct AppServer(Arc<server::ServerState>);

fn app_data_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| dirs::data_dir().unwrap_or_else(std::env::temp_dir).join("AetherIDE"))
}

fn default_projects_dir() -> String {
    if cfg!(target_os = "windows") {
        r"C:\Program Files\AetherIDE\Projects".into()
    } else {
        dirs::home_dir()
            .unwrap_or_else(std::env::temp_dir)
            .join("AetherIDE")
            .join("Projects")
            .to_string_lossy()
            .to_string()
    }
}

fn fallback_projects_dir() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("AetherIDE")
        .join("Projects")
}

// -------------------- SYSTEM & JDK --------------------
#[tauri::command]
async fn cmd_system_jdks(app: AppHandle) -> Result<serde_json::Value, String> {
    let data_dir = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || {
        let jdks = jdk::detect_installed_jdks();
        let sdk = builder::get_sdk_status(&data_dir);
        let has_cfr = jar_tools::has_cfr(&data_dir);
        serde_json::json!({
            "platform": std::env::consts::OS,
            "arch": std::env::consts::ARCH,
            "defaultProjectsDir": default_projects_dir(),
            "fallbackProjectsDir": fallback_projects_dir().to_string_lossy(),
            "hasCfr": has_cfr,
            "sdkStatus": sdk,
            "jdks": jdks
        })
    })
    .await
    .map_err(|e| e.to_string())
}

// -------------------- FILESYSTEM & PROJECTS --------------------
#[tauri::command]
async fn cmd_fs_pick_folder(app: AppHandle) -> Result<Option<String>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    Ok(picked.and_then(|p| p.into_path().ok()).map(|pb| pb.to_string_lossy().to_string()))
}

#[tauri::command]
async fn cmd_fs_open_folder(app: AppHandle) -> Result<Option<project::ProjectData>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    match picked {
        Some(p) => {
            let pb = p.into_path().map_err(|e| e.to_string())?;
            tauri::async_runtime::spawn_blocking(move || project::scan_project_tree(&pb))
                .await
                .map_err(|e| e.to_string())?
                .map(Some)
        }
        None => Ok(None),
    }
}

#[tauri::command]
async fn cmd_fs_rescan_folder(root_dir: String) -> Result<project::ProjectData, String> {
    tauri::async_runtime::spawn_blocking(move || project::scan_project_tree(&PathBuf::from(root_dir)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn cmd_fs_save_file(root_dir: String, rel_path: String, content: String) -> Result<serde_json::Value, String> {
    let full = project::write_file_on_disk(&PathBuf::from(root_dir), &rel_path, &content)?;
    Ok(serde_json::json!({ "saved": true, "fullPath": full }))
}

#[tauri::command]
async fn cmd_fs_create_plugin(options: project::CreatePluginOpts) -> Result<project::ProjectData, String> {
    tauri::async_runtime::spawn_blocking(move || project::create_plugin_project(options, &fallback_projects_dir()))
        .await
        .map_err(|e| e.to_string())?
}

// -------------------- RENAMER --------------------
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RenamePreviewArgs {
    files: HashMap<String, String>,
    old_name: String,
    new_name: String,
    #[serde(default = "default_true")]
    match_case: bool,
    #[serde(default)]
    whole_word: bool,
}
fn default_true() -> bool { true }

#[tauri::command]
fn cmd_rename_preview(payload: RenamePreviewArgs) -> project::RenamePreview {
    project::preview_rename_in_memory(&payload.files, &payload.old_name, &payload.new_name, payload.match_case, payload.whole_word)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RenameDiskArgs {
    root_dir: String,
    old_name: String,
    new_name: String,
    #[serde(default = "default_true")]
    rename_files: bool,
    #[serde(default = "default_true")]
    match_case: bool,
    #[serde(default)]
    whole_word: bool,
}

#[tauri::command]
async fn cmd_rename_apply_disk(payload: RenameDiskArgs) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        project::apply_rename_on_disk(
            &PathBuf::from(payload.root_dir),
            &payload.old_name,
            &payload.new_name,
            payload.rename_files,
            payload.match_case,
            payload.whole_word,
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

// -------------------- REAL PLUGIN BUILDER --------------------
#[tauri::command]
fn cmd_build_sdk_status(app: AppHandle) -> serde_json::Value {
    let sdk = builder::get_sdk_status(&app_data_dir(&app));
    serde_json::json!({ "sdk": sdk, "tools": {} })
}

#[tauri::command]
async fn cmd_build_ensure_sdk(app: AppHandle) -> Result<builder::SdkStatus, String> {
    let data_dir = app_data_dir(&app);
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        builder::ensure_minecraft_sdk(&data_dir, |line| {
            let _ = handle.emit("build:log", line);
        });
        builder::get_sdk_status(&data_dir)
    })
    .await
    .map_err(|e| e.to_string())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BuildRunArgs {
    files: HashMap<String, String>,
    java_major: Option<u32>,
    project_dir: Option<String>,
}

#[tauri::command]
async fn cmd_build_run(app: AppHandle, payload: BuildRunArgs) -> Result<builder::BuildResult, String> {
    let data_dir = app_data_dir(&app);
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let pdir = payload.project_dir.as_deref().map(PathBuf::from);
        builder::run_real_plugin_build(
            &payload.files,
            payload.java_major.unwrap_or(21),
            pdir.as_deref(),
            &data_dir,
            |line| { let _ = handle.emit("build:log", line); },
        )
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn cmd_build_show_in_folder(file_path: String) {
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer").arg(format!("/select,{}", file_path)).spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").args(["-R", &file_path]).spawn();
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(p) = PathBuf::from(&file_path).parent() {
            let _ = std::process::Command::new("xdg-open").arg(p).spawn();
        }
    }
}

// -------------------- JAR DECOMPILER & ANTIVIRUS --------------------
#[tauri::command]
async fn cmd_jar_pick_and_inspect(app: AppHandle) -> Result<Option<jar_tools::JarInspection>, String> {
    let picked = app.dialog().file().add_filter("Plugin JAR", &["jar"]).blocking_pick_file();
    let Some(p) = picked else { return Ok(None); };
    let data_dir = app_data_dir(&app);
    let pb = p.into_path().map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || jar_tools::inspect_and_scan_jar(&pb, &data_dir))
        .await
        .map_err(|e| e.to_string())?
        .map(Some)
}

#[tauri::command]
async fn cmd_jar_scan_file(app: AppHandle, jar_path: Option<String>) -> Result<Option<serde_json::Value>, String> {
    let target = match jar_path {
        Some(p) if !p.is_empty() => PathBuf::from(p),
        _ => match app.dialog().file().add_filter("Plugin JAR", &["jar"]).blocking_pick_file() {
            Some(p) => p.into_path().map_err(|e| e.to_string())?,
            None => return Ok(None),
        },
    };
    let data_dir = app_data_dir(&app);
    let insp = tauri::async_runtime::spawn_blocking(move || jar_tools::inspect_and_scan_jar(&target, &data_dir))
        .await
        .map_err(|e| e.to_string())??;
    Ok(Some(serde_json::json!({ "jarPath": insp.jar_path, "report": insp.scan })))
}

#[tauri::command]
fn cmd_jar_scan_project(files_map: HashMap<String, String>) -> jar_tools::VirusReport {
    jar_tools::scan_source_project(&files_map)
}

#[tauri::command]
async fn cmd_jar_read_entry(jar_path: String, entry_name: String) -> Result<serde_json::Value, String> {
    let content = tauri::async_runtime::spawn_blocking(move || jar_tools::read_entry_from_jar(&PathBuf::from(jar_path), &entry_name))
        .await
        .map_err(|e| e.to_string())??;
    Ok(serde_json::json!({ "content": content }))
}

#[tauri::command]
async fn cmd_jar_decompile_class(app: AppHandle, jar_path: String, class_name: String) -> Result<serde_json::Value, String> {
    let data_dir = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || jar_tools::decompile_class_from_jar(&PathBuf::from(jar_path), &class_name, &data_dir))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn cmd_jar_download_cfr(app: AppHandle) -> Result<serde_json::Value, String> {
    let data_dir = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || {
        let p = jar_tools::ensure_cfr(&data_dir).ok_or("Не удалось скачать CFR 0.152")?;
        Ok(serde_json::json!({ "installed": true, "path": p.to_string_lossy() }))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn cmd_jar_export_project(app: AppHandle, jar_path: String) -> Result<Option<project::ProjectData>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    let Some(p) = picked else { return Ok(None); };
    let data_dir = app_data_dir(&app);
    let out_dir = p.into_path().map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || jar_tools::export_jar_to_project(&PathBuf::from(jar_path), &out_dir, &data_dir))
        .await
        .map_err(|e| e.to_string())?
        .map(Some)
}

// -------------------- SERVER MANAGER --------------------
#[tauri::command]
async fn cmd_server_pick(app: AppHandle, srv: State<'_, AppServer>) -> Result<Option<server::ServerInfo>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    let Some(p) = picked else { return Ok(None); };
    let pb = p.into_path().map_err(|e| e.to_string())?;
    let running = srv.0.child.lock().unwrap().is_some();
    Ok(Some(server::inspect_server_folder(&pb, running)?))
}

#[tauri::command]
fn cmd_server_toggle(server_dir: String, file_name: String, srv: State<'_, AppServer>) -> Result<server::ServerInfo, String> {
    let running = srv.0.child.lock().unwrap().is_some();
    server::toggle_plugin_file(&PathBuf::from(server_dir), &file_name, running)
}

#[tauri::command]
fn cmd_server_save(server_dir: String, eula_accepted: Option<bool>, properties: Option<server::ServerProps>, srv: State<'_, AppServer>) -> Result<server::ServerInfo, String> {
    let running = srv.0.child.lock().unwrap().is_some();
    server::save_server_settings(&PathBuf::from(server_dir), eula_accepted, properties, running)
}

#[tauri::command]
fn cmd_server_gen_script(server_dir: String, core_jar: String, ram_gb: Option<u32>) -> Result<serde_json::Value, String> {
    let path = server::generate_aikar_script(&PathBuf::from(server_dir), &core_jar, ram_gb.unwrap_or(4))?;
    Ok(serde_json::json!({ "scriptPath": path }))
}

#[tauri::command]
async fn cmd_server_deploy(app: AppHandle, server_dir: String, jar_path: Option<String>, srv: State<'_, AppServer>) -> Result<Option<serde_json::Value>, String> {
    let target = match jar_path {
        Some(p) if !p.is_empty() => PathBuf::from(p),
        _ => match app.dialog().file().add_filter("Plugin JAR", &["jar"]).blocking_pick_file() {
            Some(p) => p.into_path().map_err(|e| e.to_string())?,
            None => return Ok(None),
        },
    };
    let running = srv.0.child.lock().unwrap().is_some();
    Ok(Some(server::deploy_jar_to_server(&target, &PathBuf::from(server_dir), running)?))
}

#[tauri::command]
fn cmd_server_start(app: AppHandle, server_dir: String, core_jar: String, ram_gb: Option<u32>, java_major: Option<u32>, srv: State<'_, AppServer>) -> Result<serde_json::Value, String> {
    let h1 = app.clone();
    let h2 = app.clone();
    server::start_local_server(
        srv.0.clone(),
        &PathBuf::from(server_dir),
        &core_jar,
        ram_gb.unwrap_or(2),
        java_major.unwrap_or(21),
        move |line| { let _ = h1.emit("server:log", line); },
        move |code| { let _ = h2.emit("server:exit", code); },
    )?;
    Ok(serde_json::json!({ "started": true }))
}

#[tauri::command]
fn cmd_server_cmd(cmd: String, srv: State<'_, AppServer>) -> Result<serde_json::Value, String> {
    server::send_server_command(&srv.0, &cmd)?;
    Ok(serde_json::json!({ "sent": true }))
}

#[tauri::command]
fn cmd_server_stop(srv: State<'_, AppServer>) -> serde_json::Value {
    server::stop_local_server(&srv.0);
    serde_json::json!({ "stopping": true })
}

// -------------------- MUSIC --------------------
#[tauri::command]
async fn cmd_music_search(query: String) -> Result<Vec<music::TrackResult>, String> {
    tauri::async_runtime::spawn_blocking(move || music::search_online_tracks(&query, 25))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn cmd_music_resolve(query: String) -> Result<Option<music::TrackResult>, String> {
    tauri::async_runtime::spawn_blocking(move || music::resolve_track_stream(&query))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn cmd_music_radio(tag: String) -> Result<Vec<music::TrackResult>, String> {
    tauri::async_runtime::spawn_blocking(move || music::fetch_live_radio(&tag))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn cmd_music_pick_tracks(app: AppHandle) -> Result<Vec<serde_json::Value>, String> {
    let picked = app.dialog().file().add_filter("Audio", &["mp3", "wav", "ogg", "flac", "m4a"]).blocking_pick_files();
    let Some(files) = picked else { return Ok(vec![]); };
    Ok(files
        .into_iter()
        .map(|f| {
            let pb = f.into_path().unwrap_or_default();
            let p = pb.to_string_lossy().to_string();
            let title = pb.file_stem().unwrap_or_default().to_string_lossy().to_string();
            serde_json::json!({
                "title": title,
                "artist": "Локальный трек",
                "path": p,
                "url": format!("file:///{}", p.replace('\\', "/")),
                "isLocal": true
            })
        })
        .collect())
}

// -------------------- GITHUB --------------------
#[tauri::command]
async fn cmd_gh_status(app: AppHandle) -> Result<serde_json::Value, String> {
    let d = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || github::get_status(&d)).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn cmd_gh_connect(app: AppHandle, token: String) -> Result<serde_json::Value, String> {
    let d = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || github::connect_token(&d, &token)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
fn cmd_gh_disconnect(app: AppHandle) -> serde_json::Value {
    github::disconnect(&app_data_dir(&app))
}

#[tauri::command]
async fn cmd_gh_publish(app: AppHandle, project_dir: String, repo_name: String, description: String, is_private: bool) -> Result<serde_json::Value, String> {
    let d = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || github::publish_repo(&d, &PathBuf::from(project_dir), &repo_name, &description, is_private))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn cmd_gh_push(project_dir: String, message: String) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || github::commit_and_push(&PathBuf::from(project_dir), &message))
        .await
        .map_err(|e| e.to_string())?
}

// -------------------- AUTO-UPDATER & SHELL --------------------
#[tauri::command]
async fn cmd_update_check() -> Result<updater::UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(updater::check_updates).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn cmd_update_install(app: AppHandle, asset_url: String, asset_name: Option<String>) -> Result<serde_json::Value, String> {
    let handle = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        updater::download_and_install(&asset_url, asset_name.as_deref(), |p| {
            let _ = handle.emit("update:progress", p);
        })
    })
    .await
    .map_err(|e| e.to_string())??;

    if res.get("launched").and_then(|v| v.as_bool()).unwrap_or(false) {
        let h = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(450));
            h.exit(0);
        });
    }
    Ok(res)
}

#[tauri::command]
fn cmd_open_external(url: String) {
    if url.starts_with("http://") || url.starts_with("https://") {
        #[cfg(target_os = "windows")]
        { let _ = jdk::quiet_cmd("cmd").args(["/C", "start", "", &url]).spawn(); }
        #[cfg(target_os = "macos")]
        { let _ = std::process::Command::new("open").arg(&url).spawn(); }
        #[cfg(target_os = "linux")]
        { let _ = std::process::Command::new("xdg-open").arg(&url).spawn(); }
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .manage(AppServer(Arc::new(server::ServerState::default())))
        .invoke_handler(tauri::generate_handler![
            cmd_system_jdks,
            cmd_fs_pick_folder,
            cmd_fs_open_folder,
            cmd_fs_rescan_folder,
            cmd_fs_save_file,
            cmd_fs_create_plugin,
            cmd_rename_preview,
            cmd_rename_apply_disk,
            cmd_build_sdk_status,
            cmd_build_ensure_sdk,
            cmd_build_run,
            cmd_build_show_in_folder,
            cmd_jar_pick_and_inspect,
            cmd_jar_scan_file,
            cmd_jar_scan_project,
            cmd_jar_read_entry,
            cmd_jar_decompile_class,
            cmd_jar_download_cfr,
            cmd_jar_export_project,
            cmd_server_pick,
            cmd_server_toggle,
            cmd_server_save,
            cmd_server_gen_script,
            cmd_server_deploy,
            cmd_server_start,
            cmd_server_cmd,
            cmd_server_stop,
            cmd_music_search,
            cmd_music_resolve,
            cmd_music_radio,
            cmd_music_pick_tracks,
            cmd_gh_status,
            cmd_gh_connect,
            cmd_gh_disconnect,
            cmd_gh_publish,
            cmd_gh_push,
            cmd_update_check,
            cmd_update_install,
            cmd_open_external
        ])
        .run(tauri::generate_context!())
        .expect("error while running AetherIDE");
}
