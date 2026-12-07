/**
 * AetherIDE v1.4.0 — AetherMusic Player Engine
 * - 105 curated popular TikTok & YouTube chart tracks (5 categories)
 * - Real-time online search for ANY song (Deezer / iTunes API, zero registration)
 * - 24/7 Live Radio streams (Phonk, TikTok Hits, Rap, Russian Pop, Gaming)
 * - Local audio files (.mp3 / .wav / .ogg / .flac)
 * - Seek bar, HD album covers, auto-next, volume & status bar mini-player
 */
(function (global) {
  "use strict";

  const HIT_CATALOG = [
    // === 🔥 TIKTOK ВИРУСНЫЕ (25) ===
    { title: "METAMORPHOSIS", artist: "INTERWORLD", cat: "tiktok" },
    { title: "Murder In My Mind", artist: "Kordhell", cat: "tiktok" },
    { title: "Close Eyes", artist: "DVRST", cat: "tiktok" },
    { title: "NEON BLADE", artist: "MoonDeity", cat: "tiktok" },
    { title: "Kerosene", artist: "Crystal Castles", cat: "tiktok" },
    { title: "The Perfect Girl", artist: "Mareux", cat: "tiktok" },
    { title: "Dark Beach", artist: "Pastel Ghost", cat: "tiktok" },
    { title: "Black Out Days", artist: "Phantogram", cat: "tiktok" },
    { title: "Sweater Weather", artist: "The Neighbourhood", cat: "tiktok" },
    { title: "505", artist: "Arctic Monkeys", cat: "tiktok" },
    { title: "BIRDS OF A FEATHER", artist: "Billie Eilish", cat: "tiktok" },
    { title: "Espresso", artist: "Sabrina Carpenter", cat: "tiktok" },
    { title: "Beautiful Things", artist: "Benson Boone", cat: "tiktok" },
    { title: "MILLION DOLLAR BABY", artist: "Tommy Richman", cat: "tiktok" },
    { title: "i like the way you kiss me", artist: "Artemas", cat: "tiktok" },
    { title: "Gata Only", artist: "FloyyMenor", cat: "tiktok" },
    { title: "Die With A Smile", artist: "Lady Gaga Bruno Mars", cat: "tiktok" },
    { title: "APT.", artist: "ROSE Bruno Mars", cat: "tiktok" },
    { title: "greedy", artist: "Tate McRae", cat: "tiktok" },
    { title: "FE!N", artist: "Travis Scott", cat: "tiktok" },
    { title: "Sky", artist: "Playboi Carti", cat: "tiktok" },
    { title: "Doja", artist: "Central Cee", cat: "tiktok" },
    { title: "Kill Bill", artist: "SZA", cat: "tiktok" },
    { title: "Lose Control", artist: "Teddy Swims", cat: "tiktok" },
    { title: "Blinding Lights", artist: "The Weeknd", cat: "tiktok" },

    // === ⚡ PHONK & EDIT (22) ===
    { title: "Live Another Day", artist: "Kordhell", cat: "phonk" },
    { title: "Scopin", artist: "Kordhell", cat: "phonk" },
    { title: "Dream Space", artist: "DVRST", cat: "phonk" },
    { title: "Disaster", artist: "KSLV Noh", cat: "phonk" },
    { title: "Why Not", artist: "Ghostface Playa", cat: "phonk" },
    { title: "Sahara", artist: "Hensonn", cat: "phonk" },
    { title: "North Memphis", artist: "Pharmacist", cat: "phonk" },
    { title: "GTG", artist: "Freddie Dredd", cat: "phonk" },
    { title: "Phonky Town", artist: "PlayaPhonk", cat: "phonk" },
    { title: "COWBELL WARRIOR!", artist: "SXMPRA", cat: "phonk" },
    { title: "WARNING", artist: "MC ORSEN", cat: "phonk" },
    { title: "PRINCE OF DARKNESS", artist: "SHADXWBXRN", cat: "phonk" },
    { title: "GigaChad Theme", artist: "g3ox_em", cat: "phonk" },
    { title: "ODIUM", artist: "LXST CXNTURY", cat: "phonk" },
    { title: "SUICIDE YEAR", artist: "WEEDMANE", cat: "phonk" },
    { title: "Kill Yourself Part III", artist: "$uicideboy$", cat: "phonk" },
    { title: "WAKE UP!", artist: "MoonDeity", cat: "phonk" },
    { title: "Vendetta!", artist: "MUPP", cat: "phonk" },
    { title: "SLAY!", artist: "Eternxlkz", cat: "phonk" },
    { title: "FUNK DO BOUNCE", artist: "Ariis", cat: "phonk" },
    { title: "RAPTURE", artist: "INTERWORLD", cat: "phonk" },
    { title: "IN THE CLUB", artist: "Mishashi Sensei", cat: "phonk" },

    // === 🎧 YOUTUBE ТОП ХИТЫ (22) ===
    { title: "Believer", artist: "Imagine Dragons", cat: "youtube" },
    { title: "Faded", artist: "Alan Walker", cat: "youtube" },
    { title: "Alone", artist: "Marshmello", cat: "youtube" },
    { title: "Mockingbird", artist: "Eminem", cat: "youtube" },
    { title: "Without Me", artist: "Eminem", cat: "youtube" },
    { title: "Numb", artist: "Linkin Park", cat: "youtube" },
    { title: "In the End", artist: "Linkin Park", cat: "youtube" },
    { title: "Flashing Lights", artist: "Kanye West", cat: "youtube" },
    { title: "Not Like Us", artist: "Kendrick Lamar", cat: "youtube" },
    { title: "God's Plan", artist: "Drake", cat: "youtube" },
    { title: "Superhero", artist: "Metro Boomin", cat: "youtube" },
    { title: "Mask Off", artist: "Future", cat: "youtube" },
    { title: "Circles", artist: "Post Malone", cat: "youtube" },
    { title: "Starboy", artist: "The Weeknd", cat: "youtube" },
    { title: "Save Your Tears", artist: "The Weeknd", cat: "youtube" },
    { title: "Levitating", artist: "Dua Lipa", cat: "youtube" },
    { title: "Viva La Vida", artist: "Coldplay", cat: "youtube" },
    { title: "Counting Stars", artist: "OneRepublic", cat: "youtube" },
    { title: "Stressed Out", artist: "Twenty One Pilots", cat: "youtube" },
    { title: "The Search", artist: "NF", cat: "youtube" },
    { title: "In Da Club", artist: "50 Cent", cat: "youtube" },
    { title: "Still D.R.E.", artist: "Dr. Dre", cat: "youtube" },

    // === 🇷🇺 RU / СНГ ЧАРТ (20) ===
    { title: "I Got Love", artist: "Miyagi", cat: "ru" },
    { title: "Minor", artist: "Miyagi Andy Panda", cat: "ru" },
    { title: "Kosandra", artist: "Miyagi Andy Panda", cat: "ru" },
    { title: "Asphalt 8", artist: "MACAN", cat: "ru" },
    { title: "IVL", artist: "MACAN", cat: "ru" },
    { title: "Сансара", artist: "Баста", cat: "ru" },
    { title: "Это любовь", artist: "Скриптонит", cat: "ru" },
    { title: "Положение", artist: "Скриптонит", cat: "ru" },
    { title: "Cadillac", artist: "MORGENSHTERN", cat: "ru" },
    { title: "Gimme The Loot", artist: "Big Baby Tape", cat: "ru" },
    { title: "Дежавю", artist: "kizaru", cat: "ru" },
    { title: "Lost Angeles", artist: "FRIENDLY THUG 52 NGG", cat: "ru" },
    { title: "Я плачу", artist: "A.V.G", cat: "ru" },
    { title: "Ты и я", artist: "Xcho", cat: "ru" },
    { title: "Комета", artist: "JONY", cat: "ru" },
    { title: "Дорога дальняя", artist: "Jakone", cat: "ru" },
    { title: "Сияй", artist: "Ramil'", cat: "ru" },
    { title: "Отпускай", artist: "Три дня дождя", cat: "ru" },
    { title: "Godzilla", artist: "BEARWOLF", cat: "ru" },
    { title: "Малиновая лада", artist: "GAYAZOV$ BROTHER$", cat: "ru" },

    // === 🎮 GAMING & NIGHT DRIVE (16) ===
    { title: "MEGALOVANIA", artist: "Toby Fox", cat: "gaming" },
    { title: "Sweden", artist: "C418", cat: "gaming" },
    { title: "Subwoofer Lullaby", artist: "C418", cat: "gaming" },
    { title: "Pigstep", artist: "Lena Raine", cat: "gaming" },
    { title: "Resonance", artist: "HOME", cat: "gaming" },
    { title: "Nightcall", artist: "Kavinsky", cat: "gaming" },
    { title: "Midnight City", artist: "M83", cat: "gaming" },
    { title: "Around the World", artist: "Daft Punk", cat: "gaming" },
    { title: "Get Lucky", artist: "Daft Punk", cat: "gaming" },
    { title: "Ghosts 'n' Stuff", artist: "deadmau5", cat: "gaming" },
    { title: "Shelter", artist: "Porter Robinson", cat: "gaming" },
    { title: "Sky High", artist: "Elektronomia", cat: "gaming" },
    { title: "The Spectre", artist: "Alan Walker", cat: "gaming" },
    { title: "Candyland", artist: "Tobu", cat: "gaming" },
    { title: "Unity", artist: "TheFatRat", cat: "gaming" },
    { title: "Nekozilla", artist: "Different Heaven", cat: "gaming" }
  ].map((t, idx) => ({
    id: `hit-${idx + 1}`,
    ...t,
    cover: "",
    streamUrl: null,
    source: "Чарт"
  }));

  const RADIO_TAGS = [
    { tag: "phonk", label: "⚡ Phonk 24/7" },
    { tag: "hits", label: "🔥 Топ Хиты" },
    { tag: "hiphop", label: "🎧 Rap / Trap" },
    { tag: "russian", label: "🇷🇺 RU Хиты" },
    { tag: "lofi", label: "🌙 Lo-Fi" }
  ];

  // Android / Web direct search fallback (iTunes + RadioBrowser support open fetch)
  async function webSearchTracks(query, limit = 20) {
    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`
      );
      const data = await res.json();
      return (data.results || [])
        .filter((t) => t.previewUrl)
        .map((t) => ({
          id: `it-${t.trackId}`,
          title: t.trackName,
          artist: t.artistName || "Unknown",
          cover: (t.artworkUrl100 || "").replace("100x100", "250x250"),
          duration: Math.round((t.trackTimeMillis || 30000) / 1000),
          streamUrl: t.previewUrl,
          source: "iTunes"
        }));
    } catch {
      return [];
    }
  }

  async function webFetchRadio(tag) {
    try {
      const res = await fetch(
        `https://de1.api.radio-browser.info/json/stations/bytag/${encodeURIComponent(tag)}?limit=10&order=clickcount&reverse=true&hidebroken=true`
      );
      const list = await res.json();
      return (list || [])
        .filter((s) => s.url_resolved && /^https?:\/\//i.test(s.url_resolved))
        .slice(0, 8)
        .map((s) => ({
          id: `rb-${s.stationuuid}`,
          title: String(s.name || "Radio").trim().slice(0, 44),
          artist: `${s.countrycode || "LIVE"} • ${s.bitrate || 128} kbps`,
          cover: s.favicon || "",
          streamUrl: s.url_resolved,
          isLiveRadio: true,
          source: "Radio 24/7"
        }));
    } catch {
      return [];
    }
  }

  class AetherMusicEngine {
    constructor() {
      this.audio = new Audio();
      this.catalog = HIT_CATALOG;
      this.activeQueue = [...HIT_CATALOG];
      this.localTracks = [];
      this.searchResults = [];
      this.radioStations = [];
      this.currentIndex = 0;
      this.currentTrack = HIT_CATALOG[0];
      this.isPlaying = false;
      this.isLoading = false;
      this.volume = 0.65;
      this.statusMsg = `${HIT_CATALOG.length} треков • онлайн-поиск готов`;
      this.listeners = new Set();
      this.resolveCache = new Map();

      this.audio.volume = this.volume;

      this.audio.addEventListener("playing", () => {
        this.isPlaying = true;
        this.isLoading = false;
        this.statusMsg = this.currentTrack.isLiveRadio
          ? "Прямой эфир 24/7"
          : this.currentTrack.isLocal
          ? "Локальный файл"
          : `Играет • ${this.currentTrack.source || "Онлайн"}`;
        this.emit();
      });

      this.audio.addEventListener("pause", () => {
        if (!this.isLoading) {
          this.isPlaying = false;
          this.statusMsg = "Пауза";
          this.emit();
        }
      });

      this.audio.addEventListener("timeupdate", () => this.emitProgress());

      this.audio.addEventListener("ended", () => {
        this.next();
      });

      this.audio.addEventListener("error", () => {
        this.isLoading = false;
        this.isPlaying = false;
        this.statusMsg = "Поток недоступен — проверьте интернет";
        this.emit();
      });
    }

    onChange(fn) { this.listeners.add(fn); }
    emit() {
      const s = this.getState();
      for (const fn of this.listeners) { try { fn(s, false); } catch {} }
    }
    emitProgress() {
      const s = this.getState();
      for (const fn of this.listeners) { try { fn(s, true); } catch {} }
    }

    getState() {
      return {
        current: this.currentTrack,
        currentIndex: this.currentIndex,
        queue: this.activeQueue,
        catalogCount: this.catalog.length,
        isPlaying: this.isPlaying,
        isLoading: this.isLoading,
        volume: this.volume,
        statusMsg: this.statusMsg,
        currentTime: this.audio.currentTime || 0,
        duration: Number.isFinite(this.audio.duration) ? this.audio.duration : 0
      };
    }

    async search(query) {
      const q = String(query || "").trim();
      if (!q) return [];
      const api = window.aetherAPI;
      let res = [];
      if (api && api.isDesktop && api.music && api.music.search) {
        res = await api.music.search(q);
      } else {
        res = await webSearchTracks(q, 24);
      }
      this.searchResults = res;
      return res;
    }

    async loadRadio(tag = "phonk") {
      const api = window.aetherAPI;
      let res = [];
      if (api && api.isDesktop && api.music && api.music.radio) {
        res = await api.music.radio(tag);
      } else {
        res = await webFetchRadio(tag);
      }
      this.radioStations = res;
      return res;
    }

    addLocalTracks(list) {
      if (!list || !list.length) return;
      for (const t of list) {
        this.localTracks.push({
          id: `loc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: t.title,
          artist: t.artist || "Мой трек",
          cover: "",
          streamUrl: t.url,
          isLocal: true,
          source: "Файл"
        });
      }
      this.playFromList(this.localTracks, this.localTracks.length - list.length);
    }

    async playFromList(list, index) {
      if (!list || !list.length) return;
      const safeIdx = ((index % list.length) + list.length) % list.length;
      this.activeQueue = list;
      this.currentIndex = safeIdx;
      const track = list[safeIdx];
      this.currentTrack = track;
      this.isLoading = true;
      this.statusMsg = "Поиск и загрузка трека...";
      this.audio.pause();
      this.emit();

      let url = track.streamUrl;
      if (!url) {
        const key = `${track.artist} ${track.title}`.toLowerCase();
        if (this.resolveCache.has(key)) {
          const hit = this.resolveCache.get(key);
          url = hit.streamUrl;
          track.streamUrl = url;
          if (!track.cover && hit.cover) track.cover = hit.cover;
          track.source = hit.source;
        } else {
          try {
            const api = window.aetherAPI;
            let hit = null;
            if (api && api.isDesktop && api.music && api.music.resolve) {
              hit = await api.music.resolve(`${track.artist} ${track.title}`);
            } else {
              const arr = await webSearchTracks(`${track.artist} ${track.title}`, 2);
              hit = arr[0] || null;
            }
            if (hit && hit.streamUrl) {
              this.resolveCache.set(key, hit);
              url = hit.streamUrl;
              track.streamUrl = url;
              if (!track.cover && hit.cover) track.cover = hit.cover;
              track.source = hit.source;
            }
          } catch {}
        }
      }

      if (!url) {
        this.isLoading = false;
        this.isPlaying = false;
        this.statusMsg = "Нет интернета или трек не найден";
        this.emit();
        return;
      }

      this.audio.src = url;
      this.audio.volume = this.volume;
      this.audio.play().catch(() => {
        this.isLoading = false;
        this.isPlaying = false;
        this.statusMsg = "Нажмите ▶ для запуска";
        this.emit();
      });
    }

    toggle() {
      if (this.isPlaying) {
        this.audio.pause();
        this.isPlaying = false;
        this.statusMsg = "Пауза";
        this.emit();
      } else if (this.audio.src) {
        this.audio.play().catch(() => this.playFromList(this.activeQueue, this.currentIndex));
      } else {
        this.playFromList(this.activeQueue, this.currentIndex);
      }
    }

    next() {
      if (!this.activeQueue.length) return;
      this.playFromList(this.activeQueue, this.currentIndex + 1);
    }

    prev() {
      if (!this.activeQueue.length) return;
      this.playFromList(this.activeQueue, this.currentIndex - 1);
    }

    seek(ratio) {
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.audio.currentTime = Math.max(0, Math.min(1, Number(ratio))) * this.audio.duration;
      }
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, Number(v)));
      this.audio.volume = this.volume;
      this.emitProgress();
    }
  }

  global.AetherWave = new AetherMusicEngine();
  global.AetherMusicMeta = { HIT_CATALOG, RADIO_TAGS };
})(window);
