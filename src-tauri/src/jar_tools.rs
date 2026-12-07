use crate::builder::download_to_file;
use crate::jdk::{detect_installed_jdks, quiet_cmd};
use crate::project::{scan_project_tree, ProjectData};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use zip::ZipArchive;

const CFR_VERSION: &str = "0.152";
const CFR_MIRRORS: &[&str] = &[
    "https://repo1.maven.org/maven2/org/benf/cfr/0.152/cfr-0.152.jar",
    "https://github.com/leibnitz27/cfr/releases/download/0.152/cfr-0.152.jar",
];

fn class_major_to_java(major: u16) -> String {
    if major < 45 { "Unknown".into() } else { format!("Java {} (v{})", major - 44, major) }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JarClassEntry {
    pub name: String,
    pub simple_name: String,
    pub fqn: String,
    pub size: u64,
    pub major: u16,
    pub java_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageGroup {
    pub pkg: String,
    pub items: Vec<JarClassEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JarResourceEntry {
    pub name: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThreatFinding {
    pub rule_id: String,
    pub severity: String,
    pub weight: u32,
    pub title: String,
    pub desc: String,
    pub location: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VirusReport {
    pub target_name: String,
    pub scanned_files: usize,
    pub total_classes: usize,
    pub risk_score: u32,
    pub verdict: String,
    pub status: String,
    pub findings: Vec<ThreatFinding>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JarInspection {
    pub file_name: String,
    pub jar_path: String,
    pub size_bytes: u64,
    pub total_entries: usize,
    pub class_count: usize,
    pub max_class_major: u16,
    pub java_label: String,
    pub classes: Vec<JarClassEntry>,
    pub packages: Vec<PackageGroup>,
    pub resources: Vec<JarResourceEntry>,
    pub plugin_yml: Option<String>,
    pub paper_yml: Option<String>,
    pub manifest: Option<String>,
    pub scan: VirusReport,
    pub has_cfr: bool,
}

struct Rule {
    id: &'static str,
    severity: &'static str,
    weight: u32,
    title: &'static str,
    desc: &'static str,
    pattern: &'static str,
}

const RULES: &[Rule] = &[
    Rule { id: "force-op", severity: "critical", weight: 35, title: "Force-OP бэкдор", desc: "Принудительная выдача OP-прав или скрытая команда op/pex/lp.", pattern: r"(?i)\bsetOp\s*\(\s*true\s*\)|setOp\s*\(Z\)|dispatchCommand.*(?:\bop\b|\bpex\b|\blp\s+user)" },
    Rule { id: "rce-exec", severity: "critical", weight: 40, title: "Удалённое выполнение команд ОС (RCE)", desc: "Запуск системных процессов ОС (cmd/bash/powershell).", pattern: r"(?i)Runtime\.getRuntime\(\)\.exec|java/lang/Runtime.*exec|ProcessBuilder|javax/script/ScriptEngine" },
    Rule { id: "webhook", severity: "high", weight: 28, title: "Discord / Telegram Webhook", desc: "Найден URL вебхука Discord или Telegram Bot API.", pattern: r"(?i)discord(?:app)?\.com/api/webhooks|api\.telegram\.org/bot" },
    Rule { id: "infection", severity: "critical", weight: 45, title: "Заражение плагинов (Fractureiser)", desc: "Признаки модификации других .jar в папке /plugins.", pattern: r"(?i)javassist|net/bytebuddy|plugins/.*\.jar.*ZipOutputStream|skyrage" },
    Rule { id: "classloader", severity: "high", weight: 30, title: "Удалённый URLClassLoader", desc: "Подгрузка стороннего байткода из интернета.", pattern: r"(?i)URLClassLoader|defineClass\s*\(" },
    Rule { id: "base64", severity: "medium", weight: 14, title: "Декодирование Base64", desc: "Использование Base64 (проверьте скрытые строки).", pattern: r"(?i)Base64\.getDecoder|java/util/Base64" },
    Rule { id: "socket", severity: "medium", weight: 18, title: "Прямое TCP-соединение (Socket)", desc: "Открытие сырого сокета или порта.", pattern: r"(?i)java/net/ServerSocket|new\s+ServerSocket\s*\(|new\s+Socket\s*\(" },
];

fn build_report(target_name: String, scanned_files: usize, total_classes: usize, raw: Vec<ThreatFinding>) -> VirusReport {
    let mut seen = HashSet::new();
    let mut findings = Vec::new();
    for f in raw {
        let key = format!("{}|{}", f.rule_id, f.location);
        if seen.insert(key) {
            findings.push(f);
        }
    }
    let risk_score: u32 = findings.iter().map(|f| f.weight).sum::<u32>().min(100);
    let has_crit = findings.iter().any(|f| f.severity == "critical");
    let (verdict, status) = if risk_score >= 40 || has_crit {
        ("ОПАСНО (угроза)".into(), "danger".into())
    } else if risk_score >= 15 {
        ("ПОДОЗРИТЕЛЬНО".into(), "warn".into())
    } else {
        ("БЕЗОПАСЕН".into(), "safe".into())
    };
    findings.truncate(60);
    VirusReport { target_name, scanned_files, total_classes, risk_score, verdict, status, findings }
}

pub fn scan_source_project(files: &HashMap<String, String>) -> VirusReport {
    let compiled: Vec<(&Rule, Regex)> = RULES.iter().filter_map(|r| Regex::new(r.pattern).ok().map(|re| (r, re))).collect();
    let mut findings = Vec::new();
    for (id, content) in files {
        for (rule, re) in &compiled {
            if re.is_match(content) {
                findings.push(ThreatFinding {
                    rule_id: rule.id.into(),
                    severity: rule.severity.into(),
                    weight: rule.weight,
                    title: rule.title.into(),
                    desc: rule.desc.into(),
                    location: id.clone(),
                });
            }
        }
    }
    build_report("Текущий проект".into(), files.len(), 0, findings)
}

pub fn cfr_path(app_data: &Path) -> PathBuf {
    app_data.join("tools").join(format!("cfr-{}.jar", CFR_VERSION))
}

pub fn has_cfr(app_data: &Path) -> bool {
    fs::metadata(cfr_path(app_data)).map(|m| m.len() > 50_000).unwrap_or(false)
}

pub fn ensure_cfr(app_data: &Path) -> Option<PathBuf> {
    let p = cfr_path(app_data);
    if has_cfr(app_data) {
        return Some(p);
    }
    if download_to_file(CFR_MIRRORS, &p).is_ok() && has_cfr(app_data) {
        Some(p)
    } else {
        None
    }
}

pub fn inspect_and_scan_jar(jar_path: &Path, app_data: &Path) -> Result<JarInspection, String> {
    let file = File::open(jar_path).map_err(|e| format!("Не удалось открыть JAR: {}", e))?;
    let size_bytes = file.metadata().map(|m| m.len()).unwrap_or(0);
    let mut archive = ZipArchive::new(file).map_err(|e| format!("Повреждённый JAR: {}", e))?;

    let compiled: Vec<(&Rule, Regex)> = RULES.iter().filter_map(|r| Regex::new(r.pattern).ok().map(|re| (r, re))).collect();
    let mut classes = Vec::new();
    let mut resources = Vec::new();
    let mut pkg_map: BTreeMap<String, Vec<JarClassEntry>> = BTreeMap::new();
    let mut plugin_yml = None;
    let mut paper_yml = None;
    let mut manifest = None;
    let mut max_major: u16 = 0;
    let mut findings = Vec::new();
    let mut scanned_files = 0usize;
    let mut obf_count = 0usize;
    let total_entries = archive.len();

    for i in 0..total_entries {
        let mut entry = match archive.by_index(i) { Ok(e) => e, Err(_) => continue };
        let name = entry.name().to_string();
        if name.ends_with('/') { continue; }
        let size = entry.size();

        let is_class = name.ends_with(".class");
        let is_res = matches!(
            Path::new(&name).extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase().as_str(),
            "yml" | "yaml" | "json" | "properties" | "toml" | "txt" | "xml" | "mf" | "cfg" | "conf" | "sql"
        );

        let mut bytes = Vec::new();
        if size <= 1024 * 1024 && (is_class || is_res) {
            let _ = entry.read_to_end(&mut bytes);
            scanned_files += 1;
            // Latin1-equivalent string scan for JVM UTF-8 constant pool
            let latin: String = bytes.iter().map(|&b| b as char).collect();
            for (rule, re) in &compiled {
                if re.is_match(&latin) {
                    findings.push(ThreatFinding {
                        rule_id: rule.id.into(),
                        severity: rule.severity.into(),
                        weight: rule.weight,
                        title: rule.title.into(),
                        desc: rule.desc.into(),
                        location: name.clone(),
                    });
                }
            }
        }

        if name == "plugin.yml" {
            plugin_yml = Some(String::from_utf8_lossy(&bytes).to_string());
        } else if name == "paper-plugin.yml" {
            paper_yml = Some(String::from_utf8_lossy(&bytes).to_string());
        } else if name == "META-INF/MANIFEST.MF" {
            manifest = Some(String::from_utf8_lossy(&bytes).to_string());
        }

        if is_class && !name.contains('$') {
            let major = if bytes.len() >= 8 && bytes[0..4] == [0xCA, 0xFE, 0xBA, 0xBE] {
                ((bytes[6] as u16) << 8) | (bytes[7] as u16)
            } else { 0 };
            if major > max_major { max_major = major; }

            let clean = name.trim_end_matches(".class");
            let (pkg, simple) = match clean.rfind('/') {
                Some(idx) => (clean[..idx].replace('/', "."), clean[idx + 1..].to_string()),
                None => ("(default)".to_string(), clean.to_string()),
            };
            if simple.len() <= 2 && simple.chars().all(|c| c.is_ascii_alphanumeric()) {
                obf_count += 1;
            }
            if classes.len() < 1500 {
                let item = JarClassEntry {
                    name: name.clone(),
                    simple_name: simple,
                    fqn: clean.replace('/', "."),
                    size,
                    major,
                    java_label: class_major_to_java(major),
                };
                pkg_map.entry(pkg).or_default().push(item.clone());
                classes.push(item);
            }
        } else if is_res && resources.len() < 250 {
            resources.push(JarResourceEntry { name, size });
        }
    }

    if classes.len() >= 5 && (obf_count as f64 / classes.len() as f64) >= 0.35 {
        findings.push(ThreatFinding {
            rule_id: "obfuscation".into(),
            severity: "medium".into(),
            weight: 16,
            title: "Высокий уровень обфускации".into(),
            desc: format!("Обфусцировано {} из {} классов.", obf_count, classes.len()),
            location: jar_path.file_name().unwrap_or_default().to_string_lossy().to_string(),
        });
    }

    let packages = pkg_map
        .into_iter()
        .map(|(pkg, mut items)| {
            items.sort_by(|a, b| a.simple_name.cmp(&b.simple_name));
            PackageGroup { pkg, items }
        })
        .collect();
    resources.sort_by(|a, b| a.name.cmp(&b.name));

    let file_name = jar_path.file_name().unwrap_or_default().to_string_lossy().to_string();
    let scan = build_report(file_name.clone(), scanned_files, classes.len(), findings);

    Ok(JarInspection {
        file_name,
        jar_path: jar_path.to_string_lossy().to_string(),
        size_bytes,
        total_entries,
        class_count: classes.len(),
        max_class_major: max_major,
        java_label: class_major_to_java(max_major),
        classes,
        packages,
        resources,
        plugin_yml,
        paper_yml,
        manifest,
        scan,
        has_cfr: has_cfr(app_data),
    })
}

pub fn read_entry_from_jar(jar_path: &Path, entry_name: &str) -> Result<String, String> {
    let file = File::open(jar_path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(file).map_err(|e| e.to_string())?;
    let mut entry = archive.by_name(entry_name).map_err(|e| e.to_string())?;
    let mut buf = Vec::new();
    entry.read_to_end(&mut buf).map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&buf).to_string())
}

pub fn decompile_class_from_jar(jar_path: &Path, class_entry: &str, app_data: &Path) -> Result<serde_json::Value, String> {
    let jdks = detect_installed_jdks();
    let jdk = jdks.iter().find(|j| j.is_default).or_else(|| jdks.first())
        .ok_or("На ПК не найдена Java (JDK) для декомпиляции")?;

    let norm = class_entry.replace('\\', "/");
    let fqn = norm.trim_end_matches(".class").replace('/', ".");

    if let Some(cfr) = ensure_cfr(app_data) {
        let tmp = std::env::temp_dir().join(format!("aether-cfr-{}", chrono::Utc::now().timestamp_millis()));
        let _ = fs::create_dir_all(&tmp);
        let single_cls = tmp.join(Path::new(&norm).file_name().unwrap_or_default());
        let extracted = File::open(jar_path).ok().and_then(|f| {
            let mut z = ZipArchive::new(f).ok()?;
            let mut e = z.by_name(&norm).ok()?;
            let mut out = File::create(&single_cls).ok()?;
            std::io::copy(&mut e, &mut out).ok()?;
            Some(())
        });
        if extracted.is_some() {
            let res = quiet_cmd(&jdk.java_path)
                .args(["-jar"])
                .arg(&cfr)
                .arg(&single_cls)
                .arg("--extraclasspath")
                .arg(jar_path)
                .args(["--silent", "true"])
                .output();
            let _ = fs::remove_dir_all(&tmp);
            if let Ok(o) = res {
                let code = String::from_utf8_lossy(&o.stdout).to_string();
                if o.status.success() && code.trim().len() > 10 {
                    return Ok(serde_json::json!({
                        "engine": format!("CFR {} (Java исходник)", CFR_VERSION),
                        "className": fqn,
                        "hasCfr": true,
                        "code": code
                    }));
                }
            }
        } else {
            let _ = fs::remove_dir_all(&tmp);
        }
    }

    // Offline fallback: JDK javap
    let javap = Path::new(&jdk.java_path)
        .parent()
        .unwrap_or(Path::new(""))
        .join(if cfg!(target_os = "windows") { "javap.exe" } else { "javap" });
    let out = quiet_cmd(&javap)
        .arg("-cp")
        .arg(jar_path)
        .args(["-p", "-c", &fqn])
        .output()
        .map_err(|e| e.to_string())?;
    let body = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    Ok(serde_json::json!({
        "engine": format!("JDK {} javap (офлайн)", jdk.major),
        "className": fqn,
        "hasCfr": false,
        "code": format!("// Декомпиляция: {}\n// Движок: JDK {} javap\n\n{}", fqn, jdk.major, body.trim())
    }))
}

pub fn export_jar_to_project(jar_path: &Path, out_parent: &Path, app_data: &Path) -> Result<ProjectData, String> {
    let jdks = detect_installed_jdks();
    let jdk = jdks.iter().find(|j| j.is_default).or_else(|| jdks.first())
        .ok_or("Требуется установленная Java (JDK)")?;
    let cfr = ensure_cfr(app_data).ok_or("Не удалось загрузить CFR 0.152 — проверьте интернет")?;

    let base = jar_path.file_stem().unwrap_or_default().to_string_lossy().to_string();
    let proj_dir = out_parent.join(format!("{}-src", base));
    let java_dir = proj_dir.join("src/main/java");
    let res_dir = proj_dir.join("src/main/resources");
    fs::create_dir_all(&java_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&res_dir).map_err(|e| e.to_string())?;

    let _ = quiet_cmd(&jdk.java_path)
        .arg("-jar")
        .arg(&cfr)
        .arg(jar_path)
        .arg("--outputdir")
        .arg(&java_dir)
        .args(["--silent", "true"])
        .output()
        .map_err(|e| e.to_string())?;

    // Extract resources natively via Rust ZipArchive
    let file = File::open(jar_path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(file).map_err(|e| e.to_string())?;
    for i in 0..archive.len() {
        let mut entry = match archive.by_index(i) { Ok(e) => e, Err(_) => continue };
        let name = entry.name().to_string();
        if name.ends_with('/') || name.starts_with("META-INF/") { continue; }
        let is_res = matches!(
            Path::new(&name).extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase().as_str(),
            "yml" | "yaml" | "json" | "properties" | "toml" | "txt" | "xml" | "cfg" | "conf" | "sql"
        );
        if is_res {
            let dst = res_dir.join(&name);
            if let Some(p) = dst.parent() { let _ = fs::create_dir_all(p); }
            if let Ok(mut f) = File::create(&dst) {
                let _ = std::io::copy(&mut entry, &mut f);
            }
        }
    }

    let _ = fs::write(
        proj_dir.join("pom.xml"),
        format!("<project xmlns=\"http://maven.apache.org/POM/4.0.0\">\n    <modelVersion>4.0.0</modelVersion>\n    <groupId>decompiled.aetheride</groupId>\n    <artifactId>{}</artifactId>\n    <version>1.0.0</version>\n    <properties>\n        <maven.compiler.source>{}</maven.compiler.source>\n        <maven.compiler.target>{}</maven.compiler.target>\n    </properties>\n</project>\n", base, jdk.major.min(21), jdk.major.min(21)),
    );

    scan_project_tree(&proj_dir)
}
