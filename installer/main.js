/**
 * AetherIDE Custom Winter Installer — Main Process (Zero Console, No Ugly NSIS)
 */
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const https = require("https");
const http = require("http");
const { spawn, spawnSync } = require("child_process");

const VERSION = "1.5.0";
const REPO = "pauc-java/AetherIDE";
const DOWNLOAD_URL = `https://github.com/${REPO}/releases/download/v${VERSION}/AetherIDE-${VERSION}-Portable.exe`;

let win = null;
let installedExePath = null;

if (process.platform === "win32") {
  app.setAppUserModelId("pro.aetherdev.aetheride.installer");
}

function getFreeDiskGB(targetPath) {
  try {
    const drive = (targetPath || "C:").slice(0, 2);
    const ps = `(Get-PSDrive -Name '${drive[0]}').Free`;
    const res = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", timeout: 4000 });
    const bytes = Number((res.stdout || "").trim());
    if (bytes > 0) return (bytes / (1024 ** 3)).toFixed(1);
  } catch {
    // ignore
  }
  return "—";
}

function createWindow() {
  win = new BrowserWindow({
    width: 840,
    height: 550,
    resizable: false,
    maximizable: false,
    frame: false,
    show: false,
    backgroundColor: "#060910",
    icon: path.join(__dirname, "icon.ico"),
    title: `Установка AetherIDE v${VERSION}`,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, "index.html"));
  win.once("ready-to-show", () => win.show());
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());

ipcMain.on("inst:minimize", () => win && win.minimize());
ipcMain.on("inst:close", () => win && win.close());
ipcMain.handle("inst:openSite", () => shell.openExternal("https://aetherdev.pro"));

ipcMain.handle("inst:defaults", () => {
  const localDefault = path.join(process.env.LOCALAPPDATA || os.homedir(), "Programs", "AetherIDE");
  return {
    version: VERSION,
    programFilesDir: "C:\\Program Files\\AetherIDE",
    userDir: localDefault,
    freeGB: getFreeDiskGB("C:")
  };
});

ipcMain.handle("inst:pickDir", async () => {
  const res = await dialog.showOpenDialog(win, {
    title: "Выберите папку установки AetherIDE",
    properties: ["openDirectory", "createDirectory"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  const picked = res.filePaths[0];
  return { path: picked, freeGB: getFreeDiskGB(picked) };
});

function sendProgress(stage, percent, detail) {
  if (win && !win.isDestroyed()) {
    win.webContents.send("inst:progress", { stage, percent, detail });
  }
}

function downloadWithRedirects(url, destPath, onChunk, maxRedirects = 6) {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) return reject(new Error("Слишком много перенаправлений"));
    const mod = url.startsWith("https") ? https : http;
    const req = mod.get(
      url,
      { headers: { "User-Agent": `AetherIDE-Installer/${VERSION}` }, timeout: 25000 },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          return resolve(downloadWithRedirects(res.headers.location, destPath, onChunk, maxRedirects - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Сервер вернул код ${res.statusCode}`));
        }
        const total = Number(res.headers["content-length"]) || 0;
        let received = 0;
        const started = Date.now();
        const file = fs.createWriteStream(destPath);

        res.on("data", (chunk) => {
          received += chunk.length;
          const elapsed = Math.max(0.1, (Date.now() - started) / 1000);
          const speedMBs = (received / (1024 * 1024) / elapsed).toFixed(1);
          onChunk(received, total, speedMBs);
        });

        res.pipe(file);
        file.on("finish", () => {
          file.close(() => resolve());
        });
        file.on("error", (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Таймаут загрузки файла"));
    });
    req.on("error", reject);
  });
}

function createShortcut(lnkPath, targetExe, iconPath, desc) {
  const esc = (s) => s.replace(/'/g, "''");
  const ps = `
$ws = New-Object -ComObject WScript.Shell
$s = $ws.CreateShortcut('${esc(lnkPath)}')
$s.TargetPath = '${esc(targetExe)}'
$s.WorkingDirectory = '${esc(path.dirname(targetExe))}'
$s.IconLocation = '${esc(iconPath)}'
$s.Description = '${esc(desc)}'
$s.Save()
`;
  spawnSync("powershell", ["-NoProfile", "-Command", ps], { windowsHide: true, timeout: 6000 });
}

function registerUninstaller(installDir, exePath, iconPath) {
  const uninstBat = path.join(installDir, "uninstall.cmd");
  fs.writeFileSync(
    uninstBat,
    `@echo off\r\ntaskkill /F /IM AetherIDE.exe >nul 2>&1\r\ndel /Q "%USERPROFILE%\\Desktop\\AetherIDE.lnk" >nul 2>&1\r\ndel /Q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\AetherIDE.lnk" >nul 2>&1\r\nreg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AetherIDE" /f >nul 2>&1\r\nstart "" /b cmd /c "timeout /t 2 >nul & rmdir /S /Q ""${installDir}"""\r\n`,
    "utf8"
  );
  const esc = (s) => s.replace(/'/g, "''");
  const ps = `
$key = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AetherIDE'
New-Item -Path $key -Force | Out-Null
Set-ItemProperty -Path $key -Name 'DisplayName' -Value 'AetherIDE'
Set-ItemProperty -Path $key -Name 'DisplayVersion' -Value '${VERSION}'
Set-ItemProperty -Path $key -Name 'Publisher' -Value 'Aetherdev.pro'
Set-ItemProperty -Path $key -Name 'InstallLocation' -Value '${esc(installDir)}'
Set-ItemProperty -Path $key -Name 'DisplayIcon' -Value '${esc(iconPath)}'
Set-ItemProperty -Path $key -Name 'UninstallString' -Value '"${esc(uninstBat)}"'
`;
  spawnSync("powershell", ["-NoProfile", "-Command", ps], { windowsHide: true, timeout: 6000 });
}

ipcMain.handle("inst:run", async (_, opts) => {
  let targetDir = opts.installDir || "C:\\Program Files\\AetherIDE";
  let usedFallback = false;

  sendProgress("Подготовка папки установки...", 8, targetDir);

  // Check write permission
  try {
    fs.mkdirSync(targetDir, { recursive: true });
    const probe = path.join(targetDir, `.probe-${Date.now()}`);
    fs.writeFileSync(probe, "ok");
    fs.unlinkSync(probe);
  } catch (err) {
    if (err && (err.code === "EACCES" || err.code === "EPERM")) {
      targetDir = path.join(process.env.LOCALAPPDATA || os.homedir(), "Programs", "AetherIDE");
      fs.mkdirSync(targetDir, { recursive: true });
      usedFallback = true;
    } else {
      throw err;
    }
  }

  if (opts.createProjectsDir) {
    fs.mkdirSync(path.join(targetDir, "Projects"), { recursive: true });
  }

  const destIcon = path.join(targetDir, "icon.ico");
  fs.copyFileSync(path.join(__dirname, "icon.ico"), destIcon);

  const destExe = path.join(targetDir, "AetherIDE.exe");

  // Check if portable exe sits right beside the installer for instant offline install
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
  const localPortable = path.join(portableDir, `AetherIDE-${VERSION}-Portable.exe`);

  if (fs.existsSync(localPortable)) {
    sendProgress("Копирование локального пакета AetherIDE...", 50, localPortable);
    fs.copyFileSync(localPortable, destExe);
    sendProgress("Файлы AetherIDE скопированы", 82, destExe);
  } else {
    sendProgress("Загрузка AetherIDE с GitHub Releases...", 15, `v${VERSION} Winter Edition`);
    await downloadWithRedirects(DOWNLOAD_URL, destExe, (received, total, speed) => {
      const pct = total ? Math.min(82, 15 + Math.round((received / total) * 67)) : 45;
      const rMB = (received / (1024 * 1024)).toFixed(1);
      const tMB = total ? (total / (1024 * 1024)).toFixed(1) : "?";
      sendProgress("Загрузка AetherIDE v" + VERSION + "...", pct, `${rMB} / ${tMB} МБ • ${speed} МБ/с`);
    });
  }

  sendProgress("Создание ярлыков и регистрация в Windows...", 90, "Рабочий стол и меню «Пуск»");

  if (opts.desktopShortcut) {
    createShortcut(
      path.join(os.homedir(), "Desktop", "AetherIDE.lnk"),
      destExe,
      destIcon,
      "AetherIDE — Winter Edition (Aetherdev.pro)"
    );
  }

  if (opts.startMenuShortcut) {
    const startMenu = path.join(process.env.APPDATA || os.homedir(), "Microsoft", "Windows", "Start Menu", "Programs");
    if (fs.existsSync(startMenu)) {
      createShortcut(
        path.join(startMenu, "AetherIDE.lnk"),
        destExe,
        destIcon,
        "AetherIDE — Winter Edition (Aetherdev.pro)"
      );
    }
  }

  registerUninstaller(targetDir, destExe, destIcon);
  installedExePath = destExe;

  sendProgress("Установка успешно завершена!", 100, targetDir);
  return { success: true, installDir: targetDir, exePath: destExe, usedFallback };
});

ipcMain.handle("inst:launch", () => {
  if (installedExePath && fs.existsSync(installedExePath)) {
    const child = spawn(installedExePath, [], { detached: true, stdio: "ignore", windowsHide: false });
    child.unref();
  }
  setTimeout(() => app.quit(), 350);
});
