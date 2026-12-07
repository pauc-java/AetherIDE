/**
 * AetherIDE v1.4.0 Core — Full .JAR Inspector (Packages, Classes, Resources, Entry Reader)
 * Cross-platform: Windows (.NET ZipFile) and Linux/macOS (Python3 zipfile).
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function classMajorToJava(major) {
  if (!major || major < 45) return "Unknown";
  return `Java ${major - 44} (v${major})`;
}

function inspectJarWindows(jarPath) {
  const escaped = jarPath.replace(/'/g, "''");
  const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead('${escaped}')
try {
  $classes = @()
  $resources = @()
  $pluginYml = $null
  $paperYml = $null
  $manifest = $null
  $maxClassMajor = 0

  foreach ($entry in $zip.Entries) {
    $fn = $entry.FullName
    if ($fn.EndsWith('/')) { continue }
    if ($fn -eq 'plugin.yml') {
      $sr = New-Object System.IO.StreamReader($entry.Open()); $pluginYml = $sr.ReadToEnd(); $sr.Close()
    } elseif ($fn -eq 'paper-plugin.yml') {
      $sr = New-Object System.IO.StreamReader($entry.Open()); $paperYml = $sr.ReadToEnd(); $sr.Close()
    } elseif ($fn -eq 'META-INF/MANIFEST.MF') {
      $sr = New-Object System.IO.StreamReader($entry.Open()); $manifest = $sr.ReadToEnd(); $sr.Close()
    }
    if ($fn.EndsWith('.class') -and -not $fn.Contains('$')) {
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
    } elseif ($fn -match '\\.(yml|yaml|json|properties|toml|txt|xml|mf|sql|cfg|conf)$') {
      $resources += [PSCustomObject]@{ name = $fn; size = $entry.Length }
    }
  }

  [PSCustomObject]@{
    fileName = [System.IO.Path]::GetFileName('${escaped}')
    sizeBytes = (Get-Item '${escaped}').Length
    totalEntries = $zip.Entries.Count
    classCount = $classes.Count
    maxClassMajor = $maxClassMajor
    classes = ($classes | Select-Object -First 1500)
    resources = ($resources | Select-Object -First 250)
    pluginYml = $pluginYml
    paperYml = $paperYml
    manifest = $manifest
  } | ConvertTo-Json -Depth 4
} finally {
  $zip.Dispose()
}
`;
  const res = spawnSync("powershell", ["-NoProfile", "-Command", psScript], { encoding: "utf8", timeout: 20000 });
  if (res.status !== 0 || !res.stdout.trim()) throw new Error(res.stderr || "Не удалось прочитать JAR");
  return JSON.parse(res.stdout);
}

function inspectJarUnix(jarPath) {
  const py = `
import zipfile, json, os, sys, re
p = sys.argv[1]
classes, resources, plugin_yml, paper_yml, manifest, max_major = [], [], None, None, None, 0
res_re = re.compile(r'\\.(yml|yaml|json|properties|toml|txt|xml|mf|sql|cfg|conf)$', re.I)
with zipfile.ZipFile(p, 'r') as z:
    for info in z.infolist():
        fn = info.filename
        if fn.endswith('/'): continue
        if fn == 'plugin.yml': plugin_yml = z.read(fn).decode('utf-8', 'replace')
        elif fn == 'paper-plugin.yml': paper_yml = z.read(fn).decode('utf-8', 'replace')
        elif fn == 'META-INF/MANIFEST.MF': manifest = z.read(fn).decode('utf-8', 'replace')
        if fn.endswith('.class') and '$' not in fn:
            major = 0
            b = z.read(fn)[:8]
            if len(b) == 8 and b[:4] == b'\\xca\\xfe\\xba\\xbe':
                major = (b[6] << 8) + b[7]
                max_major = max(max_major, major)
            classes.append({'name': fn, 'size': info.file_size, 'major': major})
        elif res_re.search(fn):
            resources.append({'name': fn, 'size': info.file_size})
print(json.dumps({
    'fileName': os.path.basename(p),
    'sizeBytes': os.path.getsize(p),
    'totalEntries': len(z.infolist()),
    'classCount': len(classes),
    'maxClassMajor': max_major,
    'classes': classes[:1500],
    'resources': resources[:250],
    'pluginYml': plugin_yml,
    'paperYml': paper_yml,
    'manifest': manifest
}))
`;
  const res = spawnSync("python3", ["-c", py, jarPath], { encoding: "utf8", timeout: 20000 });
  if (res.status !== 0 || !res.stdout.trim()) throw new Error(res.stderr || "Требуется python3 для чтения JAR");
  return JSON.parse(res.stdout);
}

function readEntryFromJar(jarPath, entryName) {
  if (!jarPath || !fs.existsSync(jarPath)) throw new Error("JAR файл не найден");
  if (process.platform === "win32") {
    const escJar = jarPath.replace(/'/g, "''");
    const escEntry = entryName.replace(/'/g, "''");
    const ps = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead('${escJar}')
try {
  $e = $z.GetEntry('${escEntry}')
  if ($null -eq $e) { throw 'Entry not found' }
  $sr = New-Object System.IO.StreamReader($e.Open(), [System.Text.Encoding]::UTF8)
  $txt = $sr.ReadToEnd()
  $sr.Close()
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Write-Output $txt
} finally { $z.Dispose() }
`;
    const res = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", timeout: 10000 });
    if (res.status !== 0) throw new Error(res.stderr || "Не удалось прочитать файл из архива");
    return res.stdout;
  } else {
    const res = spawnSync(
      "python3",
      ["-c", "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); print(z.read(sys.argv[2]).decode('utf-8','replace'))", jarPath, entryName],
      { encoding: "utf8", timeout: 10000 }
    );
    if (res.status !== 0) throw new Error(res.stderr || "Не удалось прочитать файл из архива");
    return res.stdout;
  }
}

function groupByPackages(classes) {
  const map = {};
  for (const c of classes) {
    const clean = c.name.replace(/\.class$/i, "");
    const idx = clean.lastIndexOf("/");
    const pkg = idx === -1 ? "(default)" : clean.slice(0, idx).replace(/\//g, ".");
    const simple = idx === -1 ? clean : clean.slice(idx + 1);
    if (!map[pkg]) map[pkg] = [];
    map[pkg].push({ ...c, simpleName: simple, fqn: clean.replace(/\//g, ".") });
  }
  return Object.entries(map)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([pkg, items]) => ({
      pkg,
      items: items.sort((a, b) => a.simpleName.localeCompare(b.simpleName))
    }));
}

function inspectJarFile(jarPath) {
  if (!jarPath || !fs.existsSync(jarPath)) throw new Error("Файл .jar не найден");
  const parsed = process.platform === "win32" ? inspectJarWindows(jarPath) : inspectJarUnix(jarPath);
  const classesArr = Array.isArray(parsed.classes) ? parsed.classes : parsed.classes ? [parsed.classes] : [];
  const resArr = Array.isArray(parsed.resources) ? parsed.resources : parsed.resources ? [parsed.resources] : [];
  parsed.classes = classesArr.map((c) => ({ ...c, javaLabel: classMajorToJava(c.major) }));
  parsed.resources = resArr.sort((a, b) => a.name.localeCompare(b.name));
  parsed.packages = groupByPackages(parsed.classes);
  parsed.javaLabel = classMajorToJava(parsed.maxClassMajor);
  return parsed;
}

module.exports = { inspectJarFile, readEntryFromJar };
