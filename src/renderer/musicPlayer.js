/**
 * AetherIDE v2.0.0 — AetherWave ("Моя Волна") Built-in Lightweight Music Engine
 * Zero registration, ~0 KB footprint, works online (public coding streams),
 * offline (built-in Web Audio Lo-Fi synth), AND with your own local .mp3/.wav/.flac tracks!
 */
(function (global) {
  "use strict";

  const PRESET_WAVES = [
    {
      id: "lofi",
      title: "Моя волна: Зимний Lo-Fi",
      artist: "Groove Salad • Coding Chill",
      vibe: "lofi",
      color1: "#60a5fa",
      color2: "#a78bfa",
      url: "https://ice1.somafm.com/groovesalad-128-mp3",
      isStream: true
    },
    {
      id: "synthwave",
      title: "Synthwave & Retrowave",
      artist: "Nightride FM • Neon Drive",
      vibe: "synth",
      color1: "#38bdf8",
      color2: "#818cf8",
      url: "https://stream.nightride.fm/nightride.m4a",
      isStream: true
    },
    {
      id: "cyber",
      title: "Cyber & Hacker Focus",
      artist: "DEF CON Radio • Deep Code",
      vibe: "cyber",
      color1: "#22d3ee",
      color2: "#3b82f6",
      url: "https://ice1.somafm.com/defcon-128-mp3",
      isStream: true
    },
    {
      id: "vapor",
      title: "Vaporwave & Chillhop",
      artist: "SomaFM • Midnight Beats",
      vibe: "vapor",
      color1: "#93c5fd",
      color2: "#c084fc",
      url: "https://ice1.somafm.com/vaporwaves-128-mp3",
      isStream: true
    },
    {
      id: "ambient",
      title: "Космический Ambient",
      artist: "Drone Zone • Без отвлечений",
      vibe: "ambient",
      color1: "#7dd3fc",
      color2: "#6366f1",
      url: "https://ice1.somafm.com/dronezone-128-mp3",
      isStream: true
    },
    {
      id: "offline-synth",
      title: "Офлайн Волна (Генератор Lo-Fi)",
      artist: "AetherWave Synth • Работает без интернета",
      vibe: "offline",
      color1: "#93c5fd",
      color2: "#5b8def",
      url: null,
      isSynth: true
    }
  ];

  // Lightweight Built-in Web Audio Generative Lo-Fi Synth (zero audio files, 0 KB!)
  class OfflineLofiSynth {
    constructor() {
      this.ctx = null;
      this.gain = null;
      this.timer = null;
      this.running = false;
      this.volume = 0.45;
      this.step = 0;
    }

    start(vol) {
      if (this.running) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = (vol ?? this.volume) * 0.25;
      this.gain.connect(this.ctx.destination);
      this.running = true;

      const chords = [
        [220.0, 261.63, 329.63, 392.0],   // Am7
        [174.61, 220.0, 261.63, 329.63],  // Fmaj7
        [196.0, 246.94, 293.66, 392.0],   // G6
        [164.81, 196.0, 246.94, 293.66]   // Em7
      ];

      const playStep = () => {
        if (!this.running || !this.ctx) return;
        const now = this.ctx.currentTime;
        const chord = chords[this.step % chords.length];
        this.step++;

        for (const freq of chord) {
          const osc = this.ctx.createOscillator();
          const filter = this.ctx.createBiquadFilter();
          const env = this.ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, now);
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(680, now);

          env.gain.setValueAtTime(0.001, now);
          env.gain.exponentialRampToValueAtTime(0.18, now + 0.35);
          env.gain.exponentialRampToValueAtTime(0.001, now + 2.7);

          osc.connect(filter);
          filter.connect(env);
          env.connect(this.gain);
          osc.start(now);
          osc.stop(now + 2.75);
        }
      };

      playStep();
      this.timer = setInterval(playStep, 2800);
    }

    setVolume(v) {
      this.volume = v;
      if (this.gain && this.ctx) {
        this.gain.gain.setTargetAtTime(v * 0.25, this.ctx.currentTime, 0.08);
      }
    }

    stop() {
      this.running = false;
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      if (this.ctx) {
        try { this.ctx.close(); } catch {}
        this.ctx = null;
      }
    }
  }

  class AetherWavePlayer {
    constructor() {
      this.audio = new Audio();
      this.audio.crossOrigin = "anonymous";
      this.synth = new OfflineLofiSynth();
      this.tracks = [...PRESET_WAVES];
      this.currentIndex = 0;
      this.isPlaying = false;
      this.volume = 0.6;
      this.statusMsg = "Готов • без регистрации";
      this.listeners = new Set();
      this.phase = 0;

      this.audio.volume = this.volume;

      this.audio.addEventListener("playing", () => {
        this.isPlaying = true;
        this.statusMsg = this.getCurrent().isStream ? "Прямой эфир • без регистрации" : "Воспроизведение";
        this.emit();
      });

      this.audio.addEventListener("pause", () => {
        if (!this.synth.running) {
          this.isPlaying = false;
          this.statusMsg = "Пауза";
          this.emit();
        }
      });

      this.audio.addEventListener("ended", () => {
        this.next();
      });

      this.audio.addEventListener("error", () => {
        const cur = this.getCurrent();
        if (cur && cur.isStream) {
          // Seamless fallback to built-in offline synth if network blocks stream
          this.statusMsg = "Эфир недоступен — включена Офлайн-Волна";
          this.audio.pause();
          this.synth.start(this.volume);
          this.isPlaying = true;
          this.emit();
        }
      });
    }

    onChange(fn) {
      this.listeners.add(fn);
    }

    emit() {
      for (const fn of this.listeners) {
        try { fn(this.getState()); } catch {}
      }
    }

    getCurrent() {
      return this.tracks[this.currentIndex] || this.tracks[0];
    }

    getState() {
      const cur = this.getCurrent();
      return {
        tracks: this.tracks,
        currentIndex: this.currentIndex,
        current: cur,
        isPlaying: this.isPlaying,
        volume: this.volume,
        statusMsg: this.statusMsg,
        currentTime: this.audio.currentTime || 0,
        duration: Number.isFinite(this.audio.duration) ? this.audio.duration : 0
      };
    }

    addLocalTracks(newTracks) {
      if (!newTracks || !newTracks.length) return;
      const startIdx = this.tracks.length;
      for (const t of newTracks) {
        this.tracks.push({
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: t.title,
          artist: t.artist || "Мой трек",
          color1: "#38bdf8",
          color2: "#60a5fa",
          url: t.url,
          isLocal: true
        });
      }
      this.playIndex(startIdx);
    }

    playIndex(index) {
      if (index < 0 || index >= this.tracks.length) return;
      this.currentIndex = index;
      const track = this.getCurrent();
      this.synth.stop();
      this.audio.pause();

      if (track.isSynth) {
        this.synth.start(this.volume);
        this.isPlaying = true;
        this.statusMsg = "Офлайн синтез • 0 МБ трафика";
        this.emit();
        return;
      }

      this.statusMsg = "Подключение к волне...";
      this.isPlaying = true;
      this.emit();
      this.audio.src = track.url;
      this.audio.volume = this.volume;
      this.audio.play().catch(() => {
        this.statusMsg = "Автозапуск ограничен — нажмите ▶";
        this.isPlaying = false;
        this.emit();
      });
    }

    toggle() {
      const cur = this.getCurrent();
      if (this.isPlaying) {
        this.synth.stop();
        this.audio.pause();
        this.isPlaying = false;
        this.statusMsg = "Пауза";
        this.emit();
      } else {
        if (cur.isSynth) {
          this.synth.start(this.volume);
          this.isPlaying = true;
          this.statusMsg = "Офлайн синтез • 0 МБ трафика";
          this.emit();
        } else if (!this.audio.src || this.audio.src !== cur.url) {
          this.playIndex(this.currentIndex);
        } else {
          this.audio.play().catch(() => {});
        }
      }
    }

    next() {
      this.playIndex((this.currentIndex + 1) % this.tracks.length);
    }

    prev() {
      this.playIndex((this.currentIndex - 1 + this.tracks.length) % this.tracks.length);
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, Number(v)));
      this.audio.volume = this.volume;
      this.synth.setVolume(this.volume);
      this.emit();
    }

    drawWaveCanvas(canvas) {
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const cur = this.getCurrent();

      this.phase += this.isPlaying ? 0.045 : 0.01;
      ctx.clearRect(0, 0, w, h);

      // Yandex-Music-style glowing "Моя Волна" organic pulsing aura
      const baseR = Math.min(w, h) * 0.31;
      const layers = [
        { scale: 1.24, alpha: 0.16, color: cur.color2 || "#818cf8", speed: 1.0 },
        { scale: 1.08, alpha: 0.28, color: cur.color1 || "#60a5fa", speed: -1.3 },
        { scale: 0.92, alpha: 0.55, color: "#93c5fd", speed: 1.7 }
      ];

      for (const l of layers) {
        ctx.beginPath();
        const points = 48;
        for (let i = 0; i <= points; i++) {
          const ang = (i / points) * Math.PI * 2;
          const amp = this.isPlaying ? 7.5 : 2.2;
          const wave =
            Math.sin(ang * 3 + this.phase * l.speed) * amp +
            Math.cos(ang * 5 - this.phase * 1.4) * (amp * 0.5);
          const r = baseR * l.scale + wave;
          const x = cx + Math.cos(ang) * r;
          const y = cy + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = l.color;
        ctx.globalAlpha = l.alpha;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Equalizer bars below orb
      const bars = 22;
      const barW = (w - 36) / bars;
      for (let i = 0; i < bars; i++) {
        const energy = this.isPlaying
          ? 6 + Math.abs(Math.sin(this.phase * 2.1 + i * 0.55) * Math.cos(this.phase + i * 0.3)) * 22
          : 3;
        ctx.fillStyle = i % 2 === 0 ? "rgba(147,197,253,0.72)" : "rgba(91,141,239,0.58)";
        ctx.fillRect(18 + i * barW, h - energy - 4, Math.max(2, barW - 3), energy);
      }
    }
  }

  global.AetherWave = new AetherWavePlayer();
})(window);
