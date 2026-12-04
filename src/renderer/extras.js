/**
 * AetherIDE v1.3.0 — Studio Extras Engine (Aetherdev.pro)
 * Zero dependencies, works on Desktop (Windows/Linux/macOS) & Android!
 *  - Code Snapshot PNG Generator (Carbon/Ray.so-style Winter Glass Card)
 *  - Minecraft Server MOTD Live Renderer (& codes + &#HEX + Presets)
 *  - Mechanical Keyboard Web Audio Synthesizer (Off / Soft Thock / Ice Click)
 *  - Pomodoro Focus Bell & Coding Session Timer
 *  - Rotating Studio Promo Slides for Aetherdev.pro Banner
 *  - Paper/Spigot ItemStack Java Code Builder
 */
(function (global) {
  "use strict";

  // 1. Studio Promo Slides (rotating smooth banner content)
  const STUDIO_SLIDES = [
    {
      badge: "AETHERDEV.PRO • СТУДИЯ РАЗРАБОТКИ",
      text: "Заказать уникальный Minecraft плагин (Paper / Purpur / Velocity) с высокой оптимизацией",
      cta: "Заказать на aetherdev.pro"
    },
    {
      badge: "AETHERDEV.PRO • СБОРКИ И ЗАЩИТА",
      text: "Готовые сборки серверов, анти-дюп аудит, настройка прокси и защита от взлома под ключ",
      cta: "Смотреть услуги"
    },
    {
      badge: "AETHERDEV.PRO • ДИЗАЙН И ЛАУНЧЕРЫ",
      text: "Кастомные GUI-ресурспаки, оформление серверов, сайты и лаунчеры в едином стиле",
      cta: "Открыть aetherdev.pro"
    }
  ];

  // 2. Minecraft MOTD & Color Code Live HTML Parser (&0-&f, &l, &o, &n, &m, &#RRGGBB)
  const MC_COLORS = {
    "0": "#000000", "1": "#0000aa", "2": "#00aa00", "3": "#00aaaa",
    "4": "#aa0000", "5": "#aa00aa", "6": "#ffaa00", "7": "#aaaaaa",
    "8": "#555555", "9": "#5555ff", "a": "#55ff55", "b": "#55ffff",
    "c": "#ff5555", "d": "#ff55ff", "e": "#ffff55", "f": "#ffffff"
  };

  function escapeHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderMcMotdLine(raw) {
    let str = String(raw || "");
    let color = "#eef3fb";
    let bold = false;
    let italic = false;
    let under = false;
    let strike = false;
    let out = "";
    let i = 0;

    while (i < str.length) {
      if ((str[i] === "&" || str[i] === "§") && i + 1 < str.length) {
        if (str[i + 1] === "#" && /^#[0-9a-fA-F]{6}/.test(str.slice(i + 1, i + 8))) {
          color = str.slice(i + 1, i + 8);
          bold = italic = under = strike = false;
          i += 8;
          continue;
        }
        const code = str[i + 1].toLowerCase();
        if (MC_COLORS[code]) {
          color = MC_COLORS[code];
          bold = italic = under = strike = false;
          i += 2;
          continue;
        }
        if (code === "l") { bold = true; i += 2; continue; }
        if (code === "o") { italic = true; i += 2; continue; }
        if (code === "n") { under = true; i += 2; continue; }
        if (code === "m") { strike = true; i += 2; continue; }
        if (code === "r") { color = "#eef3fb"; bold = italic = under = strike = false; i += 2; continue; }
      }
      const style = `color:${color};${bold ? "font-weight:700;" : ""}${italic ? "font-style:italic;" : ""}${under || strike ? `text-decoration:${under ? "underline" : ""} ${strike ? "line-through" : ""};` : ""}`;
      out += `<span style="${style}">${escapeHtml(str[i])}</span>`;
      i++;
    }
    return out || "&nbsp;";
  }

  function toServerPropertiesMotd(line1, line2) {
    const conv = (s) => String(s || "").replace(/&([0-9a-flmnor])/gi, "\\u00A7$1");
    return `${conv(line1)}\\n${conv(line2)}`;
  }

  const MOTD_PRESETS = [
    {
      name: "❄ Зимний Aether",
      l1: "&#93c5fd&lAETHERDEV &8» &fЗимний сезон &b1.21.4 &7[Открытие!]",
      l2: "&#5b8def✦ &7Новые данжи, боссы и квесты • &faetherdev.pro"
    },
    {
      name: "⚔ Анархия / Гриф",
      l1: "&b&lFROST&f&lGRIEF &8| &eАнархия 1.21 &8• &aВайп сегодня!",
      l2: "&7Ивенты каждые 30 минут &8• &bСкидки 40% на сайте"
    },
    {
      name: "🌿 Выживание SMP",
      l1: "&a&lAETHER SMP &8— &fПриватное выживание без доната",
      l2: "&7Голосовой чат, кастомные чары и уютное комьюнити"
    }
  ];

  // 3. Mechanical Keyboard ASMR Web Audio Synth (0 KB!)
  let audioCtx = null;
  function getAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playKeySound(profile) {
    if (!profile || profile === "off") return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    if (profile === "thock") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(165 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.045);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } else if (profile === "ice") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(920 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.03);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    }
  }

  function playBellChime() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      g.gain.setValueAtTime(0.001, now + idx * 0.14);
      g.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.75);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.8);
    });
  }

  // 4. Code Snapshot PNG Generator (Carbon / Ray.so Winter Studio Card)
  function exportCodeSnapshotPng(codeText, fileName, projectName) {
    const rawLines = String(codeText || "").replace(/\r\n/g, "\n").split("\n").slice(0, 32);
    const maxChars = Math.max(38, ...rawLines.map((l) => l.length));
    const fontSize = 14;
    const lineH = 22;
    const padX = 48;
    const padY = 44;
    const winW = Math.min(1060, Math.max(580, Math.round(maxChars * 8.6) + 92));
    const winH = 52 + rawLines.length * lineH + 42;
    const canvasW = winW + padX * 2;
    const canvasH = winH + padY * 2 + 22;

    const canvas = document.createElement("canvas");
    canvas.width = canvasW * 2;
    canvas.height = canvasH * 2;
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);

    // Winter Aurora Background
    const bg = ctx.createLinearGradient(0, 0, canvasW, canvasH);
    bg.addColorStop(0, "#0b1326");
    bg.addColorStop(0.5, "#172a4f");
    bg.addColorStop(1, "#090f1d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Soft frost orbs
    const orb1 = ctx.createRadialGradient(canvasW * 0.18, canvasH * 0.15, 10, canvasW * 0.18, canvasH * 0.15, 280);
    orb1.addColorStop(0, "rgba(147,197,253,0.28)");
    orb1.addColorStop(1, "transparent");
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, canvasW, canvasH);

    const orb2 = ctx.createRadialGradient(canvasW * 0.85, canvasH * 0.85, 10, canvasW * 0.85, canvasH * 0.85, 260);
    orb2.addColorStop(0, "rgba(91,141,239,0.26)");
    orb2.addColorStop(1, "transparent");
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Rounded glass code window
    const rx = padX;
    const ry = padY;
    const r = 18;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.58)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.beginPath();
    ctx.roundRect(rx, ry, winW, winH, r);
    ctx.fillStyle = "rgba(9, 13, 23, 0.94)";
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.roundRect(rx, ry, winW, winH, r);
    ctx.strokeStyle = "rgba(191, 219, 254, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Window header dots (ice sapphire palette - no red!)
    const dotColors = ["#93c5fd", "#5b8def", "#64748b"];
    dotColors.forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(rx + 22 + i * 18, ry + 24, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    });

    // File title in window header
    ctx.font = '600 12.5px "Inter", sans-serif';
    ctx.fillStyle = "#cbd5e1";
    ctx.textAlign = "center";
    ctx.fillText(`${projectName || "AetherIDE"}  •  ${fileName || "Plugin.java"}`, rx + winW / 2, ry + 28);
    ctx.textAlign = "left";

    // Header separator
    ctx.beginPath();
    ctx.moveTo(rx + 1, ry + 44);
    ctx.lineTo(rx + winW - 1, ry + 44);
    ctx.strokeStyle = "rgba(191,219,254,0.1)";
    ctx.stroke();

    // Code lines with lightweight syntax coloring
    ctx.font = `500 ${fontSize}px "JetBrains Mono", Consolas, monospace`;
    const kwRe = /\b(public|private|protected|final|class|interface|extends|implements|void|return|new|import|package|if|else|for|while|static|boolean|int|double|String|var|val|fun|true|false|null)\b/g;

    rawLines.forEach((line, idx) => {
      const y = ry + 68 + idx * lineH;
      ctx.fillStyle = "#4b5f7e";
      ctx.fillText(String(idx + 1).padStart(2, " "), rx + 18, y);

      const trimmed = line.trim();
      if (trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*")) {
        ctx.fillStyle = "#64748b";
        ctx.fillText(line.slice(0, 115), rx + 52, y);
        return;
      }

      // Draw line token by token for clean colorization
      let cursorX = rx + 52;
      const tokens = line.slice(0, 115).split(/(\s+|"[^"]*"|@\w+|[(){}[\];,.])/);
      for (const tok of tokens) {
        if (!tok) continue;
        if (tok.startsWith('"') && tok.endsWith('"')) ctx.fillStyle = "#86efac";
        else if (tok.startsWith("@")) ctx.fillStyle = "#fcd34d";
        else if (kwRe.test(tok)) { ctx.fillStyle = "#93c5fd"; kwRe.lastIndex = 0; }
        else if (/^[A-Z][A-Za-z0-9_]*$/.test(tok)) ctx.fillStyle = "#cbd5e1";
        else ctx.fillStyle = "#e2e8f0";
        ctx.fillText(tok, cursorX, y);
        cursorX += ctx.measureText(tok).width;
      }
    });

    // Bottom Studio Watermark
    ctx.font = '600 11.5px "Inter", sans-serif';
    ctx.fillStyle = "rgba(191, 219, 254, 0.72)";
    ctx.textAlign = "right";
    ctx.fillText("❄ Создано в AetherIDE v1.3.0  •  aetherdev.pro", rx + winW - 4, ry + winH + 26);

    const dataUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${(fileName || "code").replace(/[^a-zA-Z0-9._-]/g, "_")}-aetheride.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    // Also try copying image to clipboard if browser/Electron supports it
    if (navigator.clipboard && window.ClipboardItem) {
      canvas.toBlob((blob) => {
        if (blob) navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).catch(() => {});
      });
    }
    return true;
  }

  // 5. ItemStack Java Code Builder (Paper / Spigot)
  function buildItemStackCode({ material, displayName, lore, cmd, glow }) {
    const mat = material || "DIAMOND_SWORD";
    const safeName = String(displayName || "Ледяной Клинок").replace(/"/g, '\\"');
    const safeLore = String(lore || "Эксклюзивный предмет Aetherdev.pro").replace(/"/g, '\\"');
    const cmdLine = Number(cmd) > 0 ? `        meta.setCustomModelData(${Number(cmd)});\n` : "";
    const glowLines = glow
      ? `        meta.addEnchant(Enchantment.UNBREAKING, 1, true);\n        meta.addItemFlags(ItemFlag.HIDE_ENCHANTS);\n`
      : "";
    return (
      `public ItemStack createCustomItem() {\n` +
      `    ItemStack item = new ItemStack(Material.${mat});\n` +
      `    ItemMeta meta = item.getItemMeta();\n` +
      `    if (meta != null) {\n` +
      `        meta.displayName(MiniMessage.miniMessage().deserialize("<gradient:#93c5fd:#5b8def>${safeName}</gradient>"));\n` +
      `        meta.lore(List.of(MiniMessage.miniMessage().deserialize("<gray>${safeLore}</gray>")));\n` +
      cmdLine +
      glowLines +
      `        item.setItemMeta(meta);\n` +
      `    }\n` +
      `    return item;\n` +
      `}\n`
    );
  }

  global.AetherExtras = {
    STUDIO_SLIDES,
    MOTD_PRESETS,
    renderMcMotdLine,
    toServerPropertiesMotd,
    playKeySound,
    playBellChime,
    exportCodeSnapshotPng,
    buildItemStackCode
  };
})(window);
