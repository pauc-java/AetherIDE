/**
 * AetherIDE Core — Real Filesystem & Plugin Project Generator
 */
const fs = require("fs");
const path = require("path");

const IGNORE_DIRS = new Set(["node_modules", ".git", "target", "build", ".gradle", ".idea", "dist", "out"]);
const TEXT_EXTS = new Set([
  ".java", ".kt", ".kts", ".yml", ".yaml", ".xml", ".gradle", ".json", ".js", ".ts",
  ".properties", ".md", ".txt", ".gitignore", ".toml", ".cfg", ".conf", ".sql"
]);

function isTextFile(filename) {
  const lower = filename.toLowerCase();
  if (lower === ".gitignore" || lower === "dockerfile") return true;
  return TEXT_EXTS.has(path.extname(lower));
}

function scanProjectTree(rootDir, maxDepth = 6) {
  const files = {};
  const tree = [];

  function walk(dir, relPrefix, depth) {
    if (depth > maxDepth) return [];
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return [];
    }

    entries.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    const nodes = [];
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        const children = walk(path.join(dir, entry.name), rel, depth + 1);
        nodes.push({ type: "dir", name: entry.name, relPath: rel, children });
      } else {
        if (!isTextFile(entry.name)) continue;
        const fullPath = path.join(dir, entry.name);
        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size > 512 * 1024) continue;
          const content = fs.readFileSync(fullPath, "utf8");
          files[rel] = {
            id: rel,
            name: entry.name,
            relPath: rel,
            fullPath,
            content
          };
          nodes.push({ type: "file", name: entry.name, relPath: rel });
        } catch {
          // skip unreadable file
        }
      }
    }
    return nodes;
  }

  tree.push(...walk(rootDir, "", 0));
  return {
    rootDir,
    projectName: path.basename(rootDir),
    tree,
    files
  };
}

function writeFileOnDisk(rootDir, relPath, content) {
  const safeFull = path.normalize(path.join(rootDir, relPath));
  if (!safeFull.startsWith(path.normalize(rootDir))) {
    throw new Error("Недопустимый путь файла");
  }
  fs.mkdirSync(path.dirname(safeFull), { recursive: true });
  fs.writeFileSync(safeFull, content, "utf8");
  return safeFull;
}

function sanitizeClassName(name) {
  const clean = String(name || "AetherPlugin").replace(/[^A-Za-z0-9]/g, "");
  if (!clean) return "AetherPlugin";
  return clean[0].toUpperCase() + clean.slice(1);
}

function createPluginProject(options) {
  const {
    parentDir,
    pluginName = "AeMyPlugin",
    groupId = "pro.aetherdev.plugin",
    version = "1.0.0",
    author = "Aetherdev.pro",
    javaMajor = 21,
    api = "paper",
    buildSystem = "gradle",
    modules = {}
  } = options;

  const className = sanitizeClassName(pluginName);
  const projectDir = path.join(parentDir, pluginName);
  const pkgPath = groupId.replace(/\./g, "/");
  const javaBase = `src/main/java/${pkgPath}`;
  const resBase = `src/main/resources`;

  fs.mkdirSync(projectDir, { recursive: true });

  const isVelocity = api === "velocity";
  const created = {};

  // 1. Main Plugin Class
  if (isVelocity) {
    created[`${javaBase}/${className}.java`] = `package ${groupId};

import com.google.inject.Inject;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.proxy.ProxyInitializeEvent;
import com.velocitypowered.api.plugin.Plugin;
import com.velocitypowered.api.proxy.ProxyServer;
import org.slf4j.Logger;

@Plugin(
    id = "${pluginName.toLowerCase()}",
    name = "${pluginName}",
    version = "${version}",
    authors = {"${author}"}
)
public class ${className} {

    private final ProxyServer server;
    private final Logger logger;

    @Inject
    public ${className}(ProxyServer server, Logger logger) {
        this.server = server;
        this.logger = logger;
    }

    @Subscribe
    public void onProxyInitialization(ProxyInitializeEvent event) {
        logger.info("${pluginName} успешно запущен на Velocity!");
    }
}
`;
  } else {
    const regLines = [];
    const imports = [`import org.bukkit.plugin.java.JavaPlugin;`];

    if (modules.listener) {
      imports.push(`import ${groupId}.listener.PlayerJoinListener;`);
      regLines.push(`        getServer().getPluginManager().registerEvents(new PlayerJoinListener(this), this);`);
    }
    if (modules.command) {
      imports.push(`import ${groupId}.command.MainCommand;`);
      regLines.push(`        var cmd = getCommand("${pluginName.toLowerCase()}");`);
      regLines.push(`        if (cmd != null) {`);
      regLines.push(`            var executor = new MainCommand(this);`);
      regLines.push(`            cmd.setExecutor(executor);`);
      regLines.push(`            cmd.setTabCompleter(executor);`);
      regLines.push(`        }`);
    }
    if (modules.config) {
      imports.push(`import ${groupId}.config.ConfigManager;`);
    }

    created[`${javaBase}/${className}.java`] = `package ${groupId};

${imports.join("\n")}

public final class ${className} extends JavaPlugin {
${modules.config ? "\n    private ConfigManager configManager;\n" : ""}
    @Override
    public void onEnable() {
        saveDefaultConfig();
${modules.config ? "        this.configManager = new ConfigManager(this);\n" : ""}${regLines.length ? regLines.join("\n") + "\n" : ""}        getLogger().info("${pluginName} v${version} успешно запущен!");
    }

    @Override
    public void onDisable() {
        getLogger().info("${pluginName} отключён.");
    }
${modules.config ? "\n    public ConfigManager getConfigManager() {\n        return configManager;\n    }\n" : ""}}
`;

    // Optional Listener
    if (modules.listener) {
      created[`${javaBase}/listener/PlayerJoinListener.java`] = `package ${groupId}.listener;

import ${groupId}.${className};
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;

public class PlayerJoinListener implements Listener {

    private final ${className} plugin;

    public PlayerJoinListener(${className} plugin) {
        this.plugin = plugin;
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        var player = event.getPlayer();
        plugin.getLogger().info("Игрок вошёл: " + player.getName());
    }
}
`;
    }

    // Optional Command + TabCompleter
    if (modules.command) {
      created[`${javaBase}/command/MainCommand.java`] = `package ${groupId}.command;

import ${groupId}.${className};
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabCompleter;
import java.util.List;

public class MainCommand implements CommandExecutor, TabCompleter {

    private final ${className} plugin;

    public MainCommand(${className} plugin) {
        this.plugin = plugin;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (args.length > 0 && args[0].equalsIgnoreCase("reload")) {
            plugin.reloadConfig();
            sender.sendMessage("${pluginName}: конфигурация перезагружена!");
            return true;
        }
        sender.sendMessage("${pluginName} v${version} — создано в AetherIDE (Aetherdev.pro)");
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (args.length == 1) {
            return List.of("reload", "info");
        }
        return List.of();
    }
}
`;
    }

    // Optional ConfigManager
    if (modules.config) {
      created[`${javaBase}/config/ConfigManager.java`] = `package ${groupId}.config;

import ${groupId}.${className};

public class ConfigManager {

    private final ${className} plugin;

    public ConfigManager(${className} plugin) {
        this.plugin = plugin;
    }

    public String getPrefix() {
        return plugin.getConfig().getString("settings.prefix", "[${pluginName}] ");
    }

    public boolean isDebug() {
        return plugin.getConfig().getBoolean("settings.debug", false);
    }
}
`;
    }

    // Optional GUI Helper
    if (modules.gui) {
      created[`${javaBase}/gui/MenuHelper.java`] = `package ${groupId}.gui;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;

public final class MenuHelper {

    public static void openMainMenu(Player player) {
        Inventory inv = Bukkit.createInventory(null, 27, "${pluginName} — Меню");
        ItemStack icon = new ItemStack(Material.DIAMOND);
        ItemMeta meta = icon.getItemMeta();
        if (meta != null) {
            meta.setDisplayName("Настройки плагина");
            icon.setItemMeta(meta);
        }
        inv.setItem(13, icon);
        player.openInventory(inv);
    }
}
`;
    }

    // plugin.yml & config.yml
    created[`${resBase}/plugin.yml`] = `name: ${pluginName}
version: ${version}
main: ${groupId}.${className}
api-version: "1.21"
author: ${author}
website: https://aetherdev.pro
${modules.command ? `commands:\n  ${pluginName.toLowerCase()}:\n    description: Основная команда ${pluginName}\n    permission: ${pluginName.toLowerCase()}.admin\n` : ""}`;

    created[`${resBase}/config.yml`] = `# Конфигурация ${pluginName} — Aetherdev.pro
settings:
  prefix: "<gradient:#93c5fd:#5b8def>${pluginName}</gradient> » "
  debug: false
`;
  }

  // 2. Build Configs (Maven or Gradle)
  if (buildSystem === "maven") {
    const repoUrl = api === "spigot"
      ? "https://hub.spigotmc.org/nexus/content/repositories/snapshots/"
      : "https://repo.papermc.io/repository/maven-public/";
    const depBlock = isVelocity
      ? `        <dependency>\n            <groupId>com.velocitypowered</groupId>\n            <artifactId>velocity-api</artifactId>\n            <version>3.4.0-SNAPSHOT</version>\n            <scope>provided</scope>\n        </dependency>`
      : api === "spigot"
      ? `        <dependency>\n            <groupId>org.spigotmc</groupId>\n            <artifactId>spigot-api</artifactId>\n            <version>1.21.4-R0.1-SNAPSHOT</version>\n            <scope>provided</scope>\n        </dependency>`
      : `        <dependency>\n            <groupId>io.papermc.paper</groupId>\n            <artifactId>paper-api</artifactId>\n            <version>1.21.4-R0.1-SNAPSHOT</version>\n            <scope>provided</scope>\n        </dependency>`;

    created["pom.xml"] = `<project xmlns="http://maven.apache.org/POM/4.0.0">
    <modelVersion>4.0.0</modelVersion>

    <groupId>${groupId}</groupId>
    <artifactId>${pluginName}</artifactId>
    <version>${version}</version>

    <properties>
        <maven.compiler.source>${javaMajor}</maven.compiler.source>
        <maven.compiler.target>${javaMajor}</maven.compiler.target>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>

    <repositories>
        <repository>
            <id>plugin-repo</id>
            <url>${repoUrl}</url>
        </repository>
    </repositories>

    <dependencies>
${depBlock}
    </dependencies>
</project>
`;
  } else {
    const depLine = isVelocity
      ? `compileOnly 'com.velocitypowered:velocity-api:3.4.0-SNAPSHOT'`
      : api === "spigot"
      ? `compileOnly 'org.spigotmc:spigot-api:1.21.4-R0.1-SNAPSHOT'`
      : `compileOnly 'io.papermc.paper:paper-api:1.21.4-R0.1-SNAPSHOT'`;

    created["settings.gradle"] = `rootProject.name = '${pluginName}'

pluginManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
}
`;
    created["build.gradle"] = `plugins {
    id 'java'
}

group = '${groupId}'
version = '${version}'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(${javaMajor})
    }
}

repositories {
    mavenCentral()
    maven { url = 'https://repo.papermc.io/repository/maven-public/' }
    maven { url = 'https://hub.spigotmc.org/nexus/content/repositories/snapshots/' }
}

dependencies {
    ${depLine}
}
`;
  }

  created[".gitignore"] = `build/\ntarget/\n.gradle/\n.idea/\n*.iml\n`;

  for (const [rel, body] of Object.entries(created)) {
    writeFileOnDisk(projectDir, rel, body);
  }

  return scanProjectTree(projectDir);
}

module.exports = {
  scanProjectTree,
  writeFileOnDisk,
  createPluginProject
};
