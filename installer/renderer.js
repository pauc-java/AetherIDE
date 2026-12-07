(function () {
  "use strict";
  const api = window.installerAPI;
  const STEP_IDS = ["stepWelcome", "stepConfig", "stepProgress", "stepDone"];

  function showStep(id) {
    document.querySelectorAll(".step").forEach((s) => s.classList.remove("active"));
    document.getElementById(id).classList.add("active");
    const idx = STEP_IDS.indexOf(id);
    document.querySelectorAll(".st-item").forEach((el) => {
      const n = Number(el.dataset.st);
      el.classList.toggle("active", n === idx);
      el.classList.toggle("done", n < idx);
      const dot = el.querySelector(".st-dot");
      if (dot) dot.textContent = n < idx ? "✓" : String(n + 1);
    });
    if (id === "stepDone") triggerFrostBurst();
  }

  document.getElementById("minBtn").addEventListener("click", () => api.minimize());
  document.getElementById("closeBtn").addEventListener("click", () => api.close());
  document.getElementById("finishCloseBtn").addEventListener("click", () => api.close());
  document.getElementById("launchNowBtn").addEventListener("click", () => api.launch());
  document.getElementById("openSiteWelcomeBtn").addEventListener("click", () => api.openSite && api.openSite());
  document.getElementById("openSiteDoneBtn").addEventListener("click", () => api.openSite && api.openSite());

  document.getElementById("toConfigBtn").addEventListener("click", () => showStep("stepConfig"));
  document.getElementById("backWelcomeBtn").addEventListener("click", () => showStep("stepWelcome"));

  // Interactive 3D tilt on Studio Logo Card
  const tiltWrap = document.getElementById("tiltCard");
  if (tiltWrap) {
    const card = tiltWrap.querySelector(".logo-card");
    tiltWrap.addEventListener("mousemove", (e) => {
      const r = tiltWrap.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 12}deg)`;
    });
    tiltWrap.addEventListener("mouseleave", () => {
      card.style.transform = "rotateY(0deg) rotateX(0deg)";
    });
  }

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

  function updateStageLog(percent) {
    const s1 = document.getElementById("slog1");
    const s2 = document.getElementById("slog2");
    const s3 = document.getElementById("slog3");
    const set = (el, state, text) => {
      el.className = `slog ${state}`;
      el.textContent = `${state === "done" ? "✓" : state === "active" ? "●" : "○"} ${text}`;
    };
    set(s1, percent >= 15 ? "done" : "active", "Проверка папки и прав записи");
    set(s2, percent >= 86 ? "done" : percent >= 15 ? "active" : "", "Загрузка и распаковка пакета AetherIDE v1.5.0 (Rust)");
    set(s3, percent >= 100 ? "done" : percent >= 86 ? "active" : "", "Создание ярлыков и регистрация в Windows");
  }

  api.onProgress(({ stage, percent, detail }) => {
    document.getElementById("progTitle").textContent = stage;
    document.getElementById("progDetail").textContent = detail || "";
    document.getElementById("progStageTag").textContent = percent >= 90 ? "Финализация" : percent >= 15 ? "Загрузка пакета" : "Подготовка";
    document.getElementById("progFill").style.width = `${percent}%`;
    document.getElementById("progPct").textContent = `${percent}%`;
    updateStageLog(percent);
  });

  async function runInstallation() {
    showStep("stepProgress");
    updateStageLog(5);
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

  // Ambient Snow + Frost Celebration Sparkles on Done
  const canvas = document.getElementById("snow");
  const ctx = canvas.getContext("2d");
  const w = (canvas.width = window.innerWidth);
  const h = (canvas.height = window.innerHeight);
  const flakes = Array.from({ length: 64 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: Math.random() * 2.1 + 0.6,
    vy: Math.random() * 0.65 + 0.2,
    vx: (Math.random() - 0.5) * 0.35,
    a: Math.random() * 0.45 + 0.2
  }));
  const sparks = [];

  function triggerFrostBurst() {
    const colors = ["#93c5fd", "#5b8def", "#e2e8f0", "#4ade80", "#818cf8"];
    for (let i = 0; i < 65; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = Math.random() * 4.2 + 1.5;
      sparks.push({
        x: w / 2,
        y: h * 0.38,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.4,
        life: 1,
        r: Math.random() * 3 + 1.4,
        color: colors[i % colors.length]
      });
    }
  }

  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy;
      f.x += f.vx + Math.sin(f.y * 0.014) * 0.18;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      if (f.x > w + 4) f.x = -4;
      if (f.x < -4) f.x = w + 4;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(219,234,254,${f.a})`;
      ctx.fill();
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.06;
      s.life -= 0.014;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = s.life;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
