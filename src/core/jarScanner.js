/**
 * AetherIDE v2.0.0 Core — Real Minecraft Plugin Antivirus / Malware Scanner & Decompiler
 * - Scans .jar binary class constant pools & source files for Force-OP, Webhooks, RCE, Jar-Infection, Obfuscation
 * - Decompiles any .class inside a .jar using either downloaded CFR Java Decompiler (true Java source!)
 *   or built-in JDK javap disassembler (zero external deps!)
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const https = require("https");
const { spawnSync } = require("child_process");
const { detectInstalledJdks } = require("./jdkDetector");

const CFR_VERSION = "0.152";
const CFR_DOWNLOAD_URL = `https://github.com/leibnitz27/cfr/releases/download/${CFR_VERSION}/cfr-${CFR_VERSION}.jar`;

const MALWARE_RULES = [
  {
    id: "force-op",
    severity: "critical",
    weight: 35,
    title: "Подозрение на Force-OP бэкдор",
    regex: /\bsetOp\s*\(\s*true\s*\)|setOp\s*\(Z\)|dispatchCommand.*(?:\bop\b|\bpex\b|\blp\s+user)/i,
    desc: "Обнаружена принудительная выдача OP-прав или скрытое выполнение команды выдачи прав."
  },
  {
    id: "rce-exec",
    severity: "critical",
    weight: 40,
    title: "Удалённое выполнение команд ОС (RCE)",
    regex: /Runtime\.getRuntime\(\)\.exec|java\/lang\/Runtime.*exec|ProcessBuilder|javax\/script\/ScriptEngine/i,
    desc: "Плагин пытается запускать системные процессы ОС (cmd/bash/powershell) — крайне опасно для сервера."
  },
  {
    id: "webhook-stealer",
    severity: "high",
    weight: 28,
    title: "Скрытая отправка данных на Discord / Telegram",
    regex: /discord(?:app)?\.com\/api\/webhooks|api\.telegram\.org\/bot/i,
    desc: "Найден URL вебхука Discord или Telegram Bot API. Проверьте, не сливает ли плагин IP/пароли/логи."
  },
  {
    id: "jar-infection",
    severity: "critical",
    weight: 45,
    title: "Заражение других плагинов (Host-Infection / Fractureiser)",
    regex: /javassist|net\/bytebuddy|plugins\/.*\.jar.*ZipOutputStream|OpenOption.*plugins|files\.minecraft|skyrage/i,
    desc: "Признаки самораспространяющегося вируса, модифицирующего другие .jar файлы в папке /plugins."
  },
  {
    id: "remote-classloader",
    severity: "high",
    weight: 30,
    title: "Подгрузка удалённого кода (URLClassLoader / defineClass)",
    regex: /URLClassLoader|defineClass\s*\(|HttpURLConnection.*(?:\.jar|\.exe|\.sh)/i,
    desc: "Плагин может скачивать и запускать сторонний байткод прямо из интернета в обход проверки."
  },
  {
    id: "hidden-reflection",
    severity: "medium",
    weight: 14,
    title: "Динамическая рефлексия + Base64",
    regex: /Base64\.getDecoder|java\/util\/Base64/i,
    desc: "Использование декодирования Base64 (часто применяется для сокрытия ссылок и команд в коде)."
  },
  {
    id: "socket-backdoor",
    severity: "medium",
    weight: 18,
    title: "Прямое сетевое соединение (Socket / ServerSocket)",
    regex: /java\/net\/ServerSocket|new\s+ServerSocket\s*\(|new\s+Socket\s*\(/i,
    desc: "Открытие сырого TCP-сокета или порта — убедитесь, что это ожидаемое поведение плагина."
  }
];

function extractJarToTemp(jarPath) {
  const tmpDir = path.join(os.tmpdir(), `aether-jar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  fs.mkdirSync(tmpDir, { recursive: true });

  if (process.platform === "win32") {
    const escJar = jarPath.replace(/'/g, "''");
    const escOut = tmpDir.replace(/'/g, "''");
    const ps = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${escJar}', '${escOut}')`;
    const res = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", timeout: 20000 });
    if (res.status !== 0) throw new Error(res.stderr || "Не удалось распаковать JAR");
  } else {
    const res = spawnSync("python3", ["-c", "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])", jarPath, tmpDir], {
      encoding: "utf8",
      timeout: 20000
    });
    if (res.status !== 0) throw new Error(res.stderr || "Не удалось распаковать JAR");
  }
  return tmpDir;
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
  const tmpDir = extractJarToTemp(jarPath);
  const findings = [];
  let scannedFiles = 0;
  let totalClasses = 0;
  let obfuscatedClasses = 0;

  try {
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
                // Read latin1 to inspect JVM UTF-8 constant pool strings inside .class binaries!
                const raw = fs.readFileSync(full, "latin1");
                scanTextContents(rel, raw, findings);
              }
            } catch {
              // ignore unreadable entry
            }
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
        title: "Высокий уровень обфускации кода",
        desc: `Обфусцировано ${obfuscatedClasses} из ${totalClasses} классов — скрытые имена затрудняют ручной аудит.`,
        location: path.basename(jarPath)
      });
    }

    return buildScanReport(path.basename(jarPath), scannedFiles, findings, totalClasses);
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

function buildScanReport(targetName, scannedFiles, rawFindings, totalClasses = 0) {
  // Deduplicate same rule+location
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

  return {
    targetName,
    scannedFiles,
    totalClasses,
    riskScore,
    verdict,
    status,
    findings: findings.slice(0, 60)
  };
}

// -------------------- REAL DECOMPILER (CFR + JAVAP FALLBACK) --------------------
function getCfrPath(userDataDir) {
  return path.join(userDataDir, "tools", `cfr-${CFR_VERSION}.jar`);
}

function downloadCfrDecompiler(userDataDir) {
  const dest = getCfrPath(userDataDir);
  fs.mkdirSync(path.dirname(dest), { recursive: true });

  const download = (url, redirects = 6) =>
    new Promise((resolve, reject) => {
      if (redirects <= 0) return reject(new Error("Слишком много перенаправлений"));
      https
        .get(url, { headers: { "User-Agent": "AetherIDE/1.3.0" }, timeout: 25000 }, (res) => {
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            res.resume();
            return resolve(download(res.headers.location, redirects - 1));
          }
          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error(`HTTP ${res.statusCode}`));
          }
          const out = fs.createWriteStream(dest);
          res.pipe(out);
          out.on("finish", () => out.close(() => resolve({ installed: true, path: dest })));
          out.on("error", reject);
        })
        .on("error", reject);
    });

  return download(CFR_DOWNLOAD_URL);
}

function decompileClassFromJar(jarPath, classEntryName, userDataDir) {
  if (!jarPath || !fs.existsSync(jarPath)) throw new Error("JAR файл не найден");
  const jdks = detectInstalledJdks();
  const jdk = jdks.find((j) => j.isDefault) || jdks[0];
  if (!jdk) throw new Error("На ПК не найдена Java (JDK) для декомпиляции.");

  const cfrJar = getCfrPath(userDataDir);
  const classFqn = classEntryName.replace(/\.class$/i, "").replace(/[\\/]/g, ".");

  // 1. Prefer full true Java source decompilation via CFR if downloaded!
  if (fs.existsSync(cfrJar)) {
    const res = spawnSync(
      jdk.javaPath,
      ["-jar", cfrJar, jarPath, "--analyseas", "jar", classFqn, "--silent", "true"],
      { encoding: "utf8", timeout: 20000 }
    );
    if (res.status === 0 && res.stdout && res.stdout.trim().length > 10) {
      return {
        engine: `CFR ${CFR_VERSION} (Полный Java код)`,
        className: classFqn,
        hasCfr: true,
        code: res.stdout
      };
    }
  }

  // 2. Built-in JDK javap disassembler (always works offline with any installed JDK!)
  const binDir = path.dirname(jdk.javaPath);
  const javapBin = path.join(binDir, process.platform === "win32" ? "javap.exe" : "javap");
  if (!fs.existsSync(javapBin)) {
    throw new Error("Инструмент javap не найден. Нажмите «Скачать движок CFR» для полной декомпиляции Java.");
  }

  const res = spawnSync(javapBin, ["-cp", jarPath, "-p", "-c", classFqn], {
    encoding: "utf8",
    timeout: 15000
  });
  const output = (res.stdout || res.stderr || "").trim();
  return {
    engine: `JDK ${jdk.major} javap (Байткод + сигнатуры)`,
    className: classFqn,
    hasCfr: fs.existsSync(cfrJar),
    code:
      `// Декомпиляция класса: ${classFqn}\n` +
      `// Движок: JDK ${jdk.major} javap (нажмите «Скачать движок CFR» для 100% исходного Java кода)\n\n` +
      output
  };
}

module.exports = {
  scanJarForViruses,
  scanSourceProject,
  decompileClassFromJar,
  downloadCfrDecompiler,
  hasCfrDecompiler: (userDataDir) => fs.existsSync(getCfrPath(userDataDir))
};
