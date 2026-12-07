use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
pub const CREATE_NO_WINDOW: u32 = 0x08000000;

#[allow(unused_mut)]
pub fn quiet_cmd(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = Command::new(program);
    #[cfg(target_os = "windows")]
    {
        c.creation_flags(CREATE_NO_WINDOW);
    }
    c
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JdkInfo {
    pub id: String,
    pub home: String,
    pub java_path: String,
    pub javac_path: String,
    pub has_javac: bool,
    pub major: u32,
    pub version: String,
    pub label: String,
    pub is_default: bool,
}

fn parse_major(version: &str) -> u32 {
    if let Some(rest) = version.strip_prefix("1.") {
        rest.split('.').next().and_then(|s| s.parse().ok()).unwrap_or(8)
    } else {
        version
            .split(|c: char| !c.is_ascii_digit())
            .next()
            .and_then(|s| s.parse().ok())
            .unwrap_or(21)
    }
}

fn probe_jdk(home: &Path, is_default: bool) -> Option<JdkInfo> {
    let java_bin = if cfg!(target_os = "windows") { "java.exe" } else { "java" };
    let javac_bin = if cfg!(target_os = "windows") { "javac.exe" } else { "javac" };
    let java_path = home.join("bin").join(java_bin);
    if !java_path.exists() {
        return None;
    }
    let javac_path = home.join("bin").join(javac_bin);
    let has_javac = javac_path.exists();

    let out = quiet_cmd(&java_path).arg("-version").output().ok()?;
    let combined = format!(
        "{}\n{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    let re = Regex::new(r#"version\s+"([^"]+)""#).ok()?;
    let version = re
        .captures(&combined)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_else(|| "21".to_string());
    let major = parse_major(&version);
    let home_str = home.to_string_lossy().to_string();

    Some(JdkInfo {
        id: format!("jdk-{}-{}", major, home_str.len()),
        home: home_str,
        java_path: java_path.to_string_lossy().to_string(),
        javac_path: javac_path.to_string_lossy().to_string(),
        has_javac,
        major,
        version: version.clone(),
        label: format!("Java {} ({})", major, version),
        is_default,
    })
}

pub fn detect_installed_jdks() -> Vec<JdkInfo> {
    let mut candidates: Vec<(PathBuf, bool)> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    if let Ok(jh) = env::var("JAVA_HOME") {
        if !jh.trim().is_empty() {
            candidates.push((PathBuf::from(jh), true));
        }
    }

    let roots: Vec<PathBuf> = if cfg!(target_os = "windows") {
        vec![
            PathBuf::from(r"C:\Program Files\Java"),
            PathBuf::from(r"C:\Program Files\Eclipse Adoptium"),
            PathBuf::from(r"C:\Program Files\Zulu"),
            PathBuf::from(r"C:\Program Files\Microsoft"),
            PathBuf::from(r"C:\Program Files\BellSoft"),
            PathBuf::from(r"C:\Program Files\Amazon Corretto"),
        ]
    } else if cfg!(target_os = "macos") {
        vec![PathBuf::from("/Library/Java/JavaVirtualMachines")]
    } else {
        vec![PathBuf::from("/usr/lib/jvm"), PathBuf::from("/usr/java")]
    };

    for root in roots {
        if let Ok(entries) = fs::read_dir(&root) {
            for e in entries.flatten() {
                let p = e.path();
                if p.is_dir() {
                    let mac_home = p.join("Contents").join("Home");
                    if mac_home.exists() {
                        candidates.push((mac_home, false));
                    } else {
                        candidates.push((p, false));
                    }
                }
            }
        }
    }

    // Also probe java in PATH
    if let Ok(out) = quiet_cmd(if cfg!(target_os = "windows") { "where" } else { "which" })
        .arg("java")
        .output()
    {
        if out.status.success() {
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                let p = PathBuf::from(line.trim());
                if let Some(home) = p.parent().and_then(|b| b.parent()) {
                    candidates.push((home.to_path_buf(), true));
                }
            }
        }
    }

    let mut found = Vec::new();
    for (cand, is_def) in candidates {
        let key = cand.to_string_lossy().to_lowercase();
        if seen.contains(&key) {
            continue;
        }
        seen.insert(key);
        if let Some(info) = probe_jdk(&cand, is_def) {
            found.push(info);
        }
    }

    found.sort_by(|a, b| b.is_default.cmp(&a.is_default).then(b.major.cmp(&a.major)));
    if !found.is_empty() && !found.iter().any(|j| j.is_default) {
        found[0].is_default = true;
    }
    found
}
