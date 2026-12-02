/**
 * AetherIDE Core — Auto-Update Version Checker
 */
const fs = require("fs");
const path = require("path");
const https = require("https");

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

function fetchJson(url, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": "AetherIDE-Updater" }, timeout: timeoutMs },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("timeout"));
    });
    req.on("error", reject);
  });
}

async function checkUpdates(rootDir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  const localManifestPath = path.join(rootDir, "updates", "latest.json");
  let manifest = null;
  let source = "local";

  if (pkg.aetherUpdate && pkg.aetherUpdate.manifestUrl) {
    try {
      manifest = await fetchJson(pkg.aetherUpdate.manifestUrl, 2000);
      source = "github";
    } catch {
      // Fallback to local manifest
    }
  }

  if (!manifest && fs.existsSync(localManifestPath)) {
    manifest = JSON.parse(fs.readFileSync(localManifestPath, "utf8"));
  }

  const currentVersion = pkg.version;
  const latestVersion = manifest ? manifest.version : currentVersion;
  return {
    currentVersion,
    latestVersion,
    tag: manifest ? manifest.tag : `v${currentVersion}`,
    releaseDate: manifest ? manifest.releaseDate : "",
    notes: manifest ? manifest.notes : [],
    downloadUrl: manifest ? manifest.downloadUrl : pkg.repository.url,
    repoUrl: pkg.repository ? pkg.repository.url : "https://github.com/Aetherdev-pro/AetherIDE",
    source,
    updateAvailable: compareVersions(latestVersion, currentVersion) > 0
  };
}

module.exports = { checkUpdates };
