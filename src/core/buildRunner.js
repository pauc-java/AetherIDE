/**
 * AetherIDE v1.4.0 Core — REAL Minecraft Plugin .JAR Builder
 * No stubs! Actually compiles Java sources against real Spigot/Paper/Adventure SDKs
 * (auto-downloaded & cached from SpigotMC + Maven Central) and packages a real,
 * loadable Minecraft plugin .jar via JDK javac + jar (or runs system Gradle/Maven).
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const https = require("https");
const { spawn, spawnSync } = require("child_process");
const { detectInstalledJdks } = require("./jdkDetector");

const SDK_ARTIFACTS = [
  {
    name: "spigot-api-1.21.4.jar",
    urls: [
      "https://repo.codemc.io/repository/nms/org/spigotmc/spigot-api/1.21.4-R0.1-SNAPSHOT/spigot-api-1.21.4-R0.1-20250425.052153-78.jar",
      "https://hub.spigotmc.org/nexus/content/repositories/snapshots/org/spigotmc/spigot-api/1.21.4-R0.1-SNAPSHOT/spigot-api-1.21.4-R0.1-20250325.160956-56.jar"
    ]
  },
  {
    name: "bungeecord-chat-1.21.jar",
    url: "https://repo1.maven.org/maven2/net/md-5/bungeecord-chat/1.21-R0.1/bungeecord-chat-1.21-R0.1.jar"
  },
  {
    name: "adventure-api-4.17.0.jar",
    url: "https://repo1.maven.org/maven2/net/kyori/adventure-api/4.17.0/adventure-api-4.17.0.jar"
  },
  {
    name: "adventure-key-4.17.0.jar",
    url: "https://repo1.maven.org/maven2/net/kyori/adventure-key/4.17.0/adventure-key-4.17.0.jar"
  },
  {
    name: "adventure-text-minimessage-4.17.0.jar",
    url: "https://repo1.maven.org/maven2/net/kyori/adventure-text-minimessage/4.17.0/adventure-text-minimessage-4.17.0.jar"
  },
  {
    name: "adventure-text-serializer-legacy-4.17.0.jar",
    url: "https://repo1.maven.org/maven2/net/kyori/adventure-text-serializer-legacy/4.17.0/adventure-text-serializer-legacy-4.17.0.jar"
  },
  {
    name: "adventure-text-serializer-plain-4.17.0.jar",
    url: "https://repo1.maven.org/maven2/net/kyori/adventure-text-serializer-plain/4.17.0/adventure-text-serializer-plain-4.17.0.jar"
  },
  {
    name: "examination-api-1.3.0.jar",
    url: "https://repo1.maven.org/maven2/net/kyori/examination-api/1.3.0/examination-api-1.3.0.jar"
  },
  {
    name: "gson-2.11.0.jar",
    url: "https://repo1.maven.org/maven2/com/google/code/gson/gson/2.11.0/gson-2.11.0.jar"
  },
  {
    name: "guava-33.3.1-jre.jar",
    url: "https://repo1.maven.org/maven2/com/google/guava/guava/33.3.1-jre/guava-33.3.1-jre.jar"
  },
  {
    name: "snakeyaml-2.2.jar",
    url: "https://repo1.maven.org/maven2/org/yaml/snakeyaml/2.2/snakeyaml-2.2.jar"
  },
  {
    name: "annotations-24.1.0.jar",
    url: "https://repo1.maven.org/maven2/org/jetbrains/annotations/24.1.0/annotations-24.1.0.jar"
  }
];

function downloadFile(url, destPath, redirects = 5) {
  return new Promise((resolve, reject) => {
    if (redirects <= 0) return reject(new Error("Too many redirects"));
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const req = https.get(url, { headers: { "User-Agent": "AetherIDE-Build/1.4.0" }, timeout: 25000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return resolve(downloadFile(res.headers.location, destPath, redirects - 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      const tmp = `${destPath}.part`;
      const out = fs.createWriteStream(tmp);
      res.pipe(out);
      out.on("finish", () => {
        out.close(() => {
          fs.renameSync(tmp, destPath);
          resolve(destPath);
        });
      });
      out.on("error", (err) => {
        try { fs.unlinkSync(tmp); } catch {}
        reject(err);
      });
    });
    req.on("timeout", () => { req.destroy(); reject(new Error("timeout")); });
    req.on("error", reject);
  });
}

function getSdkDir(userDataDir) {
  return path.join(userDataDir || os.tmpdir(), "sdk-cache", "mc-1.21.4");
}

function getSdkStatus(userDataDir) {
  const dir = getSdkDir(userDataDir);
  let present = 0;
  for (const art of SDK_ARTIFACTS) {
    const p = path.join(dir, art.name);
    if (fs.existsSync(p) && fs.statSync(p).size > 1024) present++;
  }
  return {
    ready: present === SDK_ARTIFACTS.length,
    present,
    total: SDK_ARTIFACTS.length,
    sdkDir: dir
  };
}

async function ensureMinecraftSdk(userDataDir, onLog = () => {}) {
  const dir = getSdkDir(userDataDir);
  fs.mkdirSync(dir, { recursive: true });
  const jarPaths = [];

  for (let i = 0; i < SDK_ARTIFACTS.length; i++) {
    const art = SDK_ARTIFACTS[i];
    const dest = path.join(dir, art.name);
    if (!fs.existsSync(dest) || fs.statSync(dest).size < 1024) {
      onLog(`[SDK ${i + 1}/${SDK_ARTIFACTS.length}] Загрузка ${art.name}...`);
      const candidates = art.urls || [art.url];
      let downloaded = false;
      for (const u of candidates) {
        try {
          await downloadFile(u, dest);
          downloaded = true;
          break;
        } catch (err) {
          onLog(`[SDK] Зеркало не ответило (${err.message}), пробую следующее...`);
        }
      }
      if (!downloaded) {
        onLog(`[SDK] Предупреждение: не удалось загрузить ${art.name}`);
      }
    }
    if (fs.existsSync(dest) && fs.statSync(dest).size > 512) {
      jarPaths.push(dest);
    }
  }
  return jarPaths;
}

function detectBuildTools(projectDir) {
  const checkCmd = (cmd) => {
    try {
      const r = spawnSync(cmd, ["--version"], { encoding: "utf8", timeout: 4000, shell: process.platform === "win32" });
      return r.status === 0;
    } catch { return false; }
  };
  const hasGradleWrapper = Boolean(
    projectDir && (fs.existsSync(path.join(projectDir, "gradlew.bat")) || fs.existsSync(path.join(projectDir, "gradlew")))
  );
  const hasMavenWrapper = Boolean(
    projectDir && (fs.existsSync(path.join(projectDir, "mvnw.cmd")) || fs.existsSync(path.join(projectDir, "mvnw")))
  );
  return {
    hasGradleWrapper,
    hasMavenWrapper,
    hasSystemGradle: checkCmd("gradle"),
    hasSystemMaven: checkCmd("mvn")
  };
}

function parsePluginMeta(filesMap, projectDir) {
  let name = projectDir ? path.basename(projectDir) : "AetherPlugin";
  let version = "1.0.0";
  for (const [id, content] of Object.entries(filesMap || {})) {
    if (/(?:^|\/)(?:plugin|paper-plugin)\.yml$/i.test(id)) {
      const mName = String(content).match(/^name:\s*['"]?([A-Za-z0-9._-]+)['"]?/m);
      const mVer = String(content).match(/^version:\s*['"]?([A-Za-z0-9._-]+)['"]?/m);
      if (mName) name = mName[1];
      if (mVer) version = mVer[1];
      break;
    }
  }
  return { name: name.replace(/[^A-Za-z0-9._-]/g, ""), version: version.replace(/[^A-Za-z0-9._-]/g, "") };
}

function parseJavacErrors(rawOut, fileLookup) {
  const lines = rawOut ? rawOut.split(/\r?\n/) : [];
  const errors = [];
  const errRegex = /^(.+?\.java):(\d+):\s*(error|warning|ошибка|предупреждение):\s*(.+)$/i;

  for (const line of lines) {
    const m = line.match(errRegex);
    if (!m) continue;
    const normPath = m[1].replace(/\\/g, "/").toLowerCase();
    let origFile = null;
    for (const [k, v] of fileLookup.entries()) {
      if (normPath.endsWith(k)) { origFile = v; break; }
    }
    origFile = origFile || path.basename(m[1]);
    const isWarn = /warning|предупреждение/i.test(m[3]);
    errors.push({
      file: origFile,
      line: Number(m[2]) || 1,
      col: 1,
      severity: isWarn ? "warning" : "error",
      message: m[4].trim(),
      source: "javac"
    });
  }
  return errors;
}

function findNewestJar(dir) {
  if (!dir || !fs.existsSync(dir)) return null;
  const jars = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".jar") && !/(?:-sources|-javadoc|original-)/i.test(f))
    .map((f) => {
      const full = path.join(dir, f);
      return { full, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
  return jars.length ? jars[0].full : null;
}

function runExternalBuild(cmd, args, cwd, jdkHome, onLog) {
  return new Promise((resolve) => {
    const env = { ...process.env };
    if (jdkHome) {
      env.JAVA_HOME = jdkHome;
      env.PATH = `${path.join(jdkHome, "bin")}${path.delimiter}${env.PATH || ""}`;
    }
    const child = spawn(cmd, args, { cwd, env, shell: process.platform === "win32", windowsHide: true });
    let combined = "";
    const push = (chunk) => {
      const txt = chunk.toString("utf8");
      combined += txt;
      for (const ln of txt.split(/\r?\n/)) {
        if (ln.trim()) onLog(ln);
      }
    };
    child.stdout.on("data", push);
    child.stderr.on("data", push);
    child.on("close", (code) => resolve({ code, output: combined }));
    child.on("error", (err) => resolve({ code: 1, output: err.message }));
  });
}

async function runRealPluginBuild({
  filesMap,
  preferredMajor,
  projectDir = null,
  buildMode = "auto", // "auto" | "aether" | "gradle" | "maven"
  extraJars = [],
  userDataDir = null,
  onLog = () => {}
}) {
  const started = Date.now();
  const logs = [];
  const emit = (line) => {
    logs.push(line);
    try { onLog(line); } catch {}
  };

  const jdks = detectInstalledJdks();
  const chosen =
    jdks.find((j) => j.hasJavac && j.major === Number(preferredMajor)) ||
    jdks.find((j) => j.hasJavac && j.isDefault) ||
    jdks.find((j) => j.hasJavac);

  if (!chosen) {
    emit("[AetherBuild] Ошибка: на ПК не найден JDK с компилятором javac. Установите JDK 17 или JDK 21 (Adoptium Temurin).");
    return {
      success: false,
      usedJavac: false,
      jdkLabel: "JDK не найден",
      durationMs: Date.now() - started,
      logs,
      errors: [],
      outputJarPath: null
    };
  }

  emit(`> AetherBuild v1.5 • JDK: ${chosen.label}`);
  emit(`> JAVA_HOME: ${chosen.home}`);

  // 1. Optional External Gradle / Maven real build if explicitly requested or wrapper exists
  const tools = detectBuildTools(projectDir);
  if (projectDir && buildMode === "gradle" && (tools.hasGradleWrapper || tools.hasSystemGradle)) {
    const cmd = tools.hasGradleWrapper
      ? (process.platform === "win32" ? path.join(projectDir, "gradlew.bat") : "./gradlew")
      : "gradle";
    emit(`> Запуск реальной сборки Gradle: ${cmd} build --no-daemon`);
    const res = await runExternalBuild(cmd, ["build", "--no-daemon"], projectDir, chosen.home, emit);
    const outJar = findNewestJar(path.join(projectDir, "build", "libs"));
    const errors = parseJavacErrors(res.output, new Map());
    const ok = res.code === 0 && Boolean(outJar);
    if (ok) emit(`✓ JAR собран (Gradle): ${outJar}`);
    return {
      success: ok,
      engine: "Gradle",
      usedJavac: true,
      jdkLabel: chosen.label,
      durationMs: Date.now() - started,
      logs,
      errors,
      outputJarPath: outJar,
      outputJarSizeKB: outJar ? Math.max(1, Math.round(fs.statSync(outJar).size / 1024)) : 0
    };
  }

  if (projectDir && buildMode === "maven" && (tools.hasMavenWrapper || tools.hasSystemMaven)) {
    const cmd = tools.hasMavenWrapper
      ? (process.platform === "win32" ? path.join(projectDir, "mvnw.cmd") : "./mvnw")
      : "mvn";
    emit(`> Запуск реальной сборки Maven: ${cmd} package -DskipTests`);
    const res = await runExternalBuild(cmd, ["package", "-DskipTests"], projectDir, chosen.home, emit);
    const outJar = findNewestJar(path.join(projectDir, "target"));
    const errors = parseJavacErrors(res.output, new Map());
    const ok = res.code === 0 && Boolean(outJar);
    if (ok) emit(`✓ JAR собран (Maven): ${outJar}`);
    return {
      success: ok,
      engine: "Maven",
      usedJavac: true,
      jdkLabel: chosen.label,
      durationMs: Date.now() - started,
      logs,
      errors,
      outputJarPath: outJar,
      outputJarSizeKB: outJar ? Math.max(1, Math.round(fs.statSync(outJar).size / 1024)) : 0
    };
  }

  // 2. Built-in REAL AetherBuild Compiler (JDK javac + real Minecraft SDK + jar cf!)
  const sdkJars = await ensureMinecraftSdk(userDataDir, emit);
  const cpList = [...sdkJars];

  // Include any local project libs/*.jar automatically
  if (projectDir && fs.existsSync(path.join(projectDir, "libs"))) {
    for (const f of fs.readdirSync(path.join(projectDir, "libs"))) {
      if (f.toLowerCase().endsWith(".jar")) cpList.push(path.join(projectDir, "libs", f));
    }
  }
  for (const j of extraJars || []) {
    if (j && fs.existsSync(j)) cpList.push(j);
  }

  const workDir = path.join(os.tmpdir(), `aether-realbuild-${Date.now()}`);
  const srcOut = path.join(workDir, "src");
  const clsOut = path.join(workDir, "classes");
  fs.mkdirSync(srcOut, { recursive: true });
  fs.mkdirSync(clsOut, { recursive: true });

  const javaPaths = [];
  const fileLookup = new Map();
  let resourceCount = 0;

  try {
    // Write sources preserving package directories AND copy real resources
    for (const [relId, content] of Object.entries(filesMap || {})) {
      const cleanRel = relId.replace(/\\/g, "/");
      if (cleanRel.endsWith(".java")) {
        const pkgMatch = String(content).match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m);
        const subDir = pkgMatch ? pkgMatch[1].replace(/\./g, "/") : "";
        const fileName = path.basename(cleanRel);
        const dest = path.join(srcOut, subDir, fileName);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, content, "utf8");
        javaPaths.push(dest);
        fileLookup.set(path.join(subDir, fileName).replace(/\\/g, "/").toLowerCase(), relId);
      } else if (
        cleanRel.startsWith("src/main/resources/") ||
        /^(?:plugin|paper-plugin|bungee|velocity-plugin|config|messages)\.ya?ml$/i.test(path.basename(cleanRel))
      ) {
        const resRel = cleanRel.startsWith("src/main/resources/")
          ? cleanRel.slice("src/main/resources/".length)
          : path.basename(cleanRel);
        const dest = path.join(clsOut, resRel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, content, "utf8");
        resourceCount++;
      }
    }

    if (javaPaths.length === 0) {
      emit("> Нет .java файлов для компиляции.");
      return {
        success: false,
        engine: "AetherBuild",
        usedJavac: true,
        jdkLabel: chosen.label,
        durationMs: Date.now() - started,
        logs,
        errors: [],
        outputJarPath: null
      };
    }

    // Write javac @sources.txt argument file
    const argFile = path.join(workDir, "sources.txt");
    fs.writeFileSync(argFile, javaPaths.map((p) => `"${p.replace(/\\/g, "/")}"`).join("\n"), "utf8");

    const releaseTarget = Math.min(chosen.major, Number(preferredMajor) || 21);
    const javacArgs = [
      "-encoding", "UTF-8",
      "--release", String(releaseTarget >= 8 ? releaseTarget : chosen.major),
      "-d", clsOut
    ];
    if (cpList.length) {
      javacArgs.push("-cp", cpList.join(path.delimiter));
    }
    javacArgs.push(`@${argFile}`);

    emit(`> Компиляция Java (${javaPaths.length} файл., SDK: ${cpList.length} библ., target Java ${releaseTarget})...`);
    const cRes = spawnSync(chosen.javacPath, javacArgs, { encoding: "utf8", timeout: 30000 });
    const rawOut = `${cRes.stdout || ""}\n${cRes.stderr || ""}`.trim();
    const errors = parseJavacErrors(rawOut, fileLookup);
    const hardErrors = errors.filter((e) => e.severity === "error");

    if (cRes.status !== 0 || hardErrors.length > 0) {
      emit(`✗ Ошибка компиляции javac (ошибок: ${hardErrors.length || 1}):`);
      for (const ln of rawOut.split(/\r?\n/).slice(0, 20)) {
        if (ln.trim()) emit(`  ${ln}`);
      }
      return {
        success: false,
        engine: "AetherBuild (JDK javac)",
        usedJavac: true,
        jdkLabel: chosen.label,
        durationMs: Date.now() - started,
        logs,
        errors,
        outputJarPath: null
      };
    }

    // Write META-INF/MANIFEST.MF
    const meta = parsePluginMeta(filesMap, projectDir);
    const mfDir = path.join(clsOut, "META-INF");
    fs.mkdirSync(mfDir, { recursive: true });
    fs.writeFileSync(
      path.join(mfDir, "MANIFEST.MF"),
      `Manifest-Version: 1.0\r\nCreated-By: AetherIDE 1.4.0 (Aetherdev.pro)\r\nImplementation-Title: ${meta.name}\r\nImplementation-Version: ${meta.version}\r\n\r\n`,
      "utf8"
    );

    // Count compiled .class files
    let compiledClassesCount = 0;
    const countClasses = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (e.isDirectory()) countClasses(path.join(d, e.name));
        else if (e.name.endsWith(".class")) compiledClassesCount++;
      }
    };
    countClasses(clsOut);
    emit(`> Скомпилировано .class файлов: ${compiledClassesCount}, ресурсов: ${resourceCount}`);

    // Package real .jar using JDK jar tool
    const jarBin = path.join(path.dirname(chosen.javacPath), process.platform === "win32" ? "jar.exe" : "jar");
    const outDir = projectDir
      ? path.join(projectDir, "target")
      : path.join(userDataDir || os.tmpdir(), "builds");
    fs.mkdirSync(outDir, { recursive: true });
    const outputJarPath = path.join(outDir, `${meta.name}-${meta.version}.jar`);

    emit(`> Упаковка плагина: ${path.basename(outputJarPath)}...`);
    const jRes = spawnSync(jarBin, ["cfm", outputJarPath, path.join(mfDir, "MANIFEST.MF"), "-C", clsOut, "."], {
      encoding: "utf8",
      timeout: 20000
    });
    if (jRes.status !== 0 || !fs.existsSync(outputJarPath)) {
      emit(`✗ Ошибка упаковки jar: ${jRes.stderr || "jar tool failed"}`);
      return {
        success: false,
        engine: "AetherBuild (JDK jar)",
        usedJavac: true,
        jdkLabel: chosen.label,
        durationMs: Date.now() - started,
        logs,
        errors,
        outputJarPath: null
      };
    }

    const sizeKB = Math.max(1, Math.round(fs.statSync(outputJarPath).size / 1024));
    emit(`✓ BUILD SUCCESSFUL за ${((Date.now() - started) / 1000).toFixed(2)}с!`);
    emit(`✓ Готовый плагин: ${outputJarPath} (${sizeKB} КБ)`);

    return {
      success: true,
      engine: "AetherBuild (Real JAR)",
      usedJavac: true,
      jdkLabel: chosen.label,
      durationMs: Date.now() - started,
      logs,
      errors,
      compiledClassesCount,
      resourceCount,
      outputJarPath,
      outputJarSizeKB: sizeKB
    };
  } finally {
    try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
  }
}

module.exports = {
  runRealPluginBuild,
  ensureMinecraftSdk,
  getSdkStatus,
  detectBuildTools
};
