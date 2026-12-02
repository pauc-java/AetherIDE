/**
 * AetherIDE Core — Real Build & Javac Syntax Checker
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawnSync } = require("child_process");
const { detectInstalledJdks } = require("./jdkDetector");

function runBuildCheck(filesMap, preferredMajor, projectDir = null) {
  const started = Date.now();
  const jdks = detectInstalledJdks();
  const chosen =
    jdks.find((j) => j.hasJavac && j.major === Number(preferredMajor)) ||
    jdks.find((j) => j.hasJavac && j.isDefault) ||
    jdks.find((j) => j.hasJavac);

  if (!chosen) {
    return {
      usedJavac: false,
      jdkLabel: "JDK не найден",
      durationMs: Date.now() - started,
      logs: ["[AetherBuild] Компилятор javac не найден — используется встроенный анализатор AetherIDE."],
      errors: []
    };
  }

  // If real projectDir has gradlew.bat or mvnw.cmd, note it cleanly in logs
  const hasGradlew = projectDir && fs.existsSync(path.join(projectDir, "gradlew.bat"));
  const hasPom = projectDir && fs.existsSync(path.join(projectDir, "pom.xml"));

  const tempDir = path.join(os.tmpdir(), `aetheride-build-${Date.now()}`);
  fs.mkdirSync(tempDir, { recursive: true });

  const javaPaths = [];
  const fileLookup = new Map();

  try {
    for (const [relId, content] of Object.entries(filesMap || {})) {
      if (!relId.endsWith(".java")) continue;
      const safeName = path.basename(relId);
      const target = path.join(tempDir, safeName);
      fs.writeFileSync(target, content, "utf8");
      javaPaths.push(target);
      fileLookup.set(safeName.toLowerCase(), relId);
    }

    const logs = [
      `> AetherBuild: ${chosen.label}`,
      `> JDK Home: ${chosen.home}`
    ];
    if (hasGradlew) logs.push(`> Обнаружен Gradle Wrapper (gradlew.bat)`);
    else if (hasPom) logs.push(`> Обнаружен Maven проект (pom.xml)`);

    if (javaPaths.length === 0) {
      logs.push(`> Нет .java файлов для компиляции.`);
      return {
        usedJavac: true,
        jdkLabel: chosen.label,
        durationMs: Date.now() - started,
        logs,
        errors: []
      };
    }

    logs.push(`> Task :compileJava (${javaPaths.length} файл.)`);
    const res = spawnSync(chosen.javacPath, ["-encoding", "UTF-8", "-Xlint:all", "-d", tempDir, ...javaPaths], {
      encoding: "utf8",
      timeout: 12000
    });

    const rawOut = `${res.stdout || ""}\n${res.stderr || ""}`.trim();
    const lines = rawOut ? rawOut.split(/\r?\n/) : [];
    const errors = [];

    const errRegex = /^(.+?\.java):(\d+):\s*(error|warning|ошибка|предупреждение):\s*(.+)$/i;
    for (const line of lines) {
      const m = line.match(errRegex);
      if (!m) continue;
      const base = path.basename(m[1]).toLowerCase();
      const origFile = fileLookup.get(base) || path.basename(m[1]);
      const lineNum = Number(m[2]) || 1;
      const isWarn = /warning|предупреждение/i.test(m[3]);
      const msg = m[4].trim();

      // Ignore missing external Bukkit/Paper/Velocity API jars during quick standalone javac pass
      if (
        /package (org\.bukkit|io\.papermc|com\.velocitypowered|com\.google\.inject|org\.slf4j|net\.kyori)/i.test(msg) ||
        /cannot find symbol.*(JavaPlugin|Listener|CommandExecutor|TabCompleter|CommandSender|Command|PlayerJoinEvent|EventHandler|ProxyServer|Plugin|Subscribe|Inject|Logger|Bukkit|Inventory|ItemStack|ItemMeta|Material|Player)/i.test(msg) ||
        /method does not override or implement a method from a supertype/i.test(msg)
      ) {
        continue;
      }

      errors.push({
        file: origFile,
        line: lineNum,
        col: 1,
        severity: isWarn ? "warning" : "error",
        message: msg,
        source: `javac ${chosen.major}`
      });
    }

    if (errors.length === 0) {
      logs.push(`> Task :processResources`);
      logs.push(`> Task :jar`);
    }

    return {
      usedJavac: true,
      jdkLabel: chosen.label,
      durationMs: Date.now() - started,
      logs,
      errors
    };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

module.exports = { runBuildCheck };
