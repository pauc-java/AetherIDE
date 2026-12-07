/**
 * AetherIDE v1.4.0 Core — Real Plugin Antivirus, Auto-CFR Java Decompiler & Full Project Exporter
 * - Scans .jar binary .class constant pools & source files for malware (Force-OP, RCE, Webhooks, Fractureiser, etc.)
 * - Auto-downloads CFR 0.152 Java Decompiler on demand to produce 100% clean readable Java source
 * - Exports an entire .jar plugin straight into an editable, rebuildable project folder!
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const https = require("https");
const { spawnSync } = require("child_process");
const { detectInstalledJdks } = require("./jdkDetector");
const { scanProjectTree } = require("./projectFs");

const CFR_VERSION = "0.152";
const CFR_MIRRORS = [
  `https://repo1.maven.org/maven2/org/benf/cfr/${CFR_VERSION}/cfr-${CFR_VERSION}.jar`,
  `https://github.com/leibnitz27/cfr/releases/download/${CFR_VERSION}/cfr-${CFR_VERSION}.jar`
];

const MALWARE_RULES = [
  {
    id: "force-op",
    severity: "critical",
    weight: 35,
    title: "Force-OP бэкдор",
    regex: /\bsetOp\s*\(\s*true\s*\)|setOp\s*\(Z\)|dispatchCommand.*(?:\bop\b|\bpex\b|\blp\s+user)/i,
    desc: "Обнаружена принудительная выдача OP-прав или скрытое выполнение команды выдачи прав."
  },
  {
    id: "rce-exec",
    severity: "critical",
    weight: 40,
    title: "Удалённое выполнение команд ОС (RCE)",
    regex: /Runtime\.getRuntime\(\)\.exec|java\/lang\/Runtime.*exec|ProcessBuilder|javax\/script\/ScriptEngine/i,
    desc: "Попытка запуска системных процессов ОС (cmd/bash/powershell) — критический риск."
  },
  {
    id: "webhook-stealer",
    severity: "high",
    weight: 28,
    title: "Отправка данных на Discord / Telegram Webhook",
    regex: /discord(?:app)?\.com\/api\/webhooks|api\.telegram\.org\/bot/i,
    desc: "Найден URL вебхука Discord или Telegram Bot API. Проверьте, не сливаются ли данные сервера."
  },
  {
    id: "jar-infection",
    severity: "critical",
    weight: 45,
    title: "Заражение плагинов (Host-Infection / Fractureiser)",
    regex: /javassist|net\/bytebuddy|plugins\/.*\.jar.*ZipOutputStream|OpenOption.*plugins|files\.minecraft|skyrage/i,
    desc: "Признаки самораспространяющегося вируса, модифицирующего другие .jar в /plugins."
  },
  {
    id: "remote-classloader",
    severity: "high",
    weight: 30,
    title: "Подгрузка стороннего байткода (URLClassLoader)",
    regex: /URLClassLoader|defineClass\s*\(|HttpURLConnection.*(?:\.jar|\.exe|\.sh)/i,
    desc: "Плагин может скачивать и исполнять сторонний код из сети."
  },
  {
    id: "hidden-reflection",
    severity: "medium",
    weight: 14,
    title: "Декодирование Base64 / Рефлексия",
    regex: /Base64\.getDecoder|java\/util\/Base64/i,
    desc: "Использование Base64 (часто используется для сокрытия URL или команд)."
  },
  {
    id: "socket-backdoor",
    severity: "medium",
    weight: 18,
    title: "Сырое сетевое соединение (Socket / ServerSocket)",
    regex: /java\/net\/ServerSocket|new\s+ServerSocket\s*\(|new\s+Socket\s*\(/i,
    desc: "Открытие сырого TCP-сокета или прослушивание порта."
  }
];

function extractJarToDir(jarPath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  if (process.platform === "win32") {
    const escJar = jarPath.replace(/'/g, "''");
    const escOut = destDir.replace(/'/g, "''");
    const ps = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${escJar}', '${escOut}')`;
    const res = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", timeout: 25000 });
    if (res.status !== 0) throw new Error(res.stderr || "Не удалось распаковать JAR");
  } else {
    const res = spawnSync("python3", ["-c", "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])", jarPath, destDir], {
      encoding: "utf8",
      timeout: 25000
    });
    if (res.status !== 0) throw new Error(res.stderr || "Не удалось распаковать JAR");
  }
}

function scanTextContents(fileName, text, findings) {
  for (const rule of MALWARE_RULES) {
    if (rule.regex.test(text)) {
      findings.push({
        ruleId: rule.id,
        severity: rule.severity,
        weight: rule.weight,
        title: rule.title,
        desc: rule.desc,
        location: fileName
      });
    }
  }
}

function scanSourceProject(filesMap) {
  const findings = [];
  let scannedFiles = 0;
  for (const [id, content] of Object.entries(filesMap || {})) {
    scannedFiles++;
    scanTextContents(id, String(content || ""), findings);
  }
  return buildScanReport("Текущий проект", scannedFiles, findings);
}

function scanJarForViruses(jarPath) {
  if (!jarPath || !fs.existsSync(jarPath)) throw new Error("JAR файл не найден");
  const tmpDir = path.join(os.tmpdir(), `aether-scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const findings = [];
  let scannedFiles = 0;
  let totalClasses = 0;
  let obfuscatedClasses = 0;

  try {
    extractJarToDir(jarPath, tmpDir);

    function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else {
          const rel = path.relative(tmpDir, full).replace(/\\/g, "/");
          const ext = path.extname(entry.name).toLowerCase();
          if (ext === ".class") {
            totalClasses++;
            const base = path.basename(entry.name, ".class");
            if ((base.length <= 2 && /^[a-z0-9]+$/i.test(base)) || /[^A-Za-z0-9_$]/.test(base) || /^[Il1O0]{4,}$/.test(base)) {
              obfuscatedClasses++;
            }
          }
          if ([".class", ".yml", ".yaml", ".json", ".properties", ".txt", ".mf"].includes(ext)) {
            scannedFiles++;
            try {
              const stat = fs.statSync(full);
              if (stat.size <= 1024 * 1024) {
                const raw = fs.readFileSync(full, "latin1");
                scanTextContents(rel, raw, findings);
              }
            } catch {}
          }
        }
      }
    }
    walk(tmpDir);

    if (totalClasses >= 5 && obfuscatedClasses / totalClasses >= 0.35) {
      findings.push({
        ruleId: "obfuscation",
        severity: "medium",
        weight: 16,
        title: "Высокий уровень обфускации",
        desc: `Обфусцировано ${obfuscatedClasses} из ${totalClasses} классов.`,
        location: path.basename(jarPath)
      });
    }

    return buildScanReport(path.basename(jarPath), scannedFiles, findings, totalClasses);
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

function buildScanReport(targetName, scannedFiles, rawFindings, totalClasses = 0) {
  const seen = new Set();
  const findings = [];
  for (const f of rawFindings) {
    const key = `${f.ruleId}|${f.location}`;
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push(f);
  }

  const riskScore = Math.min(100, findings.reduce((acc, f) => acc + f.weight, 0));
  let verdict = "БЕЗОПАСЕН";
  let status = "safe";
  if (riskScore >= 40 || findings.some((f) => f.severity === "critical")) {
    verdict = "ОПАСНО (угроза)";
    status = "danger";
  } else if (riskScore >= 15) {
    verdict = "ПОДОЗРИТЕЛЬНО";
    status = "warn";
  }

  return { targetName, scannedFiles, totalClasses, riskScore, verdict, status, findings: findings.slice(0, 60) };
}

// -------------------- AUTO-CFR DECOMPILER & FULL PROJECT EXPORT --------------------
function getCfrPath(userDataDir) {
  return path.join(userDataDir, "tools", `cfr-${CFR_VERSION}.jar`);
}

async function downloadCfrDecompiler(userDataDir) {
  const dest = getCfrPath(userDataDir);
  fs.mkdirSync(path.dirname(dest), { recursive: true });

  const download = (url, redirects = 6) =>
    new Promise((resolve, reject) => {
      if (redirects <= 0) return reject(new Error("Слишком много перенаправлений"));
      const req = https.get(url, { headers: { "User-Agent": "AetherIDE/1.4.0" }, timeout: 15000 }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          return resolve(download(res.headers.location, redirects - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const tmp = `${dest}.part`;
        const out = fs.createWriteStream(tmp);
        res.pipe(out);
        out.on("finish", () => {
          out.close(() => {
            fs.renameSync(tmp, dest);
            resolve({ installed: true, path: dest });
          });
        });
        out.on("error", (err) => {
          try { fs.unlinkSync(tmp); } catch {}
          reject(err);
        });
      });
      req.on("timeout", () => { req.destroy(); reject(new Error("Таймаут загрузки CFR")); });
      req.on("error", reject);
    });

  let lastErr = null;
  for (const url of CFR_MIRRORS) {
    try {
      return await download(url);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Не удалось скачать CFR");
}

async function ensureCfr(userDataDir) {
  const cfrJar = getCfrPath(userDataDir);
  if (fs.existsSync(cfrJar) && fs.statSync(cfrJar).size > 50000) return cfrJar;
  try {
    await downloadCfrDecompiler(userDataDir);
    if (fs.existsSync(cfrJar) && fs.statSync(cfrJar).size > 50000) return cfrJar;
  } catch {}
  return null;
}

function extractSingleClassFromJar(jarPath, classEntryName, outFile) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  if (process.platform === "win32") {
    const escJar = jarPath.replace(/'/g, "''");
    const escEntry = classEntryName.replace(/'/g, "''");
    const escOut = outFile.replace(/'/g, "''");
    const ps = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead('${escJar}')
try {
  $e = $z.GetEntry('${escEntry}')
  if ($null -eq $e) { throw 'Class entry not found' }
  [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, '${escOut}', $true)
} finally { $z.Dispose() }
`;
    const r = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", timeout: 10000 });
    return r.status === 0 && fs.existsSync(outFile);
  }
  const r = spawnSync(
    "python3",
    ["-c", "import zipfile,sys; open(sys.argv[3],'wb').write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))", jarPath, classEntryName, outFile],
    { encoding: "utf8", timeout: 10000 }
  );
  return r.status === 0 && fs.existsSync(outFile);
}

async function decompileClassFromJar(jarPath, classEntryName, userDataDir) {
  if (!jarPath || !fs.existsSync(jarPath)) throw new Error("JAR файл не найден");
  const jdks = detectInstalledJdks();
  const jdk = jdks.find((j) => j.isDefault) || jdks[0];
  if (!jdk) throw new Error("На ПК не найдена Java (JDK) для декомпиляции.");

  const normEntry = classEntryName.replace(/\\/g, "/");
  const classFqn = normEntry.replace(/\.class$/i, "").replace(/\//g, ".");

  // 1. Auto-ensure CFR 0.152 for clean, readable 100% Java source!
  const cfrJar = await ensureCfr(userDataDir);
  if (cfrJar) {
    const tmpDir = path.join(os.tmpdir(), `aether-cfr1-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`);
    const singleClassPath = path.join(tmpDir, path.basename(normEntry));
    try {
      if (extractSingleClassFromJar(jarPath, normEntry, singleClassPath)) {
        const res = spawnSync(
          jdk.javaPath,
          ["-jar", cfrJar, singleClassPath, "--extraclasspath", jarPath, "--silent", "true"],
          { encoding: "utf8", timeout: 20000 }
        );
        if (res.status === 0 && res.stdout && res.stdout.trim().length > 10) {
          return {
            engine: `CFR ${CFR_VERSION} (Java исходник)`,
            className: classFqn,
            hasCfr: true,
            code: res.stdout
          };
        }
      }
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }
  }

  // 2. Offline fallback: JDK javap
  const binDir = path.dirname(jdk.javaPath);
  const javapBin = path.join(binDir, process.platform === "win32" ? "javap.exe" : "javap");
  if (!fs.existsSync(javapBin)) {
    throw new Error("Не удалось загрузить CFR и не найден javap. Проверьте подключение к интернету.");
  }

  const res = spawnSync(javapBin, ["-cp", jarPath, "-p", "-c", classFqn], { encoding: "utf8", timeout: 15000 });
  return {
    engine: `JDK ${jdk.major} javap (офлайн)`,
    className: classFqn,
    hasCfr: false,
    code: `// Декомпиляция: ${classFqn}\n// Движок: JDK ${jdk.major} javap (офлайн)\n\n${(res.stdout || res.stderr || "").trim()}`
  };
}

async function exportJarToProject(jarPath, outputParentDir, userDataDir) {
  if (!jarPath || !fs.existsSync(jarPath)) throw new Error("JAR файл не найден");
  const jdks = detectInstalledJdks();
  const jdk = jdks.find((j) => j.isDefault) || jdks[0];
  if (!jdk) throw new Error("Для декомпиляции проекта требуется установленная Java (JDK).");

  const cfrJar = await ensureCfr(userDataDir);
  if (!cfrJar) throw new Error("Не удалось загрузить движок декомпиляции CFR 0.152. Проверьте интернет.");

  const baseName = path.basename(jarPath, ".jar").replace(/[^A-Za-z0-9._-]/g, "");
  const projectDir = path.join(outputParentDir, `${baseName}-src`);
  const javaDir = path.join(projectDir, "src", "main", "java");
  const resDir = path.join(projectDir, "src", "main", "resources");
  fs.mkdirSync(javaDir, { recursive: true });
  fs.mkdirSync(resDir, { recursive: true });

  // 1. Decompile ALL classes into src/main/java
  const cfrRes = spawnSync(
    jdk.javaPath,
    ["-jar", cfrJar, jarPath, "--outputdir", javaDir, "--silent", "true"],
    { encoding: "utf8", timeout: 90000 }
  );
  if (cfrRes.status !== 0 && !fs.readdirSync(javaDir).length) {
    throw new Error(`Ошибка CFR: ${cfrRes.stderr || "не удалось декомпилировать архив"}`);
  }

  // 2. Extract resources (.yml, .json, .properties, .txt, .xml) into src/main/resources
  const tmpUnpack = path.join(os.tmpdir(), `aether-exp-${Date.now()}`);
  let pluginName = baseName;
  let pluginVersion = "1.0.0";
  try {
    extractJarToDir(jarPath, tmpUnpack);
    const copyRes = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (e.name !== "META-INF") copyRes(full);
        } else if (/\.(yml|yaml|json|properties|toml|txt|xml|cfg|conf|sql)$/i.test(e.name)) {
          const rel = path.relative(tmpUnpack, full);
          const dst = path.join(resDir, rel);
          fs.mkdirSync(path.dirname(dst), { recursive: true });
          fs.copyFileSync(full, dst);
          if (e.name === "plugin.yml" || e.name === "paper-plugin.yml") {
            const txt = fs.readFileSync(full, "utf8");
            const mn = txt.match(/^name:\s*['"]?([A-Za-z0-9._-]+)['"]?/m);
            const mv = txt.match(/^version:\s*['"]?([A-Za-z0-9._-]+)['"]?/m);
            if (mn) pluginName = mn[1];
            if (mv) pluginVersion = mv[1];
          }
        }
      }
    };
    copyRes(tmpUnpack);
  } finally {
    try { fs.rmSync(tmpUnpack, { recursive: true, force: true }); } catch {}
  }

  // 3. Generate ready pom.xml for rebuilding
  fs.writeFileSync(
    path.join(projectDir, "pom.xml"),
    `<project xmlns="http://maven.apache.org/POM/4.0.0">
    <modelVersion>4.0.0</modelVersion>
    <groupId>decompiled.aetheride</groupId>
    <artifactId>${pluginName}</artifactId>
    <version>${pluginVersion}</version>
    <properties>
        <maven.compiler.source>${Math.min(21, jdk.major)}</maven.compiler.source>
        <maven.compiler.target>${Math.min(21, jdk.major)}</maven.compiler.target>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>
</project>
`,
    "utf8"
  );

  return scanProjectTree(projectDir);
}

module.exports = {
  scanJarForViruses,
  scanSourceProject,
  decompileClassFromJar,
  downloadCfrDecompiler,
  exportJarToProject,
  hasCfrDecompiler: (userDataDir) => fs.existsSync(getCfrPath(userDataDir))
};
