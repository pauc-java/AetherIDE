/**
 * AetherIDE v1.4.0 Core — Online Music Search & Live Radio Service (No Registration, Works Without VPN)
 * Uses public Deezer Search API (fast, no API key), iTunes Search API fallback,
 * and Radio-Browser API for 24/7 full-track streams (Phonk, TikTok Hits, Rap, Russian Pop, Lo-Fi).
 */
const https = require("https");

const streamCache = new Map();

function fetchJson(url, timeoutMs = 6500) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": "AetherIDE-Music/1.4.0", Accept: "application/json" }, timeout: timeoutMs },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
        });
      }
    );
    req.on("timeout", () => { req.destroy(); reject(new Error("timeout")); });
    req.on("error", reject);
  });
}

async function searchDeezer(query, limit = 25) {
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`;
  const json = await fetchJson(url, 6000);
  return (json.data || [])
    .filter((t) => t && t.preview)
    .map((t) => ({
      id: `dz-${t.id}`,
      title: t.title_short || t.title,
      artist: (t.artist && t.artist.name) || "Unknown",
      cover: (t.album && (t.album.cover_medium || t.album.cover)) || "",
      duration: t.duration || 30,
      streamUrl: t.preview,
      source: "Deezer"
    }));
}

async function searchItunes(query, limit = 25) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`;
  const json = await fetchJson(url, 7000);
  return (json.results || [])
    .filter((t) => t && t.previewUrl)
    .map((t) => ({
      id: `it-${t.trackId}`,
      title: t.trackName,
      artist: t.artistName || "Unknown",
      cover: (t.artworkUrl100 || "").replace("100x100", "250x250"),
      duration: Math.round((t.trackTimeMillis || 30000) / 1000),
      streamUrl: t.previewUrl,
      source: "iTunes"
    }));
}

async function searchOnlineTracks(query, limit = 25) {
  const q = String(query || "").trim();
  if (!q) return [];
  try {
    const dz = await searchDeezer(q, limit);
    if (dz.length > 0) return dz;
  } catch {}
  try {
    const it = await searchItunes(q, limit);
    if (it.length > 0) return it;
  } catch {}
  return [];
}

async function resolveTrackStream(query) {
  const key = String(query || "").trim().toLowerCase();
  if (!key) return null;
  if (streamCache.has(key)) return streamCache.get(key);

  const results = await searchOnlineTracks(query, 3);
  if (results.length > 0) {
    streamCache.set(key, results[0]);
    return results[0];
  }
  return null;
}

async function fetchLiveRadioStations(tag = "phonk") {
  const safeTag = encodeURIComponent(String(tag || "phonk").toLowerCase());
  const hosts = [
    "de1.api.radio-browser.info",
    "nl1.api.radio-browser.info",
    "at1.api.radio-browser.info"
  ];
  for (const host of hosts) {
    try {
      const url = `https://${host}/json/stations/bytag/${safeTag}?limit=12&order=clickcount&reverse=true&hidebroken=true`;
      const list = await fetchJson(url, 5500);
      if (Array.isArray(list) && list.length) {
        return list
          .filter((s) => s.url_resolved && /^https?:\/\//i.test(s.url_resolved))
          .slice(0, 10)
          .map((s) => ({
            id: `rb-${s.stationuuid}`,
            title: String(s.name || "Radio").trim().slice(0, 44),
            artist: `${s.countrycode || "LIVE"} • ${s.bitrate || 128} kbps • 24/7`,
            cover: s.favicon || "",
            streamUrl: s.url_resolved,
            isLiveRadio: true,
            source: "Radio 24/7"
          }));
      }
    } catch {}
  }
  return [];
}

module.exports = {
  searchOnlineTracks,
  resolveTrackStream,
  fetchLiveRadioStations
};
