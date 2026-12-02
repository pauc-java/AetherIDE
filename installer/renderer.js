(function () {
  "use strict";
  const api = window.installerAPI;

  function showStep(id) {
    document.querySelectorAll(".step").forEach((s) => s.classList.remove("active"));
    document.getElementById(id).classList.add("active");
  }

  document.getElementById("minBtn").addEventListener("click", () => api.minimize());
  document.getElementById("closeBtn").addEventListener("click", () => api.close());
  document.getElementById("finishCloseBtn").addEventListener("click", () => api.close());
  document.getElementById("launchNowBtn").addEventListener("click", () => api.launch());

  document.getElementById("toConfigBtn").addEventListener("click", () => showStep("stepConfig"));
  document.getElementById("backWelcomeBtn").addEventListener("click", () => showStep("stepWelcome"));

  const dirInput = document.getElementById("installDirInput");
  const freeText = document.getElementById("freeSpaceText");

  api.defaults().then((d) => {
    dirInput.value = d.programFilesDir;
    freeText.textContent = d.freeGB;
  });

  document.getElementById("browseBtn").addEventListener("click", async () => {
    const res = await api.pickDir();
    if (res) {
      dirInput.value = res.path;
      freeText.textContent = res.freeGB;
    }
  });

  api.onProgress(({ stage, percent, detail }) => {
    document.getElementById("progTitle").textContent = stage;
    document.getElementById("progDetail").textContent = detail || "";
    document.getElementById("progFill").style.width = `${percent}%`;
    document.getElementById("progPct").textContent = `${percent}%`;
  });

  async function runInstallation() {
    showStep("stepProgress");
    const errBox = document.getElementById("progError");
    const retryBtn = document.getElementById("retryBtn");
    errBox.classList.add("hidden");
    retryBtn.classList.add("hidden");

    try {
      const res = await api.run({
        installDir: dirInput.value.trim(),
        desktopShortcut: document.getElementById("chkDesktop").checked,
        startMenuShortcut: document.getElementById("chkStartMenu").checked,
        createProjectsDir: document.getElementById("chkProjects").checked
      });
      document.getElementById("donePathText").textContent = `Установлено в: ${res.installDir}`;
      const fb = document.getElementById("fallbackBanner");
      if (res.usedFallback) {
        fb.textContent = "Windows ограничил запись в Program Files без прав администратора — установка выполнена в локальную папку пользователя.";
        fb.classList.remove("hidden");
      } else {
        fb.classList.add("hidden");
      }
      showStep("stepDone");
    } catch (err) {
      errBox.textContent = `Ошибка установки: ${err.message}`;
      errBox.classList.remove("hidden");
      retryBtn.classList.remove("hidden");
    }
  }

  document.getElementById("startInstallBtn").addEventListener("click", runInstallation);
  document.getElementById("retryBtn").addEventListener("click", runInstallation);

  // Snow animation
  const canvas = document.getElementById("snow");
  const ctx = canvas.getContext("2d");
  const w = (canvas.width = window.innerWidth);
  const h = (canvas.height = window.innerHeight);
  const flakes = Array.from({ length: 48 }, () => ({
    x: Math.random() * w, y: Math.random() * h,
    r: Math.random() * 1.9 + 0.6, vy: Math.random() * 0.6 + 0.2, vx: (Math.random() - 0.5) * 0.3
  }));
  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy; f.x += f.vx;
      if (f.y > h) { f.y = -4; f.x = Math.random() * w; }
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(219,234,254,0.45)"; ctx.fill();
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
