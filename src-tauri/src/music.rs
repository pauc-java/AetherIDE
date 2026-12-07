use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackResult {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub cover: String,
    pub duration: u64,
    pub stream_url: String,
    pub source: String,
    #[serde(default)]
    pub is_live_radio: bool,
}

fn client() -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(7))
        .user_agent("AetherIDE-Music/1.5.0")
        .build()
        .map_err(|e| e.to_string())
}

fn url_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' => out.push(*b as char),
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

pub fn search_online_tracks(query: &str, limit: usize) -> Vec<TrackResult> {
    let q = query.trim();
    if q.is_empty() { return vec![]; }
    let Ok(c) = client() else { return vec![]; };
    let enc = url_encode(q);

    // 1. Deezer public search (fast, works without VPN & zero auth)
    let dz_url = format!("https://api.deezer.com/search?q={}&limit={}", enc, limit);
    if let Ok(resp) = c.get(&dz_url).send() {
        if let Ok(val) = resp.json::<serde_json::Value>() {
            if let Some(arr) = val.get("data").and_then(|d| d.as_array()) {
                let mut res = Vec::new();
                for t in arr {
                    let preview = t.get("preview").and_then(|v| v.as_str()).unwrap_or("");
                    if preview.is_empty() { continue; }
                    res.push(TrackResult {
                        id: format!("dz-{}", t.get("id").and_then(|v| v.as_u64()).unwrap_or(0)),
                        title: t.get("title_short").or_else(|| t.get("title")).and_then(|v| v.as_str()).unwrap_or("Track").to_string(),
                        artist: t.pointer("/artist/name").and_then(|v| v.as_str()).unwrap_or("Unknown").to_string(),
                        cover: t.pointer("/album/cover_medium").or_else(|| t.pointer("/album/cover")).and_then(|v| v.as_str()).unwrap_or("").to_string(),
                        duration: t.get("duration").and_then(|v| v.as_u64()).unwrap_or(30),
                        stream_url: preview.to_string(),
                        source: "Deezer".into(),
                        is_live_radio: false,
                    });
                }
                if !res.is_empty() { return res; }
            }
        }
    }

    // 2. Fallback: iTunes public search API
    let it_url = format!("https://itunes.apple.com/search?term={}&media=music&entity=song&limit={}", enc, limit);
    if let Ok(resp) = c.get(&it_url).send() {
        if let Ok(val) = resp.json::<serde_json::Value>() {
            if let Some(arr) = val.get("results").and_then(|d| d.as_array()) {
                let mut res = Vec::new();
                for t in arr {
                    let preview = t.get("previewUrl").and_then(|v| v.as_str()).unwrap_or("");
                    if preview.is_empty() { continue; }
                    let cover = t.get("artworkUrl100").and_then(|v| v.as_str()).unwrap_or("").replace("100x100", "250x250");
                    res.push(TrackResult {
                        id: format!("it-{}", t.get("trackId").and_then(|v| v.as_u64()).unwrap_or(0)),
                        title: t.get("trackName").and_then(|v| v.as_str()).unwrap_or("Track").to_string(),
                        artist: t.get("artistName").and_then(|v| v.as_str()).unwrap_or("Unknown").to_string(),
                        cover,
                        duration: t.get("trackTimeMillis").and_then(|v| v.as_u64()).unwrap_or(30000) / 1000,
                        stream_url: preview.to_string(),
                        source: "iTunes".into(),
                        is_live_radio: false,
                    });
                }
                return res;
            }
        }
    }
    vec![]
}

pub fn resolve_track_stream(query: &str) -> Option<TrackResult> {
    search_online_tracks(query, 3).into_iter().next()
}

pub fn fetch_live_radio(tag: &str) -> Vec<TrackResult> {
    let Ok(c) = client() else { return vec![]; };
    let enc = url_encode(&tag.to_lowercase());
    let hosts = ["de1.api.radio-browser.info", "nl1.api.radio-browser.info", "at1.api.radio-browser.info"];
    for host in hosts {
        let url = format!("https://{}/json/stations/bytag/{}?limit=12&order=clickcount&reverse=true&hidebroken=true", host, enc);
        if let Ok(resp) = c.get(&url).send() {
            if let Ok(arr) = resp.json::<Vec<serde_json::Value>>() {
                let mut out = Vec::new();
                for s in arr {
                    let stream = s.get("url_resolved").and_then(|v| v.as_str()).unwrap_or("");
                    if !stream.starts_with("http") { continue; }
                    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or("Radio").trim().chars().take(44).collect::<String>();
                    let cc = s.get("countrycode").and_then(|v| v.as_str()).unwrap_or("LIVE");
                    let br = s.get("bitrate").and_then(|v| v.as_u64()).unwrap_or(128);
                    out.push(TrackResult {
                        id: format!("rb-{}", s.get("stationuuid").and_then(|v| v.as_str()).unwrap_or("")),
                        title: name,
                        artist: format!("{} • {} kbps • 24/7", cc, br),
                        cover: s.get("favicon").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                        duration: 0,
                        stream_url: stream.to_string(),
                        source: "Radio 24/7".into(),
                        is_live_radio: true,
                    });
                    if out.len() >= 10 { break; }
                }
                if !out.is_empty() { return out; }
            }
        }
    }
    vec![]
}
