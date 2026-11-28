// popup.js — інтерфейс розширення.
// Стан черги/історії лежить у chrome.storage.local (ключ "jobs"), його веде background.js.
// Popup лише відображає його та шле команди у background.

const $ = (id) => document.getElementById(id);
const BUSY = ["queued", "running", "cancelling"];

let settings = { ...DEFAULT_SETTINGS };
let jobs = [];
let page = { url: "", title: "", items: [], blobVideos: 0, ytPage: false, pageVideo: false };
const selected = new Set(); // URL вибраних елементів

// ------------------------------------------------------------- допоміжне
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, "");
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c) node.append(c);
  return node;
}

let toastTimer;
function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

// Повертає завжди об'єкт {ok, ...}; якщо service worker застарілий або не відповів — зрозуміла помилка
async function send(action, extra = {}) {
  try {
    const res = await chrome.runtime.sendMessage({ action, ...extra });
    if (!res) {
      return {
        ok: false,
        error: "Фоновий скрипт не відповідає (імовірно, стара версія). Натисніть ⟳ на картці розширення в chrome://extensions і відкрийте popup знову.",
      };
    }
    return res;
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function fmtTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// ------------------------------------------------------------------ вкладки
function showTab(name) {
  for (const b of document.querySelectorAll(".tabs button")) b.classList.toggle("active", b.dataset.tab === name);
  for (const n of ["page", "link", "queue", "history"]) $(`tab-${n}`).hidden = n !== name;
  if (name === "link") $("linkInput").focus();
}
for (const b of document.querySelectorAll(".tabs button")) b.addEventListener("click", () => showTab(b.dataset.tab));
$("settingsBtn").addEventListener("click", () => chrome.runtime.openOptionsPage());

// --------------------------------------------------- сканер сторінки (інжектується)
// УВАГА: функція серіалізується і виконується на сторінці, тому має бути самодостатньою.
function scanPage() {
  const items = [];
  const seen = new Set();
  let blobVideos = 0;

  const abs = (u) => { if (!u) return null; try { return new URL(u, document.baseURI).href; } catch { return null; } };
  const isHttp = (u) => !!u && /^https?:/i.test(u);
  const add = (it) => {
    if (!isHttp(it.url) || seen.has(it.url)) return;
    seen.add(it.url);
    items.push(it);
  };
  // Вибирає найбільший варіант із srcset ("url 480w, url2 2x")
  const bestFromSrcset = (srcset) => {
    if (!srcset) return null;
    let best = null, bestScore = -1;
    for (const part of srcset.split(/,\s+/)) {
      const [u, d] = part.trim().split(/\s+/);
      if (!u) continue;
      let score = 1;
      if (d) { const n = parseFloat(d); if (!isNaN(n)) score = d.endsWith("x") ? n * 1000 : n; }
      if (score > bestScore) { best = u; bestScore = score; }
    }
    return best;
  };

  // --- Посилання на відео (YouTube, відеопіни Pinterest): їх завантажує yt-dlp ---
  const videoLinks = new Map();
  const videoSel = "video, [data-test-id*='video'], [data-test-id*='Video']";
  const ytKey = (href) => {
    try {
      const u = new URL(href);
      const h = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
      if (h === "youtube.com") {
        const v = u.searchParams.get("v");
        if (u.pathname === "/watch" && v) return { key: "yt:" + v, url: "https://www.youtube.com/watch?v=" + v, id: v };
        const m = u.pathname.match(/^\/(shorts|live)\/([\w-]{6,})/);
        if (m) return { key: "yt:" + m[2], url: "https://www.youtube.com/" + m[1] + "/" + m[2], id: m[2] };
      } else if (h === "youtu.be") {
        const id = u.pathname.slice(1).split("/")[0];
        if (id) return { key: "yt:" + id, url: "https://www.youtube.com/watch?v=" + id, id };
      }
    } catch { /* ignore */ }
    return null;
  };
  const pinKey = (href) => {
    try {
      const u = new URL(href);
      if (/(^|\.)pinterest\.[a-z.]+$/i.test(u.hostname)) {
        const m = u.pathname.match(/^\/pin\/(\d+)/);
        if (m) return { key: "pin:" + m[1], url: u.origin + "/pin/" + m[1] + "/", id: null };
      }
    } catch { /* ignore */ }
    return null;
  };
  const videoAnchorInfo = (a) => {
    const h = abs(a.getAttribute("href"));
    if (!h) return null;
    const yt = ytKey(h);
    if (yt) return yt;
    const pin = pinKey(h);
    return pin && a.querySelector(videoSel) ? pin : null;
  };
  const addVideoLink = (info, title, thumb) => {
    const t = (title || "").replace(/\s+/g, " ").trim().slice(0, 120);
    const prev = videoLinks.get(info.key);
    if (prev) {
      if (t.length > prev.title.length) prev.title = t;
      if (!prev.thumb && thumb) prev.thumb = thumb;
      return;
    }
    videoLinks.set(info.key, {
      type: "ytvideo", url: info.url, title: t, w: 0, h: 0,
      thumb: info.id ? "https://i.ytimg.com/vi/" + info.id + "/hqdefault.jpg" : thumb || "",
    });
  };

  // Відео поточної сторінки — першим
  const pageYt = ytKey(location.href);
  if (pageYt) addVideoLink(pageYt, document.title.replace(/\s*-\s*YouTube$/, ""), null);
  for (const a of document.querySelectorAll("a[href]")) {
    const info = videoAnchorInfo(a);
    if (!info) continue;
    const im = a.querySelector("img");
    const vid = a.querySelector("video");
    addVideoLink(
      info,
      a.getAttribute("title") || a.getAttribute("aria-label") || (im && im.alt) || a.textContent,
      (im && abs(im.currentSrc || im.src)) || (vid && abs(vid.poster)) || ""
    );
  }

  for (const img of document.images) {
    const parentLink = img.closest("a[href]");
    if (parentLink && videoAnchorInfo(parentLink)) continue; // мініатюра відео — це окрема картка відео
    const cur = abs(img.currentSrc || img.src);
    let full = bestFromSrcset(img.srcset) || bestFromSrcset(img.getAttribute("data-srcset"));
    if (!full) {
      const pic = img.closest("picture");
      if (pic) for (const s of pic.querySelectorAll("source")) { full = bestFromSrcset(s.srcset); if (full) break; }
    }
    full = abs(full) ||
      abs(img.getAttribute("data-src") || img.getAttribute("data-original") || img.getAttribute("data-lazy-src")) ||
      cur;
    const thumb = isHttp(cur) ? cur : full;
    add({ type: "image", url: full, thumb, w: img.naturalWidth || 0, h: img.naturalHeight || 0 });
  }

  // Посилання на повнорозмірні картинки (галереї)
  for (const a of document.querySelectorAll("a[href]")) {
    const h = abs(a.getAttribute("href"));
    if (h && /\.(jpe?g|png|gif|webp|avif|bmp)(\?|#|$)/i.test(h)) add({ type: "image", url: h, thumb: h, w: 0, h: 0 });
  }

  for (const v of document.querySelectorAll("video")) {
    const srcs = [v.currentSrc, v.src, ...[...v.querySelectorAll("source")].map((s) => s.src)].filter(Boolean);
    const poster = abs(v.poster) || "";
    let direct = false;
    for (const s of srcs) {
      if (isHttp(s) && !/\.(m3u8|mpd)(\?|#|$)/i.test(s)) {
        add({ type: "video", url: s, thumb: poster, w: v.videoWidth || 0, h: v.videoHeight || 0 });
        direct = true;
      }
    }
    if (!direct) blobVideos++;
  }

  const ogVideo = document.querySelector('meta[property="og:video"], meta[property="og:video:url"]');
  if (ogVideo) add({ type: "video", url: abs(ogVideo.content), thumb: "", w: 0, h: 0 });

  return {
    url: location.href,
    title: document.title,
    items: [...videoLinks.values(), ...items],
    blobVideos,
    ytPage: /(^|\.)youtube\.com$|^youtu\.be$/.test(location.hostname),
    pageVideo: !!pageYt,
  };
}

// Прибирає дублі (одне й те саме зображення в різних розмірах)
function dedupe(items) {
  const map = new Map();
  for (const it of items) {
    const key = it.type === "image" ? upgradeCandidates(it.url)[0] : it.url;
    const prev = map.get(key);
    if (!prev || it.w * it.h > prev.w * prev.h) map.set(key, it);
  }
  return [...map.values()];
}

async function scanActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  page.url = (tab && tab.url) || "";
  page.title = (tab && tab.title) || "";

  if (!isHttpUrl(page.url)) {
    $("pageInfo").textContent = "Відкрийте сторінку сайту (http/https), щоб знайти зображення й відео.";
    $("ytdlpBtn").disabled = true;
    return;
  }

  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scanPage });
    const data = res && res.result;
    if (data) {
      page.items = dedupe(data.items);
      page.blobVideos = data.blobVideos;
      page.ytPage = data.ytPage;
      page.pageVideo = data.pageVideo;
      page.title = data.title || page.title;
      if (data.ytPage && !data.pageVideo) {
        $("ytdlpBtn").disabled = true;
        $("ytdlpBtn").title = "Це не сторінка відео — виберіть відео зі списку";
      }
    }
  } catch (e) {
    $("pageInfo").textContent = `Не вдалося просканувати сторінку: ${e.message}`;
    return;
  }
  renderGrid();
}

// ------------------------------------------------------------ сітка медіа
function visibleItems() {
  const small = $("showSmall").checked;
  return page.items
    .filter((it) => {
      if (it.type !== "image") return true; // відео показуємо завжди
      if (!it.w || !it.h) return true;      // розмір невідомий (ледаче завантаження) — не ховаємо
      return small || Math.max(it.w, it.h) >= settings.minImageSize;
    })
    // спочатку відео (yt-dlp), потім прямі відео, потім зображення за площею
    .sort((a, b) => {
      const rank = { ytvideo: 0, video: 1, image: 2 };
      return rank[a.type] - rank[b.type] || (a.type === "image" ? b.w * b.h - a.w * a.h : 0);
    })
    .slice(0, 300);
}

function updateSelectedUi() {
  const n = selected.size;
  $("downloadSelected").textContent = `Завантажити вибрані (${n})`;
  $("downloadSelected").disabled = n === 0;
}

function renderGrid() {
  const list = visibleItems();
  const images = list.filter((i) => i.type === "image").length;
  const ytVideos = list.filter((i) => i.type === "ytvideo").length;
  const direct = list.filter((i) => i.type === "video").length;
  const parts = [`${images} зображень`, `${ytVideos} відео (yt-dlp)`];
  if (direct) parts.push(`${direct} прямих відео`);
  $("pageInfo").textContent = list.length
    ? `Знайдено: ${parts.join(", ")}.`
    : "Нічого не знайдено. Спробуйте прокрутити сторінку й відкрити popup знову.";
  $("gridToolbar").hidden = list.length === 0;

  $("grid").replaceChildren(
    ...list.map((it) => {
      const card = el("div", { class: "card" + (selected.has(it.url) ? " selected" : ""), title: it.url });
      if (it.thumb) card.append(el("img", { src: it.thumb, loading: "lazy", referrerpolicy: "no-referrer", alt: "" }));
      else card.append(el("div", { class: "placeholder", text: "▶" }));
      card.append(el("span", { class: "tick", text: "✓" }));
      if (it.type === "ytvideo") {
        card.append(el("span", { class: "tag top", text: "▶ yt-dlp" }));
        if (it.title) card.append(el("div", { class: "cap", text: it.title }));
        card.title = it.title ? `${it.title}\n${it.url}` : it.url;
      } else {
        const label = it.type === "video" ? "VIDEO" : it.w && it.h ? `${it.w}×${it.h}` : "IMG";
        card.append(el("span", { class: "tag", text: label }));
      }
      card.addEventListener("click", () => {
        if (selected.has(it.url)) selected.delete(it.url); else selected.add(it.url);
        card.classList.toggle("selected", selected.has(it.url));
        updateSelectedUi();
      });
      return card;
    })
  );

  if (page.ytPage && !page.pageVideo) {
    $("ytdlpHint").hidden = false;
    $("ytdlpHint").textContent = "Це не сторінка відео: виберіть відео зі списку (позначка yt-dlp) або відкрийте потрібне відео.";
  } else if (page.blobVideos && !ytVideos) {
    $("ytdlpHint").hidden = false;
    $("ytdlpHint").textContent = `На сторінці є відео без прямого посилання (${page.blobVideos}) — завантажте його кнопкою yt-dlp.`;
  } else {
    $("ytdlpHint").hidden = true;
  }
  updateSelectedUi();
}

$("showSmall").addEventListener("change", renderGrid);
$("selectAll").addEventListener("click", () => { for (const it of visibleItems()) selected.add(it.url); renderGrid(); });
$("selectNone").addEventListener("click", () => { selected.clear(); renderGrid(); });

$("downloadSelected").addEventListener("click", async () => {
  const quality = $("quality").value;
  const format = $("format").value;
  const audioOnly = isAudioFormat(format);
  const chosen = page.items
    .filter((it) => selected.has(it.url))
    .map((it) => {
      if (it.type === "ytvideo") {
        return { kind: "ytdlp", url: it.url, title: it.title, quality, format, thumb: it.thumb || "" };
      }
      // Пряме відео + вибрано "лише звук": віддаємо yt-dlp/ffmpeg, щоб витягти звук
      if (it.type === "video" && audioOnly) {
        return { kind: "ytdlp", url: it.url, title: nameFromUrl(it.url), quality, format, thumb: it.thumb || "" };
      }
      return { kind: "file", media: it.type, url: it.url, thumb: it.thumb || "" };
    });
  if (!chosen.length) return;
  const res = await send("enqueue", { items: chosen, pageUrl: page.url });
  if (res && res.ok) {
    toast(res.added ? `Додано в чергу: ${res.added}` : "Ці файли вже в черзі.");
    selected.clear();
    renderGrid();
    showTab("queue");
  } else {
    toast(`Помилка: ${(res && res.error) || "невідома"}`);
  }
});

$("ytdlpBtn").addEventListener("click", async () => {
  const res = await send("enqueue", {
    items: [{ kind: "ytdlp", url: page.url, title: page.title, quality: $("quality").value, format: $("format").value }],
    pageUrl: page.url,
  });
  if (res && res.ok) {
    toast(res.added ? "Відео додано в чергу." : "Це посилання вже в черзі.");
    showTab("queue");
  } else {
    toast(`Помилка: ${(res && res.error) || "невідома"}`);
  }
});

// ------------------------------------------------- завантаження за посиланням
function updateLinkUi() {
  const n = parseUrls($("linkInput").value).length;
  $("linkBtn").textContent = `Завантажити (${n})`;
  $("linkBtn").disabled = n === 0;
}
$("linkInput").addEventListener("input", updateLinkUi);
$("linkClear").addEventListener("click", () => { $("linkInput").value = ""; updateLinkUi(); $("linkInput").focus(); });

$("linkBtn").addEventListener("click", async () => {
  const urls = parseUrls($("linkInput").value);
  if (!urls.length) { toast("Не знайдено жодного посилання http(s)."); return; }
  const quality = $("linkQuality").value;
  const format = $("linkFormat").value;
  const items = urls.map((url) =>
    // Пряме посилання на картинку качаємо як файл; усе інше (відео, музика, сторінки) — через yt-dlp
    IMAGE_URL_RE.test(url)
      ? { kind: "file", media: "image", url, thumb: url }
      : { kind: "ytdlp", url, title: nameFromUrl(url), quality, format }
  );
  const res = await send("enqueue", { items, pageUrl: "" });
  if (res && res.ok) {
    toast(res.added ? `Додано в чергу: ${res.added}` : "Ці посилання вже в черзі.");
    if (res.added) { $("linkInput").value = ""; updateLinkUi(); showTab("queue"); }
  } else {
    toast(`Помилка: ${(res && res.error) || "невідома"}`);
  }
});

// Формат/якість: однакові списки на двох вкладках, якість вимикається для "лише звук"
for (const [fmtId, qualId] of [["format", "quality"], ["linkFormat", "linkQuality"]]) {
  fillFormatSelect($(fmtId));
  $(fmtId).addEventListener("change", () => syncQualityState($(fmtId), $(qualId)));
}

// -------------------------------------------------------- черга й історія
function thumbFor(j) {
  const box = el("div", { class: "thumb" });
  if (j.media === "image" && j.thumb) box.append(el("img", { src: j.thumb, referrerpolicy: "no-referrer", alt: "" }));
  else box.textContent = j.media === "audio" ? "♪" : j.media === "image" ? "🖼" : "🎞";
  return box;
}

function activeRow(j) {
  const pct = typeof j.percent === "number" ? j.percent : null;
  let sub;
  if (j.state === "queued") sub = "У черзі";
  else if (j.state === "cancelling") sub = "Скасування…";
  else if (j.phase === "processing") sub = "Обробка файлу (ffmpeg)…";
  else if (pct !== null) {
    sub = `${Math.round(pct)}%`;
    if (j.total) sub += ` · ${formatBytes(j.bytes)} / ${formatBytes(j.total)}`;
    else if (j.bytes) sub += ` · ${formatBytes(j.bytes)}`;
  } else sub = j.bytes ? `Завантаження… ${formatBytes(j.bytes)}` : "Завантаження…";
  if (j.kind === "ytdlp" && j.format) sub = `${j.format.toUpperCase()} · ${sub}`;

  const bar = el("progress", { max: 100 });
  if (pct !== null) bar.value = pct;
  bar.hidden = j.state === "queued";

  return el("div", { class: "row" },
    thumbFor(j),
    el("div", { class: "main" },
      el("div", { class: "title", text: j.title || nameFromUrl(j.url), title: j.url }),
      el("div", { class: "sub", text: sub }),
      bar
    ),
    el("div", { class: "actions" },
      el("button", { text: "✕", title: "Скасувати", disabled: j.state === "cancelling", onclick: () => send("cancel", { id: j.id }) })
    )
  );
}

async function hostAction(action, path) {
  try {
    const res = await nativeRequest({ action, path }, 15000);
    if (res && res.status === "error") toast(res.message);
  } catch (e) {
    toast(e.message);
  }
}

function historyRow(j) {
  const icon = { done: "✓", error: "✕", cancelled: "⊘" }[j.state] || "•";
  const title = j.state === "done" && j.file ? baseName(j.file) : j.title || nameFromUrl(j.url);
  let sub = fmtTime(j.finishedAt || j.createdAt);
  let subClass = "sub";
  if (j.state === "done") sub += ` · ${formatBytes(j.size)}${j.kind === "ytdlp" && j.format ? " · " + j.format.toUpperCase() : ""}`;
  else if (j.state === "cancelled") sub += " · Скасовано";
  else { sub += ` · ${j.message || "Помилка"}`; subClass = "sub error"; }

  const actions = el("div", { class: "actions" });
  if (j.state === "done" && j.file) {
    actions.append(
      el("button", { text: "Папка", title: "Показати у папці", onclick: () => hostAction("reveal", j.file) }),
      el("button", { text: "Відкрити", onclick: () => hostAction("open_path", j.file) })
    );
  }
  actions.append(
    el("button", { text: "↻", title: "Завантажити ще раз", onclick: async () => {
      const r = await send("retry", { id: j.id });
      if (r && r.ok) { toast("Додано в чергу."); showTab("queue"); } else toast((r && r.error) || "Помилка");
    } }),
    el("button", { text: "✕", title: "Видалити із списку", onclick: () => send("remove", { id: j.id }) })
  );

  return el("div", { class: "row" },
    el("div", { class: `state ${j.state}`, text: icon }),
    thumbFor(j),
    el("div", { class: "main" },
      el("div", { class: "title", text: title, title: j.file || j.url }),
      el("div", { class: subClass, text: sub, title: j.message || "" })
    ),
    actions
  );
}

function renderJobs() {
  const active = jobs.filter((j) => BUSY.includes(j.state));
  const finished = jobs.filter((j) => !BUSY.includes(j.state));

  $("queueBadge").hidden = active.length === 0;
  $("queueBadge").textContent = String(active.length);
  $("cancelAll").disabled = active.length === 0;
  $("clearHistory").disabled = finished.length === 0;

  $("queueList").replaceChildren(
    ...(active.length ? active.map(activeRow) : [el("div", { class: "empty", text: "Немає активних завантажень" })])
  );
  $("historyList").replaceChildren(
    ...(finished.length ? finished.map(historyRow) : [el("div", { class: "empty", text: "Історія порожня" })])
  );
}

$("cancelAll").addEventListener("click", () => send("cancelAll"));
$("clearHistory").addEventListener("click", () => send("clearHistory"));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.jobs) { jobs = changes.jobs.newValue || []; renderJobs(); }
  if (changes.settings) settings = normalizeSettings(changes.settings.newValue);
});

// ------------------------------------------------------------- ініціалізація
(async () => {
  const data = await chrome.storage.local.get(["jobs", "settings"]);
  settings = normalizeSettings(data.settings);
  jobs = Array.isArray(data.jobs) ? data.jobs : [];
  for (const [fmtId, qualId] of [["format", "quality"], ["linkFormat", "linkQuality"]]) {
    $(fmtId).value = settings.defaultFormat;
    $(qualId).value = settings.defaultQuality;
    syncQualityState($(fmtId), $(qualId));
  }
  updateLinkUi();
  renderJobs();
  await send("getState").catch(() => {}); // будимо service worker (він відновить чергу)
  await scanActiveTab();
})();
