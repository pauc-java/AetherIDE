/**
 * AetherIDE Core — GitHub Account Integration & Plugin Publisher
 * Supports both GitHub CLI (gh) and Personal Access Token (PAT) authentication.
 */
const fs = require("fs");
const path = require("path");
const https = require("https");
const { spawnSync } = require("child_process");

function getAuthStorePath(userDataDir) {
  return path.join(userDataDir, "github-auth.json");
}

function ghRequest(method, apiPath, token, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = https.request(
      {
        hostname: "api.github.com",
        path: apiPath,
        method,
        headers: {
          "User-Agent": "AetherIDE/1.0.0 (Aetherdev.pro)",
          Accept: "application/vnd.github+json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {})
        },
        timeout: 12000
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          let json = null;
          try {
            json = data ? JSON.parse(data) : {};
          } catch {
            json = { raw: data };
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(json);
          } else {
            reject(new Error(json.message || `GitHub API HTTP ${res.statusCode}`));
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Таймаут подключения к GitHub API"));
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function getGhCliToken() {
  try {
    const res = spawnSync("gh", ["auth", "token"], { encoding: "utf8", timeout: 4000 });
    if (res.status === 0 && res.stdout.trim()) return res.stdout.trim();
  } catch {
    // gh not available
  }
  return null;
}

function readStoredToken(userDataDir) {
  try {
    const p = getAuthStorePath(userDataDir);
    if (!fs.existsSync(p)) return null;
    const data = JSON.parse(fs.readFileSync(p, "utf8"));
    return data.token || null;
  } catch {
    return null;
  }
}

function saveStoredToken(userDataDir, token) {
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.writeFileSync(getAuthStorePath(userDataDir), JSON.stringify({ token }, null, 2), "utf8");
}

function clearStoredToken(userDataDir) {
  try {
    const p = getAuthStorePath(userDataDir);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  } catch {
    // ignore
  }
}

function resolveActiveToken(userDataDir) {
  const saved = readStoredToken(userDataDir);
  if (saved) return { token: saved, method: "token" };
  const cli = getGhCliToken();
  if (cli) return { token: cli, method: "gh-cli" };
  return { token: null, method: null };
}

async function getGitHubStatus(userDataDir) {
  const { token, method } = resolveActiveToken(userDataDir);
  if (!token) {
    return { connected: false, user: null, repos: [], method: null };
  }
  try {
    const user = await ghRequest("GET", "/user", token);
    const repos = await ghRequest("GET", "/user/repos?sort=updated&per_page=8", token).catch(() => []);
    return {
      connected: true,
      method,
      user: {
        login: user.login,
        name: user.name || user.login,
        avatarUrl: user.avatar_url,
        htmlUrl: user.html_url,
        publicRepos: user.public_repos
      },
      repos: Array.isArray(repos)
        ? repos.map((r) => ({
            name: r.name,
            fullName: r.full_name,
            private: r.private,
            url: r.html_url,
            updatedAt: r.updated_at
          }))
        : []
    };
  } catch (err) {
    return { connected: false, error: err.message, user: null, repos: [], method: null };
  }
}

async function connectWithToken(userDataDir, rawToken) {
  const token = String(rawToken || "").trim();
  if (!token) throw new Error("Введите GitHub Personal Access Token");
  const user = await ghRequest("GET", "/user", token);
  saveStoredToken(userDataDir, token);
  return getGitHubStatus(userDataDir);
}

function disconnectGitHub(userDataDir) {
  clearStoredToken(userDataDir);
  return { connected: false, user: null, repos: [] };
}

function runGit(cwd, args) {
  const res = spawnSync("git", args, { cwd, encoding: "utf8", timeout: 25000 });
  if (res.status !== 0) {
    throw new Error((res.stderr || res.stdout || `git ${args[0]} failed`).trim());
  }
  return (res.stdout || "").trim();
}

async function publishPluginRepo(userDataDir, options) {
  const {
    projectDir,
    repoName,
    description = "Minecraft plugin created with AetherIDE (Aetherdev.pro)",
    isPrivate = false,
    commitMessage = "feat: initial plugin commit via AetherIDE"
  } = options;

  if (!projectDir || !fs.existsSync(projectDir)) {
    throw new Error("Сначала создайте или откройте папку проекта на диске");
  }

  const { token } = resolveActiveToken(userDataDir);
  if (!token) throw new Error("Подключите GitHub аккаунт перед публикацией");

  const user = await ghRequest("GET", "/user", token);
  const cleanName = String(repoName || path.basename(projectDir)).replace(/[^A-Za-z0-9._-]/g, "-");

  // Ensure .gitignore & README.md exist in plugin folder
  const gitignorePath = path.join(projectDir, ".gitignore");
  if (!fs.existsSync(gitignorePath)) {
    fs.writeFileSync(gitignorePath, "build/\ntarget/\n.gradle/\n.idea/\n*.iml\n", "utf8");
  }
  const readmePath = path.join(projectDir, "README.md");
  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(
      readmePath,
      `# ${cleanName}\n\n${description}\n\n---\nСоздано в **AetherIDE** от студии [Aetherdev.pro](https://aetherdev.pro).\n`,
      "utf8"
    );
  }

  // Create repository on GitHub (or reuse if it already exists)
  let repoData;
  try {
    repoData = await ghRequest("POST", "/user/repos", token, {
      name: cleanName,
      description,
      private: Boolean(isPrivate),
      auto_init: false
    });
  } catch (err) {
    if (/already exists/i.test(err.message)) {
      repoData = await ghRequest("GET", `/repos/${user.login}/${cleanName}`, token);
    } else {
      throw err;
    }
  }

  // Initialize git & commit
  if (!fs.existsSync(path.join(projectDir, ".git"))) {
    runGit(projectDir, ["init"]);
  }
  // Ensure local git user is set if global isn't configured
  try {
    runGit(projectDir, ["config", "user.name"]);
  } catch {
    runGit(projectDir, ["config", "user.name", user.name || user.login]);
    runGit(projectDir, ["config", "user.email", `${user.login}@users.noreply.github.com`]);
  }

  runGit(projectDir, ["add", "."]);
  const statusOut = runGit(projectDir, ["status", "--porcelain"]);
  if (statusOut) {
    runGit(projectDir, ["commit", "-m", commitMessage]);
  }
  runGit(projectDir, ["branch", "-M", "main"]);

  // Push using tokenized URL temporarily, then store clean HTTPS remote without token!
  const cleanRemote = `https://github.com/${user.login}/${cleanName}.git`;
  const authRemote = `https://x-access-token:${token}@github.com/${user.login}/${cleanName}.git`;

  try {
    runGit(projectDir, ["remote", "remove", "origin"]);
  } catch {
    // no existing origin
  }
  runGit(projectDir, ["remote", "add", "origin", authRemote]);
  try {
    runGit(projectDir, ["push", "-u", "origin", "main", "--force"]);
  } finally {
    runGit(projectDir, ["remote", "set-url", "origin", cleanRemote]);
  }

  return {
    success: true,
    repoUrl: repoData.html_url || `https://github.com/${user.login}/${cleanName}`,
    fullName: `${user.login}/${cleanName}`
  };
}

async function commitAndPush(userDataDir, { projectDir, message = "update: changes from AetherIDE" }) {
  if (!projectDir || !fs.existsSync(path.join(projectDir, ".git"))) {
    throw new Error("Эта папка ещё не подключена к Git. Нажмите «Опубликовать на GitHub».");
  }
  const { token } = resolveActiveToken(userDataDir);
  runGit(projectDir, ["add", "."]);
  const statusOut = runGit(projectDir, ["status", "--porcelain"]);
  if (!statusOut) return { pushed: false, message: "Нет новых изменений для коммита." };
  runGit(projectDir, ["commit", "-m", message]);

  const originUrl = runGit(projectDir, ["remote", "get-url", "origin"]);
  if (token && originUrl.startsWith("https://github.com/")) {
    const authUrl = originUrl.replace("https://github.com/", `https://x-access-token:${token}@github.com/`);
    runGit(projectDir, ["remote", "set-url", "origin", authUrl]);
    try {
      runGit(projectDir, ["push"]);
    } finally {
      runGit(projectDir, ["remote", "set-url", "origin", originUrl]);
    }
  } else {
    runGit(projectDir, ["push"]);
  }
  return { pushed: true, message: "Изменения отправлены на GitHub!" };
}

module.exports = {
  getGitHubStatus,
  connectWithToken,
  disconnectGitHub,
  publishPluginRepo,
  commitAndPush
};
