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
  });
  await chrome.storage.local.set({ settings: s });
  $("saved").textContent = "Збережено ✓";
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

fillFormatSelect($("defaultFormat"));
for (const id of ["dir", "sortByType", "maxParallel", "defaultQuality", "defaultFormat", "autoUpdateYtdlp", "minImageSize"]) {
  $(id).addEventListener("change", scheduleSave);
}
$("dir").addEventListener("input", scheduleSave);

// Перевірка/створення папки через хост
async function checkDir() {
  setStatus("dirStatus", "Перевіряємо…");
  try {
    const res = await nativeRequest({ action: "check_dir", dir: $("dir").value.trim() });
    if (res.status === "dir_ok") {
      setStatus("dirStatus", `Папка доступна для запису: ${res.dir}`, "ok");
    } else {
      setStatus("dirStatus", res.message || "Папка недоступна.", "err");
    }
  } catch (e) {
    setStatus("dirStatus", e.message, "err");
  }
}
$("check").addEventListener("click", async () => { await save(); await checkDir(); });

// Системне вікно вибору папки (через tkinter на стороні хоста)
$("browse").addEventListener("click", async () => {
  setStatus("dirStatus", "Вікно вибору папки відкрито на екрані…");
  try {
    const res = await nativeRequest({ action: "pick_dir", initial: $("dir").value.trim() }, 5 * 60 * 1000);
    if (res.status === "dir_picked") {
      if (res.dir) {
        $("dir").value = res.dir;
        await save();
        await checkDir();
      } else {
        setStatus("dirStatus", "Вибір скасовано.");
      }
    } else {
      setStatus("dirStatus", res.message || "Не вдалося відкрити вікно вибору. Впишіть шлях вручну.", "err");
    }
  } catch (e) {
    setStatus("dirStatus", e.message, "err");
  }
});

$("ping").addEventListener("click", async () => {
  setStatus("pingStatus", "Перевіряємо…");
  try {
    const res = await nativeRequest({ action: "ping" });
    const major = parseInt(String(res.version || "0").split(".")[0], 10);
    const features = Array.isArray(res.features) ? res.features : [];
    if (major >= 2 && !features.includes("format")) {
      setStatus("pingStatus", `Хост працює (версія ${res.version}), але він старий: вибір формату та автооновлення недоступні. Запустіть новий інсталятор.`, "err");
    } else if (major < 2) {
      setStatus("pingStatus", `Хост працює, але версія ${res.version} застаріла. Замініть native-host/yt_dlp_host.py на новий.`, "err");
    } else {
      setStatus("pingStatus", `Хост працює (версія ${res.version}).`, "ok");
    }
  } catch (e) {
    setStatus("pingStatus", e.message, "err");
  }
});

// ------------------------------------------------------------------ yt-dlp
function describeYtdlp(res) {
  const where = res.mode === "exe" ? "окремий yt-dlp.exe (оновлюється)" : "вбудований у хост (без автооновлення)";
  return `Версія yt-dlp: ${res.version || "невідома"} · ${where}`;
}

async function showYtdlp(update) {
  const btns = [$("ytdlpUpdate"), $("ytdlpInfo")];
  btns.forEach((b) => { b.disabled = true; });
  setStatus("ytdlpStatus", update ? "Оновлюємо yt-dlp, це може тривати до хвилини…" : "Запитуємо хост…");
  try {
    const res = await nativeRequest({ action: update ? "update_ytdlp" : "ytdlp_info" }, update ? 5 * 60 * 1000 : 60000);
    if (res.status !== "ytdlp_info") throw new Error(res.message || "Невідома відповідь хоста.");
    const text = describeYtdlp(res) + (res.note ? `. ${res.note}` : "");
    setStatus("ytdlpStatus", text, res.mode === "exe" ? "ok" : "");
    if (update) {
      await chrome.storage.local.set({
        ytdlpStatus: { checkedAt: Date.now(), version: res.version || "", mode: res.mode, updated: !!res.updated, note: res.note || "", error: "" },
      });
    }
  } catch (e) {
    const old = /unknown|invalid|Невідом/i.test(e.message) ? " Імовірно, хост старої версії: запустіть новий інсталятор." : "";
    setStatus("ytdlpStatus", e.message + old, "err");
  } finally {
    btns.forEach((b) => { b.disabled = false; });
  }
}
$("ytdlpUpdate").addEventListener("click", () => showYtdlp(true));
$("ytdlpInfo").addEventListener("click", () => showYtdlp(false));

(async () => {
  const { settings, ytdlpStatus } = await chrome.storage.local.get(["settings", "ytdlpStatus"]);
  fill(normalizeSettings(settings));
  if (ytdlpStatus && ytdlpStatus.version) {
    const when = new Date(ytdlpStatus.checkedAt).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    setStatus("ytdlpStatus", `Остання перевірка: ${when} · версія ${ytdlpStatus.version}${ytdlpStatus.error ? ` · помилка: ${ytdlpStatus.error}` : ""}`);
  }
})();
