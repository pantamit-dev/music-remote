import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import dns from 'node:dns/promises';
import { fileURLToPath } from 'node:url';
import { parseVoiceCommand } from './intent-parser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3456);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
const CDP_BASE = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BRAVE_WINDOW_HELPER_URL = process.env.BRAVE_WINDOW_HELPER_URL || 'http://127.0.0.1:9223';
const TTS_URL = process.env.TTS_URL || 'http://127.0.0.1:3460';
const PUBLIC_URL = process.env.PUBLIC_URL || '';
const TUNNEL_METRICS_URL = process.env.TUNNEL_METRICS_URL || '';
const DATA_DIR = process.env.DATA_DIR || __dirname;

async function getLatestTunnelUrl() {
  if (!TUNNEL_METRICS_URL) return '';
  try {
    const res = await fetch(TUNNEL_METRICS_URL, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return '';
    const data = await res.json();
    if (data && typeof data.hostname === 'string' && data.hostname.trim()) {
      const host = data.hostname.trim().replace(/^https?:\/\//i, '');
      return `https://${host}`;
    }
    return '';
  } catch {
    return '';
  }
}
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const PLAYLISTS_PATH = path.join(DATA_DIR, 'playlists.json');

async function loadPlaylists() {
  try {
    const raw = await fs.readFile(PLAYLISTS_PATH, 'utf8');
    const data = JSON.parse(raw);
    if (Array.isArray(data.playlists) && data.playlists.length > 0) return data;
  } catch {}
  return {
    playlists: [{ id: 'fav', name: 'รายการโปรด', items: [] }],
  };
}

async function savePlaylists(data) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(PLAYLISTS_PATH, JSON.stringify(data, null, 2), 'utf8');
  return data;
}

const DEFAULT_SETTINGS = {
  ttsEnabled: true,
  ttsEngine: 'auto',
  ttsVoice: 'th-TH-NiwatNeural',
  autoDuckEnabled: true,
  autoDuckVolume: 8,
  autoSkipAd: true,
  showBraveWindow: false,
  pttEnabled: true,
  pttMode: 'hold',
  pttHotkey: 'F9',
  seekSeconds: 10,
  continuousMode: false,
  keepScreenAwake: false,
};

let cachedSettings = null;

async function loadSettings() {
  if (cachedSettings) return cachedSettings;
  try {
    const raw = await fs.readFile(CONFIG_PATH, 'utf8');
    cachedSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    cachedSettings = { ...DEFAULT_SETTINGS };
  }
  return cachedSettings;
}

async function saveSettings(patch) {
  const current = await loadSettings();
  const next = {
    ...current,
    ttsEnabled: typeof patch.ttsEnabled === 'boolean' ? patch.ttsEnabled : current.ttsEnabled,
    ttsEngine: ['auto', 'edge', 'mms'].includes(patch.ttsEngine) ? patch.ttsEngine : current.ttsEngine,
    ttsVoice: typeof patch.ttsVoice === 'string' && patch.ttsVoice.trim() ? patch.ttsVoice.trim() : current.ttsVoice,
    autoDuckEnabled: typeof patch.autoDuckEnabled === 'boolean' ? patch.autoDuckEnabled : current.autoDuckEnabled,
    autoDuckVolume: Number.isFinite(Number(patch.autoDuckVolume))
      ? Math.max(0, Math.min(50, Math.round(Number(patch.autoDuckVolume))))
      : current.autoDuckVolume,
    autoSkipAd: typeof patch.autoSkipAd === 'boolean' ? patch.autoSkipAd : current.autoSkipAd,
    showBraveWindow: typeof patch.showBraveWindow === 'boolean' ? patch.showBraveWindow : current.showBraveWindow,
    pttEnabled: typeof patch.pttEnabled === 'boolean' ? patch.pttEnabled : current.pttEnabled,
    pttMode: ['hold', 'toggle'].includes(patch.pttMode) ? patch.pttMode : current.pttMode,
    pttHotkey: typeof patch.pttHotkey === 'string' && /^[A-Za-z0-9+]{1,32}$/.test(patch.pttHotkey.trim())
      ? patch.pttHotkey.trim()
      : current.pttHotkey,
    seekSeconds: [5, 10, 15, 20, 30].includes(Number(patch.seekSeconds)) ? Number(patch.seekSeconds) : current.seekSeconds,
    continuousMode: typeof patch.continuousMode === 'boolean' ? patch.continuousMode : current.continuousMode,
    keepScreenAwake: typeof patch.keepScreenAwake === 'boolean' ? patch.keepScreenAwake : current.keepScreenAwake,
  };
  cachedSettings = next;
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pttClients = new Set();

function broadcastPttEvent(event) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of pttClients) {
    try {
      res.write(line);
    } catch {
      pttClients.delete(res);
    }
  }
}

async function syncPttConfigToHelper(settings) {
  try {
    await fetch(`${BRAVE_WINDOW_HELPER_URL}/ptt-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: !!settings.pttEnabled,
        hotkey: settings.pttHotkey || 'F9',
      }),
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    // Host helper is optional (only needed for Windows global hotkey)
  }
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
      this.ws.addEventListener('message', (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      });
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Eval error');
    }
    return res.result?.value;
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function resolveCdpBase() {
  const u = new URL(CDP_BASE);
  // Chromium CDP rejects non-IP/non-localhost Host headers (e.g. host.docker.internal)
  if (!/^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(u.hostname)) {
    const { address } = await dns.lookup(u.hostname, { family: 4 });
    u.hostname = address;
  }
  return u.origin;
}

async function getYouTubeTab(createIfMissing = true, cdpBase = null) {
  const base = cdpBase || (await resolveCdpBase());
  const res = await fetch(`${base}/json/list`);
  const targets = await res.json();
  let tab = targets.find((t) => t.type === 'page' && t.url.includes('youtube.com'));
  if (!tab) tab = targets.find((t) => t.type === 'page');
  if (!tab && createIfMissing) {
    const newRes = await fetch(`${base}/json/new?https://www.youtube.com`, { method: 'PUT' });
    tab = await newRes.json();
  }
  return tab;
}

async function withYouTubeCDP(fn, createIfMissing = true) {
  const cdpBase = await resolveCdpBase();
  const tab = await getYouTubeTab(createIfMissing, cdpBase);
  if (!tab) throw new Error('No Brave tab found');
  const wsUrl = new URL(tab.webSocketDebuggerUrl);
  wsUrl.host = new URL(cdpBase).host;
  const cdp = new CDPClient(wsUrl.href);
  await cdp.connect();
  try {
    return await fn(cdp, tab);
  } finally {
    cdp.close();
  }
}

async function getStatus() {
  try {
    return await withYouTubeCDP(async (cdp) => {
      const info = await cdp.eval(`(() => {
        const v = document.querySelector('video');
        const mp = document.querySelector('#movie_player');
        const pState = mp && typeof mp.getPlayerState === 'function' ? mp.getPlayerState() : null;
        const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, #title h1 yt-formatted-string');
        const channelEl = document.querySelector('#owner #channel-name a');
        const adShowing = !!document.querySelector('.ad-showing, .ytp-ad-player-overlay');
        const skipBtn = document.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern');
        const dur = v && Number.isFinite(v.duration) ? Math.floor(v.duration) : 0;
        const isActuallyPlaying = !!(v && !v.paused && v.readyState >= 2 && dur > 0 && (pState === null || pState === 1));
        return {
          braveConnected: true,
          url: location.href,
          pageTitle: document.title,
          videoTitle: titleEl?.textContent?.trim() || document.title.replace(/ - YouTube$/, ''),
          channel: channelEl?.textContent?.trim() || '',
          hasVideo: !!v,
          paused: !isActuallyPlaying,
          currentTime: v ? Math.floor(v.currentTime || 0) : 0,
          duration: dur,
          volume: v ? Math.round((v.volume ?? 1) * 100) : 100,
          muted: v ? v.muted : false,
          playbackRate: v ? v.playbackRate : 1,
          adShowing,
          canSkipAd: !!(skipBtn && skipBtn.offsetParent !== null),
        };
      })()`);
      return info;
    }, false);
  } catch (err) {
    return {
      braveConnected: false,
      error: err.message,
    };
  }
}

async function searchYouTube(query) {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  const res = await fetch(searchUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept-Language': 'th,en;q=0.9',
    },
  });
  if (!res.ok) throw new Error(`YouTube search HTTP ${res.status}`);
  const html = await res.text();
  const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
  if (!match) return { query, results: [] };
  const data = JSON.parse(match[1]);
  const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const results = [];
  for (const sec of sections) {
    for (const entry of sec?.itemSectionRenderer?.contents || []) {
      const v = entry?.videoRenderer;
      if (!v?.videoId) continue;
      const title = (v.title?.runs?.map((r) => r.text).join('') || v.title?.simpleText || '').trim();
      if (!title) continue;
      results.push({
        title,
        href: `https://www.youtube.com/watch?v=${v.videoId}`,
        videoId: v.videoId,
        channel: (v.ownerText?.runs?.[0]?.text || v.longBylineText?.runs?.[0]?.text || '').trim(),
        duration: (v.lengthText?.simpleText || '').trim(),
        thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      });
      if (results.length >= 8) break;
    }
    if (results.length >= 8) break;
  }
  return { query, results };
}

async function setBraveWindowVisible(visible) {
  // 1. Prefer Windows Host Window Helper (true SW_HIDE background / SW_RESTORE foreground)
  try {
    const helperRes = await fetch(`${BRAVE_WINDOW_HELPER_URL}/${visible ? 'show' : 'hide'}`, {
      method: 'POST',
      signal: AbortSignal.timeout(2500),
    });
    if (helperRes.ok) {
      const data = await helperRes.json();
      if (data?.ok) return data;
    }
  } catch {
    // Fallback to CDP window bounds if host helper is not running
  }

  // 2. Fallback: CDP Browser.setWindowBounds (minimized / normal)
  const cdpBase = await resolveCdpBase();
  const tab = await getYouTubeTab(false, cdpBase);
  if (!tab) return { ok: false, error: 'No Brave tab found' };
  const verRes = await fetch(`${cdpBase}/json/version`, { signal: AbortSignal.timeout(2500) });
  if (!verRes.ok) throw new Error(`CDP version HTTP ${verRes.status}`);
  const ver = await verRes.json();
  if (!ver.webSocketDebuggerUrl) throw new Error('Missing browser webSocketDebuggerUrl');
  const wsUrl = new URL(ver.webSocketDebuggerUrl);
  wsUrl.host = new URL(cdpBase).host;
  const cdp = new CDPClient(wsUrl.href);
  await cdp.connect();
  try {
    const win = await cdp.send('Browser.getWindowForTarget', { targetId: tab.id });
    const windowState = visible ? 'normal' : 'minimized';
    await cdp.send('Browser.setWindowBounds', {
      windowId: win.windowId,
      bounds: { windowState },
    });
    if (visible) {
      await cdp.send('Target.activateTarget', { targetId: tab.id }).catch(() => {});
    }
    return { ok: true, windowState };
  } finally {
    cdp.close();
  }
}

const DISMISS_CONTENT_WARNING_JS = `(() => {
  const scope = document.querySelector('yt-player-interstitial-renderer, yt-interstitial-view-model, yt-player-error-message-renderer, #error-screen');
  if (!scope) return false;
  const btns = Array.from(scope.querySelectorAll('a, button'));
  const target = btns.find((b) => {
    const label = ((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || '')).trim().toLowerCase();
    return label.includes('ฉันเข้าใจและต้องการดำเนินการต่อ') || label.includes('i understand and wish to proceed') || label.includes('wish to proceed');
  });
  if (target && target.offsetParent !== null) {
    target.click();
    return true;
  }
  return false;
})()`;

async function playSearchTop(query) {
  const settings = await loadSettings();
  return await withYouTubeCDP(async (cdp, tab) => {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    if (settings.showBraveWindow) {
      await cdp.send('Target.activateTarget', { targetId: tab.id });
    }

    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    await cdp.send('Page.navigate', { url: searchUrl });

    let clicked = null;
    for (let i = 0; i < 25; i++) {
      await sleep(400);
      clicked = await cdp.eval(`(() => {
        const links = Array.from(document.querySelectorAll('ytd-video-renderer a#video-title'));
        const first = links.find(a => a.href && !a.href.includes('/shorts/'));
        if (!first) return null;
        const title = (first.getAttribute('title') || first.textContent || '').trim();
        const href = first.href;
        first.click();
        return { title, href };
      })()`);
      if (clicked) break;
    }
    if (!clicked) throw new Error('No video result found');

    for (let i = 0; i < 20; i++) {
      await sleep(400);
      const ready = await cdp.eval(`(() => {
        if (${DISMISS_CONTENT_WARNING_JS}) return false;
        const v = document.querySelector('video');
        const mp = document.querySelector('#movie_player');
        if (!v || !location.href.includes('/watch')) return false;
        const pState = mp && typeof mp.getPlayerState === 'function' ? mp.getPlayerState() : null;
        if (pState !== 1) {
          if (mp && typeof mp.playVideo === 'function') mp.playVideo();
          if (v.paused || v.readyState < 2) v.play().catch(() => {});
        }
        return v.readyState >= 2 && Number.isFinite(v.duration) && v.duration > 0 && !v.paused && (pState === null || pState === 1);
      })()`);
      if (ready) break;
    }
    return clicked;
  });
}

async function watchUrl(url) {
  const settings = await loadSettings();
  return await withYouTubeCDP(async (cdp, tab) => {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    if (settings.showBraveWindow) {
      await cdp.send('Target.activateTarget', { targetId: tab.id });
    }
    await cdp.send('Page.navigate', { url });

    for (let i = 0; i < 20; i++) {
      await sleep(400);
      const ok = await cdp.eval(`(() => {
        if (${DISMISS_CONTENT_WARNING_JS}) return false;
        const v = document.querySelector('video');
        const mp = document.querySelector('#movie_player');
        if (!v) return false;
        const pState = mp && typeof mp.getPlayerState === 'function' ? mp.getPlayerState() : null;
        if (pState !== 1) {
          if (mp && typeof mp.playVideo === 'function') mp.playVideo();
          if (v.paused || v.readyState < 2) v.play().catch(() => {});
        }
        return v.readyState >= 2 && Number.isFinite(v.duration) && v.duration > 0 && !v.paused && (pState === null || pState === 1);
      })()`);
      if (ok) break;
    }
    return { ok: true, url };
  });
}

async function controlPlayer(action, value) {
  return await withYouTubeCDP(async (cdp) => {
    return await cdp.eval(`(() => {
      const v = document.querySelector('video');
      const action = ${JSON.stringify(action)};
      const val = ${JSON.stringify(value ?? null)};

      if (action === 'toggle') {
        if (!v) return { ok: false, error: 'No video element' };
        if (v.paused) v.play().catch(() => {});
        else v.pause();
        return { ok: true, paused: v.paused };
      }
      if (action === 'pause') {
        if (!v) return { ok: false, error: 'No video element' };
        v.pause();
        return { ok: true, paused: true };
      }
      if (action === 'resume') {
        if (!v) return { ok: false, error: 'No video element' };
        v.play().catch(() => {});
        return { ok: true, paused: false };
      }
      if (action === 'next') {
        const btn = document.querySelector('.ytp-next-button');
        if (btn) { btn.click(); return { ok: true }; }
        return { ok: false, error: 'Next button not found' };
      }
      if (action === 'prev') {
        const btn = document.querySelector('.ytp-prev-button');
        if (btn && btn.getAttribute('aria-disabled') !== 'true') {
          btn.click();
          return { ok: true };
        }
        history.back();
        return { ok: true, fallback: 'history.back' };
      }
      if (action === 'skipAd') {
        if (${DISMISS_CONTENT_WARNING_JS}) {
          return { ok: true, dismissedWarning: true };
        }
        const selectors = ['.ytp-skip-ad-button', '.ytp-ad-skip-button', '.ytp-ad-skip-button-modern', 'button[class*="skip"]'];
        for (const sel of selectors) {
          const btn = document.querySelector(sel);
          if (btn && btn.offsetParent !== null) {
            btn.click();
            return { ok: true, skipped: true };
          }
        }
        return { ok: true, skipped: false };
      }
      if (action === 'mute') {
        if (!v) return { ok: false };
        const mp = document.querySelector('#movie_player');
        const nextMuted = typeof val === 'boolean' ? val : !v.muted;
        v.muted = nextMuted;
        if (mp) {
          if (nextMuted && typeof mp.mute === 'function') mp.mute();
          else if (!nextMuted && typeof mp.unMute === 'function') mp.unMute();
        }
        return { ok: true, muted: v.muted };
      }
      if (action === 'volUp') {
        if (!v) return { ok: false };
        const mp = document.querySelector('#movie_player');
        const base = typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : Math.round(v.volume * 100);
        const nextVol = Math.min(100, Math.round(base + 10));
        v.muted = false;
        v.volume = nextVol / 100;
        if (mp) {
          if (typeof mp.unMute === 'function') mp.unMute();
          if (typeof mp.setVolume === 'function') mp.setVolume(nextVol);
        }
        return { ok: true, volume: nextVol };
      }
      if (action === 'volDown') {
        if (!v) return { ok: false };
        const mp = document.querySelector('#movie_player');
        const base = typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : Math.round(v.volume * 100);
        const nextVol = Math.max(0, Math.round(base - 10));
        v.muted = nextVol === 0;
        v.volume = nextVol / 100;
        if (mp) {
          if (typeof mp.setVolume === 'function') mp.setVolume(nextVol);
          if (nextVol === 0 && typeof mp.mute === 'function') mp.mute();
        }
        return { ok: true, volume: nextVol };
      }
      if (action === 'setVolume' && typeof val === 'number') {
        if (!v) return { ok: false };
        const mp = document.querySelector('#movie_player');
        const nextVol = Math.max(0, Math.min(100, Math.round(val)));
        v.muted = nextVol === 0;
        v.volume = nextVol / 100;
        if (mp) {
          if (nextVol === 0 && typeof mp.mute === 'function') mp.mute();
          else if (nextVol > 0 && typeof mp.unMute === 'function') mp.unMute();
          if (typeof mp.setVolume === 'function') mp.setVolume(nextVol);
        }
        return { ok: true, volume: nextVol };
      }
      if (action === 'seek' && typeof val === 'number') {
        if (!v) return { ok: false };
        v.currentTime = Math.max(0, v.currentTime + val);
        return { ok: true, currentTime: Math.floor(v.currentTime) };
      }
      if (action === 'seekTo' && typeof val === 'number') {
        if (!v) return { ok: false };
        v.currentTime = Math.max(0, Math.min(v.duration || val, val));
        return { ok: true, currentTime: Math.floor(v.currentTime) };
      }
      if (action === 'fullscreen') {
        const btn = document.querySelector('.ytp-fullscreen-button');
        if (btn) { btn.click(); return { ok: true }; }
        return { ok: false, error: 'Fullscreen button not found' };
      }
      if (action === 'captions') {
        const btn = document.querySelector('.ytp-subtitles-button');
        if (btn) { btn.click(); return { ok: true }; }
        return { ok: false, error: 'Captions button not found' };
      }
      if (action === 'speed' && typeof val === 'number') {
        if (!v) return { ok: false };
        v.playbackRate = Math.max(0.25, Math.min(2, val));
        return { ok: true, playbackRate: v.playbackRate };
      }
      return { ok: false, error: 'Unknown action' };
    })()`);
  }, false);
}

async function executeVoiceCommand(text, baseVolume = null) {
  const parsed = await parseVoiceCommand(text);
  let result = null;
  if ((parsed.action === 'play' || parsed.action === 'search') && parsed.query) {
    parsed.action = 'play';
    result = await playSearchTop(parsed.query);
  } else if (parsed.action === 'noop') {
    result = { ok: true };
  } else if (parsed.action === 'volUp' || parsed.action === 'volDown') {
    const base = typeof baseVolume === 'number' && Number.isFinite(baseVolume) ? baseVolume : null;
    result = await controlPlayer(parsed.action, base);
  } else {
    result = await controlPlayer(parsed.action, parsed.value);
  }
  return { parsed, result };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

async function handleRequest(req, res) {
  const proto = req.socket.encrypted ? 'https' : 'http';
  const urlObj = new URL(req.url, `${proto}://${req.headers.host}`);
  const pathname = urlObj.pathname;

  try {
    if (req.method === 'GET' && pathname === '/') {
      const html = await fs.readFile(path.join(__dirname, 'public', 'index.html'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/status') {
      const status = await getStatus();
      sendJson(res, 200, status);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/search') {
      const q = urlObj.searchParams.get('q')?.trim();
      if (!q) return sendJson(res, 400, { error: 'Missing query q' });
      const data = await searchYouTube(q);
      sendJson(res, 200, data);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/play') {
      const body = await readJsonBody(req);
      const q = body.query?.trim();
      if (!q) return sendJson(res, 400, { error: 'Missing query' });
      const result = await playSearchTop(q);
      sendJson(res, 200, { ok: true, selected: result });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/watch') {
      const body = await readJsonBody(req);
      if (!body.url) return sendJson(res, 400, { error: 'Missing url' });
      let parsedUrl;
      try {
        parsedUrl = new URL(body.url);
      } catch {
        return sendJson(res, 400, { error: 'Invalid url' });
      }
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        return sendJson(res, 400, { error: 'Unsupported URL protocol' });
      }
      const result = await watchUrl(parsedUrl.href);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/control') {
      const body = await readJsonBody(req);
      const result = await controlPlayer(body.action, body.value);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/voice') {
      const body = await readJsonBody(req);
      const text = body.text?.trim();
      if (!text) return sendJson(res, 400, { error: 'Missing text' });
      const baseVolume = typeof body.baseVolume === 'number' && Number.isFinite(body.baseVolume) ? body.baseVolume : null;
      const out = await executeVoiceCommand(text, baseVolume);
      sendJson(res, 200, out);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/playlists') {
      const data = await loadPlaylists();
      sendJson(res, 200, data);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/playlists') {
      const body = await readJsonBody(req);
      const name = body.name?.trim();
      if (!name) return sendJson(res, 400, { error: 'Missing playlist name' });
      const data = await loadPlaylists();
      const id = `pl_${Date.now()}`;
      data.playlists.push({ id, name, items: [] });
      await savePlaylists(data);
      sendJson(res, 200, { ok: true, id, name, playlists: data.playlists });
      return;
    }

    if (req.method === 'DELETE' && pathname === '/api/playlists') {
      const id = urlObj.searchParams.get('id');
      const data = await loadPlaylists();
      data.playlists = data.playlists.filter((p) => p.id !== id);
      if (data.playlists.length === 0) {
        data.playlists.push({ id: 'fav', name: 'รายการโปรด', items: [] });
      }
      await savePlaylists(data);
      sendJson(res, 200, { ok: true, playlists: data.playlists });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/playlists/add') {
      const body = await readJsonBody(req);
      const data = await loadPlaylists();
      const target = data.playlists.find((p) => p.id === body.playlistId) || data.playlists[0];
      let title = body.title?.trim();
      let url = body.url?.trim();
      let channel = body.channel?.trim() || '';
      if (!url) {
        const st = await getStatus();
        if (!st.braveConnected || !st.url || !st.url.includes('youtube.com/watch')) {
          return sendJson(res, 400, { error: 'No YouTube video currently playing' });
        }
        title = title || st.videoTitle || st.pageTitle;
        url = st.url;
        channel = channel || st.channel || '';
      }
      if (!target.items.some((i) => i.url === url)) {
        target.items.push({ title: title || 'YouTube Video', url, channel });
        await savePlaylists(data);
      }
      sendJson(res, 200, { ok: true, playlist: target, playlists: data.playlists });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/playlists/remove') {
      const body = await readJsonBody(req);
      const data = await loadPlaylists();
      const target = data.playlists.find((p) => p.id === body.playlistId);
      if (!target) return sendJson(res, 404, { error: 'Playlist not found' });
      const idx = Number(body.index);
      if (Number.isInteger(idx) && idx >= 0 && idx < target.items.length) {
        target.items.splice(idx, 1);
        await savePlaylists(data);
      }
      sendJson(res, 200, { ok: true, playlist: target, playlists: data.playlists });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/playlists/reorder') {
      const body = await readJsonBody(req);
      const data = await loadPlaylists();
      const target = data.playlists.find((p) => p.id === body.playlistId);
      if (!target) return sendJson(res, 404, { error: 'Playlist not found' });
      const from = Number(body.fromIndex);
      const to = Number(body.toIndex);
      if (
        Number.isInteger(from) &&
        Number.isInteger(to) &&
        from >= 0 &&
        from < target.items.length &&
        to >= 0 &&
        to < target.items.length &&
        from !== to
      ) {
        const [moved] = target.items.splice(from, 1);
        target.items.splice(to, 0, moved);
        await savePlaylists(data);
      }
      sendJson(res, 200, { ok: true, playlist: target, playlists: data.playlists });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/playlists/clear') {
      const body = await readJsonBody(req);
      const data = await loadPlaylists();
      const target = data.playlists.find((p) => p.id === body.playlistId);
      if (!target) return sendJson(res, 404, { error: 'Playlist not found' });
      target.items = [];
      await savePlaylists(data);
      sendJson(res, 200, { ok: true, playlist: target, playlists: data.playlists });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/qr') {
      const requested = urlObj.searchParams.get('url')?.trim();
      const tunnelUrl = await getLatestTunnelUrl();
      const fwdHost = req.headers['x-forwarded-host'];
      const lanIp = getLanIps()[0] || '127.0.0.1';
      let targetUrl = requested || tunnelUrl || PUBLIC_URL || (fwdHost ? `https://${fwdHost}` : `http://${lanIp}:${PORT}`);
      let parsedTarget;
      try {
        parsedTarget = new URL(targetUrl);
      } catch {
        return sendJson(res, 400, { error: 'Invalid URL' });
      }
      if (!['http:', 'https:'].includes(parsedTarget.protocol)) {
        return sendJson(res, 400, { error: 'Unsupported URL protocol' });
      }
      const qrRes = await fetch(`${TTS_URL}/qr?url=${encodeURIComponent(parsedTarget.href)}`);
      if (!qrRes.ok) {
        return sendJson(res, qrRes.status, { error: await qrRes.text() });
      }
      const svg = await qrRes.text();
      sendJson(res, 200, { url: parsedTarget.href, svg });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/settings') {
      const settings = await loadSettings();
      sendJson(res, 200, settings);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/settings') {
      const body = await readJsonBody(req);
      const saved = await saveSettings(body);
      if (typeof body.showBraveWindow === 'boolean') {
        await setBraveWindowVisible(saved.showBraveWindow).catch(() => {});
      }
      if (typeof body.pttEnabled === 'boolean' || typeof body.pttHotkey === 'string') {
        syncPttConfigToHelper(saved);
      }
      sendJson(res, 200, saved);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/ptt/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);
      pttClients.add(res);
      const keepAlive = setInterval(() => {
        try { res.write(': ping\n\n'); } catch { clearInterval(keepAlive); pttClients.delete(res); }
      }, 20000);
      req.on('close', () => {
        clearInterval(keepAlive);
        pttClients.delete(res);
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ptt/signal') {
      const body = await readJsonBody(req);
      const type = body.type === 'down' || body.type === 'up' ? body.type : null;
      if (!type) return sendJson(res, 400, { error: 'Invalid signal type' });
      const settings = await loadSettings();
      if (settings.pttEnabled) {
        broadcastPttEvent({ type, hotkey: body.hotkey || settings.pttHotkey, source: 'global', ts: Date.now() });
      }
      sendJson(res, 200, { ok: true, clients: pttClients.size });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/tts') {
      const body = await readJsonBody(req);
      const text = body.text?.trim();
      if (!text) return sendJson(res, 400, { error: 'Missing text' });
      const settings = await loadSettings();
      const ttsRes = await fetch(`${TTS_URL}/speak`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          engine: body.engine || settings.ttsEngine || 'auto',
          voice: body.voice || settings.ttsVoice || undefined,
        }),
      });
      if (!ttsRes.ok) {
        const errText = await ttsRes.text();
        return sendJson(res, ttsRes.status, { error: errText });
      }
      const buf = Buffer.from(await ttsRes.arrayBuffer());
      res.writeHead(200, {
        'Content-Type': ttsRes.headers.get('content-type') || 'audio/mpeg',
        'Content-Length': buf.length,
        'X-TTS-Engine': ttsRes.headers.get('x-tts-engine') || 'tts-local',
        'Cache-Control': 'no-store',
      });
      res.end(buf);
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { error: err.message });
  }
}

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

const httpServer = http.createServer(handleRequest);
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Brave YouTube Remote (HTTP):`);
  console.log(`  Local:   http://localhost:${PORT}`);
  for (const ip of getLanIps()) {
    console.log(`  Mobile:  http://${ip}:${PORT}`);
  }
});

const certPath = path.join(__dirname, 'certs', 'cert.pem');
const keyPath = path.join(__dirname, 'certs', 'key.pem');
if (fsSync.existsSync(certPath) && fsSync.existsSync(keyPath)) {
  const httpsServer = https.createServer(
    {
      cert: fsSync.readFileSync(certPath),
      key: fsSync.readFileSync(keyPath),
    },
    handleRequest
  );
  httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
    console.log(`Brave YouTube Remote (HTTPS - Voice Mic Ready):`);
    console.log(`  Local:   https://localhost:${HTTPS_PORT}`);
    for (const ip of getLanIps()) {
      console.log(`  Mobile:  https://${ip}:${HTTPS_PORT}`);
    }
  });
}

// Background Auto-Skip Ad watcher when settings.autoSkipAd is enabled
let skipBusy = false;
setInterval(async () => {
  if (skipBusy) return;
  skipBusy = true;
  try {
    const s = await loadSettings();
    if (!s.autoSkipAd) return;
    await controlPlayer('skipAd');
  } catch {
    // Ignore when Brave is not open or no YouTube tab
  } finally {
    skipBusy = false;
  }
}, 1500);
