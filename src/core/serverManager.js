/**
 * AetherIDE v2.0.0 Core — Minecraft Server Folder Manager & Live Server Runner
 * - Inspects server folder (core JAR, /plugins list, server.properties, eula.txt, latest.log crash check)
 * - Toggle plugins (.jar <-> .jar.disabled) in 1 click
 * - Edit server.properties & accept EULA
 * - Deploy plugin JAR straight to /plugins
 * - Start / Stop live local test server with real console streaming & command input
 */
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { detectInstalledJdks } = require("./jdkDetector");

let serverProc = null;

function parseProperties(raw) {
  const obj = {};
  for (const line of String(raw || "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    obj[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return obj;
}

function inspectServerFolder(serverDir) {
  if (!serverDir || !fs.existsSync(serverDir)) throw new Error("Папка сервера не найдена");

  const entries = fs.readdirSync(serverDir, { withFileTypes: true });
  const coreJar =
    entries
      .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".jar"))
      .map((e) => e.name)
      .sort((a, b) => {
        const prio = (n) => (/paper|purpur|spigot|velocity|leaf|folia|server/i.test(n) ? 0 : 1);
        return prio(a) - prio(b);
      })[0] || null;

  const pluginsDir = path.join(serverDir, "plugins");
  let plugins = [];
  if (fs.existsSync(pluginsDir)) {
    plugins = fs
      .readdirSync(pluginsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && (/\.jar(\.disabled)?$/i.test(e.name)))
      .map((e) => {
        const full = path.join(pluginsDir, e.name);
        const stat = fs.statSync(full);
        const enabled = e.name.toLowerCase().endsWith(".jar");
        return {
          name: e.name,
          displayName: e.name.replace(/\.disabled$/i, ""),
          enabled,
          sizeKB: Math.round(stat.size / 1024),
          fullPath: full
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  const propsPath = path.join(serverDir, "server.properties");
  const props = fs.existsSync(propsPath) ? parseProperties(fs.readFileSync(propsPath, "utf8")) : {};

  const eulaPath = path.join(serverDir, "eula.txt");
  const eulaAccepted = fs.existsSync(eulaPath) && /eula\s*=\s*true/i.test(fs.readFileSync(eulaPath, "utf8"));

  // Check latest.log for plugin errors/crashes
  const latestLogPath = path.join(serverDir, "logs", "latest.log");
  let recentErrors = [];
  if (fs.existsSync(latestLogPath)) {
    try {
      const logText = fs.readFileSync(latestLogPath, "utf8");
      recentErrors = logText
        .split(/\r?\n/)
        .filter((l) => /ERROR|Exception|Caused by:|Could not load 'plugins/i.test(l))
        .slice(-15);
    } catch {}
  }

  return {
    serverDir,
    serverName: path.basename(serverDir),
    coreJar,
    pluginsCount: plugins.length,
    plugins,
    eulaAccepted,
    running: Boolean(serverProc && !serverProc.killed),
    properties: {
      port: props["server-port"] || "25565",
      maxPlayers: props["max-players"] || "20",
      onlineMode: props["online-mode"] || "true",
      gamemode: props["gamemode"] || "survival",
      motd: props["motd"] || "Aetherdev.pro Test Server",
      viewDistance: props["view-distance"] || "10"
    },
    recentErrors
  };
}

function togglePluginFile(serverDir, fileName) {
  const pluginsDir = path.join(serverDir, "plugins");
  const src = path.join(pluginsDir, fileName);
  if (!fs.existsSync(src)) throw new Error("Файл плагина не найден");
  const nextName = fileName.endsWith(".disabled") ? fileName.replace(/\.disabled$/i, "") : `${fileName}.disabled`;
  fs.renameSync(src, path.join(pluginsDir, nextName));
  return inspectServerFolder(serverDir);
}

function saveServerSettings(serverDir, { eulaAccepted, properties }) {
  if (typeof eulaAccepted === "boolean") {
    fs.writeFileSync(
      path.join(serverDir, "eula.txt"),
      `# Managed by AetherIDE (Aetherdev.pro)\neula=${eulaAccepted ? "true" : "false"}\n`,
      "utf8"
    );
  }
  if (properties) {
    const propsPath = path.join(serverDir, "server.properties");
    let lines = fs.existsSync(propsPath) ? fs.readFileSync(propsPath, "utf8").split(/\r?\n/) : ["# Minecraft server properties"];
    const updates = {
      "server-port": properties.port,
      "max-players": properties.maxPlayers,
      "online-mode": properties.onlineMode,
      gamemode: properties.gamemode,
      motd: properties.motd,
      "view-distance": properties.viewDistance
    };
    for (const [k, v] of Object.entries(updates)) {
      if (v === undefined) continue;
      const idx = lines.findIndex((l) => l.trim().startsWith(`${k}=`));
      if (idx !== -1) lines[idx] = `${k}=${v}`;
      else lines.push(`${k}=${v}`);
    }
    fs.writeFileSync(propsPath, lines.join("\n"), "utf8");
  }
  return inspectServerFolder(serverDir);
}

function generateAikarStartScript(serverDir, coreJar, ramGB = 4) {
  const file = path.join(serverDir, process.platform === "win32" ? "start-aether-server.bat" : "start-aether-server.sh");
  const flags = `-Xms${ramGB}G -Xmx${ramGB}G -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20`;
  const body =
    process.platform === "win32"
      ? `@echo off\r\ntitle Aetherdev Server (${coreJar})\r\njava ${flags} -jar "${coreJar}" nogui\r\npause\r\n`
      : `#!/usr/bin/env bash\njava ${flags} -jar "${coreJar}" nogui\n`;
  fs.writeFileSync(file, body, "utf8");
  return file;
}

function deployJarToServer(jarFilePath, serverDir) {
  if (!jarFilePath || !fs.existsSync(jarFilePath)) throw new Error("Укажите .jar файл плагина");
  const pluginsDir = path.join(serverDir, "plugins");
  fs.mkdirSync(pluginsDir, { recursive: true });
  const dest = path.join(pluginsDir, path.basename(jarFilePath));
  fs.copyFileSync(jarFilePath, dest);
  return { dest, server: inspectServerFolder(serverDir) };
}

function startLocalServer(serverDir, coreJar, ramGB, javaMajor, onLog, onExit) {
  if (serverProc && !serverProc.killed) throw new Error("Сервер уже запущен!");
  if (!coreJar) throw new Error("В папке сервера не найден .jar файл ядра (Paper / Spigot / Velocity)");

  const jdks = detectInstalledJdks();
  const jdk = jdks.find((j) => j.major === Number(javaMajor)) || jdks.find((j) => j.isDefault) || jdks[0];
  if (!jdk) throw new Error("На ПК не найдена установленная Java");

  const mem = Math.max(1, Math.min(16, Number(ramGB) || 2));
  onLog(`[AetherServer] Запуск ${coreJar} на ${jdk.label} (-Xmx${mem}G)...`);

  serverProc = spawn(jdk.javaPath, [`-Xms1G`, `-Xmx${mem}G`, "-jar", coreJar, "nogui"], {
    cwd: serverDir,
    windowsHide: true
  });

  serverProc.stdout.on("data", (d) => {
    for (const line of d.toString("utf8").split(/\r?\n/)) {
      if (line.trim()) onLog(line);
    }
  });
  serverProc.stderr.on("data", (d) => {
    for (const line of d.toString("utf8").split(/\r?\n/)) {
      if (line.trim()) onLog(`[STDERR] ${line}`);
    }
  });
  serverProc.on("close", (code) => {
    onLog(`[AetherServer] Сервер остановлен (код ${code}).`);
    serverProc = null;
    onExit(code);
  });

  return { started: true };
}

function sendServerCommand(cmd) {
  if (!serverProc || serverProc.killed) throw new Error("Сервер не запущен");
  serverProc.stdin.write(`${String(cmd || "").trim()}\n`);
  return { sent: true };
}

function stopLocalServer() {
  if (!serverProc || serverProc.killed) return { stopped: true };
  try {
    serverProc.stdin.write("stop\n");
  } catch {
    serverProc.kill();
  }
  setTimeout(() => {
    if (serverProc && !serverProc.killed) {
      try { serverProc.kill("SIGKILL"); } catch {}
    }
  }, 5000);
  return { stopping: true };
}

module.exports = {
  inspectServerFolder,
  togglePluginFile,
  saveServerSettings,
  generateAikarStartScript,
  deployJarToServer,
  startLocalServer,
  sendServerCommand,
  stopLocalServer
};
