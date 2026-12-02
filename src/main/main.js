/**
 * AetherIDE Main Process — Native Electron Desktop Window (Frameless Rounded Winter UI)
 */
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const os = require("os");

const { detectInstalledJdks } = require("../core/jdkDetector");
const { scanProjectTree, writeFileOnDisk, createPluginProject } = require("../core/projectFs");
const { runBuildCheck } = require("../core/buildRunner");
const { inspectJarFile } = require("../core/jarInspector");
const { checkUpdates } = require("../core/updater");

const ROOT_DIR = path.resolve(__dirname, "..", "..");
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 620,
    frame: false,
    backgroundColor: "#060910",
    icon: path.join(ROOT_DIR, "assets", "aetherdev-logo.jpg"),
    title: "AetherIDE — Winter Edition | Aetherdev.pro",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(ROOT_DIR, "src", "renderer", "index.html"));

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
    defaultProjectsDir: path.join(os.homedir(), "AetherIDE-Projects"),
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
  return createPluginProject(options);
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

// -------------------- AUTO-UPDATER --------------------
ipcMain.handle("update:check", async () => {
  return checkUpdates(ROOT_DIR);
});

ipcMain.handle("shell:openExternal", async (_, url) => {
  if (url && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
  }
});
