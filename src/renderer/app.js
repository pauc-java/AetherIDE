/* ============================================================
   AetherIDE v1.5.0 — Native Rust Studio Edition (Aetherdev.pro)
   - Native Rust / Tauri v2 Desktop Engine (~8 MB, instant startup) + Electron/Android support
   - Real .JAR Plugin Builder (JDK javac + cached Spigot/Adventure SDK + native ZIP JAR)
   - Full .JAR Decompiler (Auto-CFR 0.152, Package Tree, Resource Viewer, Project Export) & Antivirus
   - Pro Minecraft GUI Studio (46 Materials, 7 ItemFlags, Enchants, Lore, Actions, Java + YAML)
   - 105 TikTok & YouTube Hits + Online Song Search + 24/7 Live Radio (Zero Registration)
   ============================================================ */

(function () {
  "use strict";

  // Desktop Electron API or Android/Mobile WebView standalone fallback
  const mobileGhFetch = async (method, apiPath, token, body) => {
    const res = await fetch(`https://api.github.com${apiPath}`, {
      method,
      headers: {
        Accept: "application/vnd.github+json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `GitHub HTTP ${res.status}`);
    return data;
  };

  const mobileFallbackAPI = {
    isDesktop: false,
    platform: "android",
    window: { minimize() {}, maximize() {}, close() {} },
    system: {
      async getJdks() {
        return { platform: "android", defaultProjectsDir: "AetherIDE/Projects", jdks: [{ id: "android-21", major: 21, version: "21 (Mobile Target)", label: "Java 21 (Mobile)", home: "Android Storage", isDefault: true }] };
      }
    },
    fs: {
      async pickFolder() { return "AetherIDE/Projects"; },
      async openFolder() { notify("На Android проекты сохраняются автоматически во внутренней памяти."); return null; },
      async saveFile() { return { saved: true }; },
      async createPlugin(opts) {
        const cls = (opts.pluginName || "AeMobilePlugin").replace(/[^A-Za-z0-9]/g, "") || "AeMobilePlugin";
        const pkg = opts.groupId || "pro.aetherdev.mobile";
        const files = {};
        files[`src/main/java/${pkg.replace(/\./g, "/")}/${cls}.java`] = {
          name: `${cls}.java`,
          content: `package ${pkg};\n\nimport org.bukkit.plugin.java.JavaPlugin;\n\npublic final class ${cls} extends JavaPlugin {\n    @Override\n    public void onEnable() {\n        getLogger().info("${opts.pluginName} запущен! (создано в AetherIDE Mobile)");\n    }\n}\n`
        };
        files["src/main/resources/plugin.yml"] = {
          name: "plugin.yml",
          content: `name: ${opts.pluginName}\nversion: ${opts.version}\nmain: ${pkg}.${cls}\napi-version: "1.21"\nauthor: ${opts.author}\n`
        };
        files["settings.gradle"] = { name: "settings.gradle", content: `rootProject.name = '${opts.pluginName}'\n` };
        return { rootDir: `Android/${opts.pluginName}`, projectName: opts.pluginName, tree: null, files };
      }
    },
    build: {
      async sdkStatus() { return { sdk: { ready: false, present: 0, total: 12 }, tools: {} }; },
      async ensureSdk() { return { ready: false, present: 0, total: 12 }; },
      async run() {
        return {
          success: true,
          engine: "Mobile Analyzer",
          logs: ["> AetherBuild Mobile: синтаксический анализ Java/YAML/XML выполнен. Полная компиляция .jar доступна на ПК (Windows/Linux/macOS)."],
          errors: [],
          outputJarPath: null
        };
      },
      showInFolder() {},
      onLog() {}
    },
    github: {
      async status() {
        const tok = localStorage.getItem("aether_gh_token");
        if (!tok) return { connected: false, user: null, repos: [] };
        try {
          const u = await mobileGhFetch("GET", "/user", tok);
          const repos = await mobileGhFetch("GET", "/user/repos?sort=updated&per_page=8", tok).catch(() => []);
          return {
            connected: true, method: "token",
            user: { login: u.login, name: u.name || u.login, avatarUrl: u.avatar_url, publicRepos: u.public_repos },
            repos: repos.map((r) => ({ name: r.name, private: r.private, url: r.html_url }))
          };
        } catch { return { connected: false, user: null, repos: [] }; }
      },
      async connectToken(tok) {
        await mobileGhFetch("GET", "/user", tok);
        localStorage.setItem("aether_gh_token", tok);
        return this.status();
      },
      async disconnect() { localStorage.removeItem("aether_gh_token"); return { connected: false, user: null, repos: [] }; },
      async publish({ repoName, description, isPrivate }) {
        const tok = localStorage.getItem("aether_gh_token");
        if (!tok) throw new Error("Подключите GitHub Token");
        const repo = await mobileGhFetch("POST", "/user/repos", tok, { name: repoName, description, private: isPrivate, auto_init: true });
        return { success: true, repoUrl: repo.html_url, fullName: repo.full_name };
      },
      async push() { return { pushed: true, message: "Сохранено в мобильной сессии" }; }
    },
    rename: {
      async preview({ files, oldName, newName, matchCase, wholeWord }) {
        const from = String(oldName || "").trim();
        const to = String(newName || "").trim();
        if (!from || !to || from === to) return { totalMatches: 0, affectedFiles: [], renamedFiles: [] };
        const esc = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(wholeWord ? `\\b${esc}\\b` : esc, matchCase ? "g" : "gi");
        let totalMatches = 0;
        const affectedFiles = [];
        const renamedFiles = [];
        for (const [id, content] of Object.entries(files || {})) {
          const cnt = (String(content).match(re) || []).length;
          if (cnt) { totalMatches += cnt; affectedFiles.push({ file: id, matches: cnt }); }
          if (id.endsWith(`${from}.java`) || id.endsWith(`${from}.kt`)) renamedFiles.push({ from: id, to: id.replace(from, to) });
        }
        return { totalMatches, affectedFiles, renamedFiles };
      },
      async applyDisk() { throw new Error("Переименование на диске доступно на ПК"); }
    },
    jar: {
      async pickAndInspect() { notify("Декомпиляция .jar доступна на ПК (Windows/Linux/macOS)"); return null; },
      async scanFile() { notify("Проверка .jar доступна на ПК, проверьте текущий проект ниже!"); return null; },
      async scanProject(filesMap) {
        const findings = [];
        const rules = [
          { id: "force-op", severity: "critical", weight: 35, title: "Подозрение на Force-OP", re: /setOp\s*\(\s*true\s*\)/i, desc: "Найдена принудительная выдача OP." },
          { id: "rce", severity: "critical", weight: 40, title: "Запуск команд ОС (RCE)", re: /Runtime\.getRuntime\(\)\.exec|ProcessBuilder/i, desc: "Опасный запуск системных процессов." },
          { id: "webhook", severity: "high", weight: 28, title: "Discord / Telegram Webhook", re: /discord(?:app)?\.com\/api\/webhooks|api\.telegram\.org\/bot/i, desc: "Найдена ссылка вебхука." }
        ];
        for (const [id, content] of Object.entries(filesMap || {})) {
          for (const r of rules) {
            if (r.re.test(String(content))) findings.push({ ruleId: r.id, severity: r.severity, weight: r.weight, title: r.title, desc: r.desc, location: id });
          }
        }
        const riskScore = Math.min(100, findings.reduce((a, b) => a + b.weight, 0));
        return { targetName: "Текущий проект", scannedFiles: Object.keys(filesMap || {}).length, totalClasses: 0, riskScore, verdict: riskScore >= 40 ? "ОПАСНО (угроза)" : riskScore >= 15 ? "ПОДОЗРИТЕЛЬНО" : "БЕЗОПАСЕН", status: riskScore >= 40 ? "danger" : riskScore >= 15 ? "warn" : "safe", findings };
      },
      async decompileClass() { throw new Error("Декомпиляция доступна на ПК"); },
      async downloadCfr() { throw new Error("Загрузка CFR доступна на ПК"); }
    },
    server: {
      async pickAndInspect() { notify("Менеджер локального сервера доступен на ПК (Windows/Linux/macOS)"); return null; },
      onLog() {}, onExit() {}
    },
    music: { async pickTracks() { return []; } },
    update: {
      async check() {
        const cur = "1.5.0";
        const cmp = (a, b) => {
          const pa = String(a).replace(/^v/i, "").split(".").map(Number);
          const pb = String(b).replace(/^v/i, "").split(".").map(Number);
          for (let i = 0; i < 3; i++) {
            if ((pa[i] || 0) > (pb[i] || 0)) return 1;
            if ((pa[i] || 0) < (pb[i] || 0)) return -1;
          }
          return 0;
        };
        try {
          const r = await fetch("https://api.github.com/repos/pauc-java/AetherIDE/releases/latest");
          if (r.ok) {
            const rel = await r.json();
            const latest = String(rel.tag_name || cur).replace(/^v/i, "");
            const apk = (rel.assets || []).find((a) => /\.apk$/i.test(a.name));
            return {
              currentVersion: cur,
              latestVersion: latest,
              tag: rel.tag_name || `v${latest}`,
              notes: String(rel.body || "").split(/\r?\n/).map((l) => l.replace(/^[-*•#\s]+/, "").trim()).filter((l) => l.length > 4).slice(0, 6),
              downloadUrl: (apk && apk.browser_download_url) || rel.html_url || "https://github.com/pauc-java/AetherIDE/releases",
              assetUrl: apk ? apk.browser_download_url : null,
              assetName: apk ? apk.name : null,
              updateAvailable: cmp(latest, cur) > 0
            };
          }
        } catch {}
        try {
          const r2 = await fetch("https://raw.githubusercontent.com/pauc-java/AetherIDE/main/updates/latest.json");
          if (r2.ok) {
            const m = await r2.json();
            const latest = m.version || cur;
            return {
              currentVersion: cur,
              latestVersion: latest,
              tag: m.tag || `v${latest}`,
              notes: m.notes || [],
              downloadUrl: `https://github.com/pauc-java/AetherIDE/releases/download/v${latest}/AetherIDE-${latest}-Android.apk`,
              updateAvailable: cmp(latest, cur) > 0
            };
          }
        } catch {}
        return { currentVersion: cur, latestVersion: cur, updateAvailable: false };
      },
      async install({ assetUrl, downloadUrl }) {
        window.open(assetUrl || downloadUrl, "_blank");
        return { launched: false };
      },
      onProgress() {}
    },
    openExternal(url) { window.open(url, "_blank"); }
  };

  const api = window.aetherAPI || mobileFallbackAPI;
  const Analyzer = window.AetherAnalyzer;
  const Wiki = window.AetherWiki;
  const Assist = window.AetherAssist;
  const Wave = window.AetherWave;
  const MusicMeta = window.AetherMusicMeta;
  const GuiStudio = window.AetherGuiStudio;
  const Extras = window.AetherExtras;

  const INITIAL_FILES = {
    "src/main/java/aether/dev/pro/AeFunSettings.java": {
      id: "src/main/java/aether/dev/pro/AeFunSettings.java",
      name: "AeFunSettings.java",
      lang: "java",
      icon: "J",
      iconClass: "ico-java",
      dirty: false,
      content: `package aether.dev.pro;

import org.bukkit.plugin.java.JavaPlugin;

public final class AeFunSettings extends JavaPlugin {

    @Override
    public void onEnable() {
        this.getLogger().info("AeFunSettings успешно запущен!");
        // TODO: подключить модули из config.yml

        getServer().getPluginManager().registerEvents(
            new SettingsListener(this), this
        );
    }

    @Override
    public void onDisable() {
        this.getLogger().info("AeFunSettings отключен.");
    }
}
`
    },
    "src/main/java/aether/dev/pro/SettingsListener.java": {
      id: "src/main/java/aether/dev/pro/SettingsListener.java",
      name: "SettingsListener.java",
      lang: "java",
      icon: "J",
      iconClass: "ico-java",
      dirty: false,
      content: `package aether.dev.pro;

import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;

public class SettingsListener implements Listener {

    private final AeFunSettings plugin;

    public SettingsListener(AeFunSettings plugin) {
        this.plugin = plugin;
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        plugin.getLogger().info("Игрок подключился: " + event.getPlayer().getName());
    }
}
`
    },
    "src/main/resources/config.yml": {
      id: "src/main/resources/config.yml",
      name: "config.yml",
      lang: "yaml",
      icon: "≡",
      iconClass: "ico-yml",
      dirty: false,
      content: `# Конфигурация AeFunSettings — Aetherdev.pro
settings:
  prefix: "<gradient:#93c5fd:#5b8def>Aether</gradient> » "
  winter-mode: true
  auto-save-minutes: 5

messages:
  reloaded: "Конфигурация успешно перезагружена."
`
    },
    "src/main/resources/plugin.yml": {
      id: "src/main/resources/plugin.yml",
      name: "plugin.yml",
      lang: "yaml",
      icon: "≡",
      iconClass: "ico-yml",
      dirty: false,
      content: `name: AeFunSettings
version: 1.0.0
main: aether.dev.pro.AeFunSettings
api-version: "1.21"
author: Aetherdev.pro
commands:
  aefun:
    description: Меню настроек AeFunSettings
`
    },
    "pom.xml": {
      id: "pom.xml",
      name: "pom.xml",
      lang: "xml",
      icon: "M",
      iconClass: "ico-xml",
      dirty: false,
      content: `<project xmlns="http://maven.apache.org/POM/4.0.0">
    <modelVersion>4.0.0</modelVersion>

    <groupId>aether.dev.pro</groupId>
    <artifactId>AeFunSettings</artifactId>
    <version>1.0.0</version>

    <properties>
        <maven.compiler.source>21</maven.compiler.source>
        <maven.compiler.target>21</maven.compiler.target>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>
</project>
`
    },
    "settings.gradle": {
      id: "settings.gradle",
      name: "settings.gradle",
      lang: "gradle",
      icon: "G",
      iconClass: "ico-gradle",
      dirty: false,
      content: `rootProject.name = 'AeFunSettings'

pluginManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
}
`
    }
  };

  // -------------------- STATE --------------------
  const state = {
    rootDir: null,
    defaultProjectsDir: "C:\\Program Files\\AetherIDE\\Projects",
    projectName: "AeFunSettings",
    files: { ...INITIAL_FILES },
    tree: null,
    view: "explorer",
    openTabs: [
      "src/main/java/aether/dev/pro/AeFunSettings.java",
      "src/main/resources/config.yml",
      "pom.xml",
      "settings.gradle"
    ],
    activeTab: "src/main/java/aether/dev/pro/AeFunSettings.java",
    activeLine: 1,
    activeCol: 1,
    dockTab: "terminal",
    winterMode: false,
    workMode: localStorage.getItem("aether_work_mode") || "work",
    skillLevel: localStorage.getItem("aether_skill_level") || "intermediate",
    isBuilding: false,
    buildMode: "auto",
    sdkStatus: { ready: false, present: 0, total: 12 },
    lastBuiltJar: null,
    lastBuiltJarSize: 0,
    explorerTab: "files",
    secTab: "classes",
    jarSearch: "",
    musicTab: "chart",
    musicCat: "tiktok",
    musicQuery: "",
    musicRadioTag: "phonk",
    helpersTab: "wiki",
    jdks: [],
    selectedJdk: null,
    jarReport: null,
    virusReport: null,
    serverInfo: null,
    serverRunning: false,
    hasCfr: false,
    fontSize: 13.3,
    showMinimap: true,
    autoCloseBrackets: true,
    bookmarks: {},
    keySound: localStorage.getItem("aether_keysound") || "off",
    bannerSlide: 0,
    sessionSec: 0,
    typedChars: 0,
    pomodoro: { active: false, leftSec: 1500 },
    motd: {
      l1: "&#93c5fd&lAETHERDEV &8» &fСервер &b1.21.4 &7[Онлайн]",
      l2: "&#5b8def✦ &7Плагины и сборки • &faetherdev.pro"
    },
    wikiQuery: "",
    wikiCategory: "Все",
    activeWikiArticle: null,
    showWelcome: false,
    github: { connected: false, user: null, repos: [], loading: true },
    mm: { text: "AetherIDE • Aetherdev.pro", c1: "#e2e8f0", c2: "#5b8def", bold: true },
    guiPro: GuiStudio ? GuiStudio.createDefaultState() : null,
    projectConfig: { name: "AeFunSettings", groupId: "aether.dev.pro", version: "1.0.0", javaMajor: 21, api: "paper" },
    diagnosticsByFile: {},
    buildErrors: [],
    terminalEntries: [
      { type: "info", text: `AetherIDE v1.5.0 — ${api && api.isRustNative ? "Native Rust Engine" : "Official Studio Edition"} (Aetherdev.pro)` },
      { type: "dim", text: "Нажмите «▶ Собрать .jar» для реальной компиляции или логотип AetherIDE для стартового экрана." }
    ],
    updateInfo: null,
    currentVersion: "1.5.0",
    callPopup: { open: false, items: [], selected: 0, title: "Помощь по вызовам", filterLen: 0 }
  };

  // -------------------- DOM REFS --------------------
  const sidebarPanel = document.getElementById("sidebarPanel");
  const sidebarTitle = document.getElementById("sidebarTitle");
  const sidebarBody = document.getElementById("sidebarBody");
  const tabsBar = document.getElementById("tabsBar");
  const fileDiagSummary = document.getElementById("fileDiagSummary");
  const fixAllFileBtn = document.getElementById("fixAllFileBtn");
  const quickfixBar = document.getElementById("quickfixBar");
  const editorSubbar = document.getElementById("editorSubbar");
  const wikiReader = document.getElementById("wikiReader");
  const welcomeScreen = document.getElementById("welcomeScreen");
  const editorBody = document.getElementById("editorBody");
  const editorGutter = document.getElementById("editorGutter");
  const lineMarkers = document.getElementById("lineMarkers");
  const codeHighlight = document.getElementById("codeHighlight");
  const codeInput = document.getElementById("codeInput");
  const callPopup = document.getElementById("callPopup");
  const callPopupTitle = document.getElementById("callPopupTitle");
  const callPopupList = document.getElementById("callPopupList");
  const callPopupDesc = document.getElementById("callPopupDesc");
  const dockCard = document.getElementById("dockCard");
  const dockBody = document.getElementById("dockBody");
  const problemsCountBadge = document.getElementById("problemsCountBadge");
  const statusDot = document.getElementById("statusDot");
  const statusText = document.getElementById("statusText");
  const statusDiskPath = document.getElementById("statusDiskPath");
  const statusLang = document.getElementById("statusLang");
  const statusPos = document.getElementById("statusPos");
  const statusJdkText = document.getElementById("statusJdkText");
  const statusGhText = document.getElementById("statusGhText");
  const statusVersionText = document.getElementById("statusVersionText");
  const topErrCount = document.getElementById("topErrCount");
  const topWarnCount = document.getElementById("topWarnCount");
  const statusErrCount = document.getElementById("statusErrCount");
  const statusWarnCount = document.getElementById("statusWarnCount");
  const toastArea = document.getElementById("toastArea");

  function notify(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    toastArea.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.2s";
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  function escapeHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function fileIconMeta(filename) {
    const lang = Analyzer.detectLang(filename);
    const map = {
      java: ["J", "ico-java"],
      kotlin: ["K", "ico-kt"],
      yaml: ["≡", "ico-yml"],
      xml: ["M", "ico-xml"],
      gradle: ["G", "ico-gradle"],
      json: ["{}", "ico-gradle"],
      js: ["JS", "ico-kt"]
    };
    const [icon, iconClass] = map[lang] || ["•", "ico-yml"];
    return { lang, icon, iconClass };
  }

  function langDisplayName(lang) {
    const map = { java: "Java", kotlin: "Kotlin", yaml: "YAML", xml: "XML", gradle: "Gradle", json: "JSON", js: "JavaScript", text: "Text" };
    return map[lang] || "Text";
  }

  // -------------------- SYNTAX HIGHLIGHTER --------------------
  function highlightCode(raw, lang) {
    return raw.split("\n").map((line) => highlightLine(line, lang)).join("\n") + "\n";
  }

  function findCommentIndex(str) {
    let inD = false;
    let inS = false;
    for (let i = 0; i < str.length - 1; i++) {
      const ch = str[i];
      if (ch === '"' && !inS && str[i - 1] !== "\\") inD = !inD;
      else if (ch === "'" && !inD && str[i - 1] !== "\\") inS = !inS;
      else if (!inD && !inS && ch === "/" && str[i + 1] === "/") return i;
    }
    return -1;
  }

  function highlightLine(line, lang) {
    const esc = escapeHtml(line);
    if (!esc.trim()) return esc;
    if (lang === "yaml") {
      if (/^\s*#/.test(esc)) return `<span class="t-com">${esc}</span>`;
      return esc
        .replace(/^(\s*[\w.-]+)(\s*:)/, `<span class="t-key">$1</span>$2`)
        .replace(/("[^"]*?"|'[^']*?')/g, `<span class="t-str">$1</span>`)
        .replace(/\b(true|false|null|\d+(?:\.\d+)?)\b/g, `<span class="t-num">$1</span>`);
    }
    if (lang === "xml") {
      return esc
        .replace(/(&lt;!--.*?--&gt;)/g, `<span class="t-com">$1</span>`)
        .replace(/(&lt;\/?)([\w:.-]+)/g, `$1<span class="t-kw">$2</span>`)
        .replace(/("[^"]*?")/g, `<span class="t-str">$1</span>`);
    }
    if (lang === "json") {
      return esc
        .replace(/("[^"]*?")(\s*:)/g, `<span class="t-key">$1</span>$2`)
        .replace(/:\s*("[^"]*?")/g, `: <span class="t-str">$1</span>`)
        .replace(/\b(true|false|null|-?\d+(?:\.\d+)?)\b/g, `<span class="t-num">$1</span>`);
    }

    let commentPart = "";
    let codePart = esc;
    const comIdx = findCommentIndex(esc);
    if (comIdx !== -1) {
      commentPart = `<span class="t-com">${esc.slice(comIdx)}</span>`;
      codePart = esc.slice(0, comIdx);
    }

    const strings = [];
    codePart = codePart.replace(/("[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*')/g, (m) => {
      const idx = strings.push(`<span class="t-str">${m}</span>`) - 1;
      return `@@STR${idx}@@`;
    });

    const kwRe =
      lang === "kotlin"
        ? /\b(package|import|class|object|interface|fun|val|var|override|private|public|internal|final|if|else|when|for|while|return|null|true|false|this|super)\b/g
        : /\b(package|import|public|private|protected|final|static|class|interface|enum|record|extends|implements|void|new|return|if|else|for|while|switch|case|default|try|catch|this|super|true|false|null|int|double|boolean|long|var|plugins|dependencies|repositories|pluginManagement|rootProject|toolchain)\b/g;

    codePart = codePart
      .replace(/(@[A-Za-z_]\w*)/g, `<span class="t-ann">$1</span>`)
      .replace(kwRe, `<span class="t-kw">$1</span>`)
      .replace(/\b([A-Z][A-Za-z0-9_]*)\b/g, `<span class="t-type">$1</span>`)
      .replace(/\b([a-z_][A-Za-z0-9_]*)(?=\s*\()/g, `<span class="t-fn">$1</span>`)
      .replace(/\b(\d+(?:\.\d+)?[LlFfDd]?)\b/g, `<span class="t-num">$1</span>`);

    return codePart.replace(/@@STR(\d+)@@/g, (_, i) => strings[Number(i)]) + commentPart;
  }

  // -------------------- ILLUSTRATED WIKI READER --------------------
  function openWikiArticle(articleId) {
    const art = Wiki.WIKI_ARTICLES.find((a) => a.id === articleId);
    if (!art) return;
    closeWelcomeScreen(true);
    state.activeWikiArticle = art;
    editorBody.classList.add("hidden");
    quickfixBar.classList.add("hidden");
    editorSubbar.classList.add("hidden");
    wikiReader.classList.remove("hidden");

    wikiReader.innerHTML = `
      <div class="wiki-reader-inner">
        <div class="wiki-reader-top">
          <button class="action-pill" id="closeWikiReaderBtn">← Назад в редактор кода</button>
          <div style="display:flex;gap:8px;">
            <button class="action-pill" data-wiki-copy="${escapeHtml(art.id)}">Копировать код</button>
            <button class="action-pill action-pill-frost" data-wiki-insert="${escapeHtml(art.id)}">✦ Вставить в редактор</button>
          </div>
        </div>

        <div class="wiki-hero-banner">
          <img src="${escapeHtml(art.image)}" alt="${escapeHtml(art.title)}" />
          <div class="wiki-hero-grad">
            <div style="display:flex;gap:7px;">
              <span class="frost-badge">${escapeHtml(art.category)}</span>
              <span class="frost-badge ok-badge">${escapeHtml(art.level)}</span>
            </div>
            <h2>${escapeHtml(art.title)}</h2>
            <p>${escapeHtml(art.summary)}</p>
          </div>
        </div>

        <div class="wiki-tip-box">
          <strong>❄ Совет Aetherdev:</strong> ${escapeHtml(art.tip)}
        </div>

        <h4 style="margin-bottom:8px;font-size:13px;color:var(--frost-silver);">Основные функции и вызовы:</h4>
        <div class="wiki-calls-grid">
          ${art.calls
            .map(
              (c) => `
              <div class="wiki-call-row">
                <code>${escapeHtml(c.sig)}</code>
                <span>${escapeHtml(c.desc)}</span>
              </div>
            `
            )
            .join("")}
        </div>

        <h4 style="margin-bottom:8px;font-size:13px;color:var(--frost-silver);">Готовый пример кода:</h4>
        <pre class="wiki-code-big">${highlightCode(art.code, "java")}</pre>
      </div>
    `;
    document.getElementById("closeWikiReaderBtn").addEventListener("click", closeWikiReader);
  }

  function closeWikiReader() {
    state.activeWikiArticle = null;
    wikiReader.classList.add("hidden");
    if (!state.showWelcome) editorBody.classList.remove("hidden");
    updateQuickFixBar();
  }

  // -------------------- WELCOME / QUICK-START DASHBOARD --------------------
  function renderWelcomeScreen() {
    if (!welcomeScreen) return;
    const isRust = Boolean(api && api.isRustNative);
    const engineBadge = isRust
      ? `<span class="env-pill rust">⚡ Rust Native • Tauri v2</span>`
      : api && api.isDesktop
      ? `<span class="env-pill">Desktop Studio</span>`
      : `<span class="env-pill">Android Mobile</span>`;
    const jdkLabel = state.selectedJdk ? `✓ ${state.selectedJdk.label}` : "JDK не обнаружен";
    const sdkLabel = state.sdkStatus && state.sdkStatus.ready
      ? `✓ Spigot/Adventure SDK (${state.sdkStatus.present}/${state.sdkStatus.total})`
      : "SDK 1.21.4 (автозагрузка)";
    const cfrLabel = state.hasCfr ? "✓ Декомпилятор CFR 0.152" : "CFR 0.152 (автоустановка)";
    const ghLabel = state.github && state.github.connected && state.github.user
      ? `✓ GitHub @${state.github.user.login}`
      : "GitHub не подключён";

    welcomeScreen.innerHTML = `
      <div class="welcome-inner">
        <div class="welcome-hero">
          <div class="welcome-hero-left">
            <img src="../../assets/aetherdev-logo.jpg" alt="Aetherdev" class="welcome-logo" />
            <div>
              <h1>AetherIDE <span class="ver-pill ${isRust ? "rust-pill" : ""}">v${state.currentVersion}</span></h1>
              <p>Профессиональная среда разработки Minecraft-плагинов (Paper, Spigot, Velocity) от студии Aetherdev.pro — реальная компиляция .jar, CFR-декомпилятор, антивирус, сервер и Pro GUI Studio.</p>
            </div>
          </div>
          <button class="action-pill action-pill-primary" id="welcomeBackCodeBtn" style="flex-shrink:0;">К коду →</button>
        </div>

        <div class="welcome-pills">
          ${engineBadge}
          <span class="env-pill ${state.selectedJdk ? "ok" : ""}">${escapeHtml(jdkLabel)}</span>
          <span class="env-pill ${state.sdkStatus && state.sdkStatus.ready ? "ok" : ""}">${escapeHtml(sdkLabel)}</span>
          <span class="env-pill ${state.hasCfr ? "ok" : ""}">${escapeHtml(cfrLabel)}</span>
          <span class="env-pill ${state.github && state.github.connected ? "ok" : ""}">${escapeHtml(ghLabel)}</span>
        </div>

        <div class="welcome-grid">
          <button class="welcome-card" id="wcNewPluginBtn">
            <div class="wc-ico">✦</div>
            <div>
              <strong>Создать Minecraft-плагин</strong>
              <span>Paper / Spigot / Velocity с готовыми командами, Listener, конфигом и мгновенной сборкой в .jar</span>
            </div>
          </button>

          <button class="welcome-card" id="wcOpenFolderBtn">
            <div class="wc-ico">📁</div>
            <div>
              <strong>Открыть папку проекта</strong>
              <span>Полное дерево файлов, ренеймер классов и плагинов, live-анализатор и Quick-Fix</span>
            </div>
          </button>

          <button class="welcome-card" id="wcDecompileBtn">
            <div class="wc-ico">🛡</div>
            <div>
              <strong>Декомпилировать и проверить .jar</strong>
              <span>Исходный Java-код через CFR 0.152, экспорт целого плагина в проект + антивирус бэкдоров</span>
            </div>
          </button>

          <button class="welcome-card" id="wcGuiStudioBtn">
            <div class="wc-ico">▣</div>
            <div>
              <strong>Pro Minecraft GUI Studio</strong>
              <span>46 предметов, все 7 ItemFlag, чары, CustomModelData, Lore, права, клики → Java + DeluxeMenus YAML</span>
            </div>
          </button>
        </div>

        <div class="welcome-footer">
          <span>Текущий проект: <strong>${escapeHtml(state.projectName)}</strong> • Файлов: <strong>${Object.keys(state.files).length}</strong></span>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="action-pill" id="wcServerBtn">Сервер /plugins</button>
            <button class="action-pill" id="wcMusicBtn">Музыка 105+</button>
            <button class="action-pill" id="wcSiteBtn">Aetherdev.pro ↗</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById("welcomeBackCodeBtn").addEventListener("click", () => closeWelcomeScreen(false));
    document.getElementById("wcNewPluginBtn").addEventListener("click", () => { closeWelcomeScreen(false); toggleModal("pluginWizardModal", true); });
    document.getElementById("wcOpenFolderBtn").addEventListener("click", () => { closeWelcomeScreen(false); openFolderFromDisk(); });
    document.getElementById("wcDecompileBtn").addEventListener("click", () => { closeWelcomeScreen(false); openAndInspectRealJar(); });
    document.getElementById("wcGuiStudioBtn").addEventListener("click", () => { renderGuiGrid(); toggleModal("guiDesignerModal", true); });
    document.getElementById("wcServerBtn").addEventListener("click", () => { closeWelcomeScreen(false); switchSidebar("server"); });
    document.getElementById("wcMusicBtn").addEventListener("click", () => { closeWelcomeScreen(false); switchSidebar("music"); });
    document.getElementById("wcSiteBtn").addEventListener("click", () => api && api.openExternal("https://aetherdev.pro"));
  }

  function openWelcomeScreen() {
    if (!welcomeScreen) return;
    state.showWelcome = true;
    state.activeWikiArticle = null;
    wikiReader.classList.add("hidden");
    editorBody.classList.add("hidden");
    quickfixBar.classList.add("hidden");
    editorSubbar.classList.add("hidden");
    welcomeScreen.classList.remove("hidden");
    renderWelcomeScreen();
    renderTabs();
  }

  function closeWelcomeScreen(keepEditorHidden = false) {
    if (!welcomeScreen) return;
    state.showWelcome = false;
    welcomeScreen.classList.add("hidden");
    if (!keepEditorHidden && !state.activeWikiArticle) {
      editorBody.classList.remove("hidden");
      updateQuickFixBar();
    }
    renderTabs();
  }

  // -------------------- PRO MINECRAFT GUI STUDIO (ZERO STUBS) --------------------
  function renderMcTextHtml(raw) {
    if (Extras && Extras.renderMcMotdLine) return Extras.renderMcMotdLine(String(raw || ""));
    return escapeHtml(String(raw || "").replace(/&[0-9a-flmnork]/gi, ""));
  }

  function createBlankSlot(material, name, actionType) {
    return {
      material: material || "DIAMOND",
      amount: 1,
      name: name || "&bНовый предмет",
      lore: ["&7Описание предмета", "&e▶ Нажмите, чтобы выбрать"],
      customModelData: 0,
      skullOwner: "",
      unbreakable: false,
      glow: false,
      enchant: "NONE",
      enchantLevel: 1,
      flags: ["HIDE_ATTRIBUTES"],
      actionType: actionType || "NONE",
      actionValue: "",
      clickPermission: "",
      closeOnClick: false
    };
  }

  function updateGuiTooltipAndSummary() {
    if (!GuiStudio || !state.guiPro) return;
    const cfg = state.guiPro;
    const configured = Object.keys(cfg.slots).filter((k) => Number(k) < cfg.size);
    const actCount = configured.filter((k) => cfg.slots[k] && cfg.slots[k].actionType && cfg.slots[k].actionType !== "NONE").length;
    const sumEl = document.getElementById("guiProSummary");
    if (sumEl) {
      sumEl.textContent = `Слотов настроено: ${configured.length} / ${cfg.size} • Активных действий клика: ${actCount}`;
    }

    const titlePrev = document.getElementById("guiChestTitlePrev");
    if (titlePrev) titlePrev.innerHTML = renderMcTextHtml(cfg.title || "&8Меню");

    const tt = document.getElementById("guiMcTooltip");
    if (!tt) return;
    const sel = cfg.slots[cfg.selectedSlot];
    if (!sel) {
      tt.innerHTML = `<div style="color:#64748b;">Слот #${cfg.selectedSlot} пуст — нажмите «+ Создать предмет» справа или выберите любой слот в сетке.</div>`;
      return;
    }
    const loreHtml = (sel.lore || [])
      .map((line) => `<div>${line.trim() ? renderMcTextHtml(line) : "&nbsp;"}</div>`)
      .join("");
    const metaTags = [];
    metaTags.push(`Material.${sel.material}`);
    if ((Number(sel.amount) || 1) > 1) metaTags.push(`x${sel.amount}`);
    if (sel.enchant && sel.enchant !== "NONE") metaTags.push(`✦ ${sel.enchant} ${sel.enchantLevel || 1}`);
    else if (sel.glow) metaTags.push("✦ Glow");
    if (Number(sel.customModelData) > 0) metaTags.push(`CMD: ${sel.customModelData}`);
    if (sel.unbreakable) metaTags.push("Unbreakable");
    if (sel.flags && sel.flags.length) metaTags.push(`Flags: ${sel.flags.length}`);
    if (sel.actionType && sel.actionType !== "NONE") metaTags.push(`Click: ${sel.actionType}`);
    if (sel.clickPermission) metaTags.push(`Perm: ${sel.clickPermission}`);

    tt.innerHTML = `
      <div style="font-size:13px;">${renderMcTextHtml(sel.name && sel.name.trim() ? sel.name : "&7" + sel.material)}</div>
      ${sel.enchant && sel.enchant !== "NONE" && !(sel.flags || []).includes("HIDE_ENCHANTS") ? `<div style="color:#a8a8a8;font-size:11px;">${escapeHtml(sel.enchant)} ${sel.enchantLevel || 1}</div>` : ""}
      ${loreHtml}
      ${sel.unbreakable && !(sel.flags || []).includes("HIDE_UNBREAKABLE") ? `<div style="color:#5555ff;font-size:11px;">Неразрушимый</div>` : ""}
      <div class="mc-tt-meta">${metaTags.map((t) => `<span class="mc-tt-tag">${escapeHtml(t)}</span>`).join("")}</div>
    `;
  }

  function renderGuiGrid() {
    const root = document.getElementById("guiProRoot");
    if (!root || !GuiStudio) return;
    if (!state.guiPro) state.guiPro = GuiStudio.createDefaultState();
    const cfg = state.guiPro;
    if (cfg.selectedSlot >= cfg.size) cfg.selectedSlot = 0;

    let slotsHtml = "";
    for (let i = 0; i < cfg.size; i++) {
      const s = cfg.slots[i];
      const isSel = i === cfg.selectedSlot;
      if (s) {
        const isGlass = s.material.includes("GLASS_PANE");
        const hasGlow = Boolean(s.glow || (s.enchant && s.enchant !== "NONE"));
        const hasAct = Boolean(s.actionType && s.actionType !== "NONE");
        const cls = ["gui-slot-pro", "filled", isGlass ? "is-glass" : "", hasGlow ? "has-glow" : "", isSel ? "selected" : ""].filter(Boolean).join(" ");
        slotsHtml += `
          <button class="${cls}" data-gui-slot="${i}" title="Слот #${i}: ${escapeHtml(s.material)} (ПКМ — очистить)">
            <span>${GuiStudio.matIcon(s.material)}</span>
            ${hasAct ? `<span class="gui-slot-actdot" title="${escapeHtml(s.actionType)}"></span>` : ""}
            ${Number(s.amount) > 1 ? `<span class="gui-slot-amt">${Number(s.amount)}</span>` : ""}
            <span class="gui-slot-idx">${i}</span>
          </button>`;
      } else {
        slotsHtml += `
          <button class="gui-slot-pro ${isSel ? "selected" : ""}" data-gui-slot="${i}" title="Пустой слот #${i}">
            <span class="gui-slot-idx">${i}</span>
          </button>`;
      }
    }

    const sel = cfg.slots[cfg.selectedSlot];
    const inspHtml = sel
      ? `
        <div class="gui-insp-head">
          <strong>Слот #${cfg.selectedSlot} • ${escapeHtml(sel.material)}</strong>
          <button class="gui-tool-btn" id="guiDeleteSlotBtn" style="color:var(--err);">Удалить слот</button>
        </div>

        <div class="gui-row-2">
          <div>
            <label class="field-label">Материал (Bukkit Material)</label>
            <select class="clean-select" id="guiSlotMat">
              ${GuiStudio.MATERIALS.map((m) => `<option value="${m.id}" ${sel.material === m.id ? "selected" : ""}>${m.ico} ${m.name} (${m.id})</option>`).join("")}
            </select>
          </div>
          <div>
            <label class="field-label">Кол-во</label>
            <input class="clean-input" type="number" min="1" max="64" id="guiSlotAmt" value="${Number(sel.amount) || 1}" />
          </div>
        </div>

        <div>
          <label class="field-label">Название предмета (поддержка &amp; кодов цвета)</label>
          <input class="clean-input" id="guiSlotName" value="${escapeHtml(sel.name)}" placeholder="&b&lНазвание предмета" />
        </div>

        <div>
          <label class="field-label">Описание (Lore — каждая строка с новой линии)</label>
          <textarea class="gui-lore-area" id="guiSlotLore" placeholder="&7Первая строка&#10;&e▶ Нажмите для действия">${escapeHtml((sel.lore || []).join("\n"))}</textarea>
        </div>

        <div class="gui-row-eq">
          <div>
            <label class="field-label">CustomModelData (0 = выкл)</label>
            <input class="clean-input" type="number" min="0" id="guiSlotCmd" value="${Number(sel.customModelData) || 0}" />
          </div>
          <div>
            <label class="field-label">SkullOwner (для PLAYER_HEAD)</label>
            <input class="clean-input" id="guiSlotSkull" value="${escapeHtml(sel.skullOwner || "")}" placeholder="Ник игрока" />
          </div>
        </div>

        <div class="gui-row-2">
          <div>
            <label class="field-label">Зачарование (Enchantment)</label>
            <select class="clean-select" id="guiSlotEnch">
              ${GuiStudio.ENCHANTMENTS.map((e) => `<option value="${e}" ${sel.enchant === e ? "selected" : ""}>${e === "NONE" ? "Нет зачарования" : e}</option>`).join("")}
            </select>
          </div>
          <div>
            <label class="field-label">Уровень</label>
            <input class="clean-input" type="number" min="1" max="10" id="guiSlotEnchLvl" value="${Number(sel.enchantLevel) || 1}" />
          </div>
        </div>

        <div class="gui-checks-inline" style="padding:2px 0;">
          <label><input type="checkbox" id="guiSlotGlow" ${sel.glow ? "checked" : ""} /> Свечение (Glow)</label>
          <label><input type="checkbox" id="guiSlotUnbreak" ${sel.unbreakable ? "checked" : ""} /> Неразрушимый (Unbreakable)</label>
        </div>

        <div>
          <label class="field-label">Флаги предмета (ItemFlag — все 7 флагов API)</label>
          <div class="flag-grid">
            ${GuiStudio.ITEM_FLAGS.map((fl) => `
              <label class="flag-item">
                <input type="checkbox" data-gui-flag="${fl.id}" ${(sel.flags || []).includes(fl.id) ? "checked" : ""} />
                <span>${escapeHtml(fl.id.replace("HIDE_", ""))}</span>
              </label>
            `).join("")}
          </div>
        </div>

        <div>
          <label class="field-label">Действие при клике (InventoryClickEvent)</label>
          <select class="clean-select" id="guiSlotActType">
            ${GuiStudio.CLICK_ACTIONS.map((a) => `<option value="${a.id}" ${sel.actionType === a.id ? "selected" : ""}>${escapeHtml(a.label)}</option>`).join("")}
          </select>
        </div>

        ${sel.actionType && sel.actionType !== "NONE" && sel.actionType !== "CLOSE_MENU" ? `
          <div>
            <label class="field-label">Значение действия (команда / сообщение / звук)</label>
            <input class="clean-input" id="guiSlotActVal" value="${escapeHtml(sel.actionValue || "")}" placeholder="${sel.actionType === "PLAY_SOUND" ? "UI_BUTTON_CLICK" : sel.actionType === "CONSOLE_COMMAND" ? "give %player% diamond 1" : "&bВыполнено!"}" />
          </div>
        ` : ""}

        <div class="gui-row-eq">
          <div>
            <label class="field-label">Право клика (Permission)</label>
            <input class="clean-input" id="guiSlotClickPerm" value="${escapeHtml(sel.clickPermission || "")}" placeholder="aether.menu.vip" />
          </div>
          <div style="display:flex;align-items:flex-end;padding-bottom:6px;">
            <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;cursor:pointer;">
              <input type="checkbox" id="guiSlotCloseClick" ${sel.closeOnClick ? "checked" : ""} /> Закрыть после клика
            </label>
          </div>
        </div>
      `
      : `
        <div class="gui-insp-head">
          <strong>Слот #${cfg.selectedSlot} • Пустой</strong>
          <span class="muted-tag">Не занят</span>
        </div>
        <p style="font-size:12px;color:var(--text-soft);line-height:1.5;">
          Выберите готовый пресет ниже, чтобы добавить предмет в слот <strong>#${cfg.selectedSlot}</strong> и настроить его флаги, чары, Lore и действия клика:
        </p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px;">
          <button class="pill-btn" id="guiPresetActionBtn">💎 Кнопка-действие</button>
          <button class="pill-btn-soft" id="guiPresetGlassBtn">▪ Декор-стекло</button>
          <button class="pill-btn-soft" id="guiPresetCloseBtn">✖ Кнопка «Закрыть»</button>
          <button class="pill-btn-soft" id="guiPresetHeadBtn">👤 Голова игрока</button>
        </div>
        ${cfg.clipboard ? `<button class="pill-btn-soft" id="guiPresetPasteBtn" style="margin-top:6px;">📋 Вставить скопированный слот (${escapeHtml(cfg.clipboard.material)})</button>` : ""}
      `;

    root.innerHTML = `
      <div class="gui-pro-layout">
        <div>
          <div class="gui-top-settings">
            <div>
              <label class="field-label">Java-класс</label>
              <input class="clean-input" id="guiClassInp" value="${escapeHtml(cfg.className)}" />
            </div>
            <div>
              <label class="field-label">Заголовок инвентаря (&amp; цвета)</label>
              <input class="clean-input" id="guiTitleInp" value="${escapeHtml(cfg.title)}" />
            </div>
            <div>
              <label class="field-label">Размер</label>
              <select class="clean-select" id="guiSizeSel">
                ${[9, 18, 27, 36, 45, 54].map((sz) => `<option value="${sz}" ${cfg.size === sz ? "selected" : ""}>${sz} (${sz / 9} ряд.)</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="gui-top-settings-2">
            <div>
              <label class="field-label">Звук открытия</label>
              <select class="clean-select" id="guiSoundSel">
                ${GuiStudio.SOUNDS.map((s) => `<option value="${s}" ${cfg.openSound === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </div>
            <div>
              <label class="field-label">Право открытия (опционально)</label>
              <input class="clean-input" id="guiPermInp" value="${escapeHtml(cfg.menuPermission || "")}" placeholder="aether.menu.open" />
            </div>
            <div class="gui-checks-inline">
              <label title="Запретить забирать предметы"><input type="checkbox" id="guiCancelClickChk" ${cfg.cancelClick ? "checked" : ""} /> Анти-кража</label>
              <label title="Запретить перетаскивание"><input type="checkbox" id="guiCancelDragChk" ${cfg.cancelDrag ? "checked" : ""} /> Анти-drag</label>
            </div>
          </div>

          <div class="gui-toolbar">
            <button class="gui-tool-btn" id="guiFillBorderBtn">▣ Залить рамку</button>
            <button class="gui-tool-btn" id="guiFillEmptyBtn">▫ Заполнить пустые</button>
            <button class="gui-tool-btn" id="guiCopySlotBtn">Копировать слот</button>
            <button class="gui-tool-btn" id="guiPasteSlotBtn">Вставить слот</button>
            <button class="gui-tool-btn" id="guiClearAllSlotsBtn">Очистить всё</button>
            <button class="gui-tool-btn" id="guiResetTplBtn">↺ Шаблон</button>
          </div>

          <div class="gui-chest-frame">
            <div class="gui-chest-titlebar">
              <span id="guiChestTitlePrev">${renderMcTextHtml(cfg.title)}</span>
              <span class="muted-tag">${cfg.size} слотов • ПКМ очистить</span>
            </div>
            <div class="gui-chest-grid" id="guiChestGrid">${slotsHtml}</div>
          </div>

          <div class="mc-tooltip-box" id="guiMcTooltip"></div>
        </div>

        <div class="gui-inspector">${inspHtml}</div>
      </div>
    `;

    updateGuiTooltipAndSummary();

    // Wire top settings
    document.getElementById("guiClassInp").addEventListener("input", (e) => { cfg.className = e.target.value; });
    document.getElementById("guiTitleInp").addEventListener("input", (e) => { cfg.title = e.target.value; updateGuiTooltipAndSummary(); });
    document.getElementById("guiSizeSel").addEventListener("change", (e) => { cfg.size = Number(e.target.value) || 27; renderGuiGrid(); });
    document.getElementById("guiSoundSel").addEventListener("change", (e) => { cfg.openSound = e.target.value; });
    document.getElementById("guiPermInp").addEventListener("input", (e) => { cfg.menuPermission = e.target.value; });
    document.getElementById("guiCancelClickChk").addEventListener("change", (e) => { cfg.cancelClick = e.target.checked; });
    document.getElementById("guiCancelDragChk").addEventListener("change", (e) => { cfg.cancelDrag = e.target.checked; });

    // Wire toolbar
    document.getElementById("guiFillBorderBtn").addEventListener("click", () => {
      const rows = cfg.size / 9;
      for (let i = 0; i < cfg.size; i++) {
        const r = Math.floor(i / 9);
        const c = i % 9;
        if (r === 0 || r === rows - 1 || c === 0 || c === 8) {
          if (!cfg.slots[i]) {
            cfg.slots[i] = { ...createBlankSlot("BLACK_STAINED_GLASS_PANE", " ", "NONE"), lore: [] };
          }
        }
      }
      renderGuiGrid();
    });
    document.getElementById("guiFillEmptyBtn").addEventListener("click", () => {
      for (let i = 0; i < cfg.size; i++) {
        if (!cfg.slots[i]) {
          cfg.slots[i] = { ...createBlankSlot("GRAY_STAINED_GLASS_PANE", " ", "NONE"), lore: [] };
        }
      }
      renderGuiGrid();
    });
    document.getElementById("guiCopySlotBtn").addEventListener("click", () => {
      const cur = cfg.slots[cfg.selectedSlot];
      if (!cur) return notify("Выбранный слот пуст");
      cfg.clipboard = JSON.parse(JSON.stringify(cur));
      notify(`Слот #${cfg.selectedSlot} скопирован`);
    });
    document.getElementById("guiPasteSlotBtn").addEventListener("click", () => {
      if (!cfg.clipboard) return notify("Буфер обмена слота пуст");
      cfg.slots[cfg.selectedSlot] = JSON.parse(JSON.stringify(cfg.clipboard));
      renderGuiGrid();
    });
    document.getElementById("guiClearAllSlotsBtn").addEventListener("click", () => {
      cfg.slots = {};
      renderGuiGrid();
    });
    document.getElementById("guiResetTplBtn").addEventListener("click", () => {
      state.guiPro = GuiStudio.createDefaultState();
      renderGuiGrid();
    });

    // Wire slot clicks (left = select, right = clear)
    root.querySelectorAll("[data-gui-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        cfg.selectedSlot = Number(btn.dataset.guiSlot);
        renderGuiGrid();
      });
      btn.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        const idx = Number(btn.dataset.guiSlot);
        delete cfg.slots[idx];
        cfg.selectedSlot = idx;
        renderGuiGrid();
      });
    });

    // Wire inspector
    if (sel) {
      document.getElementById("guiDeleteSlotBtn").addEventListener("click", () => {
        delete cfg.slots[cfg.selectedSlot];
        renderGuiGrid();
      });
      document.getElementById("guiSlotMat").addEventListener("change", (e) => { sel.material = e.target.value; renderGuiGrid(); });
      document.getElementById("guiSlotAmt").addEventListener("input", (e) => { sel.amount = Math.max(1, Math.min(64, Number(e.target.value) || 1)); updateGuiTooltipAndSummary(); });
      document.getElementById("guiSlotName").addEventListener("input", (e) => { sel.name = e.target.value; updateGuiTooltipAndSummary(); });
      document.getElementById("guiSlotLore").addEventListener("input", (e) => {
        const raw = e.target.value;
        sel.lore = raw.trim() ? raw.split(/\r?\n/) : [];
        updateGuiTooltipAndSummary();
      });
      document.getElementById("guiSlotCmd").addEventListener("input", (e) => { sel.customModelData = Math.max(0, Number(e.target.value) || 0); updateGuiTooltipAndSummary(); });
      document.getElementById("guiSlotSkull").addEventListener("input", (e) => { sel.skullOwner = e.target.value; });
      document.getElementById("guiSlotEnch").addEventListener("change", (e) => { sel.enchant = e.target.value; renderGuiGrid(); });
      document.getElementById("guiSlotEnchLvl").addEventListener("input", (e) => { sel.enchantLevel = Math.max(1, Number(e.target.value) || 1); updateGuiTooltipAndSummary(); });
      document.getElementById("guiSlotGlow").addEventListener("change", (e) => { sel.glow = e.target.checked; renderGuiGrid(); });
      document.getElementById("guiSlotUnbreak").addEventListener("change", (e) => { sel.unbreakable = e.target.checked; updateGuiTooltipAndSummary(); });
      root.querySelectorAll("[data-gui-flag]").forEach((chk) => {
        chk.addEventListener("change", () => {
          const fl = chk.dataset.guiFlag;
          const set = new Set(sel.flags || []);
          if (chk.checked) set.add(fl); else set.delete(fl);
          sel.flags = [...set];
          updateGuiTooltipAndSummary();
        });
      });
      document.getElementById("guiSlotActType").addEventListener("change", (e) => { sel.actionType = e.target.value; renderGuiGrid(); });
      const actVal = document.getElementById("guiSlotActVal");
      if (actVal) actVal.addEventListener("input", (e) => { sel.actionValue = e.target.value; });
      document.getElementById("guiSlotClickPerm").addEventListener("input", (e) => { sel.clickPermission = e.target.value; updateGuiTooltipAndSummary(); });
      document.getElementById("guiSlotCloseClick").addEventListener("change", (e) => { sel.closeOnClick = e.target.checked; });
    } else {
      document.getElementById("guiPresetActionBtn").addEventListener("click", () => {
        cfg.slots[cfg.selectedSlot] = createBlankSlot("DIAMOND", "&b&lНовая кнопка", "SEND_MESSAGE");
        cfg.slots[cfg.selectedSlot].actionValue = "&b[Aether] &fВы нажали на кнопку!";
        renderGuiGrid();
      });
      document.getElementById("guiPresetGlassBtn").addEventListener("click", () => {
        cfg.slots[cfg.selectedSlot] = { ...createBlankSlot("BLACK_STAINED_GLASS_PANE", " ", "NONE"), lore: [] };
        renderGuiGrid();
      });
      document.getElementById("guiPresetCloseBtn").addEventListener("click", () => {
        cfg.slots[cfg.selectedSlot] = { ...createBlankSlot("BARRIER", "&cЗакрыть меню", "CLOSE_MENU"), lore: ["&7Нажмите, чтобы выйти"], closeOnClick: true };
        renderGuiGrid();
      });
      document.getElementById("guiPresetHeadBtn").addEventListener("click", () => {
        cfg.slots[cfg.selectedSlot] = { ...createBlankSlot("PLAYER_HEAD", "&e&lПрофиль игрока", "SEND_MESSAGE"), skullOwner: "Notch", actionValue: "&eПрофиль открыт!" };
        renderGuiGrid();
      });
      const pBtn = document.getElementById("guiPresetPasteBtn");
      if (pBtn) pBtn.addEventListener("click", () => { cfg.slots[cfg.selectedSlot] = JSON.parse(JSON.stringify(cfg.clipboard)); renderGuiGrid(); });
    }
  }

  async function generateGuiJavaCode() {
    if (!GuiStudio || !state.guiPro) return;
    const pkg = `${state.projectConfig.groupId || "pro.aetherdev"}.gui`;
    const cls = (state.guiPro.className || "AetherMenuGUI").replace(/[^A-Za-z0-9_]/g, "") || "AetherMenuGUI";
    const code = GuiStudio.generateJavaClass(state.guiPro, pkg);
    const pkgPath = pkg.replace(/\./g, "/");
    const fileId = `src/main/java/${pkgPath}/${cls}.java`;
    const meta = fileIconMeta(`${cls}.java`);
    state.files[fileId] = { id: fileId, name: `${cls}.java`, content: code, dirty: true, ...meta };
    if (api && api.fs && state.rootDir) {
      try {
        await api.fs.saveFile({ rootDir: state.rootDir, relPath: fileId, content: code });
        state.files[fileId].dirty = false;
      } catch {}
    }
    toggleModal("guiDesignerModal", false);
    closeWikiReader();
    closeWelcomeScreen(false);
    openFile(fileId);
    analyzeAllFiles();
    notify(`⚡ Сгенерирован готовый класс ${cls}.java (InventoryHolder + Listener)!`);
  }

  async function exportGuiYamlFile() {
    if (!GuiStudio || !state.guiPro) return;
    const cls = (state.guiPro.className || "aether_menu").replace(/[^A-Za-z0-9_]/g, "").toLowerCase() || "aether_menu";
    const yaml = GuiStudio.generateMenuYaml(state.guiPro);
    const fileId = `src/main/resources/menus/${cls}.yml`;
    const meta = fileIconMeta(`${cls}.yml`);
    state.files[fileId] = { id: fileId, name: `${cls}.yml`, content: yaml, dirty: true, ...meta };
    if (api && api.fs && state.rootDir) {
      try {
        await api.fs.saveFile({ rootDir: state.rootDir, relPath: fileId, content: yaml });
        state.files[fileId].dirty = false;
      } catch {}
    }
    toggleModal("guiDesignerModal", false);
    closeWikiReader();
    closeWelcomeScreen(false);
    openFile(fileId);
    analyzeAllFiles();
    notify(`Экспортирован конфиг меню ${cls}.yml!`);
  }

  // -------------------- GITHUB INTEGRATION --------------------
  async function refreshGitHubStatus() {
    if (!api || !api.github) return;
    state.github.loading = true;
    if (state.view === "github") renderSidebar();
    const res = await api.github.status();
    state.github = { ...res, loading: false };
    document.getElementById("ghOnlineDot").classList.toggle("hidden", !res.connected);
    if (statusGhText) statusGhText.textContent = res.connected ? `GitHub: @${res.user.login}` : "GitHub: не подключён";
    if (state.view === "github") renderSidebar();
  }

  // -------------------- LIVE ANALYZER & QUICK-FIX --------------------
  function analyzeAllFiles() {
    state.diagnosticsByFile = {};
    const ctx = {
      projectName: state.projectName,
      groupId: state.projectConfig.groupId,
      selectedJdkMajor: state.selectedJdk ? state.selectedJdk.major : state.projectConfig.javaMajor
    };
    for (const f of Object.values(state.files)) {
      state.diagnosticsByFile[f.id] = Analyzer.analyzeFile(f, ctx);
    }
    updateDiagnosticsUI();
  }

  function getAllDiagnostics() {
    const list = [];
    for (const arr of Object.values(state.diagnosticsByFile)) list.push(...arr);
    for (const be of state.buildErrors) {
      if (!list.some((d) => d.file === be.file && d.line === be.line && d.message === be.message)) list.push(be);
    }
    return list;
  }

  function applySingleFix(fileId, diagId) {
    const file = state.files[fileId];
    if (!file) return;
    const diag = getAllDiagnostics().find((d) => d.id === diagId && d.fix);
    if (!diag) return;
    file.content = Analyzer.applyQuickFix(file.content, diag.fix);
    file.dirty = true;
    state.buildErrors = state.buildErrors.filter((e) => !(e.file === fileId && e.line === diag.line));
    if (state.activeTab === fileId) renderEditorContent();
    analyzeAllFiles();
    renderTabs();
    notify(`⚡ Исправлено: ${diag.fix.title}`);
  }

  function applyAllFixesInActiveFile() {
    const file = state.files[state.activeTab];
    if (!file || file.isDecompiled) return;
    let fixedCount = 0;
    for (let g = 0; g < 25; g++) {
      const diags = Analyzer.analyzeFile(file, {
        projectName: state.projectName,
        groupId: state.projectConfig.groupId,
        selectedJdkMajor: state.selectedJdk ? state.selectedJdk.major : 21
      });
      const first = diags.find((d) => d.fix);
      if (!first) break;
      const next = Analyzer.applyQuickFix(file.content, first.fix);
      if (next === file.content) break;
      file.content = next;
      file.dirty = true;
      fixedCount++;
    }
    if (fixedCount > 0) {
      state.buildErrors = state.buildErrors.filter((e) => e.file !== file.id);
      renderEditorContent();
      analyzeAllFiles();
      renderTabs();
      notify(`⚡ Исправлено проблем (${fixedCount}) в ${file.name}`);
    }
  }

  function updateQuickFixBar() {
    if (state.activeWikiArticle) {
      quickfixBar.classList.add("hidden");
      return;
    }
    const file = state.files[state.activeTab];
    if (!file) { quickfixBar.classList.add("hidden"); return; }
    const lineDiags = getAllDiagnostics().filter((d) => d.file === file.id && d.line === state.activeLine);
    const fixable = lineDiags.find((d) => d.fix) || lineDiags[0];
    if (!fixable) { quickfixBar.classList.add("hidden"); return; }
    quickfixBar.classList.remove("hidden");
    quickfixBar.classList.toggle("is-warn", fixable.severity === "warning");
    quickfixBar.innerHTML = `
      <div>
        <strong style="color:${fixable.severity === "error" ? "var(--err)" : "var(--warn)"}">
          ${fixable.severity === "error" ? "⊗ Ошибка" : "⚠ Предупреждение"} (стр. ${fixable.line}):
        </strong>
        <span style="margin-left:6px;color:var(--text-main);">${escapeHtml(fixable.message)}</span>
      </div>
      ${fixable.fix ? `<button class="quickfix-action-btn" data-fix-file="${escapeHtml(file.id)}" data-fix-id="${escapeHtml(fixable.id)}">⚡ ${escapeHtml(fixable.fix.title)}</button>` : ``}
    `;
  }

  function updateDiagnosticsUI() {
    const all = getAllDiagnostics();
    const errs = all.filter((d) => d.severity === "error").length;
    const warns = all.filter((d) => d.severity === "warning").length;

    topErrCount.textContent = `⊗ ${errs}`;
    topWarnCount.textContent = `⚠ ${warns}`;
    statusErrCount.textContent = `⊗ ${errs}`;
    statusWarnCount.textContent = `⚠ ${warns}`;

    const total = errs + warns;
    problemsCountBadge.textContent = String(total);
    problemsCountBadge.classList.toggle("hidden", total === 0);
    problemsCountBadge.classList.toggle("has-err", errs > 0);
    problemsCountBadge.classList.toggle("has-warn", errs === 0 && warns > 0);

    const curDiags = all.filter((d) => d.file === state.activeTab);
    const fErr = curDiags.filter((d) => d.severity === "error").length;
    const fWarn = curDiags.filter((d) => d.severity === "warning").length;
    fixAllFileBtn.classList.toggle("hidden", !curDiags.some((d) => d.fix));

    fileDiagSummary.innerHTML =
      fErr || fWarn
        ? `${fErr ? `<span class="diag-err">⊗ ${fErr}</span>` : ""}${fWarn ? `<span class="diag-warn" style="margin-left:6px">⚠ ${fWarn}</span>` : ""}`
        : `<span style="color:var(--ok);font-size:11px;">✓ Чисто</span>`;

    renderGutterAndMarkers();
    updateQuickFixBar();
    if (state.dockTab === "problems") renderDock();
    if (state.view === "explorer") renderSidebar();
  }

  // -------------------- FUNCTION CALL HELPER --------------------
  function detectCallContext(textBeforeCursor) {
    const linePart = textBeforeCursor.split("\n").pop() || "";
    const m = linePart.match(/([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(\))?\.\s*([A-Za-z0-9_]*)$/);
    if (!m) return null;
    const rec = m[1];
    const flt = (m[2] || "").toLowerCase();
    const sigs = Wiki.CALL_SIGNATURES;
    let key = "plugin";
    if (sigs[rec]) key = rec;
    else if (/player|sender|target/i.test(rec)) key = "player";
    else if (/event|ev/i.test(rec)) key = "event";
    else if (/cfg|config/i.test(rec)) key = "config";
    else if (/logger|log/i.test(rec)) key = "getLogger";
    else if (/server/i.test(rec)) key = "getServer";
    const items = (sigs[key] || sigs.plugin).filter((i) => !flt || i.name.toLowerCase().includes(flt));
    return { title: `Вызовы для ${rec}.`, items, filterLen: flt.length };
  }

  function openCallPopup(forceGeneral = false) {
    if (state.activeWikiArticle) return;
    const pos = codeInput.selectionStart || 0;
    const ctx = detectCallContext(codeInput.value.slice(0, pos));
    let items = [];
    let title = "Помощь по вызовам Java & Plugin API";
    let filterLen = 0;

    if (ctx && ctx.items.length > 0) {
      items = ctx.items;
      title = ctx.title;
      filterLen = ctx.filterLen;
    } else if (forceGeneral) {
      items = [...Wiki.CALL_SIGNATURES.plugin, ...Wiki.CALL_SIGNATURES.Bukkit.slice(0, 3), ...Wiki.CALL_SIGNATURES.MiniMessage, ...Wiki.CALL_SIGNATURES.CompletableFuture];
    } else {
      closeCallPopup();
      return;
    }
    state.callPopup = { open: true, items, selected: 0, title, filterLen };
    renderCallPopup();
  }

  function closeCallPopup() {
    state.callPopup.open = false;
    callPopup.classList.add("hidden");
  }

  function renderCallPopup() {
    if (!state.callPopup.open || !state.callPopup.items.length) {
      callPopup.classList.add("hidden");
      return;
    }
    callPopup.classList.remove("hidden");
    callPopupTitle.textContent = state.callPopup.title;
    callPopupList.innerHTML = state.callPopup.items
      .map((it, i) => `<div class="call-item ${i === state.callPopup.selected ? "selected" : ""}" data-call-idx="${i}"><span>${escapeHtml(it.sig)}</span><span class="call-ret">${escapeHtml(it.ret)}</span></div>`)
      .join("");
    const cur = state.callPopup.items[state.callPopup.selected] || state.callPopup.items[0];
    if (state.skillLevel === "pro") {
      callPopupDesc.textContent = cur ? `Возвращает: ${cur.ret}` : "";
    } else if (state.skillLevel === "beginner") {
      callPopupDesc.textContent = cur ? `🌱 ${cur.desc}  →  Вставит: ${cur.insert}` : "";
    } else {
      callPopupDesc.textContent = cur ? cur.desc : "";
    }
  }

  function insertCallSelection(index) {
    const item = state.callPopup.items[index];
    if (!item || codeInput.readOnly) return;
    const pos = codeInput.selectionStart || 0;
    const start = Math.max(0, pos - (state.callPopup.filterLen || 0));
    codeInput.value = codeInput.value.slice(0, start) + item.insert + codeInput.value.slice(pos);
    const caret = start + item.insert.length;
    codeInput.focus();
    codeInput.setSelectionRange(caret, caret);
    closeCallPopup();
    codeInput.dispatchEvent(new Event("input"));
  }

  function insertTextAtCursor(snippet) {
    closeWikiReader();
    const file = state.files[state.activeTab];
    if (!file || file.isDecompiled) return notify("Откройте редактируемый файл для вставки кода");
    const pos = codeInput.selectionStart || codeInput.value.length;
    codeInput.value = codeInput.value.slice(0, pos) + "\n" + snippet + "\n" + codeInput.value.slice(pos);
    codeInput.focus();
    codeInput.dispatchEvent(new Event("input"));
    notify("Код из Wiki вставлен в редактор");
  }

  // -------------------- PROJECT FILESYSTEM --------------------
  function loadDiskProject(projectData) {
    if (!projectData) return;
    closeWikiReader();
    state.rootDir = projectData.rootDir;
    state.projectName = projectData.projectName;
    state.projectConfig.name = projectData.projectName;
    state.tree = projectData.tree;
    state.files = {};
    for (const [rel, f] of Object.entries(projectData.files)) {
      const meta = fileIconMeta(f.name);
      state.files[rel] = { id: rel, name: f.name, relPath: rel, fullPath: f.fullPath, content: f.content, dirty: false, ...meta };
    }
    document.getElementById("activeProjectName").textContent = state.projectName;
    if (statusDiskPath) { statusDiskPath.textContent = state.rootDir; statusDiskPath.title = state.rootDir; }

    const allIds = Object.keys(state.files);
    const javaFirst = allIds.find((k) => k.endsWith(".java")) || allIds[0];
    state.openTabs = allIds.slice(0, 4);
    if (javaFirst && !state.openTabs.includes(javaFirst)) state.openTabs.unshift(javaFirst);
    state.activeTab = javaFirst || null;
    renderTabs();
    if (state.activeTab) renderEditorContent();
    analyzeAllFiles();
    renderSidebar();
    notify(`Открыт проект: ${state.projectName}`);
  }

  async function saveActiveFile() {
    const file = state.files[state.activeTab];
    if (!file || file.isDecompiled) return;
    if (api && state.rootDir) {
      await api.fs.saveFile({ rootDir: state.rootDir, relPath: file.id, content: file.content });
      file.dirty = false;
      renderTabs();
      notify(`Сохранено: ${file.name}`);
    } else {
      file.dirty = false;
      renderTabs();
      notify(`Сохранено в сессии (${file.name}). Нажмите «+ Плагин», чтобы сохранить проект на диске.`);
    }
  }

  async function openFolderFromDisk() {
    if (!api) return;
    const proj = await api.fs.openFolder();
    if (proj) loadDiskProject(proj);
  }

  async function pickAndOpenServerFolder() {
    if (!api || !api.server) return;
    try {
      const info = await api.server.pickAndInspect();
      if (!info) return;
      state.serverInfo = info;
      state.serverRunning = Boolean(info.running);
      switchSidebar("server");
      notify(`Подключён сервер: ${info.serverName} (плагинов: ${info.pluginsCount})`);
    } catch (err) {
      notify(`Ошибка папки сервера: ${err.message}`);
    }
  }

  async function openAndInspectRealJar() {
    if (!api) return;
    try {
      const rep = await api.jar.pickAndInspect();
      if (!rep) return;
      state.jarReport = rep;
      if (rep.scan) state.virusReport = rep.scan;
      if (typeof rep.hasCfr === "boolean") state.hasCfr = rep.hasCfr;
      switchSidebar("security");
      closeWikiReader();

      const reportId = `JAR:${rep.fileName}`;
      const secText = rep.scan ? `${rep.scan.verdict} (риск ${rep.scan.riskScore}/100)` : "Проверено";
      const manifestText = rep.pluginYml || rep.paperYml || rep.manifest || "// plugin.yml не найден в JAR";
      const header = `# Разбор JAR: ${rep.fileName}\n# Размер: ${(rep.sizeBytes / 1024).toFixed(1)} КБ | Классов: ${rep.classCount} | ${rep.javaLabel}\n# Антивирус: ${secText}\n\n`;

      state.files[reportId] = { id: reportId, name: `${rep.fileName} [JAR]`, lang: "yaml", icon: "◈", iconClass: "ico-jar", isDecompiled: true, content: header + manifestText };
      openFile(reportId);
      notify(`Разобран ${rep.fileName} (${rep.classCount} классов • ${secText})`);
    } catch (err) {
      notify(`Ошибка разбора JAR: ${err.message}`);
    }
  }

  // -------------------- JDKs & REAL .JAR BUILDER --------------------
  async function loadSystemJdks() {
    if (!api) return;
    const data = await api.system.getJdks();
    state.jdks = data.jdks || [];
    state.hasCfr = Boolean(data.hasCfr);
    if (data.sdkStatus) state.sdkStatus = data.sdkStatus;
    state.defaultProjectsDir = data.defaultProjectsDir || state.defaultProjectsDir;
    const npDir = document.getElementById("npDir");
    if (npDir) npDir.value = state.defaultProjectsDir;
    if (state.jdks.length > 0) {
      const def = state.jdks.find((j) => j.isDefault) || state.jdks[0];
      selectJdk(def, false);
      state.terminalEntries.push({ type: "info", text: `Обнаружены JDK: ${state.jdks.map((j) => `Java ${j.major} (${j.version})`).join(" • ")}` });
    } else {
      statusJdkText.textContent = "JDK не найден";
    }
    const sel = document.getElementById("npJava");
    if (sel) {
      const vers = Array.from(new Set([...state.jdks.map((j) => j.major).filter(Boolean), 25, 21, 17])).sort((a, b) => b - a);
      sel.innerHTML = vers
        .map((v) => `<option value="${v}" ${state.selectedJdk && state.selectedJdk.major === v ? "selected" : ""}>Java ${v}${state.jdks.some((j) => j.major === v) ? " (установлена)" : ""}</option>`)
        .join("");
    }
    renderDock();
  }

  function selectJdk(jdk, showToast = true) {
    state.selectedJdk = jdk;
    state.projectConfig.javaMajor = jdk.major || 21;
    statusJdkText.textContent = `JDK ${jdk.major}`;
    analyzeAllFiles();
    if (state.view === "builder") renderSidebar();
    if (showToast) notify(`Выбрана ${jdk.label}`);
  }

  async function runBuild() {
    if (state.isBuilding) return;
    state.isBuilding = true;
    state.buildErrors = [];
    const btn = document.getElementById("buildBtn");
    btn.classList.add("is-building");
    btn.querySelector("span").textContent = "Сборка…";
    statusDot.className = "status-dot busy";
    statusText.textContent = "Сборка .jar…";
    dockCard.classList.remove("collapsed");
    state.dockTab = "terminal";

    analyzeAllFiles();
    state.terminalEntries = [
      { type: "info", text: `▶ Сборка плагина ${state.projectName} (${state.selectedJdk ? state.selectedJdk.label : "JDK " + state.projectConfig.javaMajor})…` }
    ];
    renderDock();

    let res = { success: false, logs: [], errors: [], outputJarPath: null };
    try {
      if (api) {
        const filesPayload = {};
        for (const f of Object.values(state.files)) {
          if (!f.isDecompiled) filesPayload[f.id] = f.content;
        }
        res = await api.build.run({
          files: filesPayload,
          javaMajor: state.selectedJdk ? state.selectedJdk.major : state.projectConfig.javaMajor,
          projectDir: state.rootDir,
          buildMode: state.buildMode || "auto"
        });
        state.buildErrors = res.errors || [];
        if (api.build.sdkStatus) {
          const st = await api.build.sdkStatus(state.rootDir);
          if (st && st.sdk) state.sdkStatus = st.sdk;
        }
      }
    } catch (err) {
      state.terminalEntries.push({ type: "dim", text: `Ошибка сборки: ${err.message}` });
    }

    const hardErrors = (res.errors || []).filter((e) => e.severity === "error");
    state.isBuilding = false;
    btn.classList.remove("is-building");
    btn.querySelector("span").textContent = "▶ Собрать .jar";

    if (!res.success || hardErrors.length > 0) {
      statusDot.className = "status-dot err";
      statusText.textContent = hardErrors.length ? `Ошибок: ${hardErrors.length}` : "Ошибка сборки";
      for (const err of hardErrors) {
        state.terminalEntries.push({ type: "err-link", file: err.file, line: err.line, text: `✖ ${err.file}:${err.line} — ${err.message}` });
      }
      state.terminalEntries.push({ type: "dim", text: "BUILD FAILED" });
      notify(hardErrors.length ? `Ошибок компиляции: ${hardErrors.length}` : "Сборка завершилась с ошибкой — смотрите консоль");
    } else {
      statusDot.className = "status-dot";
      statusText.textContent = "Готово";
      if (res.outputJarPath) {
        state.lastBuiltJar = res.outputJarPath;
        state.lastBuiltJarSize = res.outputJarSizeKB || 0;
        state.terminalEntries.push({
          type: "ok",
          text: `✓ СОБРАН РЕАЛЬНЫЙ .JAR: ${res.outputJarPath} (${res.outputJarSizeKB} КБ)`
        });
        notify(`Плагин собран (${res.outputJarSizeKB} КБ): ${res.outputJarPath.split(/[\\/]/).pop()}`);
      } else {
        state.terminalEntries.push({ type: "ok", text: "✓ Проверка завершена без ошибок." });
        notify("Проверка кода пройдена без ошибок");
      }
    }
    updateDiagnosticsUI();
    renderDock();
    dockBody.scrollTop = dockBody.scrollHeight;
    if (state.view === "builder" || state.view === "server") renderSidebar();
  }

  function jumpToLine(fileId, lineNumber) {
    if (!state.files[fileId]) return;
    closeWikiReader();
    if (state.activeTab !== fileId) openFile(fileId);
    const lines = (state.files[fileId].content || "").split("\n");
    const target = Math.max(1, Math.min(lines.length, Number(lineNumber) || 1));
    let offset = 0;
    for (let i = 0; i < target - 1; i++) offset += lines[i].length + 1;
    state.activeLine = target;
    state.activeCol = 1;
    codeInput.focus();
    codeInput.setSelectionRange(offset, offset + (lines[target - 1] || "").length);
    codeInput.scrollTop = Math.max(0, (target - 4) * 23);
    syncScroll();
    renderGutterAndMarkers(target);
    updateQuickFixBar();
    updateCursorPosition();
  }

  // -------------------- AUTO-UPDATER --------------------
  async function checkForUpdates(forceOpen = false) {
    if (!api) return;
    const info = await api.update.check();
    if (!info) return;
    info.currentVersion = state.currentVersion;
    state.updateInfo = info;
    document.getElementById("updateRailDot").classList.toggle("hidden", !info.updateAvailable);

    if (info.updateAvailable && (forceOpen || !sessionStorage.getItem("aether_upd_later"))) {
      document.getElementById("updCurrentVer").textContent = `v${info.currentVersion}`;
      document.getElementById("updLatestVer").textContent = info.tag || `v${info.latestVersion}`;
      document.getElementById("updNotesList").innerHTML = (info.notes || []).map((n) => `<li>${escapeHtml(n)}</li>`).join("");
      const pw = document.getElementById("updProgressWrap");
      if (pw) pw.classList.add("hidden");
      document.getElementById("updActions").classList.remove("hidden");
      toggleModal("updateModal", true);
    } else if (forceOpen) {
      notify(`У вас установлена актуальная версия AetherIDE v${state.currentVersion}!`);
    }
  }

  // -------------------- RENDER SIDEBAR --------------------
  function renderTreeNodes(nodes, depth = 1) {
    const all = getAllDiagnostics();
    const diagBadge = (id) => {
      const list = all.filter((d) => d.file === id);
      const e = list.filter((d) => d.severity === "error").length;
      const w = list.filter((d) => d.severity === "warning").length;
      if (!e && !w) return "";
      return `<span class="tree-diag">${e ? `<span class="diag-err">${e}</span>` : ""}${w ? `<span class="diag-warn">${w}</span>` : ""}</span>`;
    };
    return nodes
      .map((n) => {
        const pad = 10 + depth * 13;
        if (n.type === "dir") {
          return `<div class="tree-row" style="padding-left:${pad}px"><span class="tree-chevron">⌄</span><span class="tree-icon ico-folder">▸</span>${escapeHtml(n.name)}</div>${renderTreeNodes(n.children || [], depth + 1)}`;
        }
        const f = state.files[n.relPath];
        if (!f) return "";
        return `<div class="tree-row ${state.activeTab === f.id ? "active" : ""}" style="padding-left:${pad}px" data-open="${escapeHtml(f.id)}"><span class="tree-icon ${f.iconClass}">${f.icon}</span><span>${escapeHtml(f.name)}</span>${diagBadge(f.id)}</div>`;
      })
      .join("");
  }

  function renderSidebar() {
    document.querySelectorAll(".rail-item[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view));
    const titles = {
      explorer: "ПРОЕКТ",
      builder: "СБОРКА .JAR",
      security: "ДЕКОМПИЛЯТОР & ЗАЩИТА",
      server: "СЕРВЕР MINECRAFT",
      music: "МУЗЫКА • 105+ ХИТОВ",
      helpers: "WIKI & ИНСТРУМЕНТЫ",
      github: "GITHUB"
    };
    sidebarTitle.textContent = titles[state.view] || "ПРОЕКТ";

    if (state.view === "explorer") {
      const seg = `
        <div class="seg-tabs">
          <button class="seg-tab ${state.explorerTab === "files" ? "active" : ""}" data-exp-tab="files">Файлы</button>
          <button class="seg-tab ${state.explorerTab === "rename" ? "active" : ""}" data-exp-tab="rename">Ренеймер и Поиск</button>
        </div>
      `;

      if (state.explorerTab === "files") {
        const allFiles = Object.values(state.files).filter((f) => !f.isDecompiled);
        const totalLines = allFiles.reduce((s, f) => s + (f.content || "").split("\n").length, 0);
        const allDiags = getAllDiagnostics();
        const errs = allDiags.filter((d) => d.severity === "error").length;

        const treeHtml = state.tree
          ? `<div class="tree-row"><span class="tree-chevron">⌄</span><span class="tree-icon ico-folder">▸</span>${escapeHtml(state.projectName)}</div>${renderTreeNodes(state.tree, 1)}`
          : `<div class="tree-row"><span class="tree-chevron">⌄</span><span class="tree-icon ico-folder">▸</span>${escapeHtml(state.projectName)}</div>` +
            allFiles
              .map((f) => `<div class="tree-row ${state.activeTab === f.id ? "active" : ""}" style="padding-left:22px" data-open="${escapeHtml(f.id)}"><span class="tree-icon ${f.iconClass}">${f.icon}</span><span>${escapeHtml(f.name)}</span></div>`)
              .join("");

        sidebarBody.innerHTML = `
          ${seg}
          ${treeHtml}
          <div class="clean-card" style="margin-top:12px;">
            <h4><span>Сводка проекта</span><span class="frost-badge ${errs === 0 ? "ok-badge" : "warn-badge"}">${errs === 0 ? "Чисто" : `${errs} ош.`}</span></h4>
            <p>Файлов: <strong>${allFiles.length}</strong> • Строк: <strong>${totalLines}</strong></p>
            <div class="btn-row">
              <button class="pill-btn-soft" id="expNewPluginBtn">+ Новый плагин</button>
              <button class="pill-btn-soft" id="expOpenFolderBtn">Открыть папку</button>
            </div>
          </div>
        `;
        document.getElementById("expNewPluginBtn").addEventListener("click", () => toggleModal("pluginWizardModal", true));
        document.getElementById("expOpenFolderBtn").addEventListener("click", openFolderFromDisk);
      } else {
        sidebarBody.innerHTML = `
          ${seg}
          <div class="clean-card">
            <h4>Ренеймер плагина и классов</h4>
            <p>Заменяет имя плагина, класса или пакета по всему проекту и переименовывает .java/.kt файлы.</p>
            <label class="field-label">Старое название</label>
            <input class="clean-input" id="rnOldInput" value="${escapeHtml(state.projectName)}" />
            <label class="field-label">Новое название</label>
            <input class="clean-input" id="rnNewInput" placeholder="NewPluginName" />
            <div style="display:flex;flex-direction:column;gap:5px;margin-top:8px;font-size:11.5px;color:var(--text-soft);">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="rnFilesCheck" checked /> Переименовать .java / .kt файлы</label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="rnCaseCheck" checked /> Учитывать регистр</label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="rnWordCheck" /> Только целое слово</label>
            </div>
            <div id="rnPreviewBox" style="margin-top:7px;font-size:11.5px;color:var(--accent-bright);"></div>
            <button class="pill-btn" id="rnApplyBtn">Переименовать в проекте</button>
          </div>

          <div class="clean-card">
            <h4>Поиск текста по проекту</h4>
            <input class="clean-input" id="globalSearchInput" placeholder="Поиск по всем файлам…" />
            <div id="globalSearchResults"></div>
          </div>
        `;
        const oldInp = document.getElementById("rnOldInput");
        const newInp = document.getElementById("rnNewInput");
        const previewBox = document.getElementById("rnPreviewBox");
        const updatePreview = async () => {
          const filesMap = {};
          for (const f of Object.values(state.files)) if (!f.isDecompiled) filesMap[f.id] = f.content;
          const p = await api.rename.preview({
            files: filesMap,
            oldName: oldInp.value,
            newName: newInp.value,
            matchCase: document.getElementById("rnCaseCheck").checked,
            wholeWord: document.getElementById("rnWordCheck").checked
          });
          previewBox.textContent = p.totalMatches
            ? `Найдено: ${p.totalMatches} совп. в ${p.affectedFiles.length} файл. (файлов к переим.: ${p.renamedFiles.length})`
            : oldInp.value && newInp.value ? "Совпадений не найдено" : "";
        };
        ["rnOldInput", "rnNewInput", "rnCaseCheck", "rnWordCheck"].forEach((id) =>
          document.getElementById(id).addEventListener("input", updatePreview)
        );
        document.getElementById("rnApplyBtn").addEventListener("click", async () => {
          const oldName = oldInp.value.trim();
          const newName = newInp.value.trim();
          const renameFiles = document.getElementById("rnFilesCheck").checked;
          const matchCase = document.getElementById("rnCaseCheck").checked;
          const wholeWord = document.getElementById("rnWordCheck").checked;
          if (!oldName || !newName || oldName === newName) return notify("Введите старое и новое название");
          if (api.isDesktop && state.rootDir) {
            try {
              const res = await api.rename.applyDisk({ rootDir: state.rootDir, oldName, newName, renameFiles, matchCase, wholeWord });
              if (res.project) loadDiskProject(res.project);
              notify(`Заменено ${res.replacedOccurrences} совп. в ${res.updatedFilesCount} файлах`);
            } catch (err) { notify(`Ошибка: ${err.message}`); }
          } else {
            const esc = oldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const re = new RegExp(wholeWord ? `\\b${esc}\\b` : esc, matchCase ? "g" : "gi");
            let total = 0;
            const nextFiles = {};
            const nextTabs = [];
            for (const [id, f] of Object.entries(state.files)) {
              if (f.isDecompiled) { nextFiles[id] = f; continue; }
              total += (f.content.match(re) || []).length;
              const updatedContent = f.content.replace(re, newName);
              let newId = id;
              let newFileName = f.name;
              if (renameFiles && (f.name === `${oldName}.java` || f.name === `${oldName}.kt`)) {
                newFileName = f.name.replace(oldName, newName);
                newId = id.slice(0, id.length - f.name.length) + newFileName;
              }
              nextFiles[newId] = { ...f, id: newId, name: newFileName, content: updatedContent, dirty: true };
              if (state.openTabs.includes(id)) nextTabs.push(newId);
              if (state.activeTab === id) state.activeTab = newId;
            }
            state.files = nextFiles;
            if (nextTabs.length) state.openTabs = nextTabs;
            if (state.projectName === oldName) {
              state.projectName = newName;
              document.getElementById("activeProjectName").textContent = newName;
            }
            renderTabs(); renderEditorContent(); analyzeAllFiles(); renderSidebar();
            notify(`Заменено "${oldName}" → "${newName}" (${total} совп.)`);
          }
        });

        const inp = document.getElementById("globalSearchInput");
        const out = document.getElementById("globalSearchResults");
        inp.addEventListener("input", () => {
          const q = inp.value.trim().toLowerCase();
          if (!q) { out.innerHTML = ""; return; }
          const hits = [];
          for (const f of Object.values(state.files)) {
            f.content.split("\n").forEach((ln, idx) => {
              if (ln.toLowerCase().includes(q)) hits.push({ file: f.id, name: f.name, line: idx + 1, text: ln.trim() });
            });
          }
          out.innerHTML = hits.slice(0, 25).map((h) => `<div class="option-row" data-jump-file="${escapeHtml(h.file)}" data-jump-line="${h.line}"><span style="overflow:hidden;text-overflow:ellipsis;max-width:155px;">${escapeHtml(h.text)}</span><span class="muted-tag">${escapeHtml(h.name)}:${h.line}</span></div>`).join("");
        });
      }
    } else if (state.view === "builder") {
      const jdkHtml = state.jdks
        .map(
          (j) => `
          <div class="jdk-item ${state.selectedJdk && state.selectedJdk.id === j.id ? "active" : ""}" data-select-jdk="${escapeHtml(j.id)}">
            <div class="jdk-item-top"><span>Java ${j.major} (${escapeHtml(j.version)})</span>${j.isDefault ? `<span class="frost-badge">Основная</span>` : ""}</div>
            <div class="jdk-item-path" title="${escapeHtml(j.home)}">${escapeHtml(j.home)}</div>
          </div>
        `
        )
        .join("");

      const cfg = state.projectConfig;
      const sdk = state.sdkStatus || { ready: false, present: 0, total: 12 };
      sidebarBody.innerHTML = `
        ${
          state.lastBuiltJar
            ? `
          <div class="jar-output-card">
            <strong>✓ Собранный плагин (${state.lastBuiltJarSize} КБ)</strong>
            <code>${escapeHtml(state.lastBuiltJar)}</code>
            <div class="btn-row">
              <button class="pill-btn-soft" id="openBuiltJarDirBtn">Показать в папке</button>
              <button class="pill-btn-soft" id="deployBuiltJarBtn">В /plugins сервера</button>
            </div>
          </div>
        `
            : ""
        }

        <div class="clean-card">
          <h4><span>Реальная сборка .jar</span><span class="frost-badge ${sdk.ready ? "ok-badge" : ""}">${sdk.ready ? "SDK Готов" : `SDK ${sdk.present}/${sdk.total}`}</span></h4>
          <p>Компилирует Java через JDK <code>javac</code> с реальным Spigot/Paper 1.21.4 + Adventure SDK и упаковывает готовый <code>.jar</code>.</p>
          <label class="field-label">Движок сборки</label>
          <select class="clean-select" id="buildModeSelect">
            <option value="auto" ${state.buildMode === "auto" ? "selected" : ""}>AetherBuild (Автономный .jar)</option>
            <option value="gradle" ${state.buildMode === "gradle" ? "selected" : ""}>Gradle (gradlew / system)</option>
            <option value="maven" ${state.buildMode === "maven" ? "selected" : ""}>Maven (mvnw / system)</option>
          </select>
          <button class="pill-btn" id="sidebarBuildRunBtn" style="margin-top:8px;">▶ Собрать реальный .jar</button>
          ${!sdk.ready && api.isDesktop ? `<button class="pill-btn-soft" id="preloadSdkBtn" style="margin-top:6px;">⬇ Подгрузить Spigot/Paper SDK (~6 МБ)</button>` : ""}
        </div>

        <div class="clean-card">
          <h4><span>Установленные JDK</span><span class="frost-badge">${state.jdks.length}</span></h4>
          ${jdkHtml || `<p>JDK не найден. Установите JDK 17 или 21.</p>`}
          <button class="pill-btn-soft" id="rescanJdkBtn" style="margin-top:8px;">↻ Обновить список JDK</button>
        </div>

        <div class="clean-card">
          <h4>Конфигурация pom.xml / Gradle</h4>
          <label class="field-label">Имя плагина</label>
          <input class="clean-input" id="wizName" value="${escapeHtml(cfg.name)}" />
          <label class="field-label">Group ID</label>
          <input class="clean-input" id="wizGroup" value="${escapeHtml(cfg.groupId)}" />
          <label class="field-label">Целевая Java</label>
          <select class="clean-select" id="wizJava">${[25, 21, 17].map((v) => `<option value="${v}" ${Number(cfg.javaMajor) === v ? "selected" : ""}>Java ${v}</option>`).join("")}</select>
          <div class="btn-row">
            <button class="pill-btn-soft" id="applyPomBtn">Обновить pom.xml</button>
            <button class="pill-btn-soft" id="applyGradleBtn">Gradle конфиги</button>
          </div>
        </div>
      `;

      document.getElementById("buildModeSelect").addEventListener("change", (e) => { state.buildMode = e.target.value; });
      document.getElementById("sidebarBuildRunBtn").addEventListener("click", runBuild);
      document.getElementById("rescanJdkBtn").addEventListener("click", () => { loadSystemJdks(); notify("Список JDK обновлён"); });

      const sdkBtn = document.getElementById("preloadSdkBtn");
      if (sdkBtn) {
        sdkBtn.addEventListener("click", async () => {
          sdkBtn.textContent = "Загрузка Spigot/Adventure SDK…";
          dockCard.classList.remove("collapsed");
          state.dockTab = "terminal";
          try {
            state.sdkStatus = await api.build.ensureSdk();
            renderSidebar();
            notify("Minecraft Plugin SDK загружен и готов к офлайн-сборке!");
          } catch (err) {
            notify(`Ошибка загрузки SDK: ${err.message}`);
            renderSidebar();
          }
        });
      }

      const openJarBtn = document.getElementById("openBuiltJarDirBtn");
      if (openJarBtn) openJarBtn.addEventListener("click", () => api.build.showInFolder(state.lastBuiltJar));
      const depJarBtn = document.getElementById("deployBuiltJarBtn");
      if (depJarBtn) {
        depJarBtn.addEventListener("click", async () => {
          if (!state.serverInfo) {
            notify("Сначала подключите папку сервера");
            await pickAndOpenServerFolder();
            if (!state.serverInfo) return;
          }
          const r = await api.server.deployJar({ serverDir: state.serverInfo.serverDir, jarPath: state.lastBuiltJar });
          if (r) {
            state.serverInfo = r.server;
            notify(`Собранный плагин скопирован в ${state.serverInfo.serverName}/plugins!`);
          }
        });
      }

      document.getElementById("applyPomBtn").addEventListener("click", () => {
        cfg.name = document.getElementById("wizName").value.trim() || "AeFunSettings";
        cfg.groupId = document.getElementById("wizGroup").value.trim() || "aether.dev.pro";
        cfg.javaMajor = Number(document.getElementById("wizJava").value) || 21;
        state.files["pom.xml"] = {
          id: "pom.xml", name: "pom.xml", lang: "xml", icon: "M", iconClass: "ico-xml", dirty: true,
          content: `<project xmlns="http://maven.apache.org/POM/4.0.0">\n    <modelVersion>4.0.0</modelVersion>\n    <groupId>${cfg.groupId}</groupId>\n    <artifactId>${cfg.name}</artifactId>\n    <version>${cfg.version}</version>\n    <properties>\n        <maven.compiler.source>${cfg.javaMajor}</maven.compiler.source>\n        <maven.compiler.target>${cfg.javaMajor}</maven.compiler.target>\n    </properties>\n</project>\n`
        };
        closeWikiReader(); openFile("pom.xml"); analyzeAllFiles();
        notify(`pom.xml обновлён под Java ${cfg.javaMajor}`);
      });
      document.getElementById("applyGradleBtn").addEventListener("click", () => {
        cfg.name = document.getElementById("wizName").value.trim() || "AeFunSettings";
        state.files["settings.gradle"] = {
          id: "settings.gradle", name: "settings.gradle", lang: "gradle", icon: "G", iconClass: "ico-gradle", dirty: true,
          content: `rootProject.name = '${cfg.name}'\n\npluginManagement {\n    repositories {\n        gradlePluginPortal()\n        mavenCentral()\n    }\n}\n`
        };
        closeWikiReader(); openFile("settings.gradle"); analyzeAllFiles();
        notify(`settings.gradle обновлён для ${cfg.name}`);
      });
    } else if (state.view === "security") {
      const scan = state.virusReport;
      const rep = state.jarReport;
      const q = (state.jarSearch || "").trim().toLowerCase();

      sidebarBody.innerHTML = `
        <div class="clean-card">
          <h4><span>Декомпилятор .jar</span><span class="frost-badge ${state.hasCfr ? "ok-badge" : ""}">${state.hasCfr ? "CFR 0.152" : "Авто-CFR"}</span></h4>
          <div class="btn-row">
            <button class="pill-btn" id="pickJarCard" style="margin-top:0;">Открыть .jar</button>
            ${rep ? `<button class="pill-btn-soft" id="exportJarProjBtn">В исходники</button>` : `<button class="pill-btn-soft" id="scanCurProjBtn">Проверить код</button>`}
          </div>
          ${rep ? `<p style="margin-top:7px;"><strong>${escapeHtml(rep.fileName)}</strong> • Классов: ${rep.classCount} • ${escapeHtml(rep.javaLabel)}</p>` : `<p style="margin-top:7px;">Откройте любой .jar плагин — CFR автоматически декомпилирует классы в чистый Java-код и проверит на бэкдоры.</p>`}
        </div>

        <div class="seg-tabs">
          <button class="seg-tab ${state.secTab === "classes" ? "active" : ""}" data-sec-tab="classes">Классы${rep ? ` (${rep.classCount})` : ""}</button>
          <button class="seg-tab ${state.secTab === "resources" ? "active" : ""}" data-sec-tab="resources">Ресурсы${rep && rep.resources ? ` (${rep.resources.length})` : ""}</button>
          <button class="seg-tab ${state.secTab === "antivirus" ? "active" : ""}" data-sec-tab="antivirus">Антивирус</button>
        </div>

        ${
          state.secTab === "classes"
            ? rep
              ? `
                <input class="clean-input" id="jarClassSearch" value="${escapeHtml(state.jarSearch)}" placeholder="Фильтр по классу или пакету…" style="margin-bottom:8px;" />
                ${(rep.packages || [])
                  .map((pg) => {
                    const matched = pg.items.filter((c) => !q || c.fqn.toLowerCase().includes(q));
                    if (!matched.length) return "";
                    return `
                      <div class="pkg-group">
                        <div class="pkg-head" title="${escapeHtml(pg.pkg)}">${escapeHtml(pg.pkg)}</div>
                        ${matched
                          .slice(0, 60)
                          .map(
                            (c) => `<div class="tree-row" data-decompile-class="${escapeHtml(c.name)}" title="Декомпилировать ${escapeHtml(c.fqn)}"><span class="tree-icon ico-java">J</span><span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.simpleName)}.java</span></div>`
                          )
                          .join("")}
                      </div>
                    `;
                  })
                  .join("")}
              `
              : `<div class="clean-card"><p>Нажмите «Открыть .jar», чтобы просмотреть дерево пакетов и декомпилировать любой класс в Java-код.</p></div>`
            : state.secTab === "resources"
            ? rep && rep.resources && rep.resources.length
              ? rep.resources
                  .map(
                    (r) => `<div class="tree-row" data-read-jar-entry="${escapeHtml(r.name)}"><span class="tree-icon ico-yml">≡</span><span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.name)}</span></div>`
                  )
                  .join("")
              : `<div class="clean-card"><p>Откройте .jar для просмотра plugin.yml, config.yml и других ресурсов.</p></div>`
            : `
              <div class="btn-row" style="margin-bottom:8px;">
                <button class="pill-btn-soft" id="scanJarFileBtn">Сканировать .jar</button>
                <button class="pill-btn-soft" id="scanCurProjBtn2">Текущий проект</button>
              </div>
              ${
                scan
                  ? `
                <div class="risk-meter ${scan.status}">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
                    <strong>${escapeHtml(scan.targetName)}</strong>
                    <span class="frost-badge ${scan.status === "safe" ? "ok-badge" : "warn-badge"}">${escapeHtml(scan.verdict)}</span>
                  </div>
                  <p style="font-size:11.5px;color:var(--text-soft);">Риск: <strong>${scan.riskScore}/100</strong> • Файлов: ${scan.scannedFiles}</p>
                  ${
                    scan.findings.length
                      ? scan.findings
                          .slice(0, 20)
                          .map(
                            (f) => `
                          <div class="threat-card ${f.severity}" ${rep && f.location.endsWith(".class") ? `data-decompile-class="${escapeHtml(f.location)}" style="cursor:pointer;" title="Нажмите, чтобы декомпилировать подозрительный класс"` : ""}>
                            <strong style="color:${f.severity === "critical" ? "var(--err)" : "var(--warn)"};display:block;">${escapeHtml(f.title)}</strong>
                            <span style="color:var(--text-soft);display:block;margin:2px 0;">${escapeHtml(f.desc)}</span>
                            <code style="font-size:10.5px;color:var(--accent-bright);">${escapeHtml(f.location)}${rep && f.location.endsWith(".class") ? " (открыть код ↗)" : ""}</code>
                          </div>
                        `
                          )
                          .join("")
                      : `<p style="margin-top:6px;color:var(--ok);font-size:11.5px;">✓ Опасных сигнатур, вебхуков и бэкдоров не обнаружено.</p>`
                  }
                </div>
              `
                  : `<div class="clean-card"><p>Проверяет бинарные .class и исходный код на Force-OP, RCE, вебхуки Discord/TG, заражение /plugins и обфускацию.</p></div>`
              }
            `
        }
      `;

      document.getElementById("pickJarCard").addEventListener("click", openAndInspectRealJar);
      const expBtn = document.getElementById("exportJarProjBtn");
      if (expBtn && rep && rep.jarPath) {
        expBtn.addEventListener("click", async () => {
          expBtn.textContent = "Декомпиляция…";
          notify("Декомпиляция всего .jar в исходный проект (CFR 0.152)…");
          try {
            const proj = await api.jar.exportProject({ jarPath: rep.jarPath });
            if (proj) {
              state.hasCfr = true;
              loadDiskProject(proj);
              switchSidebar("explorer");
              notify(`Плагин декомпилирован и открыт как проект: ${proj.projectName}!`);
            }
          } catch (err) {
            notify(`Ошибка экспорта: ${err.message}`);
          } finally {
            expBtn.textContent = "В исходники";
          }
        });
      }
      const jarSearchInp = document.getElementById("jarClassSearch");
      if (jarSearchInp) {
        jarSearchInp.addEventListener("input", () => {
          state.jarSearch = jarSearchInp.value;
          renderSidebar();
          const ni = document.getElementById("jarClassSearch");
          if (ni) { ni.focus(); ni.setSelectionRange(ni.value.length, ni.value.length); }
        });
      }
      const scanJarBtn = document.getElementById("scanJarFileBtn");
      if (scanJarBtn) {
        scanJarBtn.addEventListener("click", async () => {
          try {
            const res = await api.jar.scanFile(null);
            if (!res) return;
            state.virusReport = res.report;
            state.secTab = "antivirus";
            renderSidebar();
            notify(`Антивирус: ${res.report.verdict} (риск ${res.report.riskScore}/100)`);
          } catch (err) { notify(`Ошибка сканера: ${err.message}`); }
        });
      }
      const runScanProj = async () => {
        const filesMap = {};
        for (const f of Object.values(state.files)) if (!f.isDecompiled) filesMap[f.id] = f.content;
        state.virusReport = await api.jar.scanProject(filesMap);
        state.secTab = "antivirus";
        renderSidebar();
        notify(`Проверка проекта: ${state.virusReport.verdict}`);
      };
      const sp1 = document.getElementById("scanCurProjBtn");
      const sp2 = document.getElementById("scanCurProjBtn2");
      if (sp1) sp1.addEventListener("click", runScanProj);
      if (sp2) sp2.addEventListener("click", runScanProj);
    } else if (state.view === "server") {
      const srv = state.serverInfo;
      if (!srv) {
        sidebarBody.innerHTML = `
          <div class="drop-card" id="pickServerFolderBtn">
            <strong>Подключить папку сервера</strong>
            <span>Управление /plugins, server.properties, eula.txt, Aikar-скрипт и живая консоль</span>
          </div>
          <div class="clean-card">
            <h4>Интеграция с сервером</h4>
            <p>• Вкл/выкл плагинов (.jar ↔ .disabled)<br/>• Отправка свежесобранного .jar прямо в /plugins<br/>• Запуск/стоп тестового Paper/Spigot в консоли IDE<br/>• Ошибки из logs/latest.log</p>
          </div>
        `;
        document.getElementById("pickServerFolderBtn").addEventListener("click", pickAndOpenServerFolder);
      } else {
        const p = srv.properties;
        sidebarBody.innerHTML = `
          <div class="clean-card">
            <h4><span>${escapeHtml(srv.serverName)}</span><span class="frost-badge ${state.serverRunning ? "ok-badge" : ""}">${state.serverRunning ? "ОНЛАЙН" : "СТОП"}</span></h4>
            <p>Ядро: <strong>${escapeHtml(srv.coreJar || "не найдено")}</strong> • Плагинов: <strong>${srv.pluginsCount}</strong></p>
            <div class="btn-row">
              <button class="pill-btn-soft" id="srvStartStopBtn">${state.serverRunning ? "⏹ Остановить" : "▶ Запустить"}</button>
              <button class="pill-btn-soft" id="srvDeployBtn">${state.lastBuiltJar ? "📦 Деплой .jar" : "📦 В /plugins"}</button>
            </div>
            <div class="btn-row" style="margin-top:6px;">
              <button class="pill-btn-soft" id="srvGenScriptBtn">Aikar start.bat</button>
              <button class="pill-btn-soft" id="srvChangeDirBtn">Сменить папку</button>
            </div>
          </div>

          <div class="clean-card">
            <h4>Настройки сервера</h4>
            <label style="display:flex;align-items:center;gap:7px;font-size:12px;margin:6px 0;cursor:pointer;">
              <input type="checkbox" id="srvEulaChk" ${srv.eulaAccepted ? "checked" : ""} /> Принять Minecraft EULA (eula=true)
            </label>
            <div class="btn-row" style="margin-top:4px;">
              <div><label class="field-label">Порт</label><input class="clean-input" id="srvPort" value="${escapeHtml(p.port)}" /></div>
              <div><label class="field-label">Макс. игроков</label><input class="clean-input" id="srvMax" value="${escapeHtml(p.maxPlayers)}" /></div>
            </div>
            <label class="field-label">MOTD</label>
            <input class="clean-input" id="srvMotd" value="${escapeHtml(p.motd)}" />
            <div class="btn-row" style="margin-top:4px;">
              <div>
                <label class="field-label">Online-Mode</label>
                <select class="clean-select" id="srvOnline">
                  <option value="true" ${p.onlineMode === "true" ? "selected" : ""}>Лицензия</option>
                  <option value="false" ${p.onlineMode === "false" ? "selected" : ""}>Офлайн</option>
                </select>
              </div>
              <div>
                <label class="field-label">Режим</label>
                <select class="clean-select" id="srvGm">
                  <option value="survival" ${p.gamemode === "survival" ? "selected" : ""}>Survival</option>
                  <option value="creative" ${p.gamemode === "creative" ? "selected" : ""}>Creative</option>
                  <option value="adventure" ${p.gamemode === "adventure" ? "selected" : ""}>Adventure</option>
                </select>
              </div>
            </div>
            <button class="pill-btn" id="srvSavePropsBtn">Сохранить server.properties</button>
          </div>

          <div class="clean-card">
            <h4><span>Плагины (/plugins)</span><span class="frost-badge">${srv.plugins.length}</span></h4>
            ${
              srv.plugins.length
                ? srv.plugins
                    .map(
                      (pl) => `
                    <div class="plugin-srv-row ${pl.enabled ? "" : "disabled"}">
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(pl.name)}">${escapeHtml(pl.displayName)} <small style="color:var(--text-dim);">(${pl.sizeKB} КБ)</small></span>
                      <button class="srv-toggle-btn ${pl.enabled ? "" : "off"}" data-toggle-srv-plugin="${escapeHtml(pl.name)}">${pl.enabled ? "ВКЛ" : "ВЫКЛ"}</button>
                    </div>
                  `
                    )
                    .join("")
                : `<p>Папка /plugins пуста.</p>`
            }
          </div>
          ${
            srv.recentErrors && srv.recentErrors.length
              ? `<div class="clean-card"><h4>Ошибки latest.log (${srv.recentErrors.length})</h4><p style="font-family:var(--font-mono);font-size:10.5px;color:var(--err);max-height:110px;overflow-y:auto;">${srv.recentErrors.map((e) => escapeHtml(e)).join("<br/>")}</p></div>`
              : ""
          }
        `;

        document.getElementById("srvChangeDirBtn").addEventListener("click", pickAndOpenServerFolder);
        document.getElementById("srvSavePropsBtn").addEventListener("click", async () => {
          state.serverInfo = await api.server.saveSettings({
            serverDir: srv.serverDir,
            eulaAccepted: document.getElementById("srvEulaChk").checked,
            properties: {
              port: document.getElementById("srvPort").value.trim(),
              maxPlayers: document.getElementById("srvMax").value.trim(),
              motd: document.getElementById("srvMotd").value.trim(),
              onlineMode: document.getElementById("srvOnline").value,
              gamemode: document.getElementById("srvGm").value
            }
          });
          notify("server.properties и eula.txt сохранены");
          renderSidebar();
        });
        document.getElementById("srvGenScriptBtn").addEventListener("click", async () => {
          if (!srv.coreJar) return notify("В папке сервера не найден .jar файл ядра");
          const res = await api.server.genStartScript({ serverDir: srv.serverDir, coreJar: srv.coreJar, ramGB: 4 });
          notify(`Создан Aikar-скрипт: ${res.scriptPath}`);
        });
        document.getElementById("srvDeployBtn").addEventListener("click", async () => {
          const res = await api.server.deployJar({ serverDir: srv.serverDir, jarPath: state.lastBuiltJar || null });
          if (res) {
            state.serverInfo = res.server;
            renderSidebar();
            notify("Плагин скопирован в /plugins");
          }
        });
        document.getElementById("srvStartStopBtn").addEventListener("click", async () => {
          if (state.serverRunning) {
            await api.server.stop();
            notify("Отправлена команда остановки (stop)…");
          } else {
            try {
              dockCard.classList.remove("collapsed");
              state.dockTab = "terminal";
              state.terminalEntries = [{ type: "info", text: `Запуск Minecraft сервера в ${srv.serverDir}…` }];
              renderDock();
              await api.server.start({
                serverDir: srv.serverDir,
                coreJar: srv.coreJar,
                ramGB: 2,
                javaMajor: state.selectedJdk ? state.selectedJdk.major : 21
              });
              state.serverRunning = true;
              document.getElementById("srvLiveDot").classList.remove("hidden");
              document.getElementById("serverCmdBar").classList.remove("hidden");
              renderSidebar();
            } catch (err) { notify(`Ошибка запуска: ${err.message}`); }
          }
        });
      }
    } else if (state.view === "music") {
      const ms = Wave.getState();
      const fmtTime = (sec) => {
        const s = Math.max(0, Math.floor(sec || 0));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      };
      const pct = ms.duration > 0 ? Math.round((ms.currentTime / ms.duration) * 1000) : 0;
      const cats = [
        { id: "tiktok", label: "TikTok (25)" },
        { id: "phonk", label: "Phonk (22)" },
        { id: "youtube", label: "YouTube (22)" },
        { id: "ru", label: "RU/СНГ (20)" },
        { id: "gaming", label: "Gaming (16)" }
      ];

      let listHtml = "";
      if (state.musicTab === "chart") {
        const filtered = Wave.catalog.filter((t) => t.cat === state.musicCat);
        listHtml = `
          <div class="cat-chips">
            ${cats.map((c) => `<button class="cat-chip ${state.musicCat === c.id ? "active" : ""}" data-music-cat="${c.id}">${c.label}</button>`).join("")}
          </div>
          ${filtered
            .map(
              (t, i) => `
              <div class="music-track-row ${ms.current && ms.current.id === t.id ? "active" : ""}" data-play-cat="${escapeHtml(state.musicCat)}" data-play-idx="${i}">
                <span class="mtr-num">${ms.current && ms.current.id === t.id && ms.isPlaying ? "♫" : i + 1}</span>
                ${t.cover ? `<img src="${escapeHtml(t.cover)}" class="mtr-thumb" alt="" />` : ""}
                <div class="mtr-meta"><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(t.artist)}</small></div>
              </div>
            `
            )
            .join("")}
        `;
      } else if (state.musicTab === "search") {
        const res = Wave.searchResults || [];
        listHtml = res.length
          ? res
              .map(
                (t, i) => `
                <div class="music-track-row ${ms.current && ms.current.id === t.id ? "active" : ""}" data-play-src="search" data-play-idx="${i}">
                  ${t.cover ? `<img src="${escapeHtml(t.cover)}" class="mtr-thumb" alt="" />` : `<span class="mtr-num">${i + 1}</span>`}
                  <div class="mtr-meta"><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(t.artist)} • ${escapeHtml(t.source)}</small></div>
                </div>
              `
              )
              .join("")
          : `<div class="clean-card"><p>Введите название песни или исполнителя в строке поиска выше и нажмите «Найти».</p></div>`;
      } else if (state.musicTab === "radio") {
        const rTags = (MusicMeta && MusicMeta.RADIO_TAGS) || [];
        const stations = Wave.radioStations || [];
        listHtml = `
          <div class="cat-chips">
            ${rTags.map((r) => `<button class="cat-chip ${state.musicRadioTag === r.tag ? "active" : ""}" data-radio-tag="${r.tag}">${r.label}</button>`).join("")}
          </div>
          ${
            stations.length
              ? stations
                  .map(
                    (s, i) => `
                  <div class="music-track-row ${ms.current && ms.current.id === s.id ? "active" : ""}" data-play-src="radio" data-play-idx="${i}">
                    <span class="mtr-num">${ms.current && ms.current.id === s.id && ms.isPlaying ? "●" : "📻"}</span>
                    <div class="mtr-meta"><strong>${escapeHtml(s.title)}</strong><small>${escapeHtml(s.artist)}</small></div>
                  </div>
                `
                  )
                  .join("")
              : `<div class="clean-card"><p>Нажмите на жанр выше, чтобы загрузить живые 24/7 радиостанции (полные треки нон-стоп).</p></div>`
          }
        `;
      } else {
        const locs = Wave.localTracks || [];
        listHtml = `
          <button class="pill-btn-soft" id="waveAddLocalBtn" style="margin-bottom:8px;">+ Добавить файлы (.mp3 / .wav / .flac)</button>
          ${
            locs.length
              ? locs
                  .map(
                    (t, i) => `
                  <div class="music-track-row ${ms.current && ms.current.id === t.id ? "active" : ""}" data-play-src="local" data-play-idx="${i}">
                    <span class="mtr-num">${i + 1}</span>
                    <div class="mtr-meta"><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(t.artist)}</small></div>
                  </div>
                `
                  )
                  .join("")
              : `<div class="clean-card"><p>Добавьте свои локальные аудиофайлы с ПК или телефона.</p></div>`
          }
        `;
      }

      sidebarBody.innerHTML = `
        <div class="music-now-card">
          <div class="music-now-top">
            <img src="${escapeHtml((ms.current && ms.current.cover) || "../../assets/aetherdev-logo.jpg")}" class="music-cover" id="musicCoverImg" alt="" />
            <div class="music-now-info">
              <div class="music-now-title" id="waveTitle">${escapeHtml(ms.current ? ms.current.title : "Выберите трек")}</div>
              <div class="music-now-artist" id="waveSub">${escapeHtml(ms.current ? ms.current.artist : "105 хитов TikTok & YouTube")}</div>
              <div class="music-now-status" id="waveStatus">${escapeHtml(ms.statusMsg)}</div>
            </div>
          </div>
          <div class="music-seek-row">
            <span id="musicCurTime">${fmtTime(ms.currentTime)}</span>
            <input type="range" id="musicSeekBar" min="0" max="1000" value="${pct}" />
            <span id="musicDurTime">${ms.current && ms.current.isLiveRadio ? "LIVE" : fmtTime(ms.duration)}</span>
          </div>
          <div class="music-ctrl-row">
            <div class="music-btns">
              <button class="music-step-btn" id="wavePrevBtn" title="Назад">⏮</button>
              <button class="music-play-main" id="wavePlayBtn" title="Играть / Пауза">${ms.isPlaying ? "⏸" : "▶"}</button>
              <button class="music-step-btn" id="waveNextBtn" title="Дальше">⏭</button>
            </div>
            <div class="music-vol-mini">
              <span>🔊</span>
              <input type="range" id="waveVolSlider" min="0" max="1" step="0.02" value="${ms.volume}" />
            </div>
          </div>
        </div>

        <div class="music-search-row">
          <input class="clean-input" id="musicSearchInput" value="${escapeHtml(state.musicQuery)}" placeholder="Найти любую песню онлайн…" />
          <button class="pill-btn-soft" id="musicSearchBtn" style="width:auto;padding:0 12px;">Найти</button>
        </div>

        <div class="seg-tabs">
          <button class="seg-tab ${state.musicTab === "chart" ? "active" : ""}" data-music-tab="chart">Чарт 105</button>
          <button class="seg-tab ${state.musicTab === "search" ? "active" : ""}" data-music-tab="search">Поиск</button>
          <button class="seg-tab ${state.musicTab === "radio" ? "active" : ""}" data-music-tab="radio">Радио</button>
          <button class="seg-tab ${state.musicTab === "local" ? "active" : ""}" data-music-tab="local">Файлы</button>
        </div>

        ${listHtml}
      `;

      document.getElementById("wavePlayBtn").addEventListener("click", () => Wave.toggle());
      document.getElementById("wavePrevBtn").addEventListener("click", () => Wave.prev());
      document.getElementById("waveNextBtn").addEventListener("click", () => Wave.next());
      document.getElementById("waveVolSlider").addEventListener("input", (e) => Wave.setVolume(e.target.value));
      document.getElementById("musicSeekBar").addEventListener("input", (e) => Wave.seek(Number(e.target.value) / 1000));

      const doMusicSearch = async () => {
        const inp = document.getElementById("musicSearchInput");
        const q = inp ? inp.value.trim() : "";
        if (!q) return;
        state.musicQuery = q;
        state.musicTab = "search";
        const btn = document.getElementById("musicSearchBtn");
        if (btn) btn.textContent = "…";
        const found = await Wave.search(q);
        renderSidebar();
        if (!found.length) notify("Ничего не найдено — проверьте интернет или запрос");
      };
      document.getElementById("musicSearchBtn").addEventListener("click", doMusicSearch);
      document.getElementById("musicSearchInput").addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); doMusicSearch(); }
      });

      const addLocBtn = document.getElementById("waveAddLocalBtn");
      if (addLocBtn) {
        addLocBtn.addEventListener("click", async () => {
          if (api.isDesktop) {
            const picked = await api.music.pickTracks();
            if (picked && picked.length) {
              Wave.addLocalTracks(picked);
              renderSidebar();
              notify(`Добавлено треков: ${picked.length}`);
            }
          } else {
            document.getElementById("webAudioFileInput").click();
          }
        });
      }
    } else if (state.view === "github") {
      const gh = state.github;
      if (gh.connected && gh.user) {
        sidebarBody.innerHTML = `
          <div class="gh-profile-card">
            <img src="${escapeHtml(gh.user.avatarUrl)}" alt="GitHub" class="gh-avatar" />
            <div style="min-width:0;flex:1;">
              <strong style="display:block;font-size:13px;">${escapeHtml(gh.user.name)}</strong>
              <span style="font-size:11.5px;color:var(--accent-bright);">@${escapeHtml(gh.user.login)}</span>
              <span style="display:block;font-size:10.5px;color:var(--text-dim);">${gh.method === "gh-cli" ? "GitHub CLI" : "Token"} • Репо: ${gh.user.publicRepos}</span>
            </div>
          </div>

          <div class="clean-card">
            <h4>Опубликовать плагин на GitHub</h4>
            <label class="field-label">Имя репозитория</label>
            <input class="clean-input" id="ghRepoName" value="${escapeHtml(state.projectName)}" />
            <label class="field-label">Описание</label>
            <input class="clean-input" id="ghRepoDesc" value="Minecraft плагин • AetherIDE (Aetherdev.pro)" />
            <label class="field-label">Видимость</label>
            <select class="clean-select" id="ghRepoVis">
              <option value="public">Публичный</option>
              <option value="private">Приватный</option>
            </select>
            <button class="pill-btn" id="ghPublishBtn">Опубликовать репозиторий</button>
            <button class="pill-btn-soft" id="ghQuickPushBtn" style="margin-top:6px;">Commit & Push</button>
          </div>

          <div class="clean-card">
            <h4>Репозитории</h4>
            ${(gh.repos || []).map((r) => `<div class="option-row" data-open-url="${escapeHtml(r.url)}"><span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.name)}</span><span class="muted-tag">${r.private ? "Private" : "Public"}</span></div>`).join("")}
            <button class="pill-btn-soft" id="ghRefreshBtn" style="margin-top:8px;">↻ Обновить</button>
          </div>
        `;
        document.getElementById("ghPublishBtn").addEventListener("click", async () => {
          if (!state.rootDir) { notify("Сначала создайте или откройте проект на диске"); toggleModal("pluginWizardModal", true); return; }
          const btn = document.getElementById("ghPublishBtn");
          btn.textContent = "Публикация…";
          try {
            const res = await api.github.publish({
              projectDir: state.rootDir,
              repoName: document.getElementById("ghRepoName").value.trim(),
              description: document.getElementById("ghRepoDesc").value.trim(),
              isPrivate: document.getElementById("ghRepoVis").value === "private"
            });
            notify(`Опубликовано: ${res.fullName}`);
            refreshGitHubStatus();
            api.openExternal(res.repoUrl);
          } catch (err) { notify(`Ошибка GitHub: ${err.message}`); } finally { btn.textContent = "Опубликовать репозиторий"; }
        });
        document.getElementById("ghQuickPushBtn").addEventListener("click", async () => {
          if (!state.rootDir) return notify("Откройте папку проекта");
          try { const res = await api.github.push({ projectDir: state.rootDir, message: "update from AetherIDE" }); notify(res.message); }
          catch (err) { notify(`Ошибка Push: ${err.message}`); }
        });
        document.getElementById("ghRefreshBtn").addEventListener("click", refreshGitHubStatus);
      } else {
        sidebarBody.innerHTML = `
          <div class="clean-card">
            <h4>Подключение GitHub</h4>
            <p>Используйте <code>gh auth login</code> или Personal Access Token (с правом <code>repo</code>).</p>
            <label class="field-label">Personal Access Token</label>
            <input class="clean-input" type="password" id="ghTokenInput" placeholder="ghp_xxxxxxxx…" />
            <button class="pill-btn" id="ghConnectTokenBtn">Подключить</button>
            <button class="pill-btn-soft" id="ghRetryCliBtn" style="margin-top:6px;">Проверить gh CLI</button>
          </div>
        `;
        document.getElementById("ghConnectTokenBtn").addEventListener("click", async () => {
          try { await api.github.connectToken(document.getElementById("ghTokenInput").value.trim()); notify("GitHub подключён"); refreshGitHubStatus(); }
          catch (err) { notify(`Ошибка входа: ${err.message}`); }
        });
        document.getElementById("ghRetryCliBtn").addEventListener("click", refreshGitHubStatus);
      }
    } else if (state.view === "helpers") {
      const seg = `
        <div class="seg-tabs">
          <button class="seg-tab ${state.helpersTab === "wiki" ? "active" : ""}" data-help-tab="wiki">Wiki</button>
          <button class="seg-tab ${state.helpersTab === "design" ? "active" : ""}" data-help-tab="design">GUI & MOTD</button>
          <button class="seg-tab ${state.helpersTab === "gen" ? "active" : ""}" data-help-tab="gen">Генераторы</button>
        </div>
      `;

      if (state.helpersTab === "wiki") {
        const cats = ["Все", "Paper / Bukkit API", "Java Core", "Сборка и Velocity"];
        const q = state.wikiQuery.trim().toLowerCase();
        const articles = Wiki.WIKI_ARTICLES.filter((a) => {
          const catOk = state.wikiCategory === "Все" || a.category === state.wikiCategory;
          const qOk = !q || a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q) || a.tags.some((t) => t.toLowerCase().includes(q));
          return catOk && qOk;
        });
        sidebarBody.innerHTML = `
          ${seg}
          <input class="clean-input" id="wikiSearchInput" value="${escapeHtml(state.wikiQuery)}" placeholder="Поиск по Minecraft & Java Wiki…" />
          <div class="wiki-cats">
            ${cats.map((c) => `<button class="wiki-cat-btn ${state.wikiCategory === c ? "active" : ""}" data-wiki-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("")}
          </div>
          ${articles
            .map(
              (a) => `
              <div class="wiki-card" data-open-wiki="${escapeHtml(a.id)}">
                <div class="wiki-thumb-wrap">
                  <img src="${escapeHtml(a.image)}" alt="${escapeHtml(a.title)}" class="wiki-thumb" />
                  <div class="wiki-thumb-overlay">
                    <span class="frost-badge">${escapeHtml(a.category.split(" ")[0])}</span>
                    <span class="frost-badge ok-badge">${escapeHtml(a.level)}</span>
                  </div>
                </div>
                <div class="wiki-card-body">
                  <div class="wiki-card-title">${escapeHtml(a.title)}</div>
                  <div class="wiki-card-desc">${escapeHtml(a.summary)}</div>
                </div>
              </div>
            `
            )
            .join("")}
        `;
        const inp = document.getElementById("wikiSearchInput");
        inp.addEventListener("input", () => {
          state.wikiQuery = inp.value;
          renderSidebar();
          const ni = document.getElementById("wikiSearchInput");
          if (ni) { ni.focus(); ni.setSelectionRange(ni.value.length, ni.value.length); }
        });
      } else if (state.helpersTab === "design") {
        const mm = state.mm;
        sidebarBody.innerHTML = `
          ${seg}
          <div class="clean-card">
            <h4>Pro Minecraft GUI Studio</h4>
            <p>46 предметов, 7 флагов ItemFlag, чары, Lore, CustomModelData, действия клика → Java + YAML.</p>
            <button class="pill-btn" id="openGuiDesignerSideBtn">Открыть Pro GUI Studio</button>
          </div>

          <div class="clean-card">
            <h4>Конструктор MOTD сервера</h4>
            <div class="mc-server-preview">
              <img src="../../assets/aetherdev-logo.jpg" class="mc-srv-icon" alt="Server" />
              <div class="mc-srv-body">
                <div class="mc-srv-top"><strong>Minecraft Server</strong><span class="mc-srv-online">142/500</span></div>
                <div class="mc-motd-line" id="motdPrev1">${Extras ? Extras.renderMcMotdLine(state.motd.l1) : ""}</div>
                <div class="mc-motd-line" id="motdPrev2">${Extras ? Extras.renderMcMotdLine(state.motd.l2) : ""}</div>
              </div>
            </div>
            <input class="clean-input" id="motdL1Input" value="${escapeHtml(state.motd.l1)}" />
            <input class="clean-input" id="motdL2Input" value="${escapeHtml(state.motd.l2)}" style="margin-top:5px;" />
            <div class="btn-row" style="margin-top:6px;">
              ${(Extras ? Extras.MOTD_PRESETS : []).map((p, i) => `<button class="pill-btn-soft" data-motd-preset="${i}" style="font-size:10.5px;padding:5px;">${p.name.split(" ").slice(1).join(" ")}</button>`).join("")}
            </div>
            <div class="btn-row" style="margin-top:6px;">
              <button class="pill-btn-soft" id="motdCopyBtn">Копировать</button>
              <button class="pill-btn-soft" id="motdApplySrvBtn">В сервер</button>
            </div>
          </div>

          <div class="clean-card">
            <h4>Градиент MiniMessage</h4>
            <input class="clean-input" id="mmTextInput" value="${escapeHtml(mm.text)}" />
            <div class="mm-controls">
              <input type="color" class="color-pick" id="mmC1" value="${mm.c1}" />
              <input type="color" class="color-pick" id="mmC2" value="${mm.c2}" />
              <label style="font-size:11.5px;display:flex;align-items:center;gap:5px;"><input type="checkbox" id="mmBold" ${mm.bold ? "checked" : ""} /> Жирный</label>
            </div>
            <div id="mmPreview" style="padding:9px;border-radius:8px;background:#070a11;border:1px solid var(--border);text-align:center;font-family:var(--font-mono);font-weight:${mm.bold ? 700 : 400};background-image:linear-gradient(90deg,${mm.c1},${mm.c2});-webkit-background-clip:text;color:transparent;">${escapeHtml(mm.text)}</div>
            <div class="btn-row">
              <button class="pill-btn-soft" id="mmCopyBtn">Копировать</button>
              <button class="pill-btn-soft" id="mmInsertJavaBtn">В Java</button>
            </div>
          </div>
        `;
        document.getElementById("openGuiDesignerSideBtn").addEventListener("click", () => { renderGuiGrid(); toggleModal("guiDesignerModal", true); });
        const updateMotdPrev = () => {
          state.motd.l1 = document.getElementById("motdL1Input").value;
          state.motd.l2 = document.getElementById("motdL2Input").value;
          if (Extras) {
            document.getElementById("motdPrev1").innerHTML = Extras.renderMcMotdLine(state.motd.l1);
            document.getElementById("motdPrev2").innerHTML = Extras.renderMcMotdLine(state.motd.l2);
          }
        };
        document.getElementById("motdL1Input").addEventListener("input", updateMotdPrev);
        document.getElementById("motdL2Input").addEventListener("input", updateMotdPrev);
        document.getElementById("motdCopyBtn").addEventListener("click", () => {
          if (!Extras) return;
          navigator.clipboard && navigator.clipboard.writeText(Extras.toServerPropertiesMotd(state.motd.l1, state.motd.l2));
          notify("MOTD скопирован");
        });
        document.getElementById("motdApplySrvBtn").addEventListener("click", async () => {
          if (!state.serverInfo || !api.isDesktop) return notify("Подключите папку сервера");
          state.serverInfo = await api.server.saveSettings({
            serverDir: state.serverInfo.serverDir,
            properties: { ...state.serverInfo.properties, motd: Extras.toServerPropertiesMotd(state.motd.l1, state.motd.l2) }
          });
          notify("MOTD применён к server.properties");
        });
        const updateMm = () => {
          state.mm.text = document.getElementById("mmTextInput").value;
          state.mm.c1 = document.getElementById("mmC1").value;
          state.mm.c2 = document.getElementById("mmC2").value;
          state.mm.bold = document.getElementById("mmBold").checked;
          const p = document.getElementById("mmPreview");
          p.textContent = state.mm.text || " ";
          p.style.fontWeight = state.mm.bold ? "700" : "400";
          p.style.backgroundImage = `linear-gradient(90deg,${state.mm.c1},${state.mm.c2})`;
        };
        ["mmTextInput", "mmC1", "mmC2", "mmBold"].forEach((id) => document.getElementById(id).addEventListener("input", updateMm));
        document.getElementById("mmCopyBtn").addEventListener("click", () => {
          const cur = `<gradient:${state.mm.c1}:${state.mm.c2}>${state.mm.bold ? "<bold>" : ""}${state.mm.text}${state.mm.bold ? "</bold>" : ""}</gradient>`;
          navigator.clipboard && navigator.clipboard.writeText(cur);
          notify("MiniMessage тег скопирован");
        });
        document.getElementById("mmInsertJavaBtn").addEventListener("click", () => {
          const cur = `<gradient:${state.mm.c1}:${state.mm.c2}>${state.mm.bold ? "<bold>" : ""}${state.mm.text}${state.mm.bold ? "</bold>" : ""}</gradient>`;
          insertTextAtCursor(`Component msg = MiniMessage.miniMessage().deserialize("${cur}");`);
        });
      } else {
        sidebarBody.innerHTML = `
          ${seg}
          <div class="clean-card">
            <h4>Быстрые переходы</h4>
            <div class="btn-row">
              <button class="pill-btn-soft" id="genOpenBuildBtn">Сборка .jar</button>
              <button class="pill-btn-soft" id="genOpenSecBtn">Декомпилятор</button>
            </div>
            <div class="btn-row" style="margin-top:6px;">
              <button class="pill-btn-soft" id="genOpenSrvBtn">Сервер</button>
              <button class="pill-btn-soft" id="genOpenGhBtn">GitHub</button>
            </div>
          </div>

          <div class="clean-card">
            <h4>Конструктор ItemStack</h4>
            <div class="btn-row">
              <select class="clean-select" id="isMatSel">
                <option value="DIAMOND_SWORD">DIAMOND_SWORD</option>
                <option value="NETHERITE_SWORD">NETHERITE_SWORD</option>
                <option value="NETHER_STAR">NETHER_STAR</option>
                <option value="TOTEM_OF_UNDYING">TOTEM_OF_UNDYING</option>
                <option value="DIAMOND">DIAMOND</option>
              </select>
              <input class="clean-input" id="isCmdInp" type="number" value="1001" style="max-width:80px;" title="CustomModelData" />
            </div>
            <input class="clean-input" id="isNameInp" value="Ледяной Клинок" style="margin-top:5px;" />
            <input class="clean-input" id="isLoreInp" value="Aetherdev.pro" style="margin-top:5px;" />
            <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;margin:6px 0;"><input type="checkbox" id="isGlowChk" checked /> Свечение</label>
            <button class="pill-btn-soft" id="isInsertBtn">Вставить ItemStack</button>
          </div>

          <div class="clean-card">
            <h4>События Minecraft (@EventHandler)</h4>
            ${Assist.MINECRAFT_EVENTS.map((ev) => `<div class="option-row" data-insert-event="${escapeHtml(ev.id)}"><span>${escapeHtml(ev.label)}</span><span class="muted-tag">+ Код</span></div>`).join("")}
          </div>

          <div class="clean-card">
            <h4>Шаблоны классов</h4>
            <div class="option-row" data-tpl="listener"><span>SettingsListener.java</span><span class="muted-tag">Java</span></div>
            <div class="option-row" data-tpl="command"><span>AetherCommand.java</span><span class="muted-tag">Java</span></div>
            <div class="option-row" data-tpl="kotlin"><span>PluginModule.kt</span><span class="muted-tag">Kotlin</span></div>
          </div>
        `;
        document.getElementById("genOpenBuildBtn").addEventListener("click", () => switchSidebar("builder"));
        document.getElementById("genOpenSecBtn").addEventListener("click", () => switchSidebar("security"));
        document.getElementById("genOpenSrvBtn").addEventListener("click", () => switchSidebar("server"));
        document.getElementById("genOpenGhBtn").addEventListener("click", () => switchSidebar("github"));
        document.getElementById("isInsertBtn").addEventListener("click", () => {
          if (!Extras) return;
          insertTextAtCursor(Extras.buildItemStackCode({
            material: document.getElementById("isMatSel").value,
            displayName: document.getElementById("isNameInp").value,
            lore: document.getElementById("isLoreInp").value,
            cmd: document.getElementById("isCmdInp").value,
            glow: document.getElementById("isGlowChk").checked
          }));
        });
      }
    }
  }

  // -------------------- RENDER TABS, EDITOR & DOCK --------------------
  function renderTabs() {
    tabsBar.innerHTML = state.openTabs
      .map((id) => {
        const f = state.files[id];
        if (!f) return "";
        return `<div class="tab-item ${id === state.activeTab && !state.activeWikiArticle && !state.showWelcome ? "active" : ""}" data-tab="${escapeHtml(id)}"><span class="tree-icon ${f.iconClass}">${f.icon}</span><span>${escapeHtml(f.name)}</span>${f.dirty ? `<span class="tab-dirty"></span>` : ""}<button class="tab-close" data-close="${escapeHtml(id)}">×</button></div>`;
      })
      .join("");
  }

  const crumbPath = document.getElementById("crumbPath");
  const codeMinimap = document.getElementById("codeMinimap");

  function renderEditorContent() {
    const file = state.files[state.activeTab];
    if (!file) return;
    if (statusLang) statusLang.textContent = langDisplayName(file.lang);
    if (crumbPath) {
      const parts = [state.projectName, ...file.id.replace(/\\/g, "/").split("/")];
      crumbPath.textContent = parts.join(" › ");
    }
    codeInput.readOnly = Boolean(file.isDecompiled);
    editorSubbar.classList.toggle("hidden", !file.isDecompiled || Boolean(state.activeWikiArticle));
    if (file.isDecompiled) editorSubbar.innerHTML = `<span>Декомпиляция / Архив • <strong>${escapeHtml(file.name)}</strong> (Только чтение)</span>`;
    if (codeInput.value !== file.content) codeInput.value = file.content;
    codeHighlight.innerHTML = highlightCode(file.content, file.lang);
    renderGutterAndMarkers();
    updateQuickFixBar();
    syncScroll();
  }

  function renderGutterAndMarkers(flashLine = null) {
    const file = state.files[state.activeTab];
    if (!file) return;
    const rawLines = (file.content || "").split("\n");
    const lineCount = rawLines.length;
    const diags = getAllDiagnostics().filter((d) => d.file === file.id);
    const sevMap = {};
    for (const d of diags) {
      if (d.severity === "error") sevMap[d.line] = "error";
      else if (!sevMap[d.line]) sevMap[d.line] = "warning";
    }
    let g = "";
    let m = "";
    let mm = "";
    const bmSet = state.bookmarks[file.id];
    for (let i = 1; i <= lineCount; i++) {
      const s = sevMap[i];
      const hasBm = bmSet && bmSet.has(i);
      g += `<div class="gutter-line ${i === state.activeLine ? "active-line" : ""} ${hasBm ? "bookmarked" : ""}" data-toggle-bm="${i}" title="Кликните, чтобы поставить/убрать закладку ★">${hasBm ? `<span class="gutter-star">★</span>` : s === "error" ? `<span class="gutter-dot err"></span>` : s === "warning" ? `<span class="gutter-dot warn"></span>` : ""}<span>${i}</span></div>`;
      const cls = ["line-bg", s === "error" ? "has-err" : s === "warning" ? "has-warn" : hasBm ? "has-bm" : i === state.activeLine ? "active" : "", flashLine === i ? "flash-jump" : ""].filter(Boolean).join(" ");
      m += `<div class="${cls}"></div>`;
      if (state.showMinimap && i <= 140) {
        const text = rawLines[i - 1] || "";
        const w = Math.min(100, Math.max(12, Math.round(text.trim().length * 1.6)));
        const mCls = s === "error" ? "err" : s === "warning" ? "warn" : /\b(class|public|void|@EventHandler|@Override)\b/.test(text) ? "kw" : "";
        mm += `<div class="minimap-bar ${mCls}" style="width:${text.trim() ? w : 0}%"></div>`;
      }
    }
    editorGutter.innerHTML = g;
    lineMarkers.innerHTML = m;
    const bmBtn = document.getElementById("nextBookmarkBtn");
    if (bmBtn) bmBtn.textContent = `★ ${bmSet ? bmSet.size : 0}`;
    if (codeMinimap) {
      codeMinimap.classList.toggle("hidden", !state.showMinimap);
      if (state.showMinimap) codeMinimap.innerHTML = mm;
    }
  }

  function exportActiveCodeSnapshot() {
    const file = state.files[state.activeTab];
    if (!file || !Extras) return;
    const selStart = codeInput.selectionStart || 0;
    const selEnd = codeInput.selectionEnd || 0;
    const snippet = selEnd > selStart ? codeInput.value.slice(selStart, selEnd) : file.content;
    Extras.exportCodeSnapshotPng(snippet, file.name, state.projectName);
    notify("📷 PNG-карточка кода сохранена (и скопирована в буфер)!");
  }

  function jumpNextBookmark() {
    const file = state.files[state.activeTab];
    if (!file) return;
    const bmSet = state.bookmarks[file.id];
    if (!bmSet || bmSet.size === 0) return notify("Кликните по номеру строки слева, чтобы поставить закладку ★");
    const sorted = [...bmSet].sort((a, b) => a - b);
    const next = sorted.find((ln) => ln > state.activeLine) || sorted[0];
    jumpToLine(file.id, next);
  }

  function togglePomodoro() {
    state.pomodoro.active = !state.pomodoro.active;
    if (state.pomodoro.active) {
      if (state.pomodoro.leftSec <= 0) state.pomodoro.leftSec = 1500;
      notify("🍅 Pomodoro запущен: 25 минут глубокого фокуса!");
    } else {
      notify("Pomodoro поставлен на паузу");
    }
    const pb = document.getElementById("pomodoroBtn");
    if (pb) pb.classList.toggle("pomo-on", state.pomodoro.active);
    if (state.view === "helpers") renderSidebar();
  }

  function syncScroll() {
    codeHighlight.scrollTop = codeInput.scrollTop;
    codeHighlight.scrollLeft = codeInput.scrollLeft;
    editorGutter.scrollTop = codeInput.scrollTop;
    lineMarkers.style.transform = `translateY(-${codeInput.scrollTop}px)`;
  }

  function updateCursorPosition() {
    const pos = codeInput.selectionStart || 0;
    const lines = codeInput.value.slice(0, pos).split("\n");
    state.activeLine = lines.length;
    state.activeCol = lines[lines.length - 1].length + 1;
    statusPos.textContent = `Строка ${state.activeLine}, столбец ${state.activeCol}`;
    renderGutterAndMarkers();
    updateQuickFixBar();
    updateLineMentor();
  }

  const mentorStrip = document.getElementById("mentorStrip");
  function updateLineMentor() {
    if (!mentorStrip || !Assist) return;
    if (state.activeWikiArticle || state.skillLevel === "pro" || state.workMode === "minimal") {
      mentorStrip.classList.add("hidden");
      return;
    }
    const file = state.files[state.activeTab];
    if (!file || file.isDecompiled) {
      mentorStrip.classList.add("hidden");
      return;
    }
    const lineText = (file.content || "").split("\n")[state.activeLine - 1] || "";
    const hint = Assist.getLineMentor(lineText, state.skillLevel);
    if (!hint) {
      mentorStrip.classList.add("hidden");
      return;
    }
    // For intermediate level, show concise one-liner; for beginner, show full mentor note + Wiki link
    mentorStrip.classList.remove("hidden");
    mentorStrip.innerHTML = `
      <div>
        <strong>${state.skillLevel === "beginner" ? "🌱 Подсказка:" : "⚡ Справка:"} ${escapeHtml(hint.title)}</strong>
        <span>${escapeHtml(hint.text)}</span>
      </div>
      ${hint.wikiId ? `<button class="mentor-wiki-btn" data-open-wiki="${escapeHtml(hint.wikiId)}">📖 Подробнее в Wiki</button>` : ""}
    `;
  }

  function applyWorkMode(mode) {
    const valid = ["work", "lite", "minimal"].includes(mode) ? mode : "lite";
    state.workMode = valid;
    try { localStorage.setItem("aether_work_mode", valid); } catch {}
    document.body.classList.remove("mode-work", "mode-lite", "mode-minimal");
    document.body.classList.add(`mode-${valid}`);

    // Mode-specific layout & winter effects adaptation
    if (valid === "work") {
      state.winterMode = false;
      document.body.classList.remove("winter-on");
      document.getElementById("toggleWinterCheck").checked = false;
    } else if (valid === "lite") {
      state.winterMode = true;
      document.body.classList.add("winter-on");
      document.getElementById("toggleWinterCheck").checked = true;
    } else if (valid === "minimal") {
      state.winterMode = false;
      document.body.classList.remove("winter-on");
      document.getElementById("toggleWinterCheck").checked = false;
      sidebarPanel.classList.add("collapsed");
      dockCard.classList.add("collapsed");
    }

    document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("active", b.dataset.mode === valid));
    document.querySelectorAll("[data-set-mode]").forEach((b) => b.classList.toggle("active", b.dataset.setMode === valid));
    document.querySelectorAll("[data-quiz-mode]").forEach((b) => b.classList.toggle("active", b.dataset.quizMode === valid));
    updateLineMentor();
  }

  function applySkillLevel(level) {
    const valid = ["beginner", "intermediate", "pro"].includes(level) ? level : "intermediate";
    state.skillLevel = valid;
    try { localStorage.setItem("aether_skill_level", valid); } catch {}
    document.body.classList.remove("skill-beginner", "skill-intermediate", "skill-pro");
    document.body.classList.add(`skill-${valid}`);

    const labels = { beginner: "🌱 Новичок", intermediate: "⚡ Средний", pro: "🛡 Профи" };
    const skillEl = document.getElementById("statusSkillText");
    if (skillEl) skillEl.textContent = labels[valid];

    document.querySelectorAll("[data-set-skill]").forEach((b) => b.classList.toggle("active", b.dataset.setSkill === valid));
    document.querySelectorAll("[data-quiz-skill]").forEach((b) => b.classList.toggle("active", b.dataset.quizSkill === valid));
    updateLineMentor();
  }

  function formatActiveFile() {
    const file = state.files[state.activeTab];
    if (!file || file.isDecompiled || !Assist) return;
    const formatted = Assist.formatCode(file.content, file.lang);
    if (formatted === file.content) {
      notify("Код уже аккуратно отформатирован!");
      return;
    }
    file.content = formatted;
    file.dirty = true;
    renderEditorContent();
    analyzeAllFiles();
    renderTabs();
    notify(`{} Код в ${file.name} отформатирован`);
  }

  function renderDock() {
    document.querySelectorAll(".dock-tab").forEach((t) => t.classList.toggle("active", t.dataset.dock === state.dockTab));
    if (state.dockTab === "terminal") {
      dockBody.innerHTML = state.terminalEntries
        .map((e) => {
          if (e.type === "err-link") return `<button class="term-err-link" data-jump-file="${escapeHtml(e.file)}" data-jump-line="${e.line}">${escapeHtml(e.text)}</button>`;
          return `<div class="${e.type === "ok" ? "term-ok" : e.type === "info" ? "term-info" : "term-dim"}">${escapeHtml(e.text)}</div>`;
        })
        .join("");
    } else if (state.dockTab === "problems") {
      const all = getAllDiagnostics();
      dockBody.innerHTML = !all.length
        ? `<div class="term-ok">✓ Ошибок и предупреждений не найдено.</div>`
        : all
            .map(
              (d) => `<div class="problem-item" data-jump-file="${escapeHtml(d.file)}" data-jump-line="${d.line}"><span class="prob-badge ${d.severity}">${d.severity === "error" ? "Ошибка" : "Предупр."}</span><span>${escapeHtml(d.message)}</span>${d.fix ? `<button class="prob-fix-btn" data-fix-file="${escapeHtml(d.file)}" data-fix-id="${escapeHtml(d.id)}">⚡ ${escapeHtml(d.fix.title)}</button>` : ""}<span class="prob-loc">${escapeHtml((state.files[d.file] && state.files[d.file].name) || d.file)} : ${d.line}</span></div>`
            )
            .join("");
    } else {
      dockBody.innerHTML = `
        <div class="term-info">[AetherIDE] v${state.currentVersion} • Aetherdev.pro (Windows / Linux / macOS)</div>
        <div class="term-dim">[AetherIDE] Папка проектов по умолчанию: ${escapeHtml(state.defaultProjectsDir)}</div>
        <div class="term-dim">[AetherIDE] GitHub: ${state.github.connected ? "@" + state.github.user.login : "не подключён"}</div>
      `;
    }
  }

  function openFile(id) {
    if (!state.files[id]) return;
    closeWikiReader();
    closeWelcomeScreen(false);
    if (!state.openTabs.includes(id)) state.openTabs.push(id);
    state.activeTab = id;
    state.activeLine = 1;
    renderTabs();
    renderEditorContent();
    updateDiagnosticsUI();
    renderSidebar();
  }

  function closeTab(id) {
    const idx = state.openTabs.indexOf(id);
    if (idx === -1) return;
    state.openTabs.splice(idx, 1);
    if (!state.openTabs.length) {
      const first = Object.keys(state.files)[0];
      if (first) state.openTabs.push(first);
    }
    if (state.activeTab === id) state.activeTab = state.openTabs[Math.max(0, idx - 1)];
    renderTabs();
    renderEditorContent();
    updateDiagnosticsUI();
    renderSidebar();
  }

  function switchSidebar(view) {
    state.view = view;
    sidebarPanel.classList.remove("collapsed");
    renderSidebar();
  }

  // -------------------- COMMAND PALETTE --------------------
  const paletteModal = document.getElementById("paletteModal");
  const paletteInput = document.getElementById("paletteInput");
  const paletteItems = document.getElementById("paletteItems");
  let filteredCmds = [];
  let selIdx = 0;

  function toggleModal(id, show) {
    document.getElementById(id).classList.toggle("hidden", !show);
    if (id === "paletteModal" && show) {
      paletteInput.value = "";
      selIdx = 0;
      renderPalette("");
      setTimeout(() => paletteInput.focus(), 15);
    }
  }

  function renderPalette(q) {
    const s = q.trim().toLowerCase();
    const cmds = [
      ...Object.values(state.files).map((f) => ({ label: f.name, tag: langDisplayName(f.lang), run: () => openFile(f.id) })),
      ...Wiki.WIKI_ARTICLES.map((a) => ({ label: `Wiki: ${a.title}`, tag: a.category, run: () => openWikiArticle(a.id) })),
      { label: "Создать новый плагин (Program Files\\AetherIDE\\Projects)", tag: "Мастер", run: () => toggleModal("pluginWizardModal", true) },
      { label: "Ренеймер плагинов и Java-классов", tag: "Ренеймер", run: () => { state.explorerTab = "rename"; switchSidebar("explorer"); } },
      { label: "Антивирус плагинов (проверка .jar и кода на бэкдоры)", tag: "Защита", run: () => switchSidebar("security") },
      { label: "Декомпилировать и проверить .jar плагин с ПК", tag: "Декомпилятор", run: () => openAndInspectRealJar() },
      { label: "Подключить папку Minecraft сервера (/plugins и консоль)", tag: "Сервер", run: () => pickAndOpenServerFolder() },
      { label: "AetherWave — Включить музыку «Моя волна» (без входа)", tag: "Музыка", run: () => { switchSidebar("music"); if (!Wave.isPlaying) Wave.toggle(); } },
      { label: "📷 Сделать красивый PNG-скриншот кода (для Telegram/Discord)", tag: "Скрин", run: () => exportActiveCodeSnapshot() },
      { label: "🎨 Конструктор MOTD сервера (живое превью)", tag: "Студия", run: () => switchSidebar("helpers") },
      { label: "🍅 Запустить / остановить Pomodoro-таймер (25 мин)", tag: "Фокус", run: () => togglePomodoro() },
      { label: "★ Перейти к следующей закладке в файле (Ctrl+B)", tag: "Закладки", run: () => jumpNextBookmark() },
      { label: "Открыть дизайнер GUI-меню Minecraft", tag: "GUI", run: () => { renderGuiGrid(); toggleModal("guiDesignerModal", true); } },
      { label: "Опубликовать плагин на GitHub", tag: "GitHub", run: () => switchSidebar("github") },
      { label: "Исправить все ошибки в файле", tag: "Quick-Fix", run: () => applyAllFixesInActiveFile() },
      { label: "Собрать проект", tag: "Сборка", run: () => runBuild() },
      { label: "Открыть сайт студии Aetherdev.pro", tag: "Студия", run: () => api && api.openExternal("https://aetherdev.pro") }
    ];
    filteredCmds = cmds.filter((c) => c.label.toLowerCase().includes(s) || c.tag.toLowerCase().includes(s));
    selIdx = Math.min(selIdx, Math.max(0, filteredCmds.length - 1));
    paletteItems.innerHTML = filteredCmds
      .map((c, i) => `<div class="palette-row ${i === selIdx ? "selected" : ""}" data-cmd="${i}"><span>${escapeHtml(c.label)}</span><span class="muted-tag">${escapeHtml(c.tag)}</span></div>`)
      .join("");
  }

  // -------------------- SNOWFALL & RESIZERS --------------------
  function initSnow() {
    const canvas = document.getElementById("snowCanvas");
    const ctx = canvas.getContext("2d");
    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    const flakes = Array.from({ length: 70 }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: Math.random() * 2.1 + 0.7,
      vy: Math.random() * 0.65 + 0.25, vx: (Math.random() - 0.5) * 0.35, a: Math.random() * 0.48 + 0.18
    }));
    window.addEventListener("resize", () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; });
    function frame() {
      if (state.winterMode) {
        ctx.clearRect(0, 0, w, h);
        for (const f of flakes) {
          f.y += f.vy;
          f.x += f.vx + Math.sin(f.y * 0.01) * 0.15;
          if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }
          if (f.x > w + 6) f.x = -6;
          if (f.x < -6) f.x = w + 6;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(219, 234, 254, ${f.a})`;
          ctx.fill();
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function initResizer(el, target, axis, invert) {
    el.addEventListener("mousedown", (e) => {
      e.preventDefault();
      el.classList.add("dragging");
      const start = axis === "x" ? e.clientX : e.clientY;
      const base = axis === "x" ? target.getBoundingClientRect().width : target.getBoundingClientRect().height;
      const onMove = (ev) => {
        const cur = axis === "x" ? ev.clientX : ev.clientY;
        const next = Math.max(120, Math.min(480, base + (invert ? start - cur : cur - start)));
        if (axis === "x") target.style.width = `${next}px`;
        else target.style.height = `${next}px`;
      };
      const onUp = () => {
        el.classList.remove("dragging");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }

  // -------------------- EVENTS --------------------
  codeInput.addEventListener("input", () => {
    const file = state.files[state.activeTab];
    if (!file || file.isDecompiled) return;
    file.content = codeInput.value;
    file.dirty = true;
    codeHighlight.innerHTML = highlightCode(file.content, file.lang);
    state.buildErrors = state.buildErrors.filter((e) => e.file !== file.id);
    renderTabs();
    analyzeAllFiles();
    updateCursorPosition();
    if (file.lang === "java" || file.lang === "kotlin") {
      if (state.skillLevel !== "pro") openCallPopup(false);
    }
  });
  codeInput.addEventListener("scroll", syncScroll);
  codeInput.addEventListener("click", () => { updateCursorPosition(); closeCallPopup(); });
  codeInput.addEventListener("keyup", (e) => { if (!["ArrowUp", "ArrowDown", "Enter", "Escape"].includes(e.key)) updateCursorPosition(); });
  codeInput.addEventListener("keydown", (e) => {
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || e.key === "Enter" || e.key === "Backspace")) {
      state.typedChars++;
      if (Extras && state.keySound !== "off") Extras.playKeySound(state.keySound);
    }
    if (state.callPopup.open) {
      if (e.key === "ArrowDown") { e.preventDefault(); state.callPopup.selected = (state.callPopup.selected + 1) % state.callPopup.items.length; renderCallPopup(); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); state.callPopup.selected = (state.callPopup.selected - 1 + state.callPopup.items.length) % state.callPopup.items.length; renderCallPopup(); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); insertCallSelection(state.callPopup.selected); return; }
      if (e.key === "Escape") { e.preventDefault(); closeCallPopup(); return; }
    }
    if (e.ctrlKey && e.code === "Space") { e.preventDefault(); openCallPopup(true); return; }
    if (e.key === "Tab" && !codeInput.readOnly) {
      e.preventDefault();
      const s = codeInput.selectionStart;
      const ind = state.files[state.activeTab].lang === "yaml" ? "  " : "    ";
      codeInput.value = codeInput.value.slice(0, s) + ind + codeInput.value.slice(codeInput.selectionEnd);
      codeInput.selectionStart = codeInput.selectionEnd = s + ind.length;
      codeInput.dispatchEvent(new Event("input"));
      return;
    }

    // Auto-close brackets & quotes
    const closePairs = { "{": "}", "(": ")", "[": "]", '"': '"', "'": "'" };
    if (state.autoCloseBrackets && closePairs[e.key] && !codeInput.readOnly && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const s = codeInput.selectionStart;
      const end = codeInput.selectionEnd;
      const sel = codeInput.value.slice(s, end);
      const pair = closePairs[e.key];
      codeInput.value = codeInput.value.slice(0, s) + e.key + sel + pair + codeInput.value.slice(end);
      codeInput.selectionStart = codeInput.selectionEnd = s + 1 + sel.length;
      codeInput.dispatchEvent(new Event("input"));
    }
  });

  document.getElementById("winMinBtn").addEventListener("click", () => api && api.window.minimize());
  document.getElementById("winMaxBtn").addEventListener("click", () => api && api.window.maximize());
  document.getElementById("winCloseBtn").addEventListener("click", () => api && api.window.close());

  document.querySelectorAll(".rail-item[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.view;
      if (state.view === target && !sidebarPanel.classList.contains("collapsed")) sidebarPanel.classList.add("collapsed");
      else switchSidebar(target);
    });
  });

  document.querySelectorAll(".dock-tab").forEach((btn) => btn.addEventListener("click", () => { state.dockTab = btn.dataset.dock; renderDock(); }));

  const projectMenu = document.getElementById("projectMenu");
  document.getElementById("projectSwitcherBtn").addEventListener("click", (e) => { e.stopPropagation(); projectMenu.classList.toggle("hidden"); });
  document.getElementById("menuNewPluginBtn").addEventListener("click", () => { projectMenu.classList.add("hidden"); toggleModal("pluginWizardModal", true); });
  document.getElementById("menuOpenFolderBtn").addEventListener("click", () => { projectMenu.classList.add("hidden"); openFolderFromDisk(); });
  document.getElementById("menuOpenServerBtn").addEventListener("click", () => { projectMenu.classList.add("hidden"); pickAndOpenServerFolder(); });
  document.getElementById("menuOpenJarBtn").addEventListener("click", () => { projectMenu.classList.add("hidden"); openAndInspectRealJar(); });
  document.getElementById("menuOpenGuiBtn").addEventListener("click", () => { projectMenu.classList.add("hidden"); renderGuiGrid(); toggleModal("guiDesignerModal", true); });
  document.getElementById("menuSaveAllBtn").addEventListener("click", () => { projectMenu.classList.add("hidden"); saveActiveFile(); });

  // Plugin Wizard
  document.getElementById("openPluginWizardBtn").addEventListener("click", () => toggleModal("pluginWizardModal", true));
  document.getElementById("closePluginWizardBtn").addEventListener("click", () => toggleModal("pluginWizardModal", false));
  document.getElementById("cancelPluginWizardBtn").addEventListener("click", () => toggleModal("pluginWizardModal", false));
  document.getElementById("npPickDirBtn").addEventListener("click", async () => {
    const p = api && (await api.fs.pickFolder());
    if (p) document.getElementById("npDir").value = p;
  });
  document.getElementById("confirmCreatePluginBtn").addEventListener("click", async () => {
    if (!api) return;
    const opts = {
      parentDir: document.getElementById("npDir").value || state.defaultProjectsDir,
      pluginName: document.getElementById("npName").value.trim() || "AeWinterCore",
      groupId: document.getElementById("npGroup").value.trim() || "pro.aetherdev.winter",
      version: document.getElementById("npVersion").value.trim() || "1.0.0",
      author: document.getElementById("npAuthor").value.trim() || "Aetherdev.pro",
      api: document.getElementById("npApi").value,
      buildSystem: document.getElementById("npBuild").value,
      javaMajor: Number(document.getElementById("npJava").value) || 21,
      modules: {
        command: document.getElementById("modCommand").checked,
        listener: document.getElementById("modListener").checked,
        config: document.getElementById("modConfig").checked,
        gui: document.getElementById("modGui").checked
      }
    };
    try {
      const proj = await api.fs.createPlugin(opts);
      toggleModal("pluginWizardModal", false);
      loadDiskProject(proj);
      state.terminalEntries.push({ type: "ok", text: `✦ Плагин ${opts.pluginName} создан: ${proj.rootDir}` });
      if (proj.fallbackNotice) {
        state.terminalEntries.push({ type: "dim", text: `ℹ ${proj.fallbackNotice}` });
        notify(proj.fallbackNotice);
      }
      renderDock();
    } catch (err) {
      notify(`Ошибка создания плагина: ${err.message}`);
    }
  });

  // Pro GUI Studio & Brand Home Events
  document.getElementById("closeGuiDesignerBtn").addEventListener("click", () => toggleModal("guiDesignerModal", false));
  document.getElementById("guiGenerateCodeBtn").addEventListener("click", generateGuiJavaCode);
  const guiExportYamlBtn = document.getElementById("guiExportYamlBtn");
  if (guiExportYamlBtn) guiExportYamlBtn.addEventListener("click", exportGuiYamlFile);
  const brandHomeBtn = document.getElementById("brandHomeBtn");
  if (brandHomeBtn) {
    brandHomeBtn.addEventListener("click", () => {
      if (state.showWelcome) closeWelcomeScreen(false);
      else openWelcomeScreen();
    });
  }
  const engineVerPill = document.getElementById("engineVerPill");
  if (engineVerPill && api && api.isRustNative) {
    engineVerPill.textContent = "1.5 ⚡ Rust";
    engineVerPill.classList.add("rust-pill");
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".project-dropdown-wrap")) projectMenu.classList.add("hidden");

    const openUrl = e.target.closest("[data-open-url]");
    if (openUrl && api) { api.openExternal(openUrl.dataset.openUrl); return; }

    const openWiki = e.target.closest("[data-open-wiki]");
    if (openWiki) { openWikiArticle(openWiki.dataset.openWiki); return; }

    const fixBtn = e.target.closest("[data-fix-id]");
    if (fixBtn) { e.stopPropagation(); applySingleFix(fixBtn.dataset.fixFile, fixBtn.dataset.fixId); return; }

    const callIdx = e.target.closest("[data-call-idx]");
    if (callIdx) { insertCallSelection(Number(callIdx.dataset.callIdx)); return; }

    const jumpEl = e.target.closest("[data-jump-file]");
    if (jumpEl) { jumpToLine(jumpEl.dataset.jumpFile, Number(jumpEl.dataset.jumpLine)); return; }

    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) { e.stopPropagation(); closeTab(closeBtn.dataset.close); return; }

    const tabEl = e.target.closest("[data-tab]");
    if (tabEl) { openFile(tabEl.dataset.tab); return; }

    const openEl = e.target.closest("[data-open]");
    if (openEl) { openFile(openEl.dataset.open); return; }

    const decEl = e.target.closest("[data-decompile-class]");
    if (decEl && state.jarReport && state.jarReport.jarPath) {
      const clsEntry = decEl.dataset.decompileClass;
      notify(`Декомпиляция ${clsEntry}...`);
      api.jar
        .decompileClass({ jarPath: state.jarReport.jarPath, className: clsEntry })
        .then((res) => {
          if (!res) return;
          if (typeof res.hasCfr === "boolean") state.hasCfr = res.hasCfr;
          const simpleName = `${res.className.split(".").pop() || "Class"}.java`;
          const tabId = `decompiled://${res.className}`;
          state.files[tabId] = {
            id: tabId,
            name: simpleName,
            lang: "java",
            icon: "◈",
            iconClass: "ico-jar",
            dirty: false,
            isDecompiled: true,
            content: res.code
          };
          openFile(tabId);
          editorSubbar.classList.remove("hidden");
          editorSubbar.innerHTML = `<span>Декомпиляция • <strong>${escapeHtml(res.className)}</strong> • ${escapeHtml(res.engine)}</span>`;
          notify(`Класс декомпилирован (${res.engine})`);
        })
        .catch((err) => notify(`Ошибка декомпиляции: ${err.message}`));
      return;
    }

    const srvTogEl = e.target.closest("[data-toggle-srv-plugin]");
    if (srvTogEl && state.serverInfo) {
      const fileName = srvTogEl.dataset.toggleSrvPlugin;
      api.server
        .togglePlugin({ serverDir: state.serverInfo.serverDir, fileName })
        .then((updated) => {
          state.serverInfo = updated;
          renderSidebar();
          notify(`Статус плагина ${fileName} изменён`);
        })
        .catch((err) => notify(`Ошибка переключения плагина: ${err.message}`));
      return;
    }

    const expTab = e.target.closest("[data-exp-tab]");
    if (expTab) { state.explorerTab = expTab.dataset.expTab; renderSidebar(); return; }

    const secTab = e.target.closest("[data-sec-tab]");
    if (secTab) { state.secTab = secTab.dataset.secTab; renderSidebar(); return; }

    const helpTab = e.target.closest("[data-help-tab]");
    if (helpTab) { state.helpersTab = helpTab.dataset.helpTab; renderSidebar(); return; }

    const jarResEl = e.target.closest("[data-read-jar-entry]");
    if (jarResEl && state.jarReport && state.jarReport.jarPath) {
      const entryName = jarResEl.dataset.readJarEntry;
      api.jar
        .readEntry({ jarPath: state.jarReport.jarPath, entryName })
        .then((res) => {
          if (!res) return;
          const base = entryName.split("/").pop() || entryName;
          const tabId = `jarres://${entryName}`;
          state.files[tabId] = {
            id: tabId,
            name: base,
            ...fileIconMeta(base),
            dirty: false,
            isDecompiled: true,
            content: res.content
          };
          openFile(tabId);
          editorSubbar.classList.remove("hidden");
          editorSubbar.innerHTML = `<span>Ресурс JAR • <strong>${escapeHtml(entryName)}</strong></span>`;
        })
        .catch((err) => notify(`Ошибка чтения ресурса: ${err.message}`));
      return;
    }

    const mTab = e.target.closest("[data-music-tab]");
    if (mTab) {
      state.musicTab = mTab.dataset.musicTab;
      renderSidebar();
      if (state.musicTab === "radio" && (!Wave.radioStations || !Wave.radioStations.length)) {
        Wave.loadRadio(state.musicRadioTag).then(() => { if (state.view === "music") renderSidebar(); });
      }
      return;
    }

    const mCat = e.target.closest("[data-music-cat]");
    if (mCat) { state.musicCat = mCat.dataset.musicCat; renderSidebar(); return; }

    const rTag = e.target.closest("[data-radio-tag]");
    if (rTag && Wave) {
      state.musicRadioTag = rTag.dataset.radioTag;
      notify("Загрузка живых 24/7 радиостанций…");
      Wave.loadRadio(state.musicRadioTag).then(() => renderSidebar());
      return;
    }

    const playCat = e.target.closest("[data-play-cat]");
    if (playCat && Wave) {
      const list = Wave.catalog.filter((t) => t.cat === playCat.dataset.playCat);
      Wave.playFromList(list, Number(playCat.dataset.playIdx));
      return;
    }

    const playSrc = e.target.closest("[data-play-src]");
    if (playSrc && Wave) {
      const src = playSrc.dataset.playSrc;
      const list = src === "search" ? Wave.searchResults : src === "radio" ? Wave.radioStations : Wave.localTracks;
      Wave.playFromList(list, Number(playSrc.dataset.playIdx));
      return;
    }

    const bmLine = e.target.closest("[data-toggle-bm]");
    if (bmLine && state.activeTab) {
      const ln = Number(bmLine.dataset.toggleBm);
      if (!state.bookmarks[state.activeTab]) state.bookmarks[state.activeTab] = new Set();
      const set = state.bookmarks[state.activeTab];
      if (set.has(ln)) set.delete(ln);
      else set.add(ln);
      renderGutterAndMarkers();
      return;
    }

    const mPreset = e.target.closest("[data-motd-preset]");
    if (mPreset && Extras) {
      const pr = Extras.MOTD_PRESETS[Number(mPreset.dataset.motdPreset)];
      if (pr) {
        state.motd.l1 = pr.l1;
        state.motd.l2 = pr.l2;
        renderSidebar();
      }
      return;
    }

    const ksBtn = e.target.closest("[data-keysound]");
    if (ksBtn) {
      state.keySound = ksBtn.dataset.keysound;
      try { localStorage.setItem("aether_keysound", state.keySound); } catch {}
      document.querySelectorAll("[data-keysound]").forEach((b) => b.classList.toggle("active", b.dataset.keysound === state.keySound));
      if (Extras && state.keySound !== "off") Extras.playKeySound(state.keySound);
      notify(`Звук клавиш: ${state.keySound === "off" ? "Выкл" : state.keySound === "thock" ? "Thock" : "Ice Click"}`);
      return;
    }

    const evEl = e.target.closest("[data-insert-event]");
    if (evEl && Assist) {
      const ev = Assist.MINECRAFT_EVENTS.find((x) => x.id === evEl.dataset.insertEvent);
      if (ev) {
        sidebarPanel.classList.remove("mobile-open");
        insertTextAtCursor(ev.code);
      }
      return;
    }

    const modeBtn = e.target.closest("[data-mode], [data-set-mode]");
    if (modeBtn) {
      const m = modeBtn.dataset.mode || modeBtn.dataset.setMode;
      applyWorkMode(m);
      const names = { work: "Работа (фокус)", lite: "Лайт (зимний)", minimal: "Минимал (Zen)" };
      notify(`Режим: ${names[m] || m}`);
      return;
    }

    const skillBtn = e.target.closest("[data-set-skill]");
    if (skillBtn) {
      applySkillLevel(skillBtn.dataset.setSkill);
      notify("Уровень помощи по Java обновлён");
      return;
    }

    const qSkill = e.target.closest("[data-quiz-skill]");
    if (qSkill) {
      document.querySelectorAll("[data-quiz-skill]").forEach((b) => b.classList.toggle("active", b === qSkill));
      return;
    }

    const qMode = e.target.closest("[data-quiz-mode]");
    if (qMode) {
      document.querySelectorAll("[data-quiz-mode]").forEach((b) => b.classList.toggle("active", b === qMode));
      return;
    }

    const jdkEl = e.target.closest("[data-select-jdk]");
    if (jdkEl) { const f = state.jdks.find((j) => j.id === jdkEl.dataset.selectJdk); if (f) selectJdk(f, true); return; }

    const wikiCat = e.target.closest("[data-wiki-cat]");
    if (wikiCat) { state.wikiCategory = wikiCat.dataset.wikiCat; renderSidebar(); return; }

    const wikiInsert = e.target.closest("[data-wiki-insert]");
    if (wikiInsert) { const a = Wiki.WIKI_ARTICLES.find((x) => x.id === wikiInsert.dataset.wikiInsert); if (a) insertTextAtCursor(a.code); return; }

    const wikiCopy = e.target.closest("[data-wiki-copy]");
    if (wikiCopy) { const a = Wiki.WIKI_ARTICLES.find((x) => x.id === wikiCopy.dataset.wikiCopy); if (a && navigator.clipboard) { navigator.clipboard.writeText(a.code); notify("Код скопирован!"); } return; }

    const tplEl = e.target.closest("[data-tpl]");
    if (tplEl) {
      const g = state.projectConfig.groupId;
      const map = {
        listener: ["SettingsListener.java", `package ${g};\n\nimport org.bukkit.event.EventHandler;\nimport org.bukkit.event.Listener;\nimport org.bukkit.event.player.PlayerJoinEvent;\n\npublic class SettingsListener implements Listener {\n    @EventHandler\n    public void onJoin(PlayerJoinEvent event) {\n        event.getPlayer().sendMessage("Добро пожаловать!");\n    }\n}\n`],
        command: ["AetherCommand.java", `package ${g};\n\nimport org.bukkit.command.Command;\nimport org.bukkit.command.CommandExecutor;\nimport org.bukkit.command.CommandSender;\n\npublic class AetherCommand implements CommandExecutor {\n    @Override\n    public boolean onCommand(CommandSender sender, Command cmd, String label, String[] args) {\n        sender.sendMessage("Aetherdev.pro — команда выполнена!");\n        return true;\n    }\n}\n`],
        kotlin: ["PluginModule.kt", `package ${g}\n\nclass PluginModule(val name: String) {\n    fun enable() {}\n}\n`]
      };
      if (map[tplEl.dataset.tpl]) {
        const [name, content] = map[tplEl.dataset.tpl];
        state.files[name] = { id: name, name, content, dirty: true, ...fileIconMeta(name) };
        openFile(name);
        analyzeAllFiles();
      }
      return;
    }

    const cmdEl = e.target.closest("[data-cmd]");
    if (cmdEl) { const c = filteredCmds[Number(cmdEl.dataset.cmd)]; if (c) { toggleModal("paletteModal", false); c.run(); } return; }

    const radBtn = e.target.closest("[data-radius]");
    if (radBtn) {
      document.documentElement.style.setProperty("--radius-panel", radBtn.dataset.radius);
      document.querySelectorAll("[data-radius]").forEach((b) => b.classList.remove("active"));
      radBtn.classList.add("active");
    }
  });

  document.getElementById("buildBtn").addEventListener("click", () => {
    if (window.innerWidth <= 900) dockCard.classList.add("mobile-open");
    runBuild();
  });
  document.getElementById("fixAllFileBtn").addEventListener("click", applyAllFixesInActiveFile);
  document.getElementById("formatCodeBtn").addEventListener("click", formatActiveFile);
  document.getElementById("mobileFormatBtn").addEventListener("click", formatActiveFile);
  document.getElementById("mobileCallBtn").addEventListener("click", () => openCallPopup(true));
  document.getElementById("openCallHelpBtn").addEventListener("click", () => openCallPopup(true));
  document.getElementById("openFolderSmallBtn").addEventListener("click", openFolderFromDisk);
  document.getElementById("openPaletteBtn").addEventListener("click", () => toggleModal("paletteModal", true));
  document.getElementById("openSettingsBtn").addEventListener("click", () => toggleModal("settingsModal", true));
  document.getElementById("mobileSettingsBtn").addEventListener("click", () => toggleModal("settingsModal", true));
  document.getElementById("closeSettingsBtn").addEventListener("click", () => toggleModal("settingsModal", false));
  document.getElementById("checkUpdateRailBtn").addEventListener("click", () => checkForUpdates(true));
  document.getElementById("statusVersionBtn").addEventListener("click", () => checkForUpdates(true));
  document.getElementById("statusSkillBtn").addEventListener("click", () => toggleModal("onboardingModal", true));
  document.getElementById("menuOpenQuizBtn").addEventListener("click", () => { projectMenu.classList.add("hidden"); toggleModal("onboardingModal", true); });
  document.getElementById("reopenQuizBtn").addEventListener("click", () => { toggleModal("settingsModal", false); toggleModal("onboardingModal", true); });
  const settingsOpenSiteBtn = document.getElementById("settingsOpenSiteBtn");
  if (settingsOpenSiteBtn) settingsOpenSiteBtn.addEventListener("click", () => api && api.openExternal("https://aetherdev.pro"));
  document.getElementById("settingsCheckUpdBtn").addEventListener("click", () => { toggleModal("settingsModal", false); checkForUpdates(true); });
  document.getElementById("updLaterBtn").addEventListener("click", () => { sessionStorage.setItem("aether_upd_later", "1"); toggleModal("updateModal", false); });
  document.getElementById("updNowBtn").addEventListener("click", async () => {
    const info = state.updateInfo;
    if (!info || !api) return toggleModal("updateModal", false);

    if (api.isDesktop && info.assetUrl && api.update.install) {
      const pw = document.getElementById("updProgressWrap");
      const actions = document.getElementById("updActions");
      const pf = document.getElementById("updProgFill");
      const pt = document.getElementById("updProgText");
      if (pw) pw.classList.remove("hidden");
      if (actions) actions.classList.add("hidden");
      if (pf) pf.style.width = "5%";
      if (pt) pt.textContent = `Загрузка ${info.assetName || "обновления"}…`;
      try {
        const res = await api.update.install({ assetUrl: info.assetUrl, assetName: info.assetName, downloadUrl: info.downloadUrl });
        if (pt) pt.textContent = res.launched ? "Установщик запущен — перезапуск AetherIDE…" : "Обновление загружено! Открыта папка с файлом.";
      } catch (err) {
        if (actions) actions.classList.remove("hidden");
        if (pt) pt.textContent = `Ошибка загрузки: ${err.message}`;
        notify(`Ошибка автообновления: ${err.message}`);
      }
    } else {
      api.openExternal(info.assetUrl || info.downloadUrl);
      toggleModal("updateModal", false);
    }
  });

  if (api && api.update && api.update.onProgress) {
    api.update.onProgress((prog) => {
      const pf = document.getElementById("updProgFill");
      const pt = document.getElementById("updProgText");
      if (pf) pf.style.width = `${prog.percent || 0}%`;
      if (pt) {
        pt.textContent = prog.percent >= 100
          ? "100% — запуск установщика…"
          : `${prog.percent}% • ${prog.receivedMB} / ${prog.totalMB} МБ (${prog.speedMBs} МБ/с)`;
      }
    });
  }

  if (api && api.build && api.build.onLog) {
    api.build.onLog((line) => {
      state.terminalEntries.push({ type: /^✓/.test(line) ? "ok" : /^✗/.test(line) ? "info" : "dim", text: line });
      if (state.dockTab === "terminal") {
        renderDock();
        dockBody.scrollTop = dockBody.scrollHeight;
      }
    });
  }

  // Onboarding Quiz Finish / Skip
  document.getElementById("finishQuizBtn").addEventListener("click", () => {
    const activeSkill = document.querySelector("[data-quiz-skill].active");
    const activeMode = document.querySelector("[data-quiz-mode].active");
    if (activeSkill) applySkillLevel(activeSkill.dataset.quizSkill);
    if (activeMode) applyWorkMode(activeMode.dataset.quizMode);
    try { localStorage.setItem("aether_onboarded", "1"); } catch {}
    toggleModal("onboardingModal", false);
    notify("Настройки помощи и режима применены!");
  });
  document.getElementById("skipQuizBtn").addEventListener("click", () => {
    try { localStorage.setItem("aether_onboarded", "1"); } catch {}
    toggleModal("onboardingModal", false);
  });

  // Inline Find & Replace (Ctrl+H)
  const findBar = document.getElementById("findBar");
  const findQueryInput = document.getElementById("findQueryInput");
  const replaceQueryInput = document.getElementById("replaceQueryInput");
  document.getElementById("toggleFindBarBtn").addEventListener("click", () => {
    findBar.classList.toggle("hidden");
    if (!findBar.classList.contains("hidden")) findQueryInput.focus();
  });
  document.getElementById("closeFindBarBtn").addEventListener("click", () => findBar.classList.add("hidden"));
  document.getElementById("doReplaceOneBtn").addEventListener("click", () => {
    const q = findQueryInput.value;
    const f = state.files[state.activeTab];
    if (!q || !f || f.isDecompiled) return;
    if (!f.content.includes(q)) return notify("Совпадений не найдено");
    f.content = f.content.replace(q, replaceQueryInput.value);
    f.dirty = true;
    renderEditorContent();
    analyzeAllFiles();
    notify("Выполнена 1 замена");
  });
  document.getElementById("doReplaceAllBtn").addEventListener("click", () => {
    const q = findQueryInput.value;
    const f = state.files[state.activeTab];
    if (!q || !f || f.isDecompiled) return;
    const parts = f.content.split(q);
    if (parts.length <= 1) return notify("Совпадений не найдено");
    f.content = parts.join(replaceQueryInput.value);
    f.dirty = true;
    renderEditorContent();
    analyzeAllFiles();
    notify(`Заменено совпадений: ${parts.length - 1}`);
  });

  const openProblems = () => {
    dockCard.classList.remove("collapsed");
    if (window.innerWidth <= 900) dockCard.classList.add("mobile-open");
    state.dockTab = "problems";
    renderDock();
  };
  document.getElementById("topDiagBtn").addEventListener("click", openProblems);
  document.getElementById("statusDiagBtn").addEventListener("click", openProblems);
  document.getElementById("statusJdkBtn").addEventListener("click", () => switchSidebar("builder"));
  document.getElementById("statusReadyBtn").addEventListener("click", () => dockCard.classList.toggle("collapsed"));
  document.getElementById("toggleDockBtn").addEventListener("click", () => {
    dockCard.classList.add("collapsed");
    dockCard.classList.remove("mobile-open");
    document.querySelectorAll("[data-mnav]").forEach((b) => b.classList.toggle("active", b.dataset.mnav === "code"));
  });
  document.getElementById("clearDockBtn").addEventListener("click", () => { state.terminalEntries = [{ type: "dim", text: "Консоль очищена." }]; renderDock(); });
  document.getElementById("newFileBtn").addEventListener("click", () => {
    const name = window.prompt("Имя нового файла (например, Helper.java, Data.kt, config.yml):", "NewClass.java");
    if (name && name.trim()) {
      const clean = name.trim();
      state.files[clean] = { id: clean, name: clean, content: "", dirty: true, ...fileIconMeta(clean) };
      openFile(clean);
      analyzeAllFiles();
    }
  });

  document.getElementById("toggleWinterCheck").addEventListener("change", (e) => {
    state.winterMode = e.target.checked;
    document.body.classList.toggle("winter-on", state.winterMode);
  });

  // v1.4.0 Code Snapshot, Bookmarks, Pomodoro, Key Sounds & Music Player Sync
  const codeSnapBtn = document.getElementById("codeSnapBtn");
  if (codeSnapBtn) codeSnapBtn.addEventListener("click", exportActiveCodeSnapshot);
  const nextBookmarkBtn = document.getElementById("nextBookmarkBtn");
  if (nextBookmarkBtn) nextBookmarkBtn.addEventListener("click", jumpNextBookmark);
  const pomodoroBtn = document.getElementById("pomodoroBtn");
  if (pomodoroBtn) pomodoroBtn.addEventListener("click", togglePomodoro);

  document.querySelectorAll("[data-keysound]").forEach((b) =>
    b.classList.toggle("active", b.dataset.keysound === state.keySound)
  );

  setInterval(() => {
    state.sessionSec++;
    const el = document.getElementById("pomodoroText");
    if (state.pomodoro.active) {
      state.pomodoro.leftSec--;
      if (state.pomodoro.leftSec <= 0) {
        state.pomodoro.active = false;
        state.pomodoro.leftSec = 1500;
        if (Extras) Extras.playBellChime();
        const pb = document.getElementById("pomodoroBtn");
        if (pb) pb.classList.remove("pomo-on");
        notify("25 минут фокуса завершены — сделайте перерыв 5 минут.");
      }
      const m = String(Math.floor(state.pomodoro.leftSec / 60)).padStart(2, "0");
      const s = String(state.pomodoro.leftSec % 60).padStart(2, "0");
      if (el) el.textContent = `🍅 ${m}:${s}`;
    } else {
      const m = String(Math.floor(state.sessionSec / 60)).padStart(2, "0");
      const s = String(state.sessionSec % 60).padStart(2, "0");
      if (el) el.textContent = `${m}:${s}`;
    }
  }, 1000);

  const openSiteBtn = document.getElementById("openAetherdevSiteBtn");
  if (openSiteBtn) openSiteBtn.addEventListener("click", () => api && api.openExternal("https://aetherdev.pro"));

  const applyEditorFontSize = () => {
    const px = `${state.fontSize}px`;
    codeHighlight.style.fontSize = px;
    codeInput.style.fontSize = px;
    editorGutter.style.fontSize = `${Math.max(10, state.fontSize - 1)}px`;
  };
  const fontDecBtn = document.getElementById("fontDecBtn");
  const fontIncBtn = document.getElementById("fontIncBtn");
  if (fontDecBtn) {
    fontDecBtn.addEventListener("click", () => {
      state.fontSize = Math.max(11, state.fontSize - 1);
      applyEditorFontSize();
      notify(`Размер шрифта: ${state.fontSize}px`);
    });
  }
  if (fontIncBtn) {
    fontIncBtn.addEventListener("click", () => {
      state.fontSize = Math.min(20, state.fontSize + 1);
      applyEditorFontSize();
      notify(`Размер шрифта: ${state.fontSize}px`);
    });
  }
  const toggleMinimapBtn = document.getElementById("toggleMinimapBtn");
  if (toggleMinimapBtn) {
    toggleMinimapBtn.addEventListener("click", () => {
      state.showMinimap = !state.showMinimap;
      toggleMinimapBtn.classList.toggle("active", state.showMinimap);
      renderGutterAndMarkers();
    });
  }
  const toggleAutoCloseCheck = document.getElementById("toggleAutoCloseCheck");
  if (toggleAutoCloseCheck) {
    toggleAutoCloseCheck.addEventListener("change", (e) => {
      state.autoCloseBrackets = e.target.checked;
    });
  }

  // Live Local Server Console Integration
  const serverCmdInput = document.getElementById("serverCmdInput");
  const serverCmdSendBtn = document.getElementById("serverCmdSendBtn");
  const sendSrvCmd = async () => {
    const cmd = serverCmdInput && serverCmdInput.value.trim();
    if (!cmd || !state.serverRunning) return;
    serverCmdInput.value = "";
    state.terminalEntries.push({ type: "info", text: `> ${cmd}` });
    renderDock();
    dockBody.scrollTop = dockBody.scrollHeight;
    await api.server.cmd(cmd);
  };
  if (serverCmdSendBtn) serverCmdSendBtn.addEventListener("click", sendSrvCmd);
  if (serverCmdInput) {
    serverCmdInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); sendSrvCmd(); }
    });
  }
  if (api && api.server && api.server.onLog) {
    api.server.onLog((line) => {
      const isErr = /ERROR|Exception|WARN/i.test(line);
      state.terminalEntries.push({ type: isErr ? "info" : "dim", text: line });
      if (state.terminalEntries.length > 400) state.terminalEntries.splice(0, state.terminalEntries.length - 400);
      if (state.dockTab === "terminal") {
        renderDock();
        dockBody.scrollTop = dockBody.scrollHeight;
      }
    });
    api.server.onExit((code) => {
      state.serverRunning = false;
      const dot = document.getElementById("srvLiveDot");
      const cmdBar = document.getElementById("serverCmdBar");
      if (dot) dot.classList.add("hidden");
      if (cmdBar) cmdBar.classList.add("hidden");
      state.terminalEntries.push({ type: "ok", text: `🖥 Сервер остановлен (код ${code}).` });
      if (state.dockTab === "terminal") renderDock();
      if (state.view === "server") renderSidebar();
      notify("Minecraft сервер остановлен");
    });
  }

  // AetherMusic 105+ Hits & Online Search Integration
  const miniPlayBtn = document.getElementById("miniPlayBtn");
  const miniNextBtn = document.getElementById("miniNextBtn");
  const miniMusicOpenBtn = document.getElementById("miniMusicOpenBtn");
  const musicLiveDot = document.getElementById("musicLiveDot");
  const webAudioFileInput = document.getElementById("webAudioFileInput");

  if (Wave) {
    const fmtT = (sec) => {
      const s = Math.max(0, Math.floor(sec || 0));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };
    const syncMusicUI = (ms, progressOnly) => {
      if (miniPlayBtn) miniPlayBtn.textContent = ms.isPlaying ? "⏸" : "▶";
      if (miniMusicOpenBtn && ms.current) {
        miniMusicOpenBtn.textContent = `${ms.isPlaying ? "♫" : "♪"} ${ms.current.title}`;
      }
      if (musicLiveDot) musicLiveDot.classList.toggle("hidden", !ms.isPlaying);
      if (state.view === "music") {
        const curEl = document.getElementById("musicCurTime");
        const durEl = document.getElementById("musicDurTime");
        const seekEl = document.getElementById("musicSeekBar");
        if (curEl) curEl.textContent = fmtT(ms.currentTime);
        if (durEl) durEl.textContent = ms.current && ms.current.isLiveRadio ? "LIVE" : fmtT(ms.duration);
        if (seekEl && ms.duration > 0) seekEl.value = String(Math.round((ms.currentTime / ms.duration) * 1000));
        if (!progressOnly) {
          const wt = document.getElementById("waveTitle");
          const ws = document.getElementById("waveSub");
          const wst = document.getElementById("waveStatus");
          const wpb = document.getElementById("wavePlayBtn");
          const cov = document.getElementById("musicCoverImg");
          if (wt && ms.current) wt.textContent = ms.current.title;
          if (ws && ms.current) ws.textContent = ms.current.artist;
          if (wst) wst.textContent = ms.statusMsg;
          if (wpb) wpb.textContent = ms.isPlaying ? "⏸" : "▶";
          if (cov && ms.current && ms.current.cover) cov.src = ms.current.cover;
        }
      }
    };
    Wave.onChange(syncMusicUI);

    if (miniPlayBtn) miniPlayBtn.addEventListener("click", () => Wave.toggle());
    if (miniNextBtn) miniNextBtn.addEventListener("click", () => Wave.next());
    if (miniMusicOpenBtn) miniMusicOpenBtn.addEventListener("click", () => switchSidebar("music"));
    if (webAudioFileInput) {
      webAudioFileInput.addEventListener("change", (e) => {
        const list = Array.from(e.target.files || []).map((f) => ({
          title: f.name.replace(/\.[^.]+$/, ""),
          artist: "Локальный файл",
          url: URL.createObjectURL(f)
        }));
        if (list.length) {
          Wave.addLocalTracks(list);
          state.musicTab = "local";
          renderSidebar();
          notify(`Добавлено треков: ${list.length}`);
        }
        e.target.value = "";
      });
    }
  }

  ["paletteModal", "settingsModal", "updateModal", "pluginWizardModal", "guiDesignerModal", "onboardingModal"].forEach((id) => {
    document.getElementById(id).addEventListener("click", (e) => { if (e.target.id === id) toggleModal(id, false); });
  });
  paletteInput.addEventListener("input", (e) => renderPalette(e.target.value));

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); toggleModal("paletteModal", paletteModal.classList.contains("hidden")); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveActiveFile(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); jumpNextBookmark(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "h") { e.preventDefault(); findBar.classList.toggle("hidden"); if (!findBar.classList.contains("hidden")) findQueryInput.focus(); return; }
    if (e.altKey && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); formatActiveFile(); return; }
    if (e.key === "Escape") {
      closeCallPopup();
      findBar.classList.add("hidden");
      ["paletteModal", "settingsModal", "updateModal", "pluginWizardModal", "guiDesignerModal", "onboardingModal"].forEach((id) => toggleModal(id, false));
      return;
    }
    if (!paletteModal.classList.contains("hidden")) {
      if (e.key === "ArrowDown") { e.preventDefault(); selIdx = (selIdx + 1) % Math.max(1, filteredCmds.length); renderPalette(paletteInput.value); }
      else if (e.key === "ArrowUp") { e.preventDefault(); selIdx = (selIdx - 1 + filteredCmds.length) % Math.max(1, filteredCmds.length); renderPalette(paletteInput.value); }
      else if (e.key === "Enter" && filteredCmds[selIdx]) { e.preventDefault(); toggleModal("paletteModal", false); filteredCmds[selIdx].run(); }
    }
  });

  // Platform classes (macOS traffic lights / Android mobile touch support)
  if (api && api.platform === "darwin") {
    document.body.classList.add("platform-mac");
  }
  if (!api.isDesktop || /Android|Mobile/i.test(navigator.userAgent)) {
    document.body.classList.add("platform-mobile");
    if (statusJdkText) statusJdkText.textContent = "Android / Web Mode";
    if (statusDiskPath) statusDiskPath.textContent = "Локальное хранилище";
    // Restore saved mobile files if any
    try {
      const saved = JSON.parse(localStorage.getItem("aetheride_mobile_files") || "null");
      if (saved && typeof saved === "object" && Object.keys(saved).length > 0) {
        state.files = saved;
      }
    } catch {}
  }

  // Mobile Quick-Symbol Touch Bar
  document.getElementById("mobileSymbar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sym]");
    if (!btn || codeInput.readOnly) return;
    const sym = btn.dataset.sym;
    const s = codeInput.selectionStart || 0;
    codeInput.value = codeInput.value.slice(0, s) + sym + codeInput.value.slice(codeInput.selectionEnd || s);
    codeInput.focus();
    codeInput.setSelectionRange(s + sym.length, s + sym.length);
    codeInput.dispatchEvent(new Event("input"));
  });

  // Mobile Bottom Navigation + File Pill + Close Drawer
  const mobileFilePill = document.getElementById("mobileFilePill");
  const mobileActiveFileName = document.getElementById("mobileActiveFileName");
  const mobileCloseDrawerBtn = document.getElementById("mobileCloseDrawerBtn");

  const closeMobileSheets = () => {
    sidebarPanel.classList.remove("mobile-open");
    dockCard.classList.remove("mobile-open");
    document.querySelectorAll("[data-mnav]").forEach((b) => b.classList.toggle("active", b.dataset.mnav === "code"));
  };

  mobileFilePill.addEventListener("click", () => {
    dockCard.classList.remove("mobile-open");
    state.view = "explorer";
    sidebarPanel.classList.remove("collapsed");
    sidebarPanel.classList.add("mobile-open");
    renderSidebar();
    document.querySelectorAll("[data-mnav]").forEach((b) => b.classList.toggle("active", b.dataset.mnav === "explorer"));
  });

  mobileCloseDrawerBtn.addEventListener("click", closeMobileSheets);

  document.querySelectorAll("[data-mnav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.mnav;
      document.querySelectorAll("[data-mnav]").forEach((b) => b.classList.toggle("active", b === btn));
      if (target === "code") {
        closeMobileSheets();
      } else if (target === "console") {
        sidebarPanel.classList.remove("mobile-open");
        dockCard.classList.remove("collapsed");
        dockCard.classList.toggle("mobile-open");
        renderDock();
      } else {
        dockCard.classList.remove("mobile-open");
        state.view = target;
        sidebarPanel.classList.remove("collapsed");
        sidebarPanel.classList.add("mobile-open");
        renderSidebar();
      }
    });
  });

  // Auto-save mobile edits & close mobile drawer on file/wiki open
  const origOpenFile = openFile;
  openFile = function (id) {
    closeMobileSheets();
    origOpenFile(id);
    const f = state.files[state.activeTab];
    if (f && mobileActiveFileName) mobileActiveFileName.textContent = f.name;
    updateLineMentor();
  };
  const origOpenWiki = openWikiArticle;
  openWikiArticle = function (id) {
    closeMobileSheets();
    origOpenWiki(id);
    if (mobileActiveFileName && state.activeWikiArticle) mobileActiveFileName.textContent = "Wiki";
  };

  codeInput.addEventListener("input", () => {
    if (!api.isDesktop) {
      try { localStorage.setItem("aetheride_mobile_files", JSON.stringify(state.files)); } catch {}
    }
  });

  initResizer(document.getElementById("resizerSidebar"), sidebarPanel, "x", false);
  initResizer(document.getElementById("resizerDock"), dockCard, "y", true);
  initSnow();
  applyWorkMode(state.workMode);
  applySkillLevel(state.skillLevel);
  renderTabs();
  renderEditorContent();
  analyzeAllFiles();
  renderSidebar();
  renderDock();
    loadSystemJdks().then(() => { if (state.showWelcome) renderWelcomeScreen(); });
    refreshGitHubStatus().then(() => { if (state.showWelcome) renderWelcomeScreen(); });
  updateLineMentor();

  // Show first-launch mini onboarding quiz if not completed yet
  if (!localStorage.getItem("aether_onboarded")) {
    setTimeout(() => toggleModal("onboardingModal", true), 380);
  }
  setTimeout(() => checkForUpdates(false), 2400);
})();
