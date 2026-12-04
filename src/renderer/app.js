/* ============================================================
   AetherIDE v1.3.0 — Studio Edition Renderer (Aetherdev.pro)
   Full Feature Set:
    - Plugin & Class Renamer + Antivirus + Real CFR/javap Decompiler
    - Local Minecraft Server & /plugins Manager + Live Console
    - AetherWave ("Моя Волна") Zero-Registration Built-in Music Player
    - Rotating Aetherdev.pro Studio Banner + Code Snapshot PNG Export
    - Minecraft MOTD Live Preview + ItemStack Builder + Bookmarks
    - Coding Session Timer + Pomodoro + Mechanical Key Sound (0 KB)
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
      async run() {
        return { logs: ["> AetherBuild Mobile: проверка анализатором кода (Java/YAML/XML/Gradle)"], errors: [] };
      }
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
    update: { async check() { return { currentVersion: "1.3.0", latestVersion: "1.3.0", updateAvailable: false }; } },
    openExternal(url) { window.open(url, "_blank"); }
  };

  const api = window.aetherAPI || mobileFallbackAPI;
  const Analyzer = window.AetherAnalyzer;
  const Wiki = window.AetherWiki;
  const Assist = window.AetherAssist;
  const Wave = window.AetherWave;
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

  const MATERIAL_EMOJI = {
    DIAMOND: "💎",
    NETHER_STAR: "✦",
    DIAMOND_SWORD: "⚔",
    EMERALD: "◆",
    GOLD_INGOT: "▰",
    CHEST: "▣",
    BOOK: "📖",
    GRAY_STAINED_GLASS_PANE: "░",
    BARRIER: "✖"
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
    winterMode: true,
    workMode: localStorage.getItem("aether_work_mode") || "lite",
    skillLevel: localStorage.getItem("aether_skill_level") || "intermediate",
    isBuilding: false,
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
      l1: "&#93c5fd&lAETHERDEV &8» &fЗимний сезон &b1.21.4 &7[Открытие!]",
      l2: "&#5b8def✦ &7Новые данжи, боссы и квесты • &faetherdev.pro"
    },
    wikiQuery: "",
    wikiCategory: "Все",
    activeWikiArticle: null,
    github: { connected: false, user: null, repos: [], loading: true },
    mm: { text: "❄ AetherIDE • Aetherdev.pro", c1: "#e2e8f0", c2: "#5b8def", bold: true },
    guiDesigner: { size: 27, slots: { 13: { mat: "NETHER_STAR", name: "Меню Aetherdev" }, 22: { mat: "BARRIER", name: "Закрыть" } } },
    projectConfig: { name: "AeFunSettings", groupId: "aether.dev.pro", version: "1.0.0", javaMajor: 21, api: "paper" },
    diagnosticsByFile: {},
    buildErrors: [],
    terminalEntries: [
      { type: "info", text: "❄ AetherIDE v1.3.0 — Studio Edition (Ренеймер • Антивирус • CFR • Сервер • AetherWave • MOTD)" },
      { type: "dim", text: "Официальная студия: https://aetherdev.pro • Репозиторий: pauc-java/AetherIDE" }
    ],
    updateInfo: null,
    currentVersion: "1.3.0",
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
    editorBody.classList.remove("hidden");
    updateQuickFixBar();
  }

  // -------------------- MINECRAFT GUI DESIGNER --------------------
  function renderGuiGrid() {
    const grid = document.getElementById("mcChestGrid");
    const size = state.guiDesigner.size;
    let html = "";
    for (let i = 0; i < size; i++) {
      const slot = state.guiDesigner.slots[i];
      if (slot) {
        html += `<button class="mc-slot filled" data-mc-slot="${i}" title="Слот ${i}: ${escapeHtml(slot.name)} (${slot.mat})"><span>${MATERIAL_EMOJI[slot.mat] || "◈"}</span><span class="mc-slot-num">${i}</span></button>`;
      } else {
        html += `<button class="mc-slot" data-mc-slot="${i}" title="Пустой слот ${i}"><span class="mc-slot-num">${i}</span></button>`;
      }
    }
    grid.innerHTML = html;
  }

  function generateGuiJavaCode() {
    const title = document.getElementById("guiTitleInput").value.trim() || "Меню Aetherdev";
    const size = state.guiDesigner.size;
    const pkg = state.projectConfig.groupId || "pro.aetherdev";
    const entries = Object.entries(state.guiDesigner.slots);

    const itemsCode = entries
      .map(
        ([slot, info]) =>
          `        inv.setItem(${slot}, createItem(Material.${info.mat}, "${info.name.replace(/"/g, '\\"')}"));`
      )
      .join("\n");

    const code = `package ${pkg}.gui;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;

public final class AetherMenuGUI implements Listener {

    private static final String TITLE = "${title.replace(/"/g, '\\"')}";

    public static void open(Player player) {
        Inventory inv = Bukkit.createInventory(null, ${size}, TITLE);
${itemsCode || "        // Добавьте предметы в слоты"}
        player.openInventory(inv);
    }

    private static ItemStack createItem(Material material, String name) {
        ItemStack item = new ItemStack(material);
        ItemMeta meta = item.getItemMeta();
        if (meta != null) {
            meta.setDisplayName(name);
            item.setItemMeta(meta);
        }
        return item;
    }

    @EventHandler
    public void onMenuClick(InventoryClickEvent event) {
        if (!event.getView().getTitle().equals(TITLE)) return;
        event.setCancelled(true);
        if (event.getCurrentItem() == null) return;
        if (event.getCurrentItem().getType() == Material.BARRIER) {
            event.getWhoClicked().closeInventory();
        }
    }
}
`;
    const fileId = "AetherMenuGUI.java";
    const meta = fileIconMeta(fileId);
    state.files[fileId] = { id: fileId, name: fileId, content: code, dirty: true, ...meta };
    toggleModal("guiDesignerModal", false);
    closeWikiReader();
    openFile(fileId);
    analyzeAllFiles();
    notify("Сгенерирован готовый класс AetherMenuGUI.java!");
  }

  // -------------------- GITHUB INTEGRATION --------------------
  async function refreshGitHubStatus() {
    if (!api || !api.github) return;
    state.github.loading = true;
    if (state.view === "github") renderSidebar();
    const res = await api.github.status();
    state.github = { ...res, loading: false };
    document.getElementById("ghOnlineDot").classList.toggle("hidden", !res.connected);
    statusGhText.textContent = res.connected ? `GitHub: @${res.user.login}` : "GitHub: не подключён";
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

  // -------------------- JDKs & BUILD --------------------
  async function loadSystemJdks() {
    if (!api) return;
    const data = await api.system.getJdks();
    state.jdks = data.jdks || [];
    state.hasCfr = Boolean(data.hasCfr);
    state.defaultProjectsDir = data.defaultProjectsDir || state.defaultProjectsDir;
    document.getElementById("npDir").value = state.defaultProjectsDir;
    if (state.jdks.length > 0) {
      const def = state.jdks.find((j) => j.isDefault) || state.jdks[0];
      selectJdk(def, false);
      state.terminalEntries.push({ type: "info", text: `✦ Найдено JDK на ПК: ${state.jdks.map((j) => `Java ${j.major} (${j.version})`).join(" • ")}` });
    } else {
      statusJdkText.textContent = "Java не найдена";
    }
    const sel = document.getElementById("npJava");
    const vers = Array.from(new Set([...state.jdks.map((j) => j.major).filter(Boolean), 25, 21, 17])).sort((a, b) => b - a);
    sel.innerHTML = vers
      .map((v) => `<option value="${v}" ${state.selectedJdk && state.selectedJdk.major === v ? "selected" : ""}>Java ${v}${state.jdks.some((j) => j.major === v) ? " (установлена)" : ""}</option>`)
      .join("");
    renderDock();
  }

  function selectJdk(jdk, showToast = true) {
    state.selectedJdk = jdk;
    state.projectConfig.javaMajor = jdk.major || 21;
    statusJdkText.textContent = `JDK ${jdk.major} (${jdk.version})`;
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
    btn.querySelector("span").textContent = "Сборка...";
    statusDot.className = "status-dot busy";
    statusText.textContent = "Сборка...";
    dockCard.classList.remove("collapsed");
    state.dockTab = "terminal";

    analyzeAllFiles();
    const analyzerErrors = getAllDiagnostics().filter((d) => d.severity === "error");
    state.terminalEntries = [{ type: "info", text: `> AetherBuild: ${state.projectName} (${state.selectedJdk ? state.selectedJdk.label : "JDK " + state.projectConfig.javaMajor})` }];
    renderDock();

    let javacErrors = [];
    if (api) {
      const filesPayload = {};
      for (const f of Object.values(state.files)) {
        if (!f.isDecompiled) filesPayload[f.id] = f.content;
      }
      const res = await api.build.run({
        files: filesPayload,
        javaMajor: state.selectedJdk ? state.selectedJdk.major : state.projectConfig.javaMajor,
        projectDir: state.rootDir
      });
      for (const l of res.logs || []) state.terminalEntries.push({ type: "dim", text: l });
      javacErrors = (res.errors || []).filter((e) => e.severity === "error");
      state.buildErrors = res.errors || [];
    }

    const merged = [...analyzerErrors];
    for (const je of javacErrors) {
      if (!merged.some((e) => e.file === je.file && e.line === je.line)) merged.push(je);
    }

    setTimeout(() => {
      state.isBuilding = false;
      btn.classList.remove("is-building");
      btn.querySelector("span").textContent = "Сборка";
      if (merged.length > 0) {
        statusDot.className = "status-dot err";
        statusText.textContent = `Ошибок: ${merged.length}`;
        state.terminalEntries.push({ type: "dim", text: "Нажмите на ошибку, чтобы перейти прямо к строке:" });
        for (const err of merged) {
          state.terminalEntries.push({ type: "err-link", file: err.file, line: err.line, text: `✖ ${err.file}:${err.line} — ${err.message}` });
        }
        state.terminalEntries.push({ type: "dim", text: "BUILD FAILED" });
        notify(`Ошибок при сборке: ${merged.length}. Нажмите на ошибку или «⚡ Исправить всё».`);
      } else {
        statusDot.className = "status-dot";
        statusText.textContent = "Готово";
        state.terminalEntries.push({ type: "ok", text: `BUILD SUCCESSFUL • ${state.projectName}-${state.projectConfig.version}.jar` });
        notify(`Сборка успешна: ${state.projectName}-${state.projectConfig.version}.jar`);
      }
      updateDiagnosticsUI();
      renderDock();
    }, 280);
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
      explorer: "EXPLORER",
      rename: "РЕНЕЙМЕР & ПОИСК",
      security: "АНТИВИРУС & JAR",
      server: "MINECRAFT СЕРВЕР",
      builder: "СБОРКА & JDK",
      wiki: "MINECRAFT WIKI",
      music: "AETHERWAVE МУЗЫКА",
      github: "GITHUB STUDIO",
      helpers: "УТИЛИТЫ & GUI"
    };
    sidebarTitle.textContent = titles[state.view] || "EXPLORER";

    if (state.view === "explorer") {
      const allFiles = Object.values(state.files).filter((f) => !f.isDecompiled);
      const totalLines = allFiles.reduce((s, f) => s + (f.content || "").split("\n").length, 0);
      const allDiags = getAllDiagnostics();
      const errs = allDiags.filter((d) => d.severity === "error").length;
      const grade = errs === 0 ? "A+" : errs <= 2 ? "B" : "C";

      const treeHtml = state.tree
        ? `<div class="tree-row"><span class="tree-chevron">⌄</span><span class="tree-icon ico-folder">▸</span>${escapeHtml(state.projectName)}</div>${renderTreeNodes(state.tree, 1)}`
        : `<div class="tree-row"><span class="tree-chevron">⌄</span><span class="tree-icon ico-folder">▸</span>${escapeHtml(state.projectName)}</div>` +
          allFiles
            .map((f) => `<div class="tree-row ${state.activeTab === f.id ? "active" : ""}" style="padding-left:22px" data-open="${escapeHtml(f.id)}"><span class="tree-icon ${f.iconClass}">${f.icon}</span><span>${escapeHtml(f.name)}</span></div>`)
            .join("");

      sidebarBody.innerHTML = `
        ${treeHtml}
        <div class="clean-card" style="margin-top:12px;">
          <h4><span>Здоровье проекта</span><span class="frost-badge ${errs === 0 ? "ok-badge" : "warn-badge"}">${grade}</span></h4>
          <p>Файлов: <strong>${allFiles.length}</strong> • Строк кода: <strong>${totalLines}</strong></p>
          <div class="btn-row">
            <button class="pill-btn-soft" id="expNewPluginBtn">+ Плагин</button>
            <button class="pill-btn-soft" id="expOpenFolderBtn">Открыть</button>
          </div>
        </div>
      `;
      document.getElementById("expNewPluginBtn").addEventListener("click", () => toggleModal("pluginWizardModal", true));
      document.getElementById("expOpenFolderBtn").addEventListener("click", openFolderFromDisk);
    } else if (state.view === "wiki") {
      const cats = ["Все", "Paper / Bukkit API", "Java Core", "Сборка и Velocity"];
      const q = state.wikiQuery.trim().toLowerCase();
      const articles = Wiki.WIKI_ARTICLES.filter((a) => {
        const catOk = state.wikiCategory === "Все" || a.category === state.wikiCategory;
        const qOk = !q || a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q) || a.tags.some((t) => t.toLowerCase().includes(q));
        return catOk && qOk;
      });

      sidebarBody.innerHTML = `
        <input class="clean-input" id="wikiSearchInput" value="${escapeHtml(state.wikiQuery)}" placeholder="Поиск по Minecraft & Java Wiki..." />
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
    } else if (state.view === "github") {
      const gh = state.github;
      if (gh.connected && gh.user) {
        sidebarBody.innerHTML = `
          <div class="gh-profile-card">
            <img src="${escapeHtml(gh.user.avatarUrl)}" alt="GitHub" class="gh-avatar" />
            <div style="min-width:0;flex:1;">
              <strong style="display:block;font-size:13px;">${escapeHtml(gh.user.name)}</strong>
              <span style="font-size:11.5px;color:var(--accent-bright);">@${escapeHtml(gh.user.login)}</span>
              <span style="display:block;font-size:10.5px;color:var(--text-dim);">Подключён (${gh.method === "gh-cli" ? "GitHub CLI" : "Token"}) • Репозиториев: ${gh.user.publicRepos}</span>
            </div>
          </div>

          <div class="clean-card">
            <h4>Опубликовать плагин на GitHub</h4>
            <label class="field-label">Имя репозитория</label>
            <input class="clean-input" id="ghRepoName" value="${escapeHtml(state.projectName)}" />
            <label class="field-label">Описание</label>
            <input class="clean-input" id="ghRepoDesc" value="Minecraft плагин, созданный в AetherIDE (Aetherdev.pro)" />
            <label class="field-label">Видимость</label>
            <select class="clean-select" id="ghRepoVis">
              <option value="public">Публичный (Public)</option>
              <option value="private">Приватный (Private)</option>
            </select>
            <button class="pill-btn" id="ghPublishBtn">🚀 Выложить плагин на GitHub</button>
            <button class="pill-btn-soft" id="ghQuickPushBtn" style="margin-top:6px;">↑ Быстрый Commit & Push</button>
          </div>

          <div class="clean-card">
            <h4>Ваши репозитории</h4>
            ${(gh.repos || [])
              .map(
                (r) => `
                <div class="option-row" data-open-url="${escapeHtml(r.url)}">
                  <span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.name)}</span>
                  <span class="muted-tag">${r.private ? "Private" : "Public"}</span>
                </div>
              `
              )
              .join("")}
            <button class="pill-btn-soft" id="ghRefreshBtn" style="margin-top:8px;">↻ Обновить список</button>
          </div>
        `;

        document.getElementById("ghPublishBtn").addEventListener("click", async () => {
          if (!state.rootDir) {
            notify("Сначала создайте плагин (+ Плагин) или откройте папку с диска!");
            toggleModal("pluginWizardModal", true);
            return;
          }
          const btn = document.getElementById("ghPublishBtn");
          btn.textContent = "Публикация...";
          try {
            const res = await api.github.publish({
              projectDir: state.rootDir,
              repoName: document.getElementById("ghRepoName").value.trim(),
              description: document.getElementById("ghRepoDesc").value.trim(),
              isPrivate: document.getElementById("ghRepoVis").value === "private"
            });
            state.terminalEntries.push({ type: "ok", text: `🚀 Плагин опубликован на GitHub: ${res.repoUrl}` });
            renderDock();
            notify(`Опубликовано: ${res.fullName}!`);
            refreshGitHubStatus();
            api.openExternal(res.repoUrl);
          } catch (err) {
            notify(`Ошибка GitHub: ${err.message}`);
          } finally {
            btn.textContent = "🚀 Выложить плагин на GitHub";
          }
        });

        document.getElementById("ghQuickPushBtn").addEventListener("click", async () => {
          if (!state.rootDir) return notify("Откройте папку проекта на диске");
          try {
            const res = await api.github.push({ projectDir: state.rootDir, message: "update: changes from AetherIDE" });
            notify(res.message);
          } catch (err) {
            notify(`Ошибка Push: ${err.message}`);
          }
        });

        document.getElementById("ghRefreshBtn").addEventListener("click", refreshGitHubStatus);
      } else {
        sidebarBody.innerHTML = `
          <div class="clean-card">
            <h4>Подключение GitHub аккаунта</h4>
            <p>Авторизуйтесь через GitHub CLI (<code>gh auth login</code>) или вставьте Personal Access Token (с правом <code>repo</code>).</p>
            <label class="field-label">GitHub Personal Access Token</label>
            <input class="clean-input" type="password" id="ghTokenInput" placeholder="ghp_xxxxxxxxxxxx..." />
            <button class="pill-btn" id="ghConnectTokenBtn">Подключить по токену</button>
            <button class="pill-btn-soft" id="ghRetryCliBtn" style="margin-top:6px;">↻ Проверить вход через gh CLI</button>
          </div>
        `;
        document.getElementById("ghConnectTokenBtn").addEventListener("click", async () => {
          const tok = document.getElementById("ghTokenInput").value.trim();
          try {
            await api.github.connectToken(tok);
            notify("GitHub аккаунт успешно подключён!");
            refreshGitHubStatus();
          } catch (err) {
            notify(`Ошибка входа: ${err.message}`);
          }
        });
        document.getElementById("ghRetryCliBtn").addEventListener("click", refreshGitHubStatus);
      }
    } else if (state.view === "builder") {
      const jdkHtml = state.jdks
        .map(
          (j) => `
          <div class="jdk-item ${state.selectedJdk && state.selectedJdk.id === j.id ? "active" : ""}" data-select-jdk="${escapeHtml(j.id)}">
            <div class="jdk-item-top"><span>Java ${j.major} (${escapeHtml(j.version)})</span>${j.isDefault ? `<span class="frost-badge">ПК</span>` : ""}</div>
            <div class="jdk-item-path" title="${escapeHtml(j.home)}">${escapeHtml(j.home)}</div>
          </div>
        `
        )
        .join("");

      const cfg = state.projectConfig;
      sidebarBody.innerHTML = `
        <div class="clean-card">
          <h4><span>Java на этом ПК</span><span class="frost-badge">${state.jdks.length}</span></h4>
          ${jdkHtml || `<p>JDK не найдены</p>`}
          <button class="pill-btn-soft" id="rescanJdkBtn" style="margin-top:8px;">↻ Обновить JDK</button>
        </div>

        <div class="clean-card">
          <h4>Помощь с pom.xml и Gradle</h4>
          <label class="field-label">Имя плагина</label>
          <input class="clean-input" id="wizName" value="${escapeHtml(cfg.name)}" />
          <label class="field-label">Group ID</label>
          <input class="clean-input" id="wizGroup" value="${escapeHtml(cfg.groupId)}" />
          <label class="field-label">Версия Java</label>
          <select class="clean-select" id="wizJava">${[25, 21, 17].map((v) => `<option value="${v}" ${Number(cfg.javaMajor) === v ? "selected" : ""}>Java ${v}</option>`).join("")}</select>
          <div class="btn-row">
            <button class="pill-btn-soft" id="applyPomBtn">Обновить pom.xml</button>
            <button class="pill-btn-soft" id="applyGradleBtn">Gradle конфиги</button>
          </div>
          <button class="pill-btn" id="sidebarBuildRunBtn">Собрать проект</button>
          <button class="pill-btn-soft" id="injectTestErrBtn" style="margin-top:6px;">Тест анализатора и Quick-Fix</button>
        </div>
      `;

      document.getElementById("rescanJdkBtn").addEventListener("click", () => { loadSystemJdks(); notify("JDK пересканированы"); });
      document.getElementById("sidebarBuildRunBtn").addEventListener("click", runBuild);
      document.getElementById("applyPomBtn").addEventListener("click", () => {
        cfg.name = document.getElementById("wizName").value.trim() || "AeFunSettings";
        cfg.groupId = document.getElementById("wizGroup").value.trim() || "aether.dev.pro";
        cfg.javaMajor = Number(document.getElementById("wizJava").value) || 21;
        state.files["pom.xml"] = {
          id: "pom.xml", name: "pom.xml", lang: "xml", icon: "M", iconClass: "ico-xml", dirty: true,
          content: `<project xmlns="http://maven.apache.org/POM/4.0.0">\n    <modelVersion>4.0.0</modelVersion>\n    <groupId>${cfg.groupId}</groupId>\n    <artifactId>${cfg.name}</artifactId>\n    <version>${cfg.version}</version>\n    <properties>\n        <maven.compiler.source>${cfg.javaMajor}</maven.compiler.source>\n        <maven.compiler.target>${cfg.javaMajor}</maven.compiler.target>\n    </properties>\n</project>\n`
        };
        closeWikiReader();
        openFile("pom.xml");
        analyzeAllFiles();
        notify(`pom.xml обновлён под Java ${cfg.javaMajor}`);
      });
      document.getElementById("applyGradleBtn").addEventListener("click", () => {
        cfg.name = document.getElementById("wizName").value.trim() || "AeFunSettings";
        state.files["settings.gradle"] = {
          id: "settings.gradle", name: "settings.gradle", lang: "gradle", icon: "G", iconClass: "ico-gradle", dirty: true,
          content: `rootProject.name = '${cfg.name}'\n\npluginManagement {\n    repositories {\n        gradlePluginPortal()\n        mavenCentral()\n    }\n}\n`
        };
        closeWikiReader();
        openFile("settings.gradle");
        analyzeAllFiles();
        notify(`settings.gradle обновлён для ${cfg.name}`);
      });
      document.getElementById("injectTestErrBtn").addEventListener("click", () => {
        const jk = Object.keys(state.files).find((k) => k.endsWith(".java"));
        if (!jk) return;
        const f = state.files[jk];
        f.content = f.content.replace(`public void onDisable()`, `pubilc void onDisable()`);
        if (!f.content.includes("System.out.println")) {
          f.content = f.content.replace(`onEnable() {`, `onEnable() {\n        System.out.println("Тест автозамены")`);
        }
        closeWikiReader();
        openFile(jk);
        analyzeAllFiles();
        runBuild();
      });
    } else if (state.view === "rename") {
      sidebarBody.innerHTML = `
        <div class="clean-card">
          <h4>⇄ Ренеймер плагина и классов</h4>
          <p>Заменяет название плагина, класса или пакета во всех файлах проекта и переименовывает .java/.kt файлы.</p>
          <label class="field-label">Старое название (например, AeFunSettings)</label>
          <input class="clean-input" id="rnOldInput" value="${escapeHtml(state.projectName)}" />
          <label class="field-label">Новое название</label>
          <input class="clean-input" id="rnNewInput" placeholder="MySuperPlugin" />
          <div style="display:flex;flex-direction:column;gap:5px;margin-top:8px;font-size:11.5px;color:var(--text-soft);">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="rnFilesCheck" checked /> Переименовать файлы .java / .kt</label>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="rnCaseCheck" checked /> Учитывать регистр</label>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="rnWordCheck" /> Только целое слово</label>
          </div>
          <div id="rnPreviewBox" style="margin-top:8px;font-size:11.5px;color:var(--accent-bright);"></div>
          <button class="pill-btn" id="rnApplyBtn">⚡ Переименовать во всём проекте</button>
        </div>

        <div class="clean-card">
          <h4>🔍 Поиск по проекту</h4>
          <input class="clean-input" id="globalSearchInput" placeholder="Найти текст во всех файлах..." />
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
          ? `Найдено: ${p.totalMatches} совп. в ${p.affectedFiles.length} файл. (переим. файлов: ${p.renamedFiles.length})`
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
        if (!oldName || !newName || oldName === newName) return notify("Введите старое и новое название!");

        if (api.isDesktop && state.rootDir) {
          try {
            const res = await api.rename.applyDisk({ rootDir: state.rootDir, oldName, newName, renameFiles, matchCase, wholeWord });
            if (res.project) loadDiskProject(res.project);
            notify(`⇄ Заменено ${res.replacedOccurrences} совп. в ${res.updatedFilesCount} файлах!`);
            state.terminalEntries.push({ type: "ok", text: `⇄ Ренеймер: "${oldName}" → "${newName}" (${res.replacedOccurrences} замен)` });
            renderDock();
          } catch (err) {
            notify(`Ошибка ренеймера: ${err.message}`);
          }
        } else {
          // In-memory / Android rename
          const esc = oldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const re = new RegExp(wholeWord ? `\\b${esc}\\b` : esc, matchCase ? "g" : "gi");
          let total = 0;
          const nextFiles = {};
          const nextTabs = [];
          for (const [id, f] of Object.entries(state.files)) {
            if (f.isDecompiled) { nextFiles[id] = f; continue; }
            const cnt = (f.content.match(re) || []).length;
            total += cnt;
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
          renderTabs();
          renderEditorContent();
          analyzeAllFiles();
          renderSidebar();
          notify(`⇄ Заменено "${oldName}" → "${newName}" (${total} совп.)`);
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
        out.innerHTML = hits
          .slice(0, 25)
          .map((h) => `<div class="option-row" data-jump-file="${escapeHtml(h.file)}" data-jump-line="${h.line}"><span style="overflow:hidden;text-overflow:ellipsis;max-width:160px;">${escapeHtml(h.text)}</span><span class="muted-tag">${escapeHtml(h.name)}:${h.line}</span></div>`)
          .join("");
      });
    } else if (state.view === "security") {
      const scan = state.virusReport;
      const rep = state.jarReport;
      sidebarBody.innerHTML = `
        <div class="clean-card">
          <h4>🛡 Антивирус плагинов</h4>
          <p>Глубокая проверка .jar и исходного кода на Force-OP бэкдоры, RCE, стиллеры вебхуков Discord/TG, заражение /plugins и обфускацию.</p>
          <div class="btn-row">
            <button class="pill-btn-soft" id="scanJarFileBtn">Проверить .jar</button>
            <button class="pill-btn-soft" id="scanCurProjBtn">Текущий код</button>
          </div>
        </div>

        ${
          scan
            ? `
          <div class="risk-meter ${scan.status}">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
              <strong>${escapeHtml(scan.targetName)}</strong>
              <span class="frost-badge ${scan.status === "safe" ? "ok-badge" : "warn-badge"}">${escapeHtml(scan.verdict)}</span>
            </div>
            <p style="font-size:11.5px;color:var(--text-soft);">Индекс риска: <strong>${scan.riskScore}/100</strong> • Проверено файлов: ${scan.scannedFiles}</p>
            ${
              scan.findings.length
                ? scan.findings
                    .slice(0, 12)
                    .map(
                      (f) => `
                    <div class="threat-card ${f.severity}">
                      <strong style="color:${f.severity === "critical" ? "var(--err)" : "var(--warn)"};display:block;">${escapeHtml(f.title)}</strong>
                      <span style="color:var(--text-soft);display:block;margin:2px 0;">${escapeHtml(f.desc)}</span>
                      <code style="font-size:10.5px;color:var(--accent-bright);">${escapeHtml(f.location)}</code>
                    </div>
                  `
                    )
                    .join("")
                : `<p style="margin-top:6px;color:var(--ok);font-size:11.5px;">✓ Подозрительных сигнатур, вебхуков и бэкдоров не обнаружено.</p>`
            }
          </div>
        `
            : ""
        }

        <div class="drop-card" id="pickJarCard">
          <strong>◈ Декомпилятор .jar плагинов</strong>
          <span>Откройте .jar — нажмите на любой .class для декомпиляции кода</span>
        </div>

        <div class="clean-card">
          <h4><span>Движок декомпиляции</span><span class="frost-badge ${state.hasCfr ? "ok-badge" : ""}">${state.hasCfr ? "CFR Готов" : "JDK javap"}</span></h4>
          <p>${state.hasCfr ? "Установлен CFR 0.152 — полная декомпиляция .class в чистый Java код." : "По умолчанию используется JDK javap. Скачайте CFR (1.9 МБ) для полного Java кода."}</p>
          ${!state.hasCfr ? `<button class="pill-btn-soft" id="downloadCfrBtn" style="margin-top:7px;">⬇ Скачать движок CFR (Java код)</button>` : ""}
        </div>

        ${
          rep
            ? `
          <div class="clean-card">
            <h4>${escapeHtml(rep.fileName)}</h4>
            <p>Классов: <strong>${rep.classCount}</strong> • ${escapeHtml(rep.javaLabel)}<br/>Кликните по классу ниже для декомпиляции:</p>
          </div>
          ${rep.classes
            .slice(0, 50)
            .map(
              (c) => `<div class="tree-row" data-decompile-class="${escapeHtml(c.name)}" title="Декомпилировать ${escapeHtml(c.name)}"><span class="tree-icon ico-jar">◈</span><span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.name.replace(/\.class$/, "").replace(/\//g, "."))}</span></div>`
            )
            .join("")}
        `
            : ""
        }
      `;

      document.getElementById("pickJarCard").addEventListener("click", openAndInspectRealJar);
      document.getElementById("scanJarFileBtn").addEventListener("click", async () => {
        try {
          const res = await api.jar.scanFile(null);
          if (!res) return;
          state.virusReport = res.report;
          renderSidebar();
          notify(`Проверка завершена: ${res.report.verdict} (риск ${res.report.riskScore}/100)`);
        } catch (err) { notify(`Ошибка сканера: ${err.message}`); }
      });
      document.getElementById("scanCurProjBtn").addEventListener("click", async () => {
        const filesMap = {};
        for (const f of Object.values(state.files)) if (!f.isDecompiled) filesMap[f.id] = f.content;
        state.virusReport = await api.jar.scanProject(filesMap);
        renderSidebar();
        notify(`Проверка проекта: ${state.virusReport.verdict}`);
      });
      const cfrBtn = document.getElementById("downloadCfrBtn");
      if (cfrBtn) {
        cfrBtn.addEventListener("click", async () => {
          cfrBtn.textContent = "Загрузка CFR 0.152...";
          try {
            await api.jar.downloadCfr();
            state.hasCfr = true;
            renderSidebar();
            notify("Движок CFR 0.152 установлен! Теперь .class декомпилируются в полный Java код.");
          } catch (err) {
            cfrBtn.textContent = "⬇ Скачать движок CFR (Java код)";
            notify(`Ошибка загрузки CFR: ${err.message}`);
          }
        });
      }
    } else if (state.view === "server") {
      const srv = state.serverInfo;
      if (!srv) {
        sidebarBody.innerHTML = `
          <div class="drop-card" id="pickServerFolderBtn">
            <strong>🖥 Подключить папку сервера</strong>
            <span>Управление /plugins, server.properties, eula.txt, Aikar-флагами и живой консолью</span>
          </div>
          <div class="clean-card">
            <h4>Возможности для сервера</h4>
            <p>• Вкл/выкл плагинов (.jar ↔ .disabled)<br/>• Запуск/стоп тестового Paper/Spigot прямо в IDE<br/>• Деплой собранного плагина в /plugins<br/>• Анализ ошибок и крашей в latest.log</p>
          </div>
        `;
        document.getElementById("pickServerFolderBtn").addEventListener("click", pickAndOpenServerFolder);
      } else {
        const p = srv.properties;
        sidebarBody.innerHTML = `
          <div class="clean-card">
            <h4><span>🖥 ${escapeHtml(srv.serverName)}</span><span class="frost-badge ${state.serverRunning ? "ok-badge" : ""}">${state.serverRunning ? "ОНЛАЙН" : "СТОП"}</span></h4>
            <p>Ядро: <strong>${escapeHtml(srv.coreJar || "не найдено")}</strong> • Плагинов: <strong>${srv.pluginsCount}</strong></p>
            <div class="btn-row">
              <button class="pill-btn-soft" id="srvStartStopBtn">${state.serverRunning ? "⏹ Остановить" : "▶ Запустить"}</button>
              <button class="pill-btn-soft" id="srvDeployBtn">📦 В /plugins</button>
            </div>
            <div class="btn-row" style="margin-top:6px;">
              <button class="pill-btn-soft" id="srvGenScriptBtn">⚡ start.bat (Aikar)</button>
              <button class="pill-btn-soft" id="srvChangeDirBtn">📁 Другой</button>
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
            <label class="field-label">MOTD (описание сервера)</label>
            <input class="clean-input" id="srvMotd" value="${escapeHtml(p.motd)}" />
            <div class="btn-row" style="margin-top:4px;">
              <div>
                <label class="field-label">Online-Mode</label>
                <select class="clean-select" id="srvOnline">
                  <option value="true" ${p.onlineMode === "true" ? "selected" : ""}>Лицензия (true)</option>
                  <option value="false" ${p.onlineMode === "false" ? "selected" : ""}>Офлайн (false)</option>
                </select>
              </div>
              <div>
                <label class="field-label">Режим игры</label>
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
            <h4><span>Плагины в /plugins</span><span class="frost-badge">${srv.plugins.length}</span></h4>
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
              ? `<div class="clean-card"><h4>⚠ Ошибки из latest.log (${srv.recentErrors.length})</h4><p style="font-family:var(--font-mono);font-size:10.5px;color:var(--err);max-height:110px;overflow-y:auto;">${srv.recentErrors.map((e) => escapeHtml(e)).join("<br/>")}</p></div>`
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
          notify("server.properties и eula.txt сохранены!");
          renderSidebar();
        });
        document.getElementById("srvGenScriptBtn").addEventListener("click", async () => {
          if (!srv.coreJar) return notify("В папке сервера не найден .jar файл ядра");
          const res = await api.server.genStartScript({ serverDir: srv.serverDir, coreJar: srv.coreJar, ramGB: 4 });
          notify(`Создан скрипт запуска с Aikar-флагами: ${res.scriptPath}`);
        });
        document.getElementById("srvDeployBtn").addEventListener("click", async () => {
          const res = await api.server.deployJar({ serverDir: srv.serverDir });
          if (res) {
            state.serverInfo = res.server;
            renderSidebar();
            notify(`Плагин скопирован в /plugins!`);
          }
        });
        document.getElementById("srvStartStopBtn").addEventListener("click", async () => {
          if (state.serverRunning) {
            await api.server.stop();
            notify("Отправлена команда остановки сервера (stop)...");
          } else {
            try {
              dockCard.classList.remove("collapsed");
              state.dockTab = "terminal";
              state.terminalEntries = [{ type: "info", text: `🖥 Запуск Minecraft сервера в ${srv.serverDir}...` }];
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
            } catch (err) {
              notify(`Ошибка запуска сервера: ${err.message}`);
            }
          }
        });
      }
    } else if (state.view === "music") {
      const ms = Wave.getState();
      sidebarBody.innerHTML = `
        <div class="wave-stage">
          <canvas id="waveCanvas" width="260" height="148"></canvas>
          <div class="wave-track-title" id="waveTitle">${escapeHtml(ms.current.title)}</div>
          <div class="wave-track-sub" id="waveSub">${escapeHtml(ms.current.artist)}</div>
          <div class="wave-status" id="waveStatus">${escapeHtml(ms.statusMsg)}</div>

          <div class="wave-controls">
            <button class="wave-ctrl-btn" id="wavePrevBtn" title="Назад">⏮</button>
            <button class="wave-play-btn" id="wavePlayBtn" title="Играть / Пауза">${ms.isPlaying ? "⏸" : "▶"}</button>
            <button class="wave-ctrl-btn" id="waveNextBtn" title="Дальше">⏭</button>
          </div>

          <div class="wave-vol-row">
            <span>🔊</span>
            <input type="range" id="waveVolSlider" min="0" max="1" step="0.02" value="${ms.volume}" />
            <span>${Math.round(ms.volume * 100)}%</span>
          </div>
        </div>

        <button class="pill-btn-soft" id="waveAddLocalBtn">+ Добавить свои треки (.mp3 / .wav / .flac)</button>

        <div class="clean-card" style="margin-top:9px;">
          <h4><span>Волны и плейлист</span><span class="frost-badge">Без входа</span></h4>
          ${ms.tracks
            .map(
              (t, idx) => `
              <div class="wave-item ${idx === ms.currentIndex ? "active" : ""}" data-wave-idx="${idx}">
                <div style="min-width:0;">
                  <strong style="display:block;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.title)}</strong>
                  <small style="color:var(--text-dim);font-size:10.5px;">${escapeHtml(t.artist)}</small>
                </div>
                <span class="muted-tag">${idx === ms.currentIndex && ms.isPlaying ? "♫" : "▶"}</span>
              </div>
            `
            )
            .join("")}
        </div>
      `;

      document.getElementById("wavePlayBtn").addEventListener("click", () => Wave.toggle());
      document.getElementById("wavePrevBtn").addEventListener("click", () => Wave.prev());
      document.getElementById("waveNextBtn").addEventListener("click", () => Wave.next());
      document.getElementById("waveVolSlider").addEventListener("input", (e) => Wave.setVolume(e.target.value));
      document.getElementById("waveAddLocalBtn").addEventListener("click", async () => {
        if (api.isDesktop) {
          const picked = await api.music.pickTracks();
          if (picked && picked.length) {
            Wave.addLocalTracks(picked);
            notify(`Добавлено треков: ${picked.length}`);
          }
        } else {
          document.getElementById("webAudioFileInput").click();
        }
      });
    } else if (state.view === "helpers") {
      const mm = state.mm;
      const allSrcFiles = Object.values(state.files).filter((f) => !f.isDecompiled);
      const totalLines = allSrcFiles.reduce((acc, f) => acc + (f.content || "").split("\n").length, 0);
      const mins = Math.floor(state.sessionSec / 60);
      sidebarBody.innerHTML = `
        <div class="clean-card">
          <h4>Быстрые инструменты v1.3</h4>
          <div class="btn-row">
            <button class="pill-btn-soft" id="studioOpenRenameBtn">⇄ Ренеймер</button>
            <button class="pill-btn-soft" id="studioOpenSecBtn">🛡 Антивирус</button>
          </div>
          <div class="btn-row" style="margin-top:6px;">
            <button class="pill-btn-soft" id="studioOpenSrvBtn">🖥 Сервер</button>
            <button class="pill-btn-soft" id="studioOpenGhBtn">🚀 GitHub</button>
          </div>
          <div class="btn-row" style="margin-top:6px;">
            <button class="pill-btn-soft" id="studioSnapBtn">📷 Скрин кода</button>
            <button class="pill-btn-soft" id="studioNewPluginBtn">✦ Новый плагин</button>
          </div>
        </div>

        <div class="clean-card">
          <h4><span>📊 Проект и Pomodoro</span><span class="frost-badge">${state.pomodoro.active ? "🍅 Фокус" : `${mins} мин`}</span></h4>
          <div class="stats-grid-2">
            <div class="stat-tile"><strong>${allSrcFiles.length}</strong><span>Файлов</span></div>
            <div class="stat-tile"><strong>${totalLines}</strong><span>Строк кода</span></div>
            <div class="stat-tile"><strong>${state.typedChars}</strong><span>Символов за сессию</span></div>
            <div class="stat-tile"><strong>${Object.values(state.bookmarks).reduce((a, s) => a + s.size, 0)}</strong><span>Закладок ★</span></div>
          </div>
          <button class="pill-btn-soft" id="studioPomoBtn">${state.pomodoro.active ? "⏹ Остановить Pomodoro" : "🍅 Старт Pomodoro (25 мин фокуса)"}</button>
        </div>

        <div class="clean-card">
          <h4>🎨 Конструктор MOTD сервера</h4>
          <div class="mc-server-preview">
            <img src="../../assets/aetherdev-logo.jpg" class="mc-srv-icon" alt="Server" />
            <div class="mc-srv-body">
              <div class="mc-srv-top"><strong>Minecraft Server</strong><span class="mc-srv-online">142/500 📶</span></div>
              <div class="mc-motd-line" id="motdPrev1">${Extras ? Extras.renderMcMotdLine(state.motd.l1) : ""}</div>
              <div class="mc-motd-line" id="motdPrev2">${Extras ? Extras.renderMcMotdLine(state.motd.l2) : ""}</div>
            </div>
          </div>
          <input class="clean-input" id="motdL1Input" value="${escapeHtml(state.motd.l1)}" placeholder="Строка 1 (&b, &#93c5fd, &l...)" />
          <input class="clean-input" id="motdL2Input" value="${escapeHtml(state.motd.l2)}" placeholder="Строка 2..." style="margin-top:5px;" />
          <div class="btn-row" style="margin-top:6px;">
            ${(Extras ? Extras.MOTD_PRESETS : []).map((p, i) => `<button class="pill-btn-soft" data-motd-preset="${i}" style="font-size:10.5px;padding:5px;">${p.name.split(" ")[0]}</button>`).join("")}
          </div>
          <div class="btn-row" style="margin-top:6px;">
            <button class="pill-btn-soft" id="motdCopyBtn">Копировать MOTD</button>
            <button class="pill-btn-soft" id="motdApplySrvBtn">В сервер</button>
          </div>
        </div>

        <div class="clean-card">
          <h4>⚔ Конструктор ItemStack (Paper)</h4>
          <div class="btn-row">
            <select class="clean-select" id="isMatSel">
              <option value="DIAMOND_SWORD">DIAMOND_SWORD</option>
              <option value="NETHERITE_SWORD">NETHERITE_SWORD</option>
              <option value="NETHER_STAR">NETHER_STAR</option>
              <option value="TOTEM_OF_UNDYING">TOTEM_OF_UNDYING</option>
              <option value="ENCHANTED_BOOK">ENCHANTED_BOOK</option>
              <option value="DIAMOND">DIAMOND</option>
            </select>
            <input class="clean-input" id="isCmdInp" type="number" placeholder="CMD (0)" value="1001" style="max-width:86px;" />
          </div>
          <input class="clean-input" id="isNameInp" value="Ледяной Клинок Aether" style="margin-top:5px;" placeholder="Название предмета" />
          <input class="clean-input" id="isLoreInp" value="Создано в AetherIDE • aetherdev.pro" style="margin-top:5px;" placeholder="Описание (Lore)" />
          <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;margin:6px 0;cursor:pointer;">
            <input type="checkbox" id="isGlowChk" checked /> Эффект свечения (Hide Enchants)
          </label>
          <button class="pill-btn-soft" id="isInsertBtn">⚡ Вставить ItemStack в Java</button>
        </div>

        <div class="clean-card">
          <h4>▦ Дизайнер GUI-меню Minecraft</h4>
          <p>Визуальная сетка сундука (27 / 54 слота) с автогенерацией Java-кода.</p>
          <button class="pill-btn" id="openGuiDesignerSideBtn">Открыть дизайнер GUI</button>
        </div>

        <div class="clean-card">
          <h4>✦ Студия MiniMessage & HEX</h4>
          <input class="clean-input" id="mmTextInput" value="${escapeHtml(mm.text)}" />
          <div class="mm-controls">
            <input type="color" class="color-pick" id="mmC1" value="${mm.c1}" title="Начальный цвет" />
            <input type="color" class="color-pick" id="mmC2" value="${mm.c2}" title="Конечный цвет" />
            <label style="font-size:11.5px;display:flex;align-items:center;gap:5px;cursor:pointer;">
              <input type="checkbox" id="mmBold" ${mm.bold ? "checked" : ""} /> Жирный
            </label>
          </div>
          <div id="mmPreview" style="padding:10px;border-radius:10px;background:#070a11;border:1px solid var(--border);text-align:center;font-family:var(--font-mono);font-weight:${mm.bold ? 700 : 400};background-image:linear-gradient(90deg,${mm.c1},${mm.c2});-webkit-background-clip:text;color:transparent;">
            ${escapeHtml(mm.text)}
          </div>
          <div class="btn-row">
            <button class="pill-btn-soft" id="mmCopyBtn">Копировать тег</button>
            <button class="pill-btn-soft" id="mmInsertJavaBtn">Вставить в Java</button>
          </div>
        </div>

        <div class="clean-card">
          <h4>⚡ Генератор событий Minecraft</h4>
          <p>Вставляет готовый обработчик @EventHandler в текущую позицию курсора.</p>
          ${Assist.MINECRAFT_EVENTS.map(
            (ev) => `<div class="option-row" data-insert-event="${escapeHtml(ev.id)}"><span>${escapeHtml(ev.label)}</span><span class="muted-tag">+ Код</span></div>`
          ).join("")}
        </div>

        <div class="clean-card">
          <h4>Быстрые шаблоны файлов</h4>
          <div class="option-row" data-tpl="listener"><span>SettingsListener.java</span><span class="muted-tag">Java</span></div>
          <div class="option-row" data-tpl="command"><span>AetherCommand.java</span><span class="muted-tag">Java</span></div>
          <div class="option-row" data-tpl="kotlin"><span>PluginModule.kt</span><span class="muted-tag">Kotlin</span></div>
        </div>
      `;

      document.getElementById("studioOpenRenameBtn").addEventListener("click", () => switchSidebar("rename"));
      document.getElementById("studioOpenSecBtn").addEventListener("click", () => switchSidebar("security"));
      document.getElementById("studioOpenSrvBtn").addEventListener("click", () => switchSidebar("server"));
      document.getElementById("studioOpenGhBtn").addEventListener("click", () => switchSidebar("github"));
      document.getElementById("studioNewPluginBtn").addEventListener("click", () => toggleModal("pluginWizardModal", true));
      document.getElementById("studioSnapBtn").addEventListener("click", () => exportActiveCodeSnapshot());
      document.getElementById("studioPomoBtn").addEventListener("click", () => togglePomodoro());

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
        const val = Extras.toServerPropertiesMotd(state.motd.l1, state.motd.l2);
        navigator.clipboard && navigator.clipboard.writeText(val);
        notify("MOTD для server.properties скопирован!");
      });
      document.getElementById("motdApplySrvBtn").addEventListener("click", async () => {
        if (!state.serverInfo || !api.isDesktop) return notify("Сначала подключите папку сервера в панели Сервера");
        const val = Extras.toServerPropertiesMotd(state.motd.l1, state.motd.l2);
        state.serverInfo = await api.server.saveSettings({
          serverDir: state.serverInfo.serverDir,
          properties: { ...state.serverInfo.properties, motd: val }
        });
        notify("MOTD записан в server.properties подключённого сервера!");
      });
      document.getElementById("isInsertBtn").addEventListener("click", () => {
        if (!Extras) return;
        const code = Extras.buildItemStackCode({
          material: document.getElementById("isMatSel").value,
          displayName: document.getElementById("isNameInp").value,
          lore: document.getElementById("isLoreInp").value,
          cmd: document.getElementById("isCmdInp").value,
          glow: document.getElementById("isGlowChk").checked
        });
        insertTextAtCursor(code);
      });

      document.getElementById("openGuiDesignerSideBtn").addEventListener("click", () => {
        renderGuiGrid();
        toggleModal("guiDesignerModal", true);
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
        notify("MiniMessage тег скопирован!");
      });
      document.getElementById("mmInsertJavaBtn").addEventListener("click", () => {
        const cur = `<gradient:${state.mm.c1}:${state.mm.c2}>${state.mm.bold ? "<bold>" : ""}${state.mm.text}${state.mm.bold ? "</bold>" : ""}</gradient>`;
        insertTextAtCursor(`Component msg = MiniMessage.miniMessage().deserialize("${cur}");`);
      });
    }
  }

  // -------------------- RENDER TABS, EDITOR & DOCK --------------------
  function renderTabs() {
    tabsBar.innerHTML = state.openTabs
      .map((id) => {
        const f = state.files[id];
        if (!f) return "";
        return `<div class="tab-item ${id === state.activeTab && !state.activeWikiArticle ? "active" : ""}" data-tab="${escapeHtml(id)}"><span class="tree-icon ${f.iconClass}">${f.icon}</span><span>${escapeHtml(f.name)}</span>${f.dirty ? `<span class="tab-dirty"></span>` : ""}<button class="tab-close" data-close="${escapeHtml(id)}">×</button></div>`;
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
      { label: "Ренеймер плагинов и Java-классов", tag: "Ренеймер", run: () => switchSidebar("rename") },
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

  // GUI Designer Events
  document.getElementById("closeGuiDesignerBtn").addEventListener("click", () => toggleModal("guiDesignerModal", false));
  document.getElementById("guiSizeSelect").addEventListener("change", (e) => {
    state.guiDesigner.size = Number(e.target.value) || 27;
    renderGuiGrid();
  });
  document.getElementById("guiClearAllBtn").addEventListener("click", () => {
    state.guiDesigner.slots = {};
    renderGuiGrid();
  });
  document.getElementById("guiGenerateCodeBtn").addEventListener("click", generateGuiJavaCode);

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".project-dropdown-wrap")) projectMenu.classList.add("hidden");

    const mcSlot = e.target.closest("[data-mc-slot]");
    if (mcSlot) {
      const idx = Number(mcSlot.dataset.mcSlot);
      const mat = document.getElementById("guiMatSelect").value;
      if (mat === "CLEAR") delete state.guiDesigner.slots[idx];
      else state.guiDesigner.slots[idx] = { mat, name: document.getElementById("guiItemNameInput").value.trim() || mat };
      renderGuiGrid();
      return;
    }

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

    const waveEl = e.target.closest("[data-wave-idx]");
    if (waveEl && Wave) {
      Wave.playIndex(Number(waveEl.dataset.waveIdx));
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

    const bSlide = e.target.closest("[data-banner-slide]");
    if (bSlide) {
      applyBannerSlide(Number(bSlide.dataset.bannerSlide));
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
  document.getElementById("statusGhBtn").addEventListener("click", () => switchSidebar("github"));
  document.getElementById("settingsCheckUpdBtn").addEventListener("click", () => { toggleModal("settingsModal", false); checkForUpdates(true); });
  document.getElementById("updLaterBtn").addEventListener("click", () => { sessionStorage.setItem("aether_upd_later", "1"); toggleModal("updateModal", false); });
  document.getElementById("updNowBtn").addEventListener("click", () => {
    if (state.updateInfo && state.updateInfo.downloadUrl && api) api.openExternal(state.updateInfo.downloadUrl);
    toggleModal("updateModal", false);
  });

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

  // v1.3.0 Studio Rotating Banner, Code Snapshot, Bookmarks, Pomodoro, Key Sounds & Music
  const bannerCopy = document.getElementById("studioBannerCopy");
  const bannerBadge = document.getElementById("bannerBadge");
  const bannerText = document.getElementById("bannerText");
  const bannerCtaText = document.getElementById("bannerCtaText");

  function applyBannerSlide(idx) {
    if (!Extras || !Extras.STUDIO_SLIDES.length) return;
    state.bannerSlide = ((idx % Extras.STUDIO_SLIDES.length) + Extras.STUDIO_SLIDES.length) % Extras.STUDIO_SLIDES.length;
    const slide = Extras.STUDIO_SLIDES[state.bannerSlide];
    if (bannerCopy) bannerCopy.classList.add("swapping");
    setTimeout(() => {
      if (bannerBadge) bannerBadge.textContent = slide.badge;
      if (bannerText) bannerText.textContent = slide.text;
      if (bannerCtaText) bannerCtaText.textContent = slide.cta;
      document.querySelectorAll("[data-banner-slide]").forEach((d) =>
        d.classList.toggle("active", Number(d.dataset.bannerSlide) === state.bannerSlide)
      );
      if (bannerCopy) bannerCopy.classList.remove("swapping");
    }, 160);
  }
  setInterval(() => {
    const sb = document.getElementById("studioBanner");
    if (sb && !sb.classList.contains("hidden") && state.workMode === "lite") {
      applyBannerSlide(state.bannerSlide + 1);
    }
  }, 6500);

  const codeSnapBtn = document.getElementById("codeSnapBtn");
  if (codeSnapBtn) codeSnapBtn.addEventListener("click", exportActiveCodeSnapshot);
  const nextBookmarkBtn = document.getElementById("nextBookmarkBtn");
  if (nextBookmarkBtn) nextBookmarkBtn.addEventListener("click", jumpNextBookmark);
  const pomodoroBtn = document.getElementById("pomodoroBtn");
  if (pomodoroBtn) pomodoroBtn.addEventListener("click", togglePomodoro);

  // Sync saved key-sound button state
  document.querySelectorAll("[data-keysound]").forEach((b) =>
    b.classList.toggle("active", b.dataset.keysound === state.keySound)
  );

  // Live 1s Session Timer & Pomodoro Tick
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
        notify("🎉 25 минут фокуса завершены! Сделайте перерыв 5 минут.");
      }
      const m = String(Math.floor(state.pomodoro.leftSec / 60)).padStart(2, "0");
      const s = String(state.pomodoro.leftSec % 60).padStart(2, "0");
      if (el) el.textContent = `🍅 ${m}:${s}`;
    } else {
      const m = String(Math.floor(state.sessionSec / 60)).padStart(2, "0");
      const s = String(state.sessionSec % 60).padStart(2, "0");
      if (el) el.textContent = `⏱ ${m}:${s}`;
    }
  }, 1000);

  const openSiteBtn = document.getElementById("openAetherdevSiteBtn");
  if (openSiteBtn) openSiteBtn.addEventListener("click", () => api && api.openExternal("https://aetherdev.pro"));
  const hideBannerBtn = document.getElementById("hideBannerBtn");
  const studioBanner = document.getElementById("studioBanner");
  if (hideBannerBtn && studioBanner) {
    hideBannerBtn.addEventListener("click", () => {
      studioBanner.classList.add("hidden");
      try { sessionStorage.setItem("aether_banner_hidden", "1"); } catch {}
    });
    try {
      if (sessionStorage.getItem("aether_banner_hidden") === "1") studioBanner.classList.add("hidden");
    } catch {}
  }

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

  // AetherWave Built-in Music Player Integration (Zero Registration)
  const miniPlayBtn = document.getElementById("miniPlayBtn");
  const miniNextBtn = document.getElementById("miniNextBtn");
  const miniMusicOpenBtn = document.getElementById("miniMusicOpenBtn");
  const musicLiveDot = document.getElementById("musicLiveDot");
  const webAudioFileInput = document.getElementById("webAudioFileInput");
  let lastTrackCount = Wave ? Wave.tracks.length : 0;

  if (Wave) {
    const syncMusicUI = (ms) => {
      if (miniPlayBtn) miniPlayBtn.textContent = ms.isPlaying ? "⏸" : "▶";
      if (miniMusicOpenBtn) miniMusicOpenBtn.textContent = `${ms.isPlaying ? "♫" : "♪"} ${ms.current.title}`;
      if (musicLiveDot) musicLiveDot.classList.toggle("hidden", !ms.isPlaying);
      if (state.view === "music") {
        if (ms.tracks.length !== lastTrackCount) {
          lastTrackCount = ms.tracks.length;
          renderSidebar();
        } else {
          const wt = document.getElementById("waveTitle");
          const ws = document.getElementById("waveSub");
          const wst = document.getElementById("waveStatus");
          const wpb = document.getElementById("wavePlayBtn");
          if (wt) wt.textContent = ms.current.title;
          if (ws) ws.textContent = ms.current.artist;
          if (wst) wst.textContent = ms.statusMsg;
          if (wpb) wpb.textContent = ms.isPlaying ? "⏸" : "▶";
          document.querySelectorAll("[data-wave-idx]").forEach((row) => {
            const idx = Number(row.dataset.waveIdx);
            row.classList.toggle("active", idx === ms.currentIndex);
            const tag = row.querySelector(".muted-tag");
            if (tag) tag.textContent = idx === ms.currentIndex && ms.isPlaying ? "♫" : "▶";
          });
          const volVal = document.querySelector(".wave-vol-row span:last-child");
          if (volVal) volVal.textContent = `${Math.round(ms.volume * 100)}%`;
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
          artist: "Мой трек (Устройство)",
          url: URL.createObjectURL(f)
        }));
        if (list.length) {
          Wave.addLocalTracks(list);
          notify(`Добавлено треков: ${list.length}`);
        }
        e.target.value = "";
      });
    }

    const waveAnimLoop = () => {
      const cvs = document.getElementById("waveCanvas");
      if (cvs) Wave.drawWaveCanvas(cvs);
      requestAnimationFrame(waveAnimLoop);
    };
    requestAnimationFrame(waveAnimLoop);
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
  loadSystemJdks();
  refreshGitHubStatus();
  updateLineMentor();

  // Show first-launch mini onboarding quiz if not completed yet
  if (!localStorage.getItem("aether_onboarded")) {
    setTimeout(() => toggleModal("onboardingModal", true), 380);
  }
  setTimeout(() => checkForUpdates(false), 2400);
})();
