use crate::jdk::quiet_cmd;
use std::fs;
use std::path::Path;
use std::time::Duration;

fn token_path(app_data: &Path) -> std::path::PathBuf {
    app_data.join("github_token.txt")
}

fn read_token(app_data: &Path) -> Option<String> {
    if let Ok(s) = fs::read_to_string(token_path(app_data)) {
        let t = s.trim().to_string();
        if !t.is_empty() { return Some(t); }
    }
    if let Ok(o) = quiet_cmd("gh").args(["auth", "token"]).output() {
        if o.status.success() {
            let t = String::from_utf8_lossy(&o.stdout).trim().to_string();
            if !t.is_empty() { return Some(t); }
        }
    }
    None
}

pub fn get_status(app_data: &Path) -> serde_json::Value {
    let Some(tok) = read_token(app_data) else {
        return serde_json::json!({ "connected": false, "user": null, "repos": [] });
    };
    let Ok(c) = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(6))
        .user_agent("AetherIDE-Rust/1.5.0")
        .build()
    else {
        return serde_json::json!({ "connected": false, "user": null, "repos": [] });
    };

    let Ok(u_resp) = c
        .get("https://api.github.com/user")
        .bearer_auth(&tok)
        .header("Accept", "application/vnd.github+json")
        .send()
    else {
        return serde_json::json!({ "connected": false, "user": null, "repos": [] });
    };
    if !u_resp.status().is_success() {
        return serde_json::json!({ "connected": false, "user": null, "repos": [] });
    }
    let Ok(u) = u_resp.json::<serde_json::Value>() else {
        return serde_json::json!({ "connected": false, "user": null, "repos": [] });
    };

    let mut repos = Vec::new();
    if let Ok(r_resp) = c
        .get("https://api.github.com/user/repos?sort=updated&per_page=8")
        .bearer_auth(&tok)
        .header("Accept", "application/vnd.github+json")
        .send()
    {
        if let Ok(arr) = r_resp.json::<Vec<serde_json::Value>>() {
            for r in arr {
                repos.push(serde_json::json!({
                    "name": r.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                    "private": r.get("private").and_then(|v| v.as_bool()).unwrap_or(false),
                    "url": r.get("html_url").and_then(|v| v.as_str()).unwrap_or("")
                }));
            }
        }
    }

    let method = if token_path(app_data).exists() { "token" } else { "gh-cli" };
    serde_json::json!({
        "connected": true,
        "method": method,
        "user": {
            "login": u.get("login").and_then(|v| v.as_str()).unwrap_or(""),
            "name": u.get("name").or_else(|| u.get("login")).and_then(|v| v.as_str()).unwrap_or(""),
            "avatarUrl": u.get("avatar_url").and_then(|v| v.as_str()).unwrap_or(""),
            "publicRepos": u.get("public_repos").and_then(|v| v.as_u64()).unwrap_or(0)
        },
        "repos": repos
    })
}

pub fn connect_token(app_data: &Path, token: &str) -> Result<serde_json::Value, String> {
    let t = token.trim();
    if t.len() < 10 { return Err("Неверный GitHub токен".into()); }
    let _ = fs::create_dir_all(app_data);
    fs::write(token_path(app_data), t).map_err(|e| e.to_string())?;
    let st = get_status(app_data);
    if !st.get("connected").and_then(|v| v.as_bool()).unwrap_or(false) {
        let _ = fs::remove_file(token_path(app_data));
        return Err("Токен не принят GitHub API".into());
    }
    Ok(st)
}

pub fn disconnect(app_data: &Path) -> serde_json::Value {
    let _ = fs::remove_file(token_path(app_data));
    serde_json::json!({ "connected": false, "user": null, "repos": [] })
}

pub fn publish_repo(app_data: &Path, project_dir: &Path, repo_name: &str, desc: &str, is_private: bool) -> Result<serde_json::Value, String> {
    let tok = read_token(app_data).ok_or("Подключите GitHub аккаунт")?;
    let c = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent("AetherIDE-Rust/1.5.0")
        .build()
        .map_err(|e| e.to_string())?;
    let resp = c
        .post("https://api.github.com/user/repos")
        .bearer_auth(&tok)
        .header("Accept", "application/vnd.github+json")
        .json(&serde_json::json!({ "name": repo_name, "description": desc, "private": is_private }))
        .send()
        .map_err(|e| e.to_string())?;
    let body: serde_json::Value = resp.json().map_err(|e| e.to_string())?;
    let html_url = body.get("html_url").and_then(|v| v.as_str()).ok_or("Не удалось создать репозиторий")?.to_string();
    let full_name = body.get("full_name").and_then(|v| v.as_str()).unwrap_or(repo_name).to_string();
    let clone_url = format!("https://x-access-token:{}@github.com/{}.git", tok, full_name);

    let _ = quiet_cmd("git").args(["init", "-b", "main"]).current_dir(project_dir).output();
    let _ = quiet_cmd("git").args(["add", "-A"]).current_dir(project_dir).output();
    let _ = quiet_cmd("git").args(["commit", "-m", "Initial plugin release from AetherIDE"]).current_dir(project_dir).output();
    let _ = quiet_cmd("git").args(["remote", "remove", "origin"]).current_dir(project_dir).output();
    let _ = quiet_cmd("git").args(["remote", "add", "origin", &clone_url]).current_dir(project_dir).output();
    let _ = quiet_cmd("git").args(["push", "-u", "origin", "main", "--force"]).current_dir(project_dir).output();

    Ok(serde_json::json!({ "success": true, "repoUrl": html_url, "fullName": full_name }))
}

pub fn commit_and_push(project_dir: &Path, message: &str) -> Result<serde_json::Value, String> {
    let _ = quiet_cmd("git").args(["add", "-A"]).current_dir(project_dir).output();
    let _ = quiet_cmd("git").args(["commit", "-m", message]).current_dir(project_dir).output();
    let out = quiet_cmd("git").args(["push"]).current_dir(project_dir).output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).to_string());
    }
    Ok(serde_json::json!({ "pushed": true, "message": "Изменения отправлены на GitHub!" }))
}
