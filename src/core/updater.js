/**
 * AetherIDE Core — Auto-Update Version Checker (GitHub Releases + Manifest)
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

function fetchJson(url, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": "AetherIDE-Updater/1.0.0", Accept: "application/vnd.github+json" }, timeout: timeoutMs },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let data = "";
        res.on("data", (c) => (data += c));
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
  const repo = (pkg.aetherUpdate && pkg.aetherUpdate.repo) || "pauc-java/AetherIDE";
  const localManifestPath = path.join(rootDir, "updates", "latest.json");

  let latestVersion = pkg.version;
  let tag = `v${pkg.version}`;
  let releaseDate = "";
  let notes = [];
  let downloadUrl = `https://github.com/${repo}/releases`;
  let source = "local";

  // 1. Check live GitHub Releases API first
  try {
    const rel = await fetchJson(`https://api.github.com/repos/${repo}/releases/latest`, 2600);
    if (rel && rel.tag_name) {
      tag = rel.tag_name;
      latestVersion = rel.tag_name.replace(/^v/i, "");
      releaseDate = (rel.published_at || "").slice(0, 10);
      downloadUrl = rel.html_url || downloadUrl;
      notes = String(rel.body || "")
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*•]\s*/, "").trim())
        .filter((l) => l.length > 3)
        .slice(0, 6);
      source = "github";
    }
  } catch {
    // 2. Fallback to local updates/latest.json
    if (fs.existsSync(localManifestPath)) {
      const m = JSON.parse(fs.readFileSync(localManifestPath, "utf8"));
      latestVersion = m.version || pkg.version;
      tag = m.tag || `v${latestVersion}`;
      releaseDate = m.releaseDate || "";
      notes = m.notes || [];
      downloadUrl = m.downloadUrl || downloadUrl;
    }
  }

  return {
    currentVersion: pkg.version,
    latestVersion,
    tag,
    releaseDate,
    notes,
    downloadUrl,
    repoUrl: `https://github.com/${repo}`,
    source,
    updateAvailable: compareVersions(latestVersion, pkg.version) > 0
  };
}

module.exports = { checkUpdates };
