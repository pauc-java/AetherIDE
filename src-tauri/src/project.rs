use regex::{Regex, RegexBuilder};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

const IGNORE_DIRS: &[&str] = &[
    "node_modules", ".git", "target", "build", ".gradle", ".idea", "dist", "out", "src-tauri",
];

const TEXT_EXTS: &[&str] = &[
    "java", "kt", "kts", "yml", "yaml", "xml", "gradle", "json", "js", "ts",
    "properties", "md", "txt", "toml", "cfg", "conf", "sql",
];

fn is_text_file(name: &str) -> bool {
    let lower = name.to_lowercase();
    if lower == ".gitignore" || lower == "dockerfile" {
        return true;
    }
    Path::new(&lower)
        .extension()
        .and_then(|e| e.to_str())
        .map(|ext| TEXT_EXTS.contains(&ext))
        .unwrap_or(false)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeNode {
    #[serde(rename = "type")]
    pub node_type: String,
    pub name: String,
    pub rel_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<TreeNode>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectFile {
    pub id: String,
    pub name: String,
    pub rel_path: String,
    pub full_path: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectData {
    pub root_dir: String,
    pub project_name: String,
    pub tree: Vec<TreeNode>,
    pub files: HashMap<String, ProjectFile>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub used_fallback: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fallback_notice: Option<String>,
}

fn walk_tree(dir: &Path, root: &Path, depth: usize, files: &mut HashMap<String, ProjectFile>) -> Vec<TreeNode> {
    if depth > 6 {
        return Vec::new();
    }
    let mut entries: Vec<_> = match fs::read_dir(dir) {
        Ok(rd) => rd.flatten().collect(),
        Err(_) => return Vec::new(),
    };
    entries.sort_by(|a, b| {
        let ad = a.file_type().map(|t| t.is_dir()).unwrap_or(false);
        let bd = b.file_type().map(|t| t.is_dir()).unwrap_or(false);
        bd.cmp(&ad).then_with(|| a.file_name().cmp(&b.file_name()))
    });

    let mut nodes = Vec::new();
    for e in entries {
        let name = e.file_name().to_string_lossy().to_string();
        let path = e.path();
        let rel = path
            .strip_prefix(root)
            .unwrap_or(&path)
            .to_string_lossy()
            .replace('\\', "/");

        if path.is_dir() {
            if IGNORE_DIRS.contains(&name.as_str()) {
                continue;
            }
            let children = walk_tree(&path, root, depth + 1, files);
            nodes.push(TreeNode {
                node_type: "dir".into(),
                name,
                rel_path: rel,
                children: Some(children),
            });
        } else if is_text_file(&name) {
            if let Ok(meta) = fs::metadata(&path) {
                if meta.len() > 512 * 1024 {
                    continue;
                }
            }
            if let Ok(content) = fs::read_to_string(&path) {
                files.insert(
                    rel.clone(),
                    ProjectFile {
                        id: rel.clone(),
                        name: name.clone(),
                        rel_path: rel.clone(),
                        full_path: path.to_string_lossy().to_string(),
                        content,
                    },
                );
                nodes.push(TreeNode {
                    node_type: "file".into(),
                    name,
                    rel_path: rel,
                    children: None,
                });
            }
        }
    }
    nodes
}

pub fn scan_project_tree(root_dir: &Path) -> Result<ProjectData, String> {
    if !root_dir.exists() {
        return Err("Папка проекта не найдена".into());
    }
    let mut files = HashMap::new();
    let tree = walk_tree(root_dir, root_dir, 0, &mut files);
    let project_name = root_dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "Project".into());
    Ok(ProjectData {
        root_dir: root_dir.to_string_lossy().to_string(),
        project_name,
        tree,
        files,
        used_fallback: None,
        fallback_notice: None,
    })
}

pub fn write_file_on_disk(root_dir: &Path, rel_path: &str, content: &str) -> Result<String, String> {
    let clean_rel = rel_path.replace('\\', "/");
    if clean_rel.contains("..") {
        return Err("Недопустимый путь файла".into());
    }
    let dest = root_dir.join(&clean_rel);
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&dest, content).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().to_string())
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginModules {
    #[serde(default)]
    pub command: bool,
    #[serde(default)]
    pub listener: bool,
    #[allow(dead_code)]
    #[serde(default)]
    pub config: bool,
    #[serde(default)]
    pub gui: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatePluginOpts {
    pub parent_dir: Option<String>,
    pub plugin_name: Option<String>,
    pub group_id: Option<String>,
    pub version: Option<String>,
    pub author: Option<String>,
    pub java_major: Option<u32>,
    pub api: Option<String>,
    pub build_system: Option<String>,
    pub modules: Option<PluginModules>,
}

fn sanitize_class_name(raw: &str) -> String {
    let clean: String = raw.chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    if clean.is_empty() {
        return "AetherPlugin".into();
    }
    let mut chars = clean.chars();
    let first = chars.next().unwrap().to_ascii_uppercase();
    format!("{}{}", first, chars.as_str())
}

pub fn create_plugin_project(opts: CreatePluginOpts, fallback_dir: &Path) -> Result<ProjectData, String> {
    let plugin_name = opts.plugin_name.unwrap_or_else(|| "AeWinterCore".into());
    let group_id = opts.group_id.unwrap_or_else(|| "pro.aetherdev.plugin".into());
    let version = opts.version.unwrap_or_else(|| "1.0.0".into());
    let author = opts.author.unwrap_or_else(|| "Aetherdev.pro".into());
    let java_major = opts.java_major.unwrap_or(21);
    let api = opts.api.unwrap_or_else(|| "paper".into());
    let build_sys = opts.build_system.unwrap_or_else(|| "gradle".into());
    let mods = opts.modules.unwrap_or(PluginModules {
        command: true,
        listener: true,
        config: true,
        gui: true,
    });

    let requested = opts
        .parent_dir
        .map(PathBuf::from)
        .unwrap_or_else(|| fallback_dir.to_path_buf());

    let (parent_dir, used_fallback, notice) = match fs::create_dir_all(&requested).and_then(|_| {
        let probe = requested.join(".aether-probe");
        fs::write(&probe, "ok")?;
        let _ = fs::remove_file(&probe);
        Ok(())
    }) {
        Ok(_) => (requested, false, None),
        Err(_) => {
            fs::create_dir_all(fallback_dir).map_err(|e| e.to_string())?;
            (
                fallback_dir.to_path_buf(),
                true,
                Some(format!(
                    "Windows ограничил запись в системную папку — проект создан в {}",
                    fallback_dir.display()
                )),
            )
        }
    };

    let class_name = sanitize_class_name(&plugin_name);
    let proj_dir = parent_dir.join(&plugin_name);
    fs::create_dir_all(&proj_dir).map_err(|e| e.to_string())?;
    let pkg_path = group_id.replace('.', "/");
    let java_base = format!("src/main/java/{}", pkg_path);
    let res_base = "src/main/resources";

    let mut imports = vec!["import org.bukkit.plugin.java.JavaPlugin;".to_string()];
    let mut reg_lines = Vec::new();
    if mods.listener {
        imports.push(format!("import {}.listener.PlayerJoinListener;", group_id));
        reg_lines.push("        getServer().getPluginManager().registerEvents(new PlayerJoinListener(this), this);".to_string());
    }
    if mods.command {
        imports.push(format!("import {}.command.MainCommand;", group_id));
        reg_lines.push(format!("        var cmd = getCommand(\"{}\");", plugin_name.to_lowercase()));
        reg_lines.push("        if (cmd != null) { var ex = new MainCommand(this); cmd.setExecutor(ex); cmd.setTabCompleter(ex); }".to_string());
    }

    let main_java = format!(
        "package {group_id};\n\n{}\n\npublic final class {class_name} extends JavaPlugin {{\n\n    @Override\n    public void onEnable() {{\n        saveDefaultConfig();\n{}\n        getLogger().info(\"{plugin_name} v{version} запущен!\");\n    }}\n\n    @Override\n    public void onDisable() {{\n        getLogger().info(\"{plugin_name} отключён.\");\n    }}\n}}\n",
        imports.join("\n"),
        reg_lines.join("\n")
    );
    write_file_on_disk(&proj_dir, &format!("{}/{}.java", java_base, class_name), &main_java)?;

    if mods.listener {
        let code = format!(
            "package {group_id}.listener;\n\nimport {group_id}.{class_name};\nimport org.bukkit.event.EventHandler;\nimport org.bukkit.event.Listener;\nimport org.bukkit.event.player.PlayerJoinEvent;\n\npublic class PlayerJoinListener implements Listener {{\n    private final {class_name} plugin;\n    public PlayerJoinListener({class_name} plugin) {{ this.plugin = plugin; }}\n\n    @EventHandler\n    public void onJoin(PlayerJoinEvent event) {{\n        plugin.getLogger().info(\"Игрок вошёл: \" + event.getPlayer().getName());\n    }}\n}}\n"
        );
        write_file_on_disk(&proj_dir, &format!("{}/listener/PlayerJoinListener.java", java_base), &code)?;
    }

    if mods.command {
        let code = format!(
            "package {group_id}.command;\n\nimport {group_id}.{class_name};\nimport org.bukkit.command.*;\nimport java.util.List;\n\npublic class MainCommand implements CommandExecutor, TabCompleter {{\n    private final {class_name} plugin;\n    public MainCommand({class_name} plugin) {{ this.plugin = plugin; }}\n\n    @Override\n    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {{\n        if (args.length > 0 && args[0].equalsIgnoreCase(\"reload\")) {{\n            plugin.reloadConfig();\n            sender.sendMessage(\"{plugin_name}: конфиг перезагружен.\");\n            return true;\n        }}\n        sender.sendMessage(\"{plugin_name} v{version} — AetherIDE (Aetherdev.pro)\");\n        return true;\n    }}\n\n    @Override\n    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {{\n        return args.length == 1 ? List.of(\"reload\", \"info\") : List.of();\n    }}\n}}\n"
        );
        write_file_on_disk(&proj_dir, &format!("{}/command/MainCommand.java", java_base), &code)?;
    }

    if mods.gui {
        let code = format!(
            "package {group_id}.gui;\n\nimport org.bukkit.Bukkit;\nimport org.bukkit.Material;\nimport org.bukkit.entity.Player;\nimport org.bukkit.inventory.Inventory;\nimport org.bukkit.inventory.ItemStack;\nimport org.bukkit.inventory.meta.ItemMeta;\n\npublic final class MenuHelper {{\n    public static void openMainMenu(Player player) {{\n        Inventory inv = Bukkit.createInventory(null, 27, \"{plugin_name} — Меню\");\n        ItemStack item = new ItemStack(Material.DIAMOND);\n        ItemMeta meta = item.getItemMeta();\n        if (meta != null) {{ meta.setDisplayName(\"Настройки\"); item.setItemMeta(meta); }}\n        inv.setItem(13, item);\n        player.openInventory(inv);\n    }}\n}}\n"
        );
        write_file_on_disk(&proj_dir, &format!("{}/gui/MenuHelper.java", java_base), &code)?;
    }

    let cmd_block = if mods.command {
        format!("commands:\n  {}:\n    description: Основная команда {}\n", plugin_name.to_lowercase(), plugin_name)
    } else {
        String::new()
    };
    write_file_on_disk(
        &proj_dir,
        &format!("{}/plugin.yml", res_base),
        &format!("name: {plugin_name}\nversion: {version}\nmain: {group_id}.{class_name}\napi-version: \"1.21\"\nauthor: {author}\nwebsite: https://aetherdev.pro\n{cmd_block}"),
    )?;
    write_file_on_disk(
        &proj_dir,
        &format!("{}/config.yml", res_base),
        &format!("# {plugin_name} config — Aetherdev.pro\nsettings:\n  prefix: \"[{plugin_name}] \"\n  debug: false\n"),
    )?;

    if build_sys == "maven" {
        let dep = if api == "spigot" {
            "org.spigotmc:spigot-api"
        } else {
            "io.papermc.paper:paper-api"
        };
        let parts: Vec<&str> = dep.split(':').collect();
        write_file_on_disk(
            &proj_dir,
            "pom.xml",
            &format!("<project xmlns=\"http://maven.apache.org/POM/4.0.0\">\n    <modelVersion>4.0.0</modelVersion>\n    <groupId>{group_id}</groupId>\n    <artifactId>{plugin_name}</artifactId>\n    <version>{version}</version>\n    <properties>\n        <maven.compiler.source>{java_major}</maven.compiler.source>\n        <maven.compiler.target>{java_major}</maven.compiler.target>\n        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>\n    </properties>\n    <dependencies>\n        <dependency>\n            <groupId>{}</groupId>\n            <artifactId>{}</artifactId>\n            <version>1.21.4-R0.1-SNAPSHOT</version>\n            <scope>provided</scope>\n        </dependency>\n    </dependencies>\n</project>\n", parts[0], parts[1]),
        )?;
    } else {
        write_file_on_disk(
            &proj_dir,
            "settings.gradle",
            &format!("rootProject.name = '{plugin_name}'\n"),
        )?;
        write_file_on_disk(
            &proj_dir,
            "build.gradle",
            &format!("plugins {{ id 'java' }}\ngroup = '{group_id}'\nversion = '{version}'\njava {{ toolchain {{ languageVersion = JavaLanguageVersion.of({java_major}) }} }}\nrepositories {{ mavenCentral(); maven {{ url = 'https://repo.codemc.io/repository/nms/' }} }}\ndependencies {{ compileOnly 'org.spigotmc:spigot-api:1.21.4-R0.1-SNAPSHOT' }}\n"),
        )?;
    }

    let mut data = scan_project_tree(&proj_dir)?;
    data.used_fallback = Some(used_fallback);
    data.fallback_notice = notice;
    Ok(data)
}

// -------------------- FAST RUST RENAMER --------------------
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenamePreview {
    pub total_matches: usize,
    pub affected_files: Vec<serde_json::Value>,
    pub renamed_files: Vec<serde_json::Value>,
}

fn build_rename_regex(old_name: &str, match_case: bool, whole_word: bool) -> Result<Regex, String> {
    let esc = regex::escape(old_name.trim());
    let pat = if whole_word { format!(r"\b{}\b", esc) } else { esc };
    RegexBuilder::new(&pat)
        .case_insensitive(!match_case)
        .build()
        .map_err(|e| e.to_string())
}

pub fn preview_rename_in_memory(
    files: &HashMap<String, String>,
    old_name: &str,
    new_name: &str,
    match_case: bool,
    whole_word: bool,
) -> RenamePreview {
    let from = old_name.trim();
    let to = new_name.trim();
    if from.is_empty() || to.is_empty() || from == to {
        return RenamePreview { total_matches: 0, affected_files: vec![], renamed_files: vec![] };
    }
    let re = match build_rename_regex(from, match_case, whole_word) {
        Ok(r) => r,
        Err(_) => return RenamePreview { total_matches: 0, affected_files: vec![], renamed_files: vec![] },
    };
    let mut total = 0;
    let mut affected = Vec::new();
    let mut renamed = Vec::new();
    for (id, content) in files {
        let cnt = re.find_iter(content).count();
        if cnt > 0 {
            total += cnt;
            affected.push(serde_json::json!({ "file": id, "matches": cnt }));
        }
        let base = Path::new(id).file_name().and_then(|s| s.to_str()).unwrap_or("");
        if base == format!("{}.java", from) || base == format!("{}.kt", from) {
            renamed.push(serde_json::json!({ "from": id, "to": id.replace(from, to) }));
        }
    }
    RenamePreview { total_matches: total, affected_files: affected, renamed_files: renamed }
}

pub fn apply_rename_on_disk(
    root_dir: &Path,
    old_name: &str,
    new_name: &str,
    rename_files: bool,
    match_case: bool,
    whole_word: bool,
) -> Result<serde_json::Value, String> {
    let from = old_name.trim();
    let to = new_name.trim();
    if from.is_empty() || to.is_empty() || from == to {
        return Err("Укажите старое и новое название".into());
    }
    let re = build_rename_regex(from, match_case, whole_word)?;
    let mut replaced_occurrences = 0usize;
    let mut updated_files_count = 0usize;
    let mut renamed_paths = Vec::new();

    for entry in WalkDir::new(root_dir).into_iter().filter_entry(|e| {
        !e.file_type().is_dir() || !IGNORE_DIRS.contains(&e.file_name().to_str().unwrap_or(""))
    }) {
        let entry = match entry { Ok(e) => e, Err(_) => continue };
        if !entry.file_type().is_file() { continue; }
        let path = entry.path();
        let name = path.file_name().and_then(|s| s.to_str()).unwrap_or("");
        if !is_text_file(name) { continue; }
        if let Ok(content) = fs::read_to_string(path) {
            let cnt = re.find_iter(&content).count();
            if cnt > 0 {
                let updated = re.replace_all(&content, to);
                fs::write(path, updated.as_ref()).map_err(|e| e.to_string())?;
                replaced_occurrences += cnt;
                updated_files_count += 1;
            }
        }
        if rename_files && (name == format!("{}.java", from) || name == format!("{}.kt", from)) {
            let next = path.with_file_name(name.replace(from, to));
            if !next.exists() {
                fs::rename(path, &next).map_err(|e| e.to_string())?;
                renamed_paths.push(serde_json::json!({
                    "from": path.to_string_lossy(),
                    "to": next.to_string_lossy()
                }));
            }
        }
    }

    let project = scan_project_tree(root_dir)?;
    Ok(serde_json::json!({
        "replacedOccurrences": replaced_occurrences,
        "updatedFilesCount": updated_files_count,
        "renamedPaths": renamed_paths,
        "project": project
    }))
}
