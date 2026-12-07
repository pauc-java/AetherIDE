use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
#[cfg(target_os = "windows")]
use std::process::Command;
use std::time::{Duration, Instant};

pub const CURRENT_VERSION: &str = "1.5.0";
const REPO: &str = "pauc-java/AetherIDE";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub tag: String,
    pub release_date: String,
    pub notes: Vec<String>,
    pub download_url: String,
    pub asset_url: Option<String>,
    pub asset_name: Option<String>,
    pub repo_url: String,
    pub source: String,
    pub update_available: bool,
}

fn compare_versions(a: &str, b: &str) -> std::cmp::Ordering {
    let parse = |s: &str| -> Vec<u32> {
        s.trim_start_matches(['v', 'V'])
            .split('-')
            .next()
            .unwrap_or("0")
            .split('.')
            .map(|p| p.parse().unwrap_or(0))
            .collect()
    };
    let pa = parse(a);
    let pb = parse(b);
    for i in 0..pa.len().max(pb.len()) {
        let na = *pa.get(i).unwrap_or(&0);
        let nb = *pb.get(i).unwrap_or(&0);
        if na != nb { return na.cmp(&nb); }
    }
    std::cmp::Ordering::Equal
}

pub fn check_updates() -> UpdateInfo {
    let mut latest = CURRENT_VERSION.to_string();
    let mut tag = format!("v{}", CURRENT_VERSION);
    let mut release_date = String::new();
    let mut notes = Vec::new();
    let mut download_url = format!("https://github.com/{}/releases", REPO);
    let mut asset_url = None;
    let mut asset_name = None;
    let mut source = "local".to_string();

    if let Ok(c) = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(5))
        .user_agent("AetherIDE-Rust-Updater/1.5.0")
        .build()
    {
        if let Ok(resp) = c
            .get(format!("https://api.github.com/repos/{}/releases/latest", REPO))
            .header("Accept", "application/vnd.github+json")
            .send()
        {
            if let Ok(rel) = resp.json::<serde_json::Value>() {
                if let Some(t) = rel.get("tag_name").and_then(|v| v.as_str()) {
                    tag = t.to_string();
                    latest = t.trim_start_matches(['v', 'V']).to_string();
                    release_date = rel.get("published_at").and_then(|v| v.as_str()).unwrap_or("").chars().take(10).collect();
                    if let Some(u) = rel.get("html_url").and_then(|v| v.as_str()) {
                        download_url = u.to_string();
                    }
                    notes = rel
                        .get("body")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .lines()
                        .map(|l| l.trim_start_matches(['-', '*', '•', '#', ' ']).trim().to_string())
                        .filter(|l| l.len() > 4 && !l.starts_with("http"))
                        .take(7)
                        .collect();
                    if let Some(assets) = rel.get("assets").and_then(|a| a.as_array()) {
                        let pick = |pred: fn(&str) -> bool| -> Option<(String, String)> {
                            assets.iter().find_map(|a| {
                                let n = a.get("name")?.as_str()?;
                                let u = a.get("browser_download_url")?.as_str()?;
                                if pred(n) { Some((u.to_string(), n.to_string())) } else { None }
                            })
                        };
                        let found = if cfg!(target_os = "windows") {
                            pick(|n| n.ends_with(".exe") && n.to_lowercase().contains("setup"))
                                .or_else(|| pick(|n| n.ends_with(".exe")))
                        } else if cfg!(target_os = "macos") {
                            pick(|n| n.ends_with(".dmg"))
                        } else {
                            pick(|n| n.ends_with(".AppImage")).or_else(|| pick(|n| n.ends_with(".deb")))
                        };
                        if let Some((u, n)) = found {
                            asset_url = Some(u);
                            asset_name = Some(n);
                        }
                    }
                    source = "github".into();
                }
            }
        }
    }

    let update_available = compare_versions(&latest, CURRENT_VERSION) == std::cmp::Ordering::Greater;
    UpdateInfo {
        current_version: CURRENT_VERSION.into(),
        latest_version: latest,
        tag,
        release_date,
        notes,
        download_url,
        asset_url,
        asset_name,
        repo_url: format!("https://github.com/{}", REPO),
        source,
        update_available,
    }
}

pub fn download_and_install<F: Fn(serde_json::Value)>(
    asset_url: &str,
    asset_name: Option<&str>,
    on_progress: F,
) -> Result<serde_json::Value, String> {
    let dir = std::env::temp_dir().join("AetherIDE-Update");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe_name: String = asset_name
        .unwrap_or("AetherIDE-Update.exe")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
        .collect();
    let dest = dir.join(&safe_name);

    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(120))
        .user_agent("AetherIDE-Rust-Updater/1.5.0")
        .build()
        .map_err(|e| e.to_string())?;
    let mut resp = client.get(asset_url).send().map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status()));
    }
    let total = resp.content_length().unwrap_or(0);
    let mut out = File::create(&dest).map_err(|e| e.to_string())?;
    let mut buf = [0u8; 32768];
    let mut received: u64 = 0;
    let started = Instant::now();
    let mut last_emit = Instant::now();

    loop {
        let n = resp.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 { break; }
        out.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        received += n as u64;
        if last_emit.elapsed() >= Duration::from_millis(120) {
            let secs = started.elapsed().as_secs_f64().max(0.1);
            let speed = (received as f64 / (1024.0 * 1024.0)) / secs;
            let pct = if total > 0 { ((received * 100) / total).min(99) } else { 50 };
            on_progress(serde_json::json!({
                "percent": pct,
                "speedMBs": format!("{:.1}", speed),
                "receivedMB": format!("{:.1}", received as f64 / (1024.0 * 1024.0)),
                "totalMB": if total > 0 { format!("{:.1}", total as f64 / (1024.0 * 1024.0)) } else { "?".into() }
            }));
            last_emit = Instant::now();
        }
    }
    drop(out);
    on_progress(serde_json::json!({ "percent": 100, "speedMBs": "0", "receivedMB": "", "totalMB": "" }));

    #[cfg(target_os = "windows")]
    if safe_name.to_lowercase().ends_with(".exe") {
        let _ = Command::new(&dest).spawn();
        return Ok(serde_json::json!({ "launched": true, "filePath": dest.to_string_lossy() }));
    }

    Ok(serde_json::json!({ "launched": false, "filePath": dest.to_string_lossy() }))
}
