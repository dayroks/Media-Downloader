// options.js — сторінка налаштувань. Зберігає settings у chrome.storage.local.

const $ = (id) => document.getElementById(id);
let saveTimer;
let savedTimer;

function fill(s) {
  $("dir").value = s.downloadDir;
  $("sortByType").checked = s.sortByType;
  $("maxParallel").value = s.maxParallel;
  $("defaultQuality").value = s.defaultQuality;
  $("defaultFormat").value = s.defaultFormat;
  $("autoUpdateYtdlp").checked = s.autoUpdateYtdlp;
  $("minImageSize").value = s.minImageSize;
  $("language").value = s.language;
}

async function save() {
  const s = normalizeSettings({
    downloadDir: $("dir").value,
    sortByType: $("sortByType").checked,
    maxParallel: $("maxParallel").value,
    defaultQuality: $("defaultQuality").value,
    defaultFormat: $("defaultFormat").value,
    autoUpdateYtdlp: $("autoUpdateYtdlp").checked,
    minImageSize: $("minImageSize").value,
    language: $("language").value,
  });
  await chrome.storage.local.set({ settings: s });
  $("saved").textContent = t("opt.saved");
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => { $("saved").textContent = ""; }, 2000);
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
}

function setStatus(id, text, cls = "") {
  const node = $(id);
  node.textContent = text;
  node.className = `hint ${cls}`.trim();
}

// Список мов (назви мов не перекладаємо — кожна мова підписана собою)
for (const [code, info] of Object.entries(LANGS)) {
  const opt = document.createElement("option");
  opt.value = code;
  opt.textContent = info.name;
  $("language").append(opt);
}

// Застосовує мову до всієї сторінки; без перезавантаження
function applyLanguage(lang) {
  setLang(lang);
  applyI18n();
  fillFormatSelect($("defaultFormat"));
  for (const id of ["dirStatus", "pingStatus", "ytdlpStatus"]) setStatus(id, ""); // старі статуси були іншою мовою
}

$("language").addEventListener("change", () => {
  applyLanguage($("language").value);
  showLastYtdlpCheck();
});

for (const id of ["dir", "sortByType", "maxParallel", "defaultQuality", "defaultFormat", "autoUpdateYtdlp", "minImageSize", "language"]) {
  $(id).addEventListener("change", scheduleSave);
}
$("dir").addEventListener("input", scheduleSave);

// Перевірка/створення папки через хост
async function checkDir() {
  setStatus("dirStatus", t("opt.checking"));
  try {
    const res = await nativeRequest({ action: "check_dir", dir: $("dir").value.trim() });
    if (res.status === "dir_ok") {
      setStatus("dirStatus", t("opt.dirOk", { dir: res.dir }), "ok");
    } else {
      setStatus("dirStatus", res.message || t("opt.dirBad"), "err");
    }
  } catch (e) {
    setStatus("dirStatus", e.message, "err");
  }
}
$("check").addEventListener("click", async () => { await save(); await checkDir(); });

// Системне вікно вибору папки (через tkinter на стороні хоста)
$("browse").addEventListener("click", async () => {
  setStatus("dirStatus", t("opt.pickOpen"));
  try {
    const res = await nativeRequest({ action: "pick_dir", initial: $("dir").value.trim() }, 5 * 60 * 1000);
    if (res.status === "dir_picked") {
      if (res.dir) {
        $("dir").value = res.dir;
        await save();
        await checkDir();
      } else {
        setStatus("dirStatus", t("opt.pickCancelled"));
      }
    } else {
      setStatus("dirStatus", res.message || t("opt.pickFail"), "err");
    }
  } catch (e) {
    setStatus("dirStatus", e.message, "err");
  }
});

$("ping").addEventListener("click", async () => {
  setStatus("pingStatus", t("opt.checking"));
  try {
    const res = await nativeRequest({ action: "ping" });
    const major = parseInt(String(res.version || "0").split(".")[0], 10);
    const features = Array.isArray(res.features) ? res.features : [];
    if (major >= 2 && !features.includes("format")) {
      setStatus("pingStatus", t("opt.hostOldFeatures", { v: res.version }), "err");
    } else if (major < 2) {
      setStatus("pingStatus", t("opt.hostOldVersion", { v: res.version }), "err");
    } else {
      setStatus("pingStatus", t("opt.hostOk", { v: res.version }), "ok");
    }
  } catch (e) {
    setStatus("pingStatus", e.message, "err");
  }
});

// ------------------------------------------------------------------ yt-dlp
function describeYtdlp(res) {
  const where = res.mode === "exe" ? t("opt.ytdlpExe") : t("opt.ytdlpEmbedded");
  return t("opt.ytdlpVersion", { v: res.version || t("opt.versionUnknown"), where });
}

async function showYtdlp(update) {
  const btns = [$("ytdlpUpdate"), $("ytdlpInfo")];
  btns.forEach((b) => { b.disabled = true; });
  setStatus("ytdlpStatus", update ? t("opt.updating") : t("opt.askingHost"));
  try {
    const res = await nativeRequest({ action: update ? "update_ytdlp" : "ytdlp_info" }, update ? 5 * 60 * 1000 : 60000);
    if (res.status !== "ytdlp_info") throw new Error(res.message || t("opt.unknownReply"));
    const text = describeYtdlp(res) + (res.note ? `. ${res.note}` : "");
    setStatus("ytdlpStatus", text, res.mode === "exe" ? "ok" : "");
    if (update) {
      await chrome.storage.local.set({
        ytdlpStatus: { checkedAt: Date.now(), version: res.version || "", mode: res.mode, updated: !!res.updated, note: res.note || "", error: "" },
      });
    }
  } catch (e) {
    const old = /unknown|invalid|Невідом|Неизвестн/i.test(e.message) ? t("opt.maybeOldHost") : "";
    setStatus("ytdlpStatus", e.message + old, "err");
  } finally {
    btns.forEach((b) => { b.disabled = false; });
  }
}
$("ytdlpUpdate").addEventListener("click", () => showYtdlp(true));
$("ytdlpInfo").addEventListener("click", () => showYtdlp(false));

async function showLastYtdlpCheck() {
  const { ytdlpStatus } = await chrome.storage.local.get("ytdlpStatus");
  if (ytdlpStatus && ytdlpStatus.version) {
    const when = new Date(ytdlpStatus.checkedAt).toLocaleString(localeTag(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    setStatus("ytdlpStatus", t("opt.lastCheck", { when, v: ytdlpStatus.version }) + (ytdlpStatus.error ? t("opt.lastCheckError", { err: ytdlpStatus.error }) : ""));
  }
}

(async () => {
  const { settings } = await chrome.storage.local.get("settings");
  const s = normalizeSettings(settings);
  applyLanguage(s.language);
  fill(s);
  await showLastYtdlpCheck();
})();
