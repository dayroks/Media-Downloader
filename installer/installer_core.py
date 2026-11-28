# -*- coding: utf-8 -*-
r"""
Ядро автоінсталятора Media Downloader (Windows). Без GUI — щоб логіку можна було тестувати.

Що робить install():
  1) копіює розширення в <папка встановлення>\extension;
  2) копіює хост (yt_dlp_host.exe, Python усередині) в <папка встановлення>\host;
  3) завантажує yt-dlp.exe (оновлюваний), ffmpeg і Deno в host\bin (хост сам додає цю папку в PATH);
  4) пише маніфест Native Messaging і реєструє його в HKCU (для всіх профілів Chrome).
Чого він НЕ може: встановити розширення в профіль Chrome без дії користувача —
Chrome дозволяє це лише через Web Store або "Load unpacked". Тому далі йде один ручний крок.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

HOST_NAME = "com.mydomain.ytdlp"
# Фіксований ID: він виводиться з поля "key" у extension/manifest.json, тому однаковий на будь-якому ПК
EXTENSION_ID = "cmcaadkeelohgncmnmondfohnleahdbd"
APP_DIR_NAME = "MediaDownloader"

FFMPEG_URL = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip"
DENO_URL = "https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip"
YTDLP_URL = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
USER_AGENT = "MediaDownloaderSetup/2.0"


# ------------------------------------------------------------------ шляхи
def _local_appdata():
    return Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))


def default_install_dir():
    return _local_appdata() / APP_DIR_NAME


def chrome_user_data_dir():
    return _local_appdata() / "Google" / "Chrome" / "User Data"


def _source_root():
    """Корінь проєкту при запуску з вихідників (installer/..)."""
    return Path(__file__).resolve().parent.parent


def bundled_extension_dir():
    if getattr(sys, "frozen", False):
        return Path(sys._MEIPASS) / "extension"
    return _source_root() / "extension"


def bundled_host_dir():
    if getattr(sys, "frozen", False):
        return Path(sys._MEIPASS) / "host"
    return Path(__file__).resolve().parent / "build" / "host_dist" / "yt_dlp_host"


# --------------------------------------------------------- Chrome і профілі
def find_chrome_exe():
    candidates = []
    for env in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        base = os.environ.get(env)
        if base:
            candidates.append(Path(base) / "Google" / "Chrome" / "Application" / "chrome.exe")
    try:
        import winreg
        for root in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
            try:
                with winreg.OpenKey(root, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe") as key:
                    candidates.insert(0, Path(winreg.QueryValue(key, None)))
            except OSError:
                pass
    except ImportError:
        pass
    for path in candidates:
        if path.is_file():
            return path
    return None


def list_profiles(user_data_dir):
    """Профілі Chrome з Local State: [{dir, name, email, label}], у порядку, як у браузері."""
    state_file = Path(user_data_dir) / "Local State"
    try:
        data = json.loads(state_file.read_text(encoding="utf-8"))
        profile = data.get("profile", {})
        cache = profile.get("info_cache", {})
    except (OSError, ValueError):
        return []
    order = [d for d in profile.get("profiles_order", []) if d in cache]
    order += sorted(d for d in cache if d not in order)

    result = []
    for directory in order:
        info = cache[directory] or {}
        name = info.get("name") or directory
        email = info.get("user_name") or ""
        label = f"{email} — {name}" if email else f"{name} (без акаунта Google)"
        result.append({"dir": directory, "name": name, "email": email, "label": label})
    return result


def open_chrome_profile(chrome_exe, profile_dir, url="chrome://extensions"):
    subprocess.Popen([str(chrome_exe), f"--profile-directory={profile_dir}", url])


# ------------------------------------------------------------- завантаження
def download(url, dest, progress=None):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as resp, open(dest, "wb") as out:
        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = resp.read(1024 * 256)
            if not chunk:
                break
            out.write(chunk)
            done += len(chunk)
            if progress:
                progress(done, total)


def install_tool(url, wanted_names, bin_dir, log, label):
    """Завантажує zip і виймає потрібні exe в bin_dir (шлях усередині архіву неважливий)."""
    wanted = {n.lower() for n in wanted_names}
    if all((bin_dir / n).is_file() for n in wanted_names):
        log(f"{label}: уже встановлено — пропускаю.")
        return
    bin_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        archive = Path(tmp) / "tool.zip"
        last = [-1]

        def progress(done, total):
            if total:
                pct = int(done * 100 / total)
                if pct // 10 != last[0] // 10:
                    last[0] = pct
                    log(f"{label}: завантаження {pct}% ({done // (1024 * 1024)} / {total // (1024 * 1024)} МБ)")

        log(f"{label}: завантаження…")
        download(url, archive, progress)
        found = set()
        with zipfile.ZipFile(archive) as zf:
            for member in zf.namelist():
                base = os.path.basename(member).lower()
                if base in wanted:
                    with zf.open(member) as src, open(bin_dir / base, "wb") as dst:
                        shutil.copyfileobj(src, dst)
                    found.add(base)
        missing = wanted - found
        if missing:
            raise RuntimeError(f"{label}: в архіві немає {', '.join(sorted(missing))}")
    log(f"{label}: готово.")


def install_ytdlp(bin_dir, log, force=False):
    """Завантажує окремий yt-dlp.exe. Хост запускає саме його й може оновлювати (yt-dlp -U)."""
    target = bin_dir / "yt-dlp.exe"
    if target.is_file() and not force:
        log("yt-dlp: уже встановлено — пропускаю (оновлюється з розширення).")
        return
    bin_dir.mkdir(parents=True, exist_ok=True)
    tmp = bin_dir / "yt-dlp.exe.download"
    last = [-1]

    def progress(done, total):
        if total:
            pct = int(done * 100 / total)
            if pct // 20 != last[0] // 20:
                last[0] = pct
                log(f"yt-dlp: завантаження {pct}% ({done // (1024 * 1024)} / {total // (1024 * 1024)} МБ)")

    log("yt-dlp: завантаження…")
    try:
        download(YTDLP_URL, tmp, progress)
        if tmp.stat().st_size < 5 * 1024 * 1024:
            raise RuntimeError("yt-dlp: завантажений файл підозріло малий")
        os.replace(tmp, target)
    finally:
        try:
            tmp.unlink()
        except OSError:
            pass
    log("yt-dlp: готово.")


# ---------------------------------------------------- Native Messaging хост
def build_native_manifest(host_exe):
    return {
        "name": HOST_NAME,
        "description": "Media Downloader native host",
        "path": str(host_exe),
        "type": "stdio",
        "allowed_origins": [f"chrome-extension://{EXTENSION_ID}/"],
    }


def write_native_manifest(install_dir, host_exe):
    path = Path(install_dir) / f"{HOST_NAME}.json"
    path.write_text(json.dumps(build_native_manifest(host_exe), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


REGISTRY_KEY = rf"Software\Google\Chrome\NativeMessagingHosts\{HOST_NAME}"


def register_native_host(manifest_path):
    import winreg  # лише Windows
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, REGISTRY_KEY) as key:
        winreg.SetValueEx(key, None, 0, winreg.REG_SZ, str(manifest_path))


def unregister_native_host():
    import winreg
    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, REGISTRY_KEY)
    except FileNotFoundError:
        pass


# ----------------------------------------------------------------- головне
def install(install_dir, with_ffmpeg, with_deno, log, with_ytdlp=True):
    """Повертає шлях до розпакованого розширення (його треба вказати в Chrome → Load unpacked)."""
    install_dir = Path(install_dir)
    install_dir.mkdir(parents=True, exist_ok=True)

    log("1/4 Копіюю розширення…")
    ext_src = bundled_extension_dir()
    if not (ext_src / "manifest.json").is_file():
        raise RuntimeError(f"У пакеті не знайдено розширення: {ext_src}")
    ext_dst = install_dir / "extension"
    if ext_dst.exists():
        shutil.rmtree(ext_dst)
    shutil.copytree(ext_src, ext_dst)

    log("2/4 Копіюю хост (Python усередині, окремо встановлювати не треба)…")
    host_src = bundled_host_dir()
    host_dst = install_dir / "host"
    if not (host_src / "yt_dlp_host.exe").is_file():
        raise RuntimeError(f"У пакеті не знайдено хост: {host_src}")
    try:
        shutil.copytree(host_src, host_dst, dirs_exist_ok=True)  # папка bin (ffmpeg) не зачіпається
    except PermissionError:
        raise RuntimeError("Не вдалося замінити файли хоста: завершіть завантаження й закрийте Chrome, потім повторіть.") from None
    bin_dir = host_dst / "bin"

    log("3/4 Додаткові програми…")
    if with_ytdlp:
        install_ytdlp(bin_dir, log)
    else:
        log("yt-dlp: пропущено (використовуватиметься вбудований, без автооновлення).")
    if with_ffmpeg:
        install_tool(FFMPEG_URL, ["ffmpeg.exe", "ffprobe.exe"], bin_dir, log, "ffmpeg")
    else:
        log("ffmpeg: пропущено (без нього не працюватиме склейка відео й mp3).")
    if with_deno:
        install_tool(DENO_URL, ["deno.exe"], bin_dir, log, "Deno")
    else:
        log("Deno: пропущено (потрібен yt-dlp для YouTube).")

    log("4/4 Реєструю хост у Chrome…")
    manifest = write_native_manifest(install_dir, host_dst / "yt_dlp_host.exe")
    register_native_host(manifest)

    log("Готово.")
    return ext_dst


def uninstall(install_dir, log):
    log("Видаляю реєстрацію хоста…")
    unregister_native_host()
    log("Видаляю файли…")
    shutil.rmtree(install_dir, ignore_errors=True)
    log("Готово. Саме розширення видаліть у chrome://extensions.")
