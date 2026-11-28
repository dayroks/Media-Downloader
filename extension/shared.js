// shared.js — спільний код для popup, options та service worker.
// Це звичайний скрипт (не модуль): у SW підключається через importScripts().

const HOST_NAME = "com.mydomain.ytdlp";
const QUALITIES = ["best", "1080", "720", "480"];

// Формати результату. audio=true — зберігається лише звук (ffmpeg витягує його з відео).
const FORMATS = [
  { id: "mp4", name: "MP4", audio: false },
  { id: "webm", name: "WebM", audio: false },
  { id: "mkv", name: "MKV", audio: false },
  { id: "mp3", name: "MP3", audio: true },
  { id: "m4a", name: "M4A", audio: true },
  { id: "opus", name: "Opus", audio: true },
  { id: "wav", name: "WAV", audio: true },
];

// Підпис формату поточною мовою, напр. "MP3 (audio)"
function formatLabel(f) {
  return `${f.name} (${t(f.audio ? "fmt.audio" : "fmt.video")})`;
}
const FORMAT_IDS = FORMATS.map((f) => f.id);

function isAudioFormat(fmt) {
  const f = FORMATS.find((x) => x.id === fmt);
  return !!(f && f.audio);
}

function normalizeFormat(fmt, fallback = "mp4") {
  return FORMAT_IDS.includes(fmt) ? fmt : fallback;
}

// Заповнює <select> форматами (відео й звук — окремими групами)
function fillFormatSelect(select) {
  const prev = select.value;
  select.replaceChildren();
  for (const [label, audio] of [[t("fmt.groupVideo"), false], [t("fmt.groupAudio"), true]]) {
    const group = document.createElement("optgroup");
    group.label = label;
    for (const f of FORMATS.filter((x) => x.audio === audio)) {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = formatLabel(f);
      group.append(opt);
    }
    select.append(group);
  }
  if (prev) select.value = prev; // при зміні мови зберігаємо вибране значення
}

// Для звукових форматів якість відео не потрібна
function syncQualityState(formatSelect, qualitySelect) {
  qualitySelect.disabled = isAudioFormat(formatSelect.value);
}

const IMAGE_URL_RE = /\.(jpe?g|png|gif|webp|avif|bmp|svg|tiff?|heic)(\?|#|$)/i;

// Розбирає текст зі списком посилань (по одному в рядку або через пробіл)
function parseUrls(text) {
  const found = String(text || "").split(/[\s,;]+/).map((x) => x.trim()).filter(isHttpUrl);
  return [...new Set(found)];
}

const DEFAULT_SETTINGS = {
  downloadDir: "",        // порожньо = папка Downloads (визначає хост)
  sortByType: false,      // підпапки Images / Videos / Audio
  maxParallel: 2,         // скільки завантажень одночасно
  defaultQuality: "best", // якість відео для yt-dlp (best/1080/720/480)
  defaultFormat: "mp4",   // формат за замовчуванням (mp4, mkv, webm, mp3, m4a, opus, wav)
  autoUpdateYtdlp: true,  // раз на добу оновлювати yt-dlp, коли немає активних завантажень
  minImageSize: 150,      // ховати зображення менші за N px (іконки тощо)
  language: DEFAULT_LANG, // мова інтерфейсу: en | uk | ru (за замовчуванням англійська)
};

// Приводить налаштування до допустимих значень
function normalizeSettings(raw) {
  const s = { ...DEFAULT_SETTINGS, ...(raw || {}) };
  s.downloadDir = String(s.downloadDir || "").trim();
  s.sortByType = !!s.sortByType;
  s.maxParallel = Math.min(5, Math.max(1, parseInt(s.maxParallel, 10) || DEFAULT_SETTINGS.maxParallel));
  // Стара версія зберігала "audio" як якість — це тепер формат mp3
  if (s.defaultQuality === "audio") { s.defaultQuality = "best"; if (!raw || !raw.defaultFormat) s.defaultFormat = "mp3"; }
  if (!QUALITIES.includes(s.defaultQuality)) s.defaultQuality = "best";
  s.defaultFormat = normalizeFormat(s.defaultFormat);
  s.autoUpdateYtdlp = s.autoUpdateYtdlp !== false;
  const min = parseInt(s.minImageSize, 10);
  s.minImageSize = Number.isNaN(min) ? DEFAULT_SETTINGS.minImageSize : Math.max(0, min);
  s.language = normalizeLang(s.language);
  return s;
}

function isHttpUrl(u) {
  try {
    const p = new URL(u).protocol;
    return p === "http:" || p === "https:";
  } catch {
    return false;
  }
}

function nameFromUrl(u) {
  try {
    const url = new URL(u);
    const seg = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || "");
    return seg || url.hostname;
  } catch {
    return String(u);
  }
}

function baseName(path) {
  return String(path || "").split(/[\\/]/).pop();
}

function formatBytes(n) {
  const units = t("units").split(",");
  if (!n || n < 0) return `0 ${units[0]}`;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}

// Кандидати URL від найкращої якості до оригіналу.
// Хост пробує їх по черзі, поки один не спрацює.
function upgradeCandidates(url) {
  const out = [];
  let u;
  try { u = new URL(url); } catch { return [url]; }
  const host = u.hostname.toLowerCase();

  if (host === "i.pinimg.com") {
    // Pinterest: /236x/, /564x/, /736x/ ... -> /originals/
    const m = u.pathname.match(/^\/(?:\d+x\d*(?:_\w+)?|originals)\/(.+)$/);
    if (m) for (const size of ["originals", "1200x", "736x"]) out.push(`${u.origin}/${size}/${m[1]}`);
  } else if (host.startsWith("images.") && host.endsWith("pexels.com")) {
    // Pexels: без параметрів ?w=...&auto=compress віддається оригінал
    const clean = new URL(u.href);
    clean.search = "";
    out.push(clean.href);
  } else if (host === "cdn.pixabay.com") {
    // Pixabay: ..._640.jpg -> ..._1280.jpg (більше доступно лише після входу на сайті)
    const big = u.href.replace(/_(\d{3,4})(\.[a-z0-9]+)(\?.*)?$/i, "_1280$2");
    if (big !== u.href) out.push(big);
  }
  out.push(url);
  return [...new Set(out)];
}

// Перетворює технічну помилку Chrome на зрозуміле пояснення
function explainNativeError(raw) {
  const text = String(raw || "");
  if (/not found/i.test(text)) {
    return t("err.hostNotInstalled") + text;
  }
  if (/forbidden/i.test(text)) {
    return t("err.hostForbidden") + text;
  }
  if (/exited/i.test(text)) {
    return t("err.hostExited") + text;
  }
  return text || t("err.hostDied");
}

// Одноразовий запит до хоста: відкриває порт, шле повідомлення, чекає ПЕРШУ відповідь.
// Для коротких дій: ping, check_dir, pick_dir, reveal, open_path.
function nativeRequest(msg, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    let port;
    try {
      port = chrome.runtime.connectNative(HOST_NAME);
    } catch (e) {
      reject(new Error(explainNativeError(e.message)));
      return;
    }
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { port.disconnect(); } catch { /* вже закрито */ }
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, new Error(t("err.hostTimeout"))), timeoutMs);
    port.onMessage.addListener((m) => finish(resolve, m));
    port.onDisconnect.addListener(() => {
      const err = chrome.runtime.lastError;
      finish(reject, new Error(explainNativeError(err && err.message)));
    });
    port.postMessage(msg);
  });
}
