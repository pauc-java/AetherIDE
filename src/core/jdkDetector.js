/**
 * AetherIDE Core — Installed JDK Auto-Detector
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync, spawnSync } = require("child_process");

function parseJavaVersionOutput(output) {
  const text = String(output || "");
  const match = text.match(/version\s+"([^"]+)"/i) || text.match(/openjdk\s+([0-9._+-]+)/i);
  const full = match ? match[1] : "unknown";
  let major = 0;
  if (full.startsWith("1.")) {
    major = Number(full.split(".")[1]) || 8;
  } else {
    major = Number(full.split(/[._+-]/)[0]) || 0;
  }

  let vendor = "OpenJDK";
  if (/temurin|adoptium/i.test(text)) vendor = "Eclipse Temurin";
  else if (/corretto/i.test(text)) vendor = "Amazon Corretto";
  else if (/zulu/i.test(text)) vendor = "Azul Zulu";
  else if (/liberica|bellsoft/i.test(text)) vendor = "BellSoft Liberica";
  else if (/microsoft/i.test(text)) vendor = "Microsoft OpenJDK";
  else if (/jetbrains/i.test(text)) vendor = "JetBrains Runtime";
  else if (/hotspot/i.test(text) && /java\(tm\)/i.test(text)) vendor = "Oracle JDK";

  return { full, major, vendor };
}

function inspectJavaBinary(javaExePath, isDefault = false) {
  try {
    if (!fs.existsSync(javaExePath)) return null;
    const res = spawnSync(javaExePath, ["-version"], { encoding: "utf8", timeout: 4000 });
    const combined = `${res.stdout || ""}\n${res.stderr || ""}`;
    if (!combined.trim()) return null;

    const { full, major, vendor } = parseJavaVersionOutput(combined);
    const binDir = path.dirname(javaExePath);
    const homeDir = path.basename(binDir).toLowerCase() === "bin" ? path.dirname(binDir) : binDir;
    const javacPath = path.join(binDir, process.platform === "win32" ? "javac.exe" : "javac");
    const hasJavac = fs.existsSync(javacPath);

    return {
      id: `${major}-${homeDir}`,
      major,
      version: full,
      label: major ? `Java ${major} (${full})` : `Java (${full})`,
      vendor,
      home: homeDir,
      javaPath: javaExePath,
      javacPath: hasJavac ? javacPath : null,
      hasJavac,
      isDefault
    };
  } catch {
    return null;
  }
}

function detectInstalledJdks() {
  const found = [];
  const seen = new Set();

  const addCandidate = (javaBin, isDefault = false) => {
    const info = inspectJavaBinary(javaBin, isDefault);
    if (!info) return;
    const key = path.normalize(info.home).toLowerCase() + "|" + info.version;
    if (seen.has(key)) {
      if (isDefault) {
        const existing = found.find((x) => path.normalize(x.home).toLowerCase() + "|" + x.version === key);
        if (existing) existing.isDefault = true;
      }
      return;
    }
    seen.add(key);
    found.push(info);
  };

  if (process.env.JAVA_HOME) {
    addCandidate(path.join(process.env.JAVA_HOME, "bin", process.platform === "win32" ? "java.exe" : "java"), true);
  }

  const scanRoots =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Java",
          "C:\\Program Files\\Eclipse Adoptium",
          "C:\\Program Files\\BellSoft",
          "C:\\Program Files\\Microsoft",
          "C:\\Program Files\\Zulu",
          "C:\\Program Files\\Amazon Corretto",
          path.join(os.homedir(), ".jdks"),
          path.join(os.homedir(), ".gradle", "jdks")
        ]
      : ["/Library/Java/JavaVirtualMachines", "/usr/lib/jvm", path.join(os.homedir(), ".jdks")];

  for (const root of scanRoots) {
    if (!fs.existsSync(root)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.toLowerCase() === "latest") continue;
      const candidate = path.join(root, entry.name, "bin", process.platform === "win32" ? "java.exe" : "java");
      addCandidate(candidate, false);
    }
  }

  try {
    const cmd = process.platform === "win32" ? "where" : "which";
    const out = execFileSync(cmd, ["java"], { encoding: "utf8", timeout: 3000 }).trim();
    const firstPath = out.split(/\r?\n/)[0];
    if (firstPath) {
      const info = inspectJavaBinary(firstPath, true);
      if (info) {
        const existing = found.find((x) => x.version === info.version);
        if (existing) existing.isDefault = true;
        else found.push(info);
      }
    }
  } catch {
    // ignore
  }

  found.sort((a, b) => (b.major || 0) - (a.major || 0));
  if (found.length > 0 && !found.some((x) => x.isDefault)) {
    found[0].isDefault = true;
  }

  return found;
}

module.exports = { detectInstalledJdks };
