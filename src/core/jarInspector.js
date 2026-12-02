/**
 * AetherIDE Core — Cross-Platform .JAR Inspector & Security Scanner
 * Works on Windows (PowerShell .NET ZipFile), Linux & macOS (Python3 zipfile).
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function classMajorToJava(major) {
  if (!major || major < 45) return "Unknown";
  return `Java ${major - 44} (class v${major})`;
}

function analyzeSecurity(parsed) {
  const warnings = [];
  const classes = parsed.classes || [];
  const shortNames = classes.filter((c) => {
    const base = path.basename(c.name, ".class");
    return base.length <= 2 && /^[a-z0-9]+$/i.test(base);
  }).length;
  if (classes.length >= 6 && shortNames / classes.length > 0.35) {
    warnings.push("Обнаружены признаки обфускации имён классов (короткие имена a.class / b.class).");
  }
  const yml = `${parsed.pluginYml || ""}\n${parsed.paperYml || ""}`;
  if (/discord\.com\/api\/webhooks/i.test(yml)) {
    warnings.push("В манифесте обнаружена ссылка на Discord Webhook.");
  }
  return {
    safe: warnings.length === 0,
    warnings
  };
}

function inspectJarWindows(jarPath) {
  const escaped = jarPath.replace(/'/g, "''");
  const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead('${escaped}')
try {
  $classes = @()
  $pluginYml = $null
  $paperYml = $null
  $manifest = $null
  $maxClassMajor = 0

  foreach ($entry in $zip.Entries) {
    $fn = $entry.FullName
    if ($fn -eq 'plugin.yml') {
      $sr = New-Object System.IO.StreamReader($entry.Open()); $pluginYml = $sr.ReadToEnd(); $sr.Close()
    } elseif ($fn -eq 'paper-plugin.yml') {
      $sr = New-Object System.IO.StreamReader($entry.Open()); $paperYml = $sr.ReadToEnd(); $sr.Close()
    } elseif ($fn -eq 'META-INF/MANIFEST.MF') {
      $sr = New-Object System.IO.StreamReader($entry.Open()); $manifest = $sr.ReadToEnd(); $sr.Close()
    } elseif ($fn.EndsWith('.class') -and -not $fn.Contains('$')) {
      $major = 0
      try {
        $st = $entry.Open()
        $buf = New-Object byte[] 8
        $read = $st.Read($buf, 0, 8)
        $st.Close()
        if ($read -eq 8 -and $buf[0] -eq 0xCA -and $buf[1] -eq 0xFE -and $buf[2] -eq 0xBA -and $buf[3] -eq 0xBE) {
          $major = ($buf[6] * 256) + $buf[7]
          if ($major -gt $maxClassMajor) { $maxClassMajor = $major }
        }
      } catch {}
      $classes += [PSCustomObject]@{ name = $fn; size = $entry.Length; major = $major }
    }
  }

  [PSCustomObject]@{
    fileName = [System.IO.Path]::GetFileName('${escaped}')
    sizeBytes = (Get-Item '${escaped}').Length
    totalEntries = $zip.Entries.Count
    classCount = $classes.Count
    maxClassMajor = $maxClassMajor
    classes = ($classes | Select-Object -First 100)
    pluginYml = $pluginYml
    paperYml = $paperYml
    manifest = $manifest
  } | ConvertTo-Json -Depth 4
} finally {
  $zip.Dispose()
}
`;
  const res = spawnSync("powershell", ["-NoProfile", "-Command", psScript], { encoding: "utf8", timeout: 15000 });
  if (res.status !== 0 || !res.stdout.trim()) throw new Error(res.stderr || "Не удалось прочитать JAR");
  return JSON.parse(res.stdout);
}

function inspectJarUnix(jarPath) {
  const py = `
import zipfile, json, os, sys
p = sys.argv[1]
classes, plugin_yml, paper_yml, manifest, max_major = [], None, None, None, 0
with zipfile.ZipFile(p, 'r') as z:
    for info in z.infolist():
        fn = info.filename
        if fn == 'plugin.yml': plugin_yml = z.read(fn).decode('utf-8', 'replace')
        elif fn == 'paper-plugin.yml': paper_yml = z.read(fn).decode('utf-8', 'replace')
        elif fn == 'META-INF/MANIFEST.MF': manifest = z.read(fn).decode('utf-8', 'replace')
        elif fn.endswith('.class') and '$' not in fn:
            major = 0
            b = z.read(fn)[:8]
            if len(b) == 8 and b[:4] == b'\\xca\\xfe\\xba\\xbe':
                major = (b[6] << 8) + b[7]
                max_major = max(max_major, major)
            classes.append({'name': fn, 'size': info.file_size, 'major': major})
print(json.dumps({
    'fileName': os.path.basename(p),
    'sizeBytes': os.path.getsize(p),
    'totalEntries': len(z.infolist()),
    'classCount': len(classes),
    'maxClassMajor': max_major,
    'classes': classes[:100],
    'pluginYml': plugin_yml,
    'paperYml': paper_yml,
    'manifest': manifest
}))
`;
  const res = spawnSync("python3", ["-c", py, jarPath], { encoding: "utf8", timeout: 15000 });
  if (res.status !== 0 || !res.stdout.trim()) throw new Error(res.stderr || "Требуется python3 для чтения JAR");
  return JSON.parse(res.stdout);
}

function inspectJarFile(jarPath) {
  if (!jarPath || !fs.existsSync(jarPath)) throw new Error("Файл .jar не найден");
  const parsed = process.platform === "win32" ? inspectJarWindows(jarPath) : inspectJarUnix(jarPath);
  const classesArr = Array.isArray(parsed.classes) ? parsed.classes : parsed.classes ? [parsed.classes] : [];
  parsed.classes = classesArr.map((c) => ({ ...c, javaLabel: classMajorToJava(c.major) }));
  parsed.javaLabel = classMajorToJava(parsed.maxClassMajor);
  parsed.security = analyzeSecurity(parsed);
  return parsed;
}

module.exports = { inspectJarFile };
