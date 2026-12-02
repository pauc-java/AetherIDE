/**
 * AetherIDE Core — Real .JAR Inspector (Zero npm dependencies)
 * Uses Windows PowerShell .NET ZipFile to inspect real plugin .jar archives,
 * extract plugin.yml / paper-plugin.yml / MANIFEST.MF, and read JVM class versions.
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function classMajorToJava(major) {
  if (!major || major < 45) return "Unknown";
  const ver = major - 44;
  return `Java ${ver} (class v${major})`;
}

function inspectJarFile(jarPath) {
  if (!jarPath || !fs.existsSync(jarPath)) {
    throw new Error("Файл .jar не найден");
  }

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
      $sr = New-Object System.IO.StreamReader($entry.Open())
      $pluginYml = $sr.ReadToEnd()
      $sr.Close()
    } elseif ($fn -eq 'paper-plugin.yml') {
      $sr = New-Object System.IO.StreamReader($entry.Open())
      $paperYml = $sr.ReadToEnd()
      $sr.Close()
    } elseif ($fn -eq 'META-INF/MANIFEST.MF') {
      $sr = New-Object System.IO.StreamReader($entry.Open())
      $manifest = $sr.ReadToEnd()
      $sr.Close()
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
    classes = ($classes | Select-Object -First 80)
    pluginYml = $pluginYml
    paperYml = $paperYml
    manifest = $manifest
  } | ConvertTo-Json -Depth 4
} finally {
  $zip.Dispose()
}
`;

  const res = spawnSync("powershell", ["-NoProfile", "-Command", psScript], {
    encoding: "utf8",
    timeout: 15000
  });

  if (res.status !== 0 || !res.stdout.trim()) {
    throw new Error(res.stderr || "Не удалось прочитать JAR архив");
  }

  const parsed = JSON.parse(res.stdout);
  const classesArr = Array.isArray(parsed.classes) ? parsed.classes : parsed.classes ? [parsed.classes] : [];
  parsed.classes = classesArr.map((c) => ({
    ...c,
    javaLabel: classMajorToJava(c.major)
  }));
  parsed.javaLabel = classMajorToJava(parsed.maxClassMajor);
  return parsed;
}

module.exports = { inspectJarFile };
