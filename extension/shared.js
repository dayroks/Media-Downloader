// shared.js — спільний код для popup, options та service worker.
// Це звичайний скрипт (не модуль): у SW підключається через importScripts().

const HOST_NAME = "com.mydomain.ytdlp";
const QUALITIES = ["best", "1080", "720", "480", "audio"];

const DEFAULT_SETTINGS = {
  downloadDir: "",        // порожньо = папка Downloads (визначає хост)
  sortByType: false,      // підпапки Images / Videos / Audio
  maxParallel: 2,         // скільки завантажень одночасно
  defaultQuality: "best", // якість для yt-dlp
  minImageSize: 150,      // ховати зображення менші за N px (іконки тощо)
};

// Приводить налаштування до допустимих значень
function normalizeSettings(raw) {
  const s = { ...DEFAULT_SETTINGS, ...(raw || {}) };
  s.downloadDir = String(s.downloadDir || "").trim();
  s.sortByType = !!s.sortByType;
  s.maxParallel = Math.min(5, Math.max(1, parseInt(s.maxParallel, 10) || DEFAULT_SETTINGS.maxParallel));
  if (!QUALITIES.includes(s.defaultQuality)) s.defaultQuality = "best";
  const min = parseInt(s.minImageSize, 10);
  s.minImageSize = Number.isNaN(min) ? DEFAULT_SETTINGS.minImageSize : Math.max(0, min);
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
  if (!n || n < 0) return "0 Б";
  const units = ["Б", "КБ", "МБ", "ГБ"];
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
    return "native-хост не встановлено. Запустіть install_host.sh / install_host.ps1 (див. README). " + text;
  }
  if (/forbidden/i.test(text)) {
    return "хост не дозволяє цьому розширенню підключатись. Перевірте EXTENSION_ID у allowed_origins. " + text;
  }
  if (/exited/i.test(text)) {
    return "хост завершився одразу після запуску. Дивіться лог ~/.yt-dlp-host.log. " + text;
  }
  return text || "хост неочікувано завершив роботу.";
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
    const timer = setTimeout(() => finish(reject, new Error("Хост не відповів (таймаут).")), timeoutMs);
    port.onMessage.addListener((m) => finish(resolve, m));
    port.onDisconnect.addListener(() => {
      const err = chrome.runtime.lastError;
      finish(reject, new Error(explainNativeError(err && err.message)));
    });
    port.postMessage(msg);
  });
}
