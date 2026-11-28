// background.js — Service Worker (MV3).
// Веде чергу завантажень: кожне завантаження = окремий процес хоста (окремий Native Messaging порт).
// Поки порт відкритий, Chrome не присипляє service worker.

importScripts("i18n.js", "shared.js");

const MAX_JOBS = 300;                 // скільки записів тримати в історії
const BUSY = ["queued", "running", "cancelling"];

let settings = { ...DEFAULT_SETTINGS };
let jobs = [];                        // нові — на початку
const ports = new Map();              // jobId -> port
const cancelTimers = new Map();       // jobId -> timeout примусового скасування
let saveTimer = null;
let pumping = false;
let pumpAgain = false;

// ---------------------------------------------------------------- збереження
function flush() {
  saveTimer = null;
  return chrome.storage.local.set({ jobs });
}

// now=true — зберегти одразу; інакше — не частіше, ніж раз на ~0.4 с (для прогресу)
function persist(now = false) {
  if (now) {
    clearTimeout(saveTimer);
    flush();
  } else if (!saveTimer) {
    saveTimer = setTimeout(flush, 400);
  }
}

function updateBadge() {
  const n = jobs.filter((j) => BUSY.includes(j.state)).length;
  chrome.action.setBadgeText({ text: n ? String(n) : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#1a73e8" });
}

// Стартове відновлення: усе, що "виконувалось", при новому запуску SW вже мертве
const ready = (async () => {
  const data = await chrome.storage.local.get(["jobs", "settings"]);
  settings = normalizeSettings(data.settings);
  setLang(settings.language);
  jobs = Array.isArray(data.jobs) ? data.jobs : [];
  let changed = false;
  for (const j of jobs) {
    if (j.state === "running" || j.state === "cancelling") {
      j.state = "error";
      j.message = t("err.interrupted");
      j.finishedAt = Date.now();
      changed = true;
    }
  }
  if (changed) persist(true);
  processQueue();
})();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) {
    const prevLang = settings.language;
    settings = normalizeSettings(changes.settings.newValue);
    setLang(settings.language);
    if (settings.language !== prevLang) buildMenus(); // пункти контекстного меню — новою мовою
    processQueue(); // могла змінитись кількість паралельних завантажень
  }
});

// ------------------------------------------------------------------- черга
function settle(job, state, patch = {}) {
  Object.assign(job, patch, { state, finishedAt: Date.now() });
  const t = cancelTimers.get(job.id);
  if (t) { clearTimeout(t); cancelTimers.delete(job.id); }
  const port = ports.get(job.id);
  ports.delete(job.id);
  if (port) { try { port.disconnect(); } catch { /* вже закрито */ } }
  persist(true);
  processQueue();
}

function buildHostMessage(job) {
  const audio = isAudioFormat(job.format);
  return {
    action: "download",
    kind: job.kind,            // "file" (пряме посилання) | "ytdlp"
    media: job.media,          // "image" | "video" | "audio"
    url: job.url,
    urls: job.urls,            // кандидати від найкращого до оригіналу
    page_url: job.pageUrl,
    // quality="audio" залишено для сумісності зі старими версіями хоста (вони розуміють лише його)
    quality: audio ? "audio" : job.quality,
    format: job.format,
    dir: settings.downloadDir,
    sort_by_type: settings.sortByType,
  };
}

function startJob(job) {
  let port;
  try {
    port = chrome.runtime.connectNative(HOST_NAME);
  } catch (e) {
    settle(job, "error", { message: explainNativeError(e.message) });
    return;
  }
  ports.set(job.id, port);
  Object.assign(job, { state: "running", startedAt: Date.now(), percent: null, phase: "download", message: "" });

  port.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== "object" || !ports.has(job.id)) return;
    switch (msg.status) {
      case "progress":
        job.phase = "download";
        job.percent = typeof msg.percent === "number" ? msg.percent : null;
        job.bytes = msg.bytes || 0;
        job.total = msg.total || 0;
        if (msg.title) job.title = msg.title;
        persist(false);
        break;
      case "processing":
        job.phase = "processing";
        job.percent = 100;
        if (msg.title) job.title = msg.title;
        persist(false);
        break;
      case "done":
        settle(job, "done", { percent: 100, file: msg.file || "", size: msg.size || 0, phase: "" });
        break;
      case "cancelled":
        settle(job, "cancelled", { phase: "" });
        break;
      case "error":
        console.error("Host error:", msg.message);
        settle(job, "error", { message: msg.message || t("err.unknownHostError"), phase: "" });
        break;
      default:
        break;
    }
  });

  port.onDisconnect.addListener(() => {
    const err = chrome.runtime.lastError; // обов'язково прочитати
    if (!ports.has(job.id)) return;       // уже завершено штатно
    if (job.state === "cancelling") settle(job, "cancelled", { phase: "" });
    else settle(job, "error", { message: explainNativeError(err && err.message), phase: "" });
  });

  try {
    port.postMessage(buildHostMessage(job));
  } catch (e) {
    settle(job, "error", { message: e.message });
  }
}

function processQueue() {
  if (pumping) { pumpAgain = true; return; }
  pumping = true;
  try {
    do {
      pumpAgain = false;
      const active = jobs.filter((j) => j.state === "running" || j.state === "cancelling").length;
      let slots = settings.maxParallel - active;
      // найстаріші в черзі — першими (масив відсортовано від нових до старих)
      for (let i = jobs.length - 1; i >= 0 && slots > 0; i--) {
        if (jobs[i].state === "queued") {
          startJob(jobs[i]);
          if (jobs[i].state === "running") slots--;
        }
      }
    } while (pumpAgain);
  } finally {
    pumping = false;
  }
  updateBadge();
  persist(false);
}

function requestCancel(job) {
  if (job.state === "queued") {
    settle(job, "cancelled");
    return;
  }
  if (job.state !== "running") return;

  job.state = "cancelling";
  const port = ports.get(job.id);
  if (!port) { settle(job, "cancelled"); return; }
  try { port.postMessage({ action: "cancel" }); } catch { /* порт міг закритись */ }
  persist(true);
  // Якщо хост не відповів (напр. іде extract_info) — рвемо з'єднання; Chrome завершить процес
  cancelTimers.set(job.id, setTimeout(() => {
    if (job.state === "cancelling") settle(job, "cancelled", { phase: "" });
  }, 6000));
}

// --------------------------------------------------------------- команди UI
function trimJobs() {
  while (jobs.length > MAX_JOBS) {
    let idx = -1;
    for (let i = jobs.length - 1; i >= 0; i--) {
      if (!BUSY.includes(jobs[i].state)) { idx = i; break; }
    }
    if (idx < 0) break;
    jobs.splice(idx, 1);
  }
}

function makeJob(it, pageUrl) {
  const kind = it.kind === "ytdlp" ? "ytdlp" : "file";
  const format = normalizeFormat(it.format, settings.defaultFormat);
  let media = ["image", "video", "audio"].includes(it.media) ? it.media : "image";
  if (kind === "ytdlp") media = isAudioFormat(format) ? "audio" : "video";
  return {
    id: crypto.randomUUID(),
    kind,
    media,
    url: it.url,
    urls: kind === "file" && media === "image" ? upgradeCandidates(it.url) : [it.url],
    pageUrl: it.pageUrl || pageUrl || "",
    title: it.title || nameFromUrl(it.url),
    quality: QUALITIES.includes(it.quality) ? it.quality : settings.defaultQuality,
    format,
    thumb: it.thumb || "",
    state: "queued",
    percent: null, bytes: 0, total: 0,
    file: "", size: 0, message: "",
    createdAt: Date.now(),
  };
}

function enqueue(items, pageUrl) {
  let added = 0;
  for (const it of items || []) {
    if (!it || !isHttpUrl(it.url)) continue;
    const fmt = normalizeFormat(it.format, settings.defaultFormat);
    const dup = jobs.some((j) => BUSY.includes(j.state) && j.url === it.url && j.kind === (it.kind === "ytdlp" ? "ytdlp" : "file") &&
      (j.kind !== "ytdlp" || j.format === fmt));
    if (dup) continue;
    jobs.unshift(makeJob(it, pageUrl));
    added++;
  }
  trimJobs();
  persist(true);
  processQueue();
  return { ok: true, added };
}

async function handleMessage(msg) {
  await ready;
  switch (msg && msg.action) {
    case "getState":
      maybeAutoUpdateYtdlp().catch(() => {}); // не чекаємо: оновлення йде у фоні, коли немає активних завантажень
      return { ok: true }; // popup будить service worker, щоб той відновив чергу
    case "enqueue":
      return enqueue(msg.items, msg.pageUrl);
    case "cancel": {
      const job = jobs.find((j) => j.id === msg.id);
      if (job) requestCancel(job);
      return { ok: true };
    }
    case "cancelAll":
      for (const job of [...jobs]) if (BUSY.includes(job.state)) requestCancel(job);
      return { ok: true };
    case "retry": {
      const old = jobs.find((j) => j.id === msg.id);
      if (!old) return { ok: false, error: t("err.recordNotFound") };
      return enqueue([{ kind: old.kind, media: old.media, url: old.url, pageUrl: old.pageUrl, title: old.title, quality: old.quality, format: old.format, thumb: old.thumb }], old.pageUrl);
    }
    case "remove": {
      const i = jobs.findIndex((j) => j.id === msg.id && !BUSY.includes(j.state));
      if (i >= 0) jobs.splice(i, 1);
      persist(true);
      return { ok: true };
    }
    case "clearHistory":
      jobs = jobs.filter((j) => BUSY.includes(j.state));
      persist(true);
      return { ok: true };
    default:
      return { ok: false, error: t("err.unknownAction") };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false; // лише наші сторінки
  handleMessage(msg)
    .then(sendResponse)
    .catch((e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
  return true; // асинхронна відповідь
});

// ----------------------------------------------------------- контекстне меню
function buildMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: "dl-image", title: t("menu.image"), contexts: ["image"] });
    chrome.contextMenus.create({ id: "dl-media", title: t("menu.media"), contexts: ["video", "audio"] });
    chrome.contextMenus.create({ id: "dl-page", title: t("menu.page"), contexts: ["page", "link"] });
    chrome.contextMenus.create({ id: "dl-page-mp3", title: t("menu.pageMp3"), contexts: ["page", "link"] });
  });
}

// Меню зберігається в Chrome між запусками, тому перебудовуємо його лише при встановленні та зміні мови
chrome.runtime.onInstalled.addListener(() => { ready.then(buildMenus); });

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  await ready;
  const pageUrl = info.pageUrl || (tab && tab.url) || "";
  const quality = settings.defaultQuality;
  const format = settings.defaultFormat;

  if (info.menuItemId === "dl-image" && info.srcUrl) {
    enqueue([{ kind: "file", media: "image", url: info.srcUrl, thumb: info.srcUrl }], pageUrl);
  } else if (info.menuItemId === "dl-media") {
    const media = info.mediaType === "audio" ? "audio" : "video";
    if (info.srcUrl && isHttpUrl(info.srcUrl)) {
      enqueue([{ kind: "file", media, url: info.srcUrl }], pageUrl);
    } else {
      // blob:/потокове відео — лише через yt-dlp за URL сторінки
      enqueue([{ kind: "ytdlp", url: pageUrl, title: (tab && tab.title) || "", quality, format }], pageUrl);
    }
  } else if (info.menuItemId === "dl-page") {
    const url = info.linkUrl || pageUrl;
    enqueue([{ kind: "ytdlp", url, title: (tab && tab.title) || "", quality, format }], pageUrl);
  } else if (info.menuItemId === "dl-page-mp3") {
    const url = info.linkUrl || pageUrl;
    enqueue([{ kind: "ytdlp", url, title: (tab && tab.title) || "", quality, format: "mp3" }], pageUrl);
  }
});

// ------------------------------------------------------- автооновлення yt-dlp
// Сайти (особливо YouTube) регулярно змінюються, і стара версія yt-dlp перестає працювати.
// Раз на добу (за умови, що немає активних завантажень) просимо хост оновити yt-dlp.exe.
const UPDATE_EVERY_MS = 24 * 3600 * 1000;
const RETRY_AFTER_ERROR_MS = 6 * 3600 * 1000;
let updatingYtdlp = false;

async function maybeAutoUpdateYtdlp() {
  if (updatingYtdlp || !settings.autoUpdateYtdlp) return;
  if (jobs.some((j) => BUSY.includes(j.state))) return; // не чіпаємо yt-dlp під час завантажень
  const { ytdlpStatus } = await chrome.storage.local.get("ytdlpStatus");
  const last = (ytdlpStatus && ytdlpStatus.checkedAt) || 0;
  if (Date.now() - last < UPDATE_EVERY_MS) return;

  updatingYtdlp = true;
  try {
    const res = await nativeRequest({ action: "update_ytdlp" }, 5 * 60 * 1000);
    if (res && res.status === "ytdlp_info") {
      await chrome.storage.local.set({
        ytdlpStatus: { checkedAt: Date.now(), version: res.version || "", mode: res.mode, updated: !!res.updated, note: res.note || "", error: "" },
      });
    } else {
      throw new Error((res && res.message) || t("err.unknownHostReply"));
    }
  } catch (e) {
    // Повторимо за кілька годин, а не при кожному відкритті popup
    await chrome.storage.local.set({
      ytdlpStatus: { ...(ytdlpStatus || {}), checkedAt: Date.now() - (UPDATE_EVERY_MS - RETRY_AFTER_ERROR_MS), error: String(e.message || e) },
    });
  } finally {
    updatingYtdlp = false;
  }
}

ready.then(() => maybeAutoUpdateYtdlp());
