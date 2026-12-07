use crate::jdk::{detect_installed_jdks, quiet_cmd};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
use walkdir::WalkDir;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

struct SdkArtifact {
    name: &'static str,
    urls: &'static [&'static str],
}

const SDK_ARTIFACTS: &[SdkArtifact] = &[
    SdkArtifact {
        name: "spigot-api-1.21.4.jar",
        urls: &[
            "https://repo.codemc.io/repository/nms/org/spigotmc/spigot-api/1.21.4-R0.1-SNAPSHOT/spigot-api-1.21.4-R0.1-20250425.052153-78.jar",
            "https://hub.spigotmc.org/nexus/content/repositories/snapshots/org/spigotmc/spigot-api/1.21.4-R0.1-SNAPSHOT/spigot-api-1.21.4-R0.1-20250325.160956-56.jar",
        ],
    },
    SdkArtifact {
        name: "bungeecord-chat-1.21.jar",
        urls: &["https://repo1.maven.org/maven2/net/md-5/bungeecord-chat/1.21-R0.1/bungeecord-chat-1.21-R0.1.jar"],
    },
    SdkArtifact {
        name: "adventure-api-4.17.0.jar",
        urls: &["https://repo1.maven.org/maven2/net/kyori/adventure-api/4.17.0/adventure-api-4.17.0.jar"],
    },
    SdkArtifact {
        name: "adventure-key-4.17.0.jar",
        urls: &["https://repo1.maven.org/maven2/net/kyori/adventure-key/4.17.0/adventure-key-4.17.0.jar"],
    },
    SdkArtifact {
        name: "adventure-text-minimessage-4.17.0.jar",
        urls: &["https://repo1.maven.org/maven2/net/kyori/adventure-text-minimessage/4.17.0/adventure-text-minimessage-4.17.0.jar"],
    },
    SdkArtifact {
        name: "adventure-text-serializer-legacy-4.17.0.jar",
        urls: &["https://repo1.maven.org/maven2/net/kyori/adventure-text-serializer-legacy/4.17.0/adventure-text-serializer-legacy-4.17.0.jar"],
    },
    SdkArtifact {
        name: "adventure-text-serializer-plain-4.17.0.jar",
        urls: &["https://repo1.maven.org/maven2/net/kyori/adventure-text-serializer-plain/4.17.0/adventure-text-serializer-plain-4.17.0.jar"],
    },
    SdkArtifact {
        name: "examination-api-1.3.0.jar",
        urls: &["https://repo1.maven.org/maven2/net/kyori/examination-api/1.3.0/examination-api-1.3.0.jar"],
    },
    SdkArtifact {
        name: "gson-2.11.0.jar",
        urls: &["https://repo1.maven.org/maven2/com/google/code/gson/gson/2.11.0/gson-2.11.0.jar"],
    },
    SdkArtifact {
        name: "guava-33.3.1-jre.jar",
        urls: &["https://repo1.maven.org/maven2/com/google/guava/guava/33.3.1-jre/guava-33.3.1-jre.jar"],
    },
    SdkArtifact {
        name: "snakeyaml-2.2.jar",
        urls: &["https://repo1.maven.org/maven2/org/yaml/snakeyaml/2.2/snakeyaml-2.2.jar"],
    },
    SdkArtifact {
        name: "annotations-24.1.0.jar",
        urls: &["https://repo1.maven.org/maven2/org/jetbrains/annotations/24.1.0/annotations-24.1.0.jar"],
    },
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SdkStatus {
    pub ready: bool,
    pub present: usize,
    pub total: usize,
    pub sdk_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildError {
    pub file: String,
    pub line: u32,
    pub col: u32,
    pub severity: String,
    pub message: String,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildResult {
    pub success: bool,
    pub engine: String,
    pub used_javac: bool,
    pub jdk_label: String,
    pub duration_ms: u128,
    pub logs: Vec<String>,
    pub errors: Vec<BuildError>,
    pub compiled_classes_count: usize,
    pub resource_count: usize,
    pub output_jar_path: Option<String>,
    pub output_jar_size_kb: u64,
}

pub fn sdk_dir(app_data: &Path) -> PathBuf {
    app_data.join("sdk-cache").join("mc-1.21.4")
}

pub fn get_sdk_status(app_data: &Path) -> SdkStatus {
    let dir = sdk_dir(app_data);
    let mut present = 0;
    for a in SDK_ARTIFACTS {
        let p = dir.join(a.name);
        if let Ok(m) = fs::metadata(&p) {
            if m.len() > 1024 {
                present += 1;
            }
        }
    }
    SdkStatus {
        ready: present == SDK_ARTIFACTS.len(),
        present,
        total: SDK_ARTIFACTS.len(),
        sdk_dir: dir.to_string_lossy().to_string(),
    }
}

pub fn download_to_file(urls: &[&str], dest: &Path) -> Result<(), String> {
    if let Some(p) = dest.parent() {
        fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(30))
        .user_agent("AetherIDE-Rust/1.5.0")
        .build()
        .map_err(|e| e.to_string())?;

    let mut last_err = String::from("download failed");
    for url in urls {
        match client.get(*url).send() {
            Ok(mut resp) if resp.status().is_success() => {
                let tmp = dest.with_extension("part");
                let mut f = File::create(&tmp).map_err(|e| e.to_string())?;
                if resp.copy_to(&mut f).is_ok() {
                    drop(f);
                    fs::rename(&tmp, dest).map_err(|e| e.to_string())?;
                    return Ok(());
                }
                let _ = fs::remove_file(&tmp);
            }
            Ok(resp) => last_err = format!("HTTP {}", resp.status()),
            Err(e) => last_err = e.to_string(),
        }
    }
    Err(last_err)
}

pub fn ensure_minecraft_sdk<F: FnMut(String)>(app_data: &Path, mut on_log: F) -> Vec<PathBuf> {
    let dir = sdk_dir(app_data);
    let _ = fs::create_dir_all(&dir);
    let mut jars = Vec::new();
    for (idx, a) in SDK_ARTIFACTS.iter().enumerate() {
        let dest = dir.join(a.name);
        let ok = fs::metadata(&dest).map(|m| m.len() > 1024).unwrap_or(false);
        if !ok {
            on_log(format!("[SDK {}/{}] Загрузка {}...", idx + 1, SDK_ARTIFACTS.len(), a.name));
            if let Err(e) = download_to_file(a.urls, &dest) {
                on_log(format!("[SDK] Не удалось скачать {}: {}", a.name, e));
            }
        }
        if fs::metadata(&dest).map(|m| m.len() > 512).unwrap_or(false) {
            jars.push(dest);
        }
    }
    jars
}

fn parse_plugin_meta(files: &HashMap<String, String>, project_dir: Option<&Path>) -> (String, String) {
    let mut name = project_dir
        .and_then(|p| p.file_name())
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "AetherPlugin".into());
    let mut version = String::from("1.0.0");

    let re_name = Regex::new(r#"(?m)^name:\s*['"]?([A-Za-z0-9._-]+)['"]?"#).unwrap();
    let re_ver = Regex::new(r#"(?m)^version:\s*['"]?([A-Za-z0-9._-]+)['"]?"#).unwrap();

    for (k, v) in files {
        let low = k.to_lowercase();
        if low.ends_with("plugin.yml") || low.ends_with("paper-plugin.yml") {
            if let Some(c) = re_name.captures(v) {
                name = c[1].to_string();
            }
            if let Some(c) = re_ver.captures(v) {
                version = c[1].to_string();
            }
            break;
        }
    }
    (name, version)
}

fn package_dir_to_jar(src_dir: &Path, out_jar: &Path) -> Result<u64, String> {
    if let Some(p) = out_jar.parent() {
        fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    let file = File::create(out_jar).map_err(|e| e.to_string())?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    for entry in WalkDir::new(src_dir).into_iter().flatten() {
        let p = entry.path();
        if p.is_file() {
            let rel = p
                .strip_prefix(src_dir)
                .map_err(|e| e.to_string())?
                .to_string_lossy()
                .replace('\\', "/");
            zip.start_file(rel, options).map_err(|e| e.to_string())?;
            let mut f = File::open(p).map_err(|e| e.to_string())?;
            let mut buf = Vec::new();
            f.read_to_end(&mut buf).map_err(|e| e.to_string())?;
            zip.write_all(&buf).map_err(|e| e.to_string())?;
        }
    }
    zip.finish().map_err(|e| e.to_string())?;
    let kb = fs::metadata(out_jar).map(|m| (m.len() / 1024).max(1)).unwrap_or(1);
    Ok(kb)
}

fn push_log<F: FnMut(String)>(logs: &mut Vec<String>, on_log: &mut F, msg: String) {
    logs.push(msg.clone());
    on_log(msg);
}

pub fn run_real_plugin_build<F: FnMut(String)>(
    files: &HashMap<String, String>,
    preferred_major: u32,
    project_dir: Option<&Path>,
    app_data: &Path,
    mut on_log: F,
) -> BuildResult {
    let started = Instant::now();
    let mut logs = Vec::new();

    let jdks = detect_installed_jdks();
    let chosen = jdks
        .iter()
        .find(|j| j.has_javac && j.major == preferred_major)
        .or_else(|| jdks.iter().find(|j| j.has_javac && j.is_default))
        .or_else(|| jdks.iter().find(|j| j.has_javac));

    let chosen = match chosen {
        Some(j) => j.clone(),
        None => {
            push_log(&mut logs, &mut on_log, "✗ Ошибка: на ПК не найден JDK с javac. Установите JDK 17 или JDK 21.".into());
            return BuildResult {
                success: false,
                engine: "AetherBuild Rust".into(),
                used_javac: false,
                jdk_label: "JDK не найден".into(),
                duration_ms: started.elapsed().as_millis(),
                logs,
                errors: vec![],
                compiled_classes_count: 0,
                resource_count: 0,
                output_jar_path: None,
                output_jar_size_kb: 0,
            };
        }
    };

    push_log(&mut logs, &mut on_log, format!("> AetherBuild Rust v1.5 • {}", chosen.label));
    let mut cp_jars = ensure_minecraft_sdk(app_data, |l| push_log(&mut logs, &mut on_log, l));
    if let Some(pd) = project_dir {
        let libs = pd.join("libs");
        if let Ok(rd) = fs::read_dir(&libs) {
            for e in rd.flatten() {
                let p = e.path();
                if p.extension().and_then(|s| s.to_str()) == Some("jar") {
                    cp_jars.push(p);
                }
            }
        }
    }

    let work_dir = std::env::temp_dir().join(format!("aether-rustbuild-{}", chrono::Utc::now().timestamp_millis()));
    let src_out = work_dir.join("src");
    let cls_out = work_dir.join("classes");
    let _ = fs::create_dir_all(&src_out);
    let _ = fs::create_dir_all(&cls_out);

    let pkg_re = Regex::new(r"(?m)^\s*package\s+([a-zA-Z0-9_.]+)\s*;").unwrap();
    let mut java_paths: Vec<PathBuf> = Vec::new();
    let mut file_lookup: HashMap<String, String> = HashMap::new();
    let mut res_count = 0usize;

    for (rel_id, content) in files {
        let clean = rel_id.replace('\\', "/");
        if clean.ends_with(".java") {
            let sub = pkg_re
                .captures(content)
                .map(|c| c[1].replace('.', "/"))
                .unwrap_or_default();
            let fname = Path::new(&clean).file_name().and_then(|s| s.to_str()).unwrap_or("Main.java");
            let dest = if sub.is_empty() { src_out.join(fname) } else { src_out.join(&sub).join(fname) };
            if let Some(p) = dest.parent() { let _ = fs::create_dir_all(p); }
            let _ = fs::write(&dest, content);
            let key = if sub.is_empty() { fname.to_lowercase() } else { format!("{}/{}", sub, fname).to_lowercase() };
            file_lookup.insert(key, rel_id.clone());
            java_paths.push(dest);
        } else if clean.starts_with("src/main/resources/")
            || matches!(
                Path::new(&clean).file_name().and_then(|s| s.to_str()).unwrap_or("").to_lowercase().as_str(),
                "plugin.yml" | "paper-plugin.yml" | "config.yml" | "messages.yml"
            )
        {
            let rrel = clean.strip_prefix("src/main/resources/").unwrap_or_else(|| {
                Path::new(&clean).file_name().and_then(|s| s.to_str()).unwrap_or(&clean)
            });
            let dest = cls_out.join(rrel);
            if let Some(p) = dest.parent() { let _ = fs::create_dir_all(p); }
            let _ = fs::write(&dest, content);
            res_count += 1;
        }
    }

    if java_paths.is_empty() {
        push_log(&mut logs, &mut on_log, "> Нет .java файлов для компиляции.".into());
        let _ = fs::remove_dir_all(&work_dir);
        return BuildResult {
            success: false, engine: "AetherBuild Rust".into(), used_javac: true,
            jdk_label: chosen.label, duration_ms: started.elapsed().as_millis(),
            logs, errors: vec![], compiled_classes_count: 0, resource_count: 0,
            output_jar_path: None, output_jar_size_kb: 0,
        };
    }

    let arg_file = work_dir.join("sources.txt");
    let arg_body = java_paths
        .iter()
        .map(|p| format!("\"{}\"", p.to_string_lossy().replace('\\', "/")))
        .collect::<Vec<_>>()
        .join("\n");
    let _ = fs::write(&arg_file, arg_body);

    let sep = if cfg!(target_os = "windows") { ";" } else { ":" };
    let cp_str = cp_jars
        .iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join(sep);

    let rel_ver = chosen.major.min(preferred_major.max(8));
    push_log(&mut logs, &mut on_log, format!("> Компиляция javac ({} файл., SDK: {} библ., Java {})...", java_paths.len(), cp_jars.len(), rel_ver));

    let mut cmd = quiet_cmd(&chosen.javac_path);
    cmd.args(["-encoding", "UTF-8", "--release", &rel_ver.to_string(), "-d"])
        .arg(&cls_out);
    if !cp_str.is_empty() {
        cmd.arg("-cp").arg(&cp_str);
    }
    cmd.arg(format!("@{}", arg_file.to_string_lossy()));

    let out = cmd.output();
    let (status_ok, raw_out) = match out {
        Ok(o) => (
            o.status.success(),
            format!("{}\n{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr)),
        ),
        Err(e) => (false, e.to_string()),
    };

    let err_re = Regex::new(r"(?i)^(.+?\.java):(\d+):\s*(error|warning|ошибка|предупреждение):\s*(.+)$").unwrap();
    let mut errors = Vec::new();
    for line in raw_out.lines() {
        if let Some(c) = err_re.captures(line) {
            let norm = c[1].replace('\\', "/").to_lowercase();
            let orig = file_lookup
                .iter()
                .find(|(k, _)| norm.ends_with(k.as_str()))
                .map(|(_, v)| v.clone())
                .unwrap_or_else(|| Path::new(&c[1]).file_name().unwrap_or_default().to_string_lossy().to_string());
            let is_warn = c[3].to_lowercase().contains("warn") || c[3].to_lowercase().contains("предупр");
            errors.push(BuildError {
                file: orig,
                line: c[2].parse().unwrap_or(1),
                col: 1,
                severity: if is_warn { "warning".into() } else { "error".into() },
                message: c[4].trim().to_string(),
                source: format!("javac {}", chosen.major),
            });
        }
    }

    let hard_errs = errors.iter().filter(|e| e.severity == "error").count();
    if !status_ok || hard_errs > 0 {
        push_log(&mut logs, &mut on_log, format!("✗ Ошибка компиляции (ошибок: {})", hard_errs.max(1)));
        for ln in raw_out.lines().take(18) {
            if !ln.trim().is_empty() { push_log(&mut logs, &mut on_log, format!("  {}", ln)); }
        }
        let _ = fs::remove_dir_all(&work_dir);
        return BuildResult {
            success: false, engine: "AetherBuild Rust".into(), used_javac: true,
            jdk_label: chosen.label, duration_ms: started.elapsed().as_millis(),
            logs, errors, compiled_classes_count: 0, resource_count: res_count,
            output_jar_path: None, output_jar_size_kb: 0,
        };
    }

    let (plugin_name, plugin_ver) = parse_plugin_meta(files, project_dir);
    let mf_dir = cls_out.join("META-INF");
    let _ = fs::create_dir_all(&mf_dir);
    let _ = fs::write(
        mf_dir.join("MANIFEST.MF"),
        format!("Manifest-Version: 1.0\r\nCreated-By: AetherIDE 1.5.0 Rust (Aetherdev.pro)\r\nImplementation-Title: {}\r\nImplementation-Version: {}\r\n\r\n", plugin_name, plugin_ver),
    );

    let cls_count = WalkDir::new(&cls_out)
        .into_iter()
        .flatten()
        .filter(|e| e.path().extension().and_then(|s| s.to_str()) == Some("class"))
        .count();

    let out_dir = project_dir
        .map(|p| p.join("target"))
        .unwrap_or_else(|| app_data.join("builds"));
    let out_jar = out_dir.join(format!("{}-{}.jar", plugin_name, plugin_ver));

    push_log(&mut logs, &mut on_log, format!("> Упаковка {} (классов: {}, ресурсов: {})...", out_jar.file_name().unwrap().to_string_lossy(), cls_count, res_count));
    match package_dir_to_jar(&cls_out, &out_jar) {
        Ok(kb) => {
            let ms = started.elapsed().as_millis();
            push_log(&mut logs, &mut on_log, format!("✓ BUILD SUCCESSFUL за {:.2}с • {} ({} КБ)", ms as f64 / 1000.0, out_jar.display(), kb));
            let _ = fs::remove_dir_all(&work_dir);
            BuildResult {
                success: true,
                engine: "AetherBuild Rust (Real JAR)".into(),
                used_javac: true,
                jdk_label: chosen.label,
                duration_ms: ms,
                logs,
                errors,
                compiled_classes_count: cls_count,
                resource_count: res_count,
                output_jar_path: Some(out_jar.to_string_lossy().to_string()),
                output_jar_size_kb: kb,
            }
        }
        Err(e) => {
            push_log(&mut logs, &mut on_log, format!("✗ Ошибка упаковки JAR: {}", e));
            let _ = fs::remove_dir_all(&work_dir);
            BuildResult {
                success: false, engine: "AetherBuild Rust".into(), used_javac: true,
                jdk_label: chosen.label, duration_ms: started.elapsed().as_millis(),
                logs, errors, compiled_classes_count: cls_count, resource_count: res_count,
                output_jar_path: None, output_jar_size_kb: 0,
            }
        }
    }
}
