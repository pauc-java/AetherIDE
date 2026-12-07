/**
 * AetherIDE v1.4.0 Core — Real Auto-Updater (Check, Direct Asset Download & Auto-Launch Installer)
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const https = require("https");
const http = require("http");
const { spawn } = require("child_process");

function compareVersions(a, b) {
  const pa = String(a).replace(/^v/i, "").split("-")[0].split(".").map(Number);
  const pb = String(b).replace(/^v/i, "").split("-")[0].split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function fetchJson(url, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": "AetherIDE-Updater/1.4.0", Accept: "application/vnd.github+json" }, timeout: timeoutMs },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
        });
      }
    );
    req.on("timeout", () => { req.destroy(); reject(new Error("timeout")); });
    req.on("error", reject);
  });
}

function pickPlatformAsset(assets) {
  const list = Array.isArray(assets) ? assets : [];
  if (process.platform === "win32") {
    return (
      list.find((a) => /Setup.*\.exe$/i.test(a.name)) ||
      list.find((a) => /Portable\.exe$/i.test(a.name)) ||
      null
    );
  }
  if (process.platform === "darwin") {
    return list.find((a) => /\.dmg$/i.test(a.name)) || list.find((a) => /macOS.*\.zip$/i.test(a.name)) || null;
  }
  return list.find((a) => /\.AppImage$/i.test(a.name)) || list.find((a) => /\.deb$/i.test(a.name)) || null;
}

async function checkUpdates(rootDir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  const repo = (pkg.aetherUpdate && pkg.aetherUpdate.repo) || "pauc-java/AetherIDE";

  let latestVersion = pkg.version;
  let tag = `v${pkg.version}`;
  let releaseDate = "";
  let notes = [];
  let downloadUrl = `https://github.com/${repo}/releases`;
  let assetUrl = null;
  let assetName = null;
  let source = "local";

  // 1. Live GitHub Releases API
  try {
    const rel = await fetchJson(`https://api.github.com/repos/${repo}/releases/latest`, 4500);
    if (rel && rel.tag_name) {
      tag = rel.tag_name;
      latestVersion = rel.tag_name.replace(/^v/i, "");
      releaseDate = (rel.published_at || "").slice(0, 10);
      downloadUrl = rel.html_url || downloadUrl;
      notes = String(rel.body || "")
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*•#\s]+/, "").trim())
        .filter((l) => l.length > 4 && !/^http/i.test(l))
        .slice(0, 7);
      const asset = pickPlatformAsset(rel.assets);
      if (asset) {
        assetUrl = asset.browser_download_url;
        assetName = asset.name;
      }
      source = "github";
    }
  } catch {
    // 2. Fallback: raw manifest on GitHub main branch
    try {
      const m = await fetchJson(`https://raw.githubusercontent.com/${repo}/main/updates/latest.json`, 4000);
      if (m && m.version) {
        latestVersion = m.version;
        tag = m.tag || `v${latestVersion}`;
        releaseDate = m.releaseDate || "";
        notes = m.notes || [];
        downloadUrl = m.downloadUrl || downloadUrl;
        if (process.platform === "win32") {
          assetName = `AetherIDE-Setup-${latestVersion}.exe`;
          assetUrl = `https://github.com/${repo}/releases/download/${tag}/${assetName}`;
        }
        source = "manifest";
      }
    } catch {}
  }

  return {
    currentVersion: pkg.version,
    latestVersion,
    tag,
    releaseDate,
    notes,
    downloadUrl,
    assetUrl,
    assetName,
    repoUrl: `https://github.com/${repo}`,
    source,
    updateAvailable: compareVersions(latestVersion, pkg.version) > 0
  };
}

function downloadWithRedirects(url, destPath, onProgress, redirects = 6) {
  return new Promise((resolve, reject) => {
    if (redirects <= 0) return reject(new Error("Слишком много перенаправлений"));
    const mod = url.startsWith("https") ? https : http;
    const req = mod.get(url, { headers: { "User-Agent": "AetherIDE-Updater/1.4.0" }, timeout: 30000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return resolve(downloadWithRedirects(res.headers.location, destPath, onProgress, redirects - 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`Сервер вернул код HTTP ${res.statusCode}`));
      }
      const total = Number(res.headers["content-length"]) || 0;
      let received = 0;
      const started = Date.now();
      const out = fs.createWriteStream(destPath);
      res.on("data", (chunk) => {
        received += chunk.length;
        const sec = Math.max(0.1, (Date.now() - started) / 1000);
        const speedMBs = (received / (1024 * 1024) / sec).toFixed(1);
        const percent = total ? Math.min(99, Math.round((received / total) * 100)) : 50;
        onProgress({
          percent,
          speedMBs,
          receivedMB: (received / (1024 * 1024)).toFixed(1),
          totalMB: total ? (total / (1024 * 1024)).toFixed(1) : "?"
        });
      });
      res.pipe(out);
      out.on("finish", () => out.close(() => resolve(destPath)));
      out.on("error", (err) => { try { fs.unlinkSync(destPath); } catch {} reject(err); });
    });
    req.on("timeout", () => { req.destroy(); reject(new Error("Таймаут загрузки обновления")); });
    req.on("error", reject);
  });
}

async function downloadAndInstallUpdate({ assetUrl, assetName }, onProgress = () => {}) {
  if (!assetUrl) throw new Error("Прямая ссылка на установщик не найдена");
  const updateDir = path.join(os.tmpdir(), "AetherIDE-Update");
  fs.mkdirSync(updateDir, { recursive: true });
  const safeName = (assetName || "AetherIDE-Update.exe").replace(/[^A-Za-z0-9._-]/g, "");
  const destPath = path.join(updateDir, safeName);

  await downloadWithRedirects(assetUrl, destPath, onProgress);
  onProgress({ percent: 100, speedMBs: "0", receivedMB: "", totalMB: "" });

  if (process.platform === "win32" && safeName.toLowerCase().endsWith(".exe")) {
    const child = spawn(destPath, [], { detached: true, stdio: "ignore", windowsHide: false });
    child.unref();
    return { launched: true, filePath: destPath };
  }

  return { launched: false, filePath: destPath };
}

module.exports = { checkUpdates, downloadAndInstallUpdate };
