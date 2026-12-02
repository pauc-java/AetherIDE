/**
 * AetherIDE Main Process — Native Console-Free Cross-Platform Desktop Window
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
  if (process.platform === "win32") {
    return "C:\\Program Files\\AetherIDE\\Projects";
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Applications", "AetherIDE", "Projects");
  }
  return path.join(os.homedir(), "AetherIDE", "Projects");
}

function getFallbackProjectsDir() {
  return path.join(os.homedir(), "AetherIDE", "Projects");
}

function createWindow() {
  const isMac = process.platform === "darwin";
  const iconFile = process.platform === "win32" ? "icon.ico" : "icon.png";
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 870,
    minWidth: 960,
    minHeight: 620,
    frame: isMac,
    ...(isMac ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 14, y: 15 } } : {}),
    show: false,
    backgroundColor: "#060910",
    icon: path.join(ROOT_DIR, "assets", iconFile),
    title: "AetherIDE v1.1.0 — Winter Edition | Aetherdev.pro",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(ROOT_DIR, "src", "renderer", "index.html"));

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.on("closed", () => {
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
ipcMain.handle("system:jdks", () => {
  return {
    platform: process.platform,
    arch: process.arch,
    defaultProjectsDir: getDefaultProjectsDir(),
    fallbackProjectsDir: getFallbackProjectsDir(),
    jdks: detectInstalledJdks()
  };
});

// -------------------- FILESYSTEM & PLUGIN CREATOR --------------------
ipcMain.handle("fs:pickFolder", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите папку проекта",
    properties: ["openDirectory", "createDirectory"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

ipcMain.handle("fs:openFolder", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Открыть папку проекта в AetherIDE",
    properties: ["openDirectory"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  return scanProjectTree(res.filePaths[0]);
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
    // Probe write permission cleanly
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

// -------------------- BUILD & JAVAC --------------------
ipcMain.handle("build:run", async (_, { files, javaMajor, projectDir }) => {
  return runBuildCheck(files, javaMajor, projectDir);
});

// -------------------- JAR INSPECTOR --------------------
ipcMain.handle("jar:pickAndInspect", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите .jar файл плагина для разбора",
    filters: [{ name: "Java Plugin Archive (*.jar)", extensions: ["jar"] }],
    properties: ["openFile"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  return inspectJarFile(res.filePaths[0]);
});

// -------------------- GITHUB INTEGRATION --------------------
ipcMain.handle("github:status", async () => {
  return getGitHubStatus(app.getPath("userData"));
});

ipcMain.handle("github:connectToken", async (_, token) => {
  return connectWithToken(app.getPath("userData"), token);
});

ipcMain.handle("github:disconnect", async () => {
  return disconnectGitHub(app.getPath("userData"));
});

ipcMain.handle("github:publish", async (_, options) => {
  return publishPluginRepo(app.getPath("userData"), options);
});

ipcMain.handle("github:push", async (_, payload) => {
  return commitAndPush(app.getPath("userData"), payload);
});

// -------------------- AUTO-UPDATER & SHELL --------------------
ipcMain.handle("update:check", async () => {
  return checkUpdates(ROOT_DIR);
});

ipcMain.handle("shell:openExternal", async (_, url) => {
  if (url && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
  }
});
