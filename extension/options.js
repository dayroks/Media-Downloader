// options.js — сторінка налаштувань. Зберігає settings у chrome.storage.local.

const $ = (id) => document.getElementById(id);
let saveTimer;
let savedTimer;

function fill(s) {
  $("dir").value = s.downloadDir;
  $("sortByType").checked = s.sortByType;
  $("maxParallel").value = s.maxParallel;
  $("defaultQuality").value = s.defaultQuality;
  $("minImageSize").value = s.minImageSize;
}

async function save() {
  const s = normalizeSettings({
    downloadDir: $("dir").value,
    sortByType: $("sortByType").checked,
    maxParallel: $("maxParallel").value,
    defaultQuality: $("defaultQuality").value,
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

for (const id of ["dir", "sortByType", "maxParallel", "defaultQuality", "minImageSize"]) {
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
    if (major < 2) {
      setStatus("pingStatus", `Хост працює, але версія ${res.version} застаріла. Замініть native-host/yt_dlp_host.py на новий.`, "err");
    } else {
      setStatus("pingStatus", `Хост працює (версія ${res.version}).`, "ok");
    }
  } catch (e) {
    setStatus("pingStatus", e.message, "err");
  }
});

(async () => {
  const { settings } = await chrome.storage.local.get("settings");
  fill(normalizeSettings(settings));
})();
