/**
 * AetherIDE v1.3.0 Main Process — Native Console-Free Cross-Platform Desktop Window
 * Windows / Linux / macOS • Studio: Aetherdev.pro
 */
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const os = require("os");
const fs = require("fs");

const { detectInstalledJdks } = require("../core/jdkDetector");
const { scanProjectTree, writeFileOnDisk, createPluginProject } = require("../core/projectFs");
const { runBuildCheck } = require("../core/buildRunner");
const { inspectJarFile } = require("../core/jarInspector");
const { checkUpdates } = require("../core/updater");
const { previewRenameInMemory, applyRenameOnDisk } = require("../core/renamer");
const {
  scanJarForViruses,
  scanSourceProject,
  decompileClassFromJar,
  downloadCfrDecompiler,
  hasCfrDecompiler
} = require("../core/jarScanner");
const {
  inspectServerFolder,
  togglePluginFile,
  saveServerSettings,
  generateAikarStartScript,
  deployJarToServer,
  startLocalServer,
  sendServerCommand,
  stopLocalServer
} = require("../core/serverManager");
const {
  getGitHubStatus,
  connectWithToken,
  disconnectGitHub,
  publishPluginRepo,
  commitAndPush
} = require("../core/githubService");

const ROOT_DIR = path.resolve(__dirname, "..", "..");
let mainWindow = null;

if (process.platform === "win32") {
  app.setAppUserModelId("pro.aetherdev.aetheride");
}

function getDefaultProjectsDir() {
  if (process.platform === "win32") return "C:\\Program Files\\AetherIDE\\Projects";
  if (process.platform === "darwin") return path.join(os.homedir(), "Applications", "AetherIDE", "Projects");
  return path.join(os.homedir(), "AetherIDE", "Projects");
}

function getFallbackProjectsDir() {
  return path.join(os.homedir(), "AetherIDE", "Projects");
}

function createWindow() {
  const isMac = process.platform === "darwin";
  const iconFile = process.platform === "win32" ? "icon.ico" : "icon.png";
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 960,
    minHeight: 620,
    frame: isMac,
    ...(isMac ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 14, y: 15 } } : {}),
    show: false,
    backgroundColor: "#060910",
    icon: path.join(ROOT_DIR, "assets", iconFile),
    title: "AetherIDE v1.3.0 — Studio Edition | Aetherdev.pro",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(ROOT_DIR, "src", "renderer", "index.html"));
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => {
    stopLocalServer();
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  stopLocalServer();
  if (process.platform !== "darwin") app.quit();
});

// -------------------- WINDOW CONTROLS --------------------
ipcMain.on("win:minimize", () => mainWindow && mainWindow.minimize());
ipcMain.on("win:maximize", () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on("win:close", () => mainWindow && mainWindow.close());

// -------------------- SYSTEM & JDKs --------------------
ipcMain.handle("system:jdks", () => ({
  platform: process.platform,
  arch: process.arch,
  defaultProjectsDir: getDefaultProjectsDir(),
  fallbackProjectsDir: getFallbackProjectsDir(),
  hasCfr: hasCfrDecompiler(app.getPath("userData")),
  jdks: detectInstalledJdks()
}));

// -------------------- FILESYSTEM & PLUGIN CREATOR --------------------
ipcMain.handle("fs:pickFolder", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите папку",
    properties: ["openDirectory", "createDirectory"]
  });
  return res.canceled || !res.filePaths.length ? null : res.filePaths[0];
});

ipcMain.handle("fs:openFolder", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Открыть папку проекта в AetherIDE",
    properties: ["openDirectory"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  return scanProjectTree(res.filePaths[0]);
});

ipcMain.handle("fs:rescanFolder", async (_, rootDir) => {
  if (!rootDir || !fs.existsSync(rootDir)) return null;
  return scanProjectTree(rootDir);
});

ipcMain.handle("fs:saveFile", async (_, { rootDir, relPath, content }) => {
  if (!rootDir) return { saved: false, reason: "virtual" };
  const fullPath = writeFileOnDisk(rootDir, relPath, content);
  return { saved: true, fullPath };
});

ipcMain.handle("fs:createPlugin", async (_, options) => {
  const requestedParent = options.parentDir || getDefaultProjectsDir();
  try {
    fs.mkdirSync(requestedParent, { recursive: true });
    const probe = path.join(requestedParent, `.aether-probe-${Date.now()}`);
    fs.writeFileSync(probe, "ok");
    fs.unlinkSync(probe);
    const project = createPluginProject({ ...options, parentDir: requestedParent });
    return { ...project, usedFallback: false };
  } catch (err) {
    if (err && (err.code === "EACCES" || err.code === "EPERM")) {
      const fb = getFallbackProjectsDir();
      fs.mkdirSync(fb, { recursive: true });
      const project = createPluginProject({ ...options, parentDir: fb });
      return {
        ...project,
        usedFallback: true,
        fallbackNotice: `Windows ограничил запись в "${requestedParent}" без прав администратора — проект создан в "${fb}".`
      };
    }
    throw err;
  }
});

// -------------------- RENAMER (PLUGINS & CLASSES) --------------------
ipcMain.handle("rename:preview", (_, payload) => previewRenameInMemory(payload.files, payload));
ipcMain.handle("rename:applyDisk", (_, payload) => {
  const result = applyRenameOnDisk(payload.rootDir, payload);
  const project = scanProjectTree(payload.rootDir);
  return { ...result, project };
});

// -------------------- BUILD & JAVAC --------------------
ipcMain.handle("build:run", async (_, { files, javaMajor, projectDir }) => runBuildCheck(files, javaMajor, projectDir));

// -------------------- JAR INSPECTOR, DECOMPILER & ANTIVIRUS --------------------
ipcMain.handle("jar:pickAndInspect", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите .jar файл плагина",
    filters: [{ name: "Java Plugin Archive (*.jar)", extensions: ["jar"] }],
    properties: ["openFile"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  const jarPath = res.filePaths[0];
  const info = inspectJarFile(jarPath);
  const scan = scanJarForViruses(jarPath);
  return { ...info, jarPath, scan, hasCfr: hasCfrDecompiler(app.getPath("userData")) };
});

ipcMain.handle("jar:scanFile", async (_, jarPath) => {
  let target = jarPath;
  if (!target) {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: "Выберите .jar файл для проверки на вирусы",
      filters: [{ name: "Java Plugin Archive (*.jar)", extensions: ["jar"] }],
      properties: ["openFile"]
    });
    if (res.canceled || !res.filePaths.length) return null;
    target = res.filePaths[0];
  }
  return { jarPath: target, report: scanJarForViruses(target) };
});

ipcMain.handle("jar:scanProject", async (_, filesMap) => scanSourceProject(filesMap));

ipcMain.handle("jar:decompileClass", async (_, { jarPath, className }) => {
  return decompileClassFromJar(jarPath, className, app.getPath("userData"));
});

ipcMain.handle("jar:downloadCfr", async () => {
  return downloadCfrDecompiler(app.getPath("userData"));
});

// -------------------- SERVER MANAGER --------------------
ipcMain.handle("server:pickAndInspect", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите папку Minecraft сервера (с plugins/ и ядром .jar)",
    properties: ["openDirectory"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  return inspectServerFolder(res.filePaths[0]);
});

ipcMain.handle("server:inspect", (_, serverDir) => inspectServerFolder(serverDir));
ipcMain.handle("server:togglePlugin", (_, { serverDir, fileName }) => togglePluginFile(serverDir, fileName));
ipcMain.handle("server:saveSettings", (_, { serverDir, eulaAccepted, properties }) =>
  saveServerSettings(serverDir, { eulaAccepted, properties })
);
ipcMain.handle("server:genStartScript", (_, { serverDir, coreJar, ramGB }) => {
  const scriptPath = generateAikarStartScript(serverDir, coreJar, ramGB);
  return { scriptPath };
});
ipcMain.handle("server:deployJar", async (_, { serverDir }) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите собранный .jar плагин для установки в /plugins",
    filters: [{ name: "Plugin JAR (*.jar)", extensions: ["jar"] }],
    properties: ["openFile"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  return deployJarToServer(res.filePaths[0], serverDir);
});
ipcMain.handle("server:start", (_, { serverDir, coreJar, ramGB, javaMajor }) => {
  return startLocalServer(
    serverDir,
    coreJar,
    ramGB,
    javaMajor,
    (line) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("server:log", line);
      }
    },
    (code) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("server:exit", code);
      }
    }
  );
});
ipcMain.handle("server:cmd", (_, cmd) => sendServerCommand(cmd));
ipcMain.handle("server:stop", () => stopLocalServer());

// -------------------- LOCAL MUSIC TRACK PICKER --------------------
ipcMain.handle("music:pickTracks", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите аудиофайлы (.mp3, .wav, .ogg, .flac) для AetherWave",
    filters: [{ name: "Аудиофайлы", extensions: ["mp3", "wav", "ogg", "flac", "m4a"] }],
    properties: ["openFile", "multiSelections"]
  });
  if (res.canceled || !res.filePaths.length) return [];
  return res.filePaths.map((p) => ({
    title: path.basename(p, path.extname(p)),
    artist: "Локальный трек",
    url: `file:///${p.replace(/\\/g, "/")}`,
    isLocal: true
  }));
});

// -------------------- GITHUB INTEGRATION --------------------
ipcMain.handle("github:status", async () => getGitHubStatus(app.getPath("userData")));
ipcMain.handle("github:connectToken", async (_, token) => connectWithToken(app.getPath("userData"), token));
ipcMain.handle("github:disconnect", async () => disconnectGitHub(app.getPath("userData")));
ipcMain.handle("github:publish", async (_, options) => publishPluginRepo(app.getPath("userData"), options));
ipcMain.handle("github:push", async (_, payload) => commitAndPush(app.getPath("userData"), payload));

// -------------------- AUTO-UPDATER & SHELL --------------------
ipcMain.handle("update:check", async () => checkUpdates(ROOT_DIR));
ipcMain.handle("shell:openExternal", async (_, url) => {
  if (url && /^https?:\/\//i.test(url)) await shell.openExternal(url);
});
