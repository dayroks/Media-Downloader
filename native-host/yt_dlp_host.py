#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Native Messaging host для розширення "Media Downloader (Personal)".

Один процес хоста = одне завдання (Chrome запускає новий процес на кожен connectNative).
Це дає паралельні завантаження та просте скасування.

Протокол Chrome Native Messaging:
  * вхід (stdin):   4 байти (uint32, little-endian) = довжина, далі JSON (UTF-8);
  * вихід (stdout): так само.
У stdout НЕ МОЖНА писати нічого, крім повідомлень протоколу, тому fd 1 дублюється
для протоколу, а звичайний stdout перенаправляється в stderr. Логи — у stderr і у файл.

Вхідні повідомлення (поле "action"):
  download   {kind: "file"|"ytdlp", media: "image"|"video"|"audio", url, urls: [...],
              page_url, quality, dir, sort_by_type}
  cancel     скасувати поточне завантаження (також скасування = закриття порту)
  ping       -> {status: "pong", version}
  check_dir  {dir} -> {status: "dir_ok", dir}
  pick_dir   {initial} -> {status: "dir_picked", dir}     (системне вікно вибору папки)
  reveal     {path} -> {status: "ok"}                     (показати файл у провіднику)
  open_path  {path} -> {status: "ok"}                     (відкрити медіафайл)

Вихідні повідомлення download:
  {status: "progress", percent, bytes, total, title} / {status: "processing", title}
  {status: "done", file, size} / {status: "cancelled"} / {status: "error", message}
"""

import json
import mimetypes
import os
import queue
import re
import struct
import subprocess
import sys
import threading
import time
import traceback
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import unquote, urlparse

HOST_VERSION = "2.0.0"

# Стандартна папка, якщо в налаштуваннях розширення шлях не вказано
DEFAULT_DIR = Path.home() / "Downloads"
# Лог-файл (Chrome ховає stderr хоста, тому пишемо ще й у файл)
LOG_FILE = Path.home() / ".yt-dlp-host.log"
LOG_MAX_BYTES = 1024 * 1024
MAX_INCOMING_SIZE = 1024 * 1024

QUALITY_FORMATS = {
    "best": "bv*+ba/b",
    "1080": "bv*[height<=1080]+ba/b[height<=1080]",
    "720": "bv*[height<=720]+ba/b[height<=720]",
    "480": "bv*[height<=480]+ba/b[height<=480]",
    "audio": "ba/b",
}

MEDIA_FOLDERS = {"image": "Images", "video": "Videos", "audio": "Audio"}

# Дозволені розширення (захист: не зберігаємо виконувані файли під виглядом "картинки")
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".bmp", ".svg", ".tif", ".tiff", ".heic", ".ico"}
VIDEO_EXT = {".mp4", ".webm", ".mov", ".mkv", ".m4v", ".avi", ".mpg", ".mpeg", ".ogv", ".flv"}
AUDIO_EXT = {".mp3", ".m4a", ".wav", ".ogg", ".opus", ".aac", ".flac"}
ALLOWED_EXT = IMAGE_EXT | VIDEO_EXT | AUDIO_EXT
OPENABLE_EXT = ALLOWED_EXT - {".svg"}

CONTENT_TYPE_EXT = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp",
    "image/avif": ".avif", "image/bmp": ".bmp", "image/svg+xml": ".svg", "image/tiff": ".tif",
    "image/heic": ".heic", "image/x-icon": ".ico", "image/vnd.microsoft.icon": ".ico",
    "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov",
    "video/x-matroska": ".mkv", "video/x-m4v": ".m4v", "video/mpeg": ".mpg", "video/ogg": ".ogv",
    "audio/mpeg": ".mp3", "audio/mp4": ".m4a", "audio/wav": ".wav", "audio/x-wav": ".wav",
    "audio/ogg": ".ogg", "audio/aac": ".aac", "audio/flac": ".flac",
}

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)
WINDOWS_RESERVED = {"CON", "PRN", "AUX", "NUL"} | {f"COM{i}" for i in range(1, 10)} | {f"LPT{i}" for i in range(1, 10)}
ANSI_RE = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")

_out = None
_out_lock = threading.Lock()


class ProtocolError(Exception):
    """Порушення формату повідомлень — продовжувати читання неможливо."""


class Cancelled(Exception):
    """Користувач скасував завантаження."""


class JobError(Exception):
    """Очікувана помилка завдання: текст показується користувачу."""


# ---------------------------------------------------------------- логування
def log(message):
    line = f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {message}"
    try:
        print(line, file=sys.stderr, flush=True)
    except Exception:
        pass
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass


def trim_log():
    try:
        if LOG_FILE.exists() and LOG_FILE.stat().st_size > LOG_MAX_BYTES:
            LOG_FILE.write_text("", encoding="utf-8")
    except Exception:
        pass


# --------------------------------------------- вбудовані інструменти (ffmpeg, deno)
def bundled_bin_dir():
    """Папка bin поруч із хостом: туди автоінсталятор кладе ffmpeg.exe та deno.exe."""
    if getattr(sys, "frozen", False):
        base = Path(sys.executable).resolve().parent
    else:
        base = Path(__file__).resolve().parent
    candidate = base / "bin"
    return candidate if candidate.is_dir() else None


def add_bundled_tools_to_path():
    """Додає bin у PATH цього процесу, щоб yt-dlp знайшов ffmpeg і JS-рантайм без зміни системного PATH."""
    bin_dir = bundled_bin_dir()
    if bin_dir:
        os.environ["PATH"] = str(bin_dir) + os.pathsep + os.environ.get("PATH", "")


# ------------------------------------------------------------------ stdio
def setup_stdio():
    """Готує канали: повертає (stdin_binary, stdout_binary_для_протоколу)."""
    if os.name == "nt":
        import msvcrt
        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)

    out_fd = os.dup(sys.stdout.fileno())
    try:
        os.dup2(sys.stderr.fileno(), sys.stdout.fileno())
    except Exception:
        devnull = os.open(os.devnull, os.O_WRONLY)
        os.dup2(devnull, sys.stdout.fileno())

    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w")
    sys.stdout = sys.stderr

    return sys.stdin.buffer, os.fdopen(out_fd, "wb", buffering=0)


def read_message(stdin):
    """Читає одне повідомлення. Повертає None на EOF (Chrome закрив порт)."""
    raw_len = stdin.read(4)
    if len(raw_len) == 0:
        return None
    if len(raw_len) < 4:
        raise ProtocolError("обірваний префікс довжини")
    (length,) = struct.unpack("<I", raw_len)
    if length > MAX_INCOMING_SIZE:
        raise ProtocolError(f"повідомлення завелике: {length} байт")
    data = stdin.read(length)
    if len(data) < length:
        raise ProtocolError("обірване тіло повідомлення")
    return json.loads(data.decode("utf-8"))  # ValueError, якщо JSON невалідний


def send_message(obj):
    data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    with _out_lock:
        _out.write(struct.pack("<I", len(data)) + data)
        _out.flush()


def reader_loop(stdin, inbox, cancel):
    """Окремий потік: читає stdin, щоб "cancel" та закриття порту діяли під час завантаження."""
    while True:
        try:
            msg = read_message(stdin)
        except ProtocolError as exc:
            log(f"Порушення протоколу: {exc}")
            msg = None
        except ValueError as exc:
            log(f"Некоректний JSON: {exc}")
            continue
        except Exception as exc:  # noqa: BLE001
            log(f"Помилка читання stdin: {exc}")
            msg = None

        if msg is None:  # EOF — Chrome закрив порт
            cancel.set()
            inbox.put(None)
            return
        if isinstance(msg, dict) and msg.get("action") == "cancel":
            cancel.set()
            continue
        inbox.put(msg)


# ------------------------------------------------------------ допоміжне
def clean_error(text):
    text = ANSI_RE.sub("", str(text)).strip()
    return re.sub(r"^ERROR:\s*", "", text)


def is_http_url(url):
    try:
        return urlparse(url).scheme in ("http", "https") and bool(urlparse(url).netloc)
    except Exception:
        return False


def resolve_dir(raw_dir):
    """Базова папка: з налаштувань або Downloads. Шлях має бути абсолютним."""
    if raw_dir:
        base = Path(os.path.expandvars(os.path.expanduser(str(raw_dir))))
    else:
        base = DEFAULT_DIR
    if not base.is_absolute():
        raise JobError("Шлях до папки має бути повним (наприклад, D:\\Media або /home/user/Media).")
    return base


def resolve_target_dir(raw_dir, media, sort_by_type):
    base = resolve_dir(raw_dir)
    if sort_by_type:
        base = base / MEDIA_FOLDERS.get(media, "Other")
    try:
        base.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        raise JobError(f"Не вдалося створити папку {base}: {exc}") from None
    return base


def sanitize_filename(name):
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(" .")
    stem, ext = os.path.splitext(name)
    if len(stem) > 120:
        stem = stem[:120]
    if stem.upper() in WINDOWS_RESERVED:
        stem = "_" + stem
    return (stem + ext) or "download"


def unique_path(path):
    if not path.exists():
        return path
    stem, ext = path.stem, path.suffix
    for i in range(1, 10000):
        candidate = path.with_name(f"{stem} ({i}){ext}")
        if not candidate.exists():
            return candidate
    raise JobError("Не вдалося підібрати вільне ім'я файлу.")


def guess_ext(ctype):
    ext = CONTENT_TYPE_EXT.get(ctype)
    if ext:
        return ext
    guessed = mimetypes.guess_extension(ctype or "")
    return ".jpg" if guessed == ".jpe" else guessed


def choose_filename(resp, url, ctype):
    name = None
    try:
        name = resp.headers.get_filename()
    except Exception:
        pass
    if not name:
        name = unquote(os.path.basename(urlparse(url).path))
    name = sanitize_filename(name or "download")
    stem, ext = os.path.splitext(name)
    if ext.lower() in ALLOWED_EXT:
        return stem + ext.lower()
    guessed = guess_ext(ctype)
    if guessed and guessed in ALLOWED_EXT:
        return (stem or "download") + guessed
    raise JobError("Невідомий або небезпечний тип файлу (дозволені лише зображення, відео та аудіо).")


# ------------------------------------------------- пряме завантаження файлу
class FileProgress:
    def __init__(self, title):
        self.title = title
        self._last = 0.0

    def update(self, done, total, force=False):
        now = time.monotonic()
        if not force and now - self._last < 0.4:
            return
        self._last = now
        percent = round(done * 100.0 / total, 1) if total else None
        send_message({"status": "progress", "percent": percent, "bytes": done, "total": total, "title": self.title})


def fetch_one(url, referer, target_dir, cancel):
    parsed = urlparse(url)
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "*/*",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": referer or f"{parsed.scheme}://{parsed.netloc}/",
    }
    req = urllib.request.Request(url, headers=headers)
    try:
        resp = urllib.request.urlopen(req, timeout=30)
    except urllib.error.HTTPError as exc:
        raise JobError(f"HTTP {exc.code} {exc.reason}") from None
    except urllib.error.URLError as exc:
        raise JobError(f"Помилка мережі: {exc.reason}") from None
    except (OSError, ValueError) as exc:
        raise JobError(f"Помилка мережі: {exc}") from None

    part = None
    try:
        with resp:
            ctype = resp.headers.get_content_type()
            if ctype in ("text/html", "application/xhtml+xml"):
                raise JobError("Сервер повернув HTML замість файлу (потрібен вхід на сайт або діє захист від hotlink).")
            total = int(resp.headers.get("Content-Length") or 0)
            name = choose_filename(resp, url, ctype)
            dest = unique_path(target_dir / name)
            part = dest.with_name(dest.name + ".part")
            progress = FileProgress(dest.name)
            progress.update(0, total, force=True)

            done = 0
            with open(part, "wb") as f:
                while True:
                    if cancel.is_set():
                        raise Cancelled()
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    f.write(chunk)
                    done += len(chunk)
                    progress.update(done, total)

            if total and done < total:
                raise JobError("З'єднання обірвалось: файл завантажено не повністю.")
            os.replace(part, dest)
            part = None
            progress.update(done, total, force=True)
            return str(dest), done
    except (Cancelled, JobError):
        _remove_quiet(part)
        raise
    except OSError as exc:
        _remove_quiet(part)
        raise JobError(f"Помилка під час завантаження: {exc}") from None
    except BaseException:
        _remove_quiet(part)
        raise


def _remove_quiet(path):
    if path:
        try:
            os.remove(path)
        except OSError:
            pass


def run_file_job(msg, cancel):
    urls = [u for u in (msg.get("urls") or [msg.get("url")]) if isinstance(u, str) and is_http_url(u)]
    if not urls:
        raise JobError("Немає коректного http(s) посилання.")
    media = msg.get("media") if msg.get("media") in MEDIA_FOLDERS else "image"
    target = resolve_target_dir(msg.get("dir"), media, bool(msg.get("sort_by_type")))
    referer = msg.get("page_url") if is_http_url(msg.get("page_url") or "") else None

    last_error = None
    for url in urls:  # від найкращої якості до оригіналу
        if cancel.is_set():
            raise Cancelled()
        try:
            return fetch_one(url, referer, target, cancel)
        except JobError as exc:
            last_error = exc
            log(f"Не вдалося {url}: {exc}")
    raise last_error


# ------------------------------------------------------------ yt-dlp
class YtdlpLogger:
    def debug(self, msg):
        pass

    def info(self, msg):
        pass

    def warning(self, msg):
        log(f"yt-dlp warning: {clean_error(msg)}")

    def error(self, msg):
        log(f"yt-dlp error: {clean_error(msg)}")


class YtdlpReporter:
    """Прогрес для Chrome + перевірка скасування + облік часткових файлів."""

    def __init__(self, cancel):
        self.cancel = cancel
        self.title = None
        self.partials = set()
        self._last = 0.0

    def _remember(self, d):
        info = d.get("info_dict") or {}
        self.title = info.get("title") or self.title

    def progress_hook(self, d):
        if self.cancel.is_set():
            raise Cancelled()
        self._remember(d)
        tmp = d.get("tmpfilename")
        if tmp:
            self.partials.add(tmp)
        status = d.get("status")
        if status == "downloading":
            now = time.monotonic()
            if now - self._last < 0.4:
                return
            self._last = now
            total = d.get("total_bytes") or d.get("total_bytes_estimate")
            done = d.get("downloaded_bytes") or 0
            percent = round(done * 100.0 / total, 1) if total else None
            send_message({"status": "progress", "percent": percent, "bytes": done,
                          "total": int(total) if total else 0, "title": self.title})
        elif status == "finished":
            send_message({"status": "progress", "percent": 100.0, "title": self.title})

    def postprocessor_hook(self, d):
        if self.cancel.is_set():
            raise Cancelled()
        self._remember(d)
        if d.get("status") == "started":
            send_message({"status": "processing", "title": self.title})

    def cleanup(self):
        for tmp in list(self.partials):
            _remove_quiet(tmp)
            _remove_quiet(tmp + ".ytdl")


def build_ytdlp_options(quality, reporter, target_dir):
    opts = {
        "format": QUALITY_FORMATS[quality],
        "outtmpl": str(target_dir / "%(title)s.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "logger": YtdlpLogger(),
        "progress_hooks": [reporter.progress_hook],
        "postprocessor_hooks": [reporter.postprocessor_hook],
    }
    if quality == "audio":
        opts["postprocessors"] = [
            {"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}
        ]
    else:
        opts["merge_output_format"] = "mp4"
    return opts


def run_ytdlp_job(msg, cancel):
    import yt_dlp  # імпорт тут, щоб відсутність пакета давала зрозумілу помилку

    url = msg.get("url")
    quality = msg.get("quality", "best")
    if not isinstance(url, str) or not is_http_url(url):
        raise JobError("Немає коректного http(s) посилання.")
    if quality not in QUALITY_FORMATS:
        raise JobError(f"Невідома якість: {quality!r}.")

    media = "audio" if quality == "audio" else "video"
    target = resolve_target_dir(msg.get("dir"), media, bool(msg.get("sort_by_type")))
    reporter = YtdlpReporter(cancel)

    try:
        with yt_dlp.YoutubeDL(build_ytdlp_options(quality, reporter, target)) as ydl:
            info = ydl.extract_info(url, download=True)
            if not info:
                raise JobError("yt-dlp не повернув інформації про відео.")
            filepath = None
            downloads = info.get("requested_downloads") or []
            if downloads:
                filepath = downloads[-1].get("filepath")
            if not filepath:
                filepath = info.get("filepath") or ydl.prepare_filename(info)
            filepath = str(filepath)
    except Cancelled:
        reporter.cleanup()
        raise
    except JobError:
        raise
    except Exception as exc:
        if cancel.is_set():  # yt-dlp міг обгорнути виняток скасування
            reporter.cleanup()
            raise Cancelled() from None
        text = clean_error(exc)
        if "Unsupported URL" in text:
            raise JobError("yt-dlp не підтримує це посилання (або на сторінці немає відео).") from None
        raise JobError(text or exc.__class__.__name__) from None

    size = 0
    try:
        size = os.path.getsize(filepath)
    except OSError:
        pass
    return filepath, size


# ------------------------------------------------------ службові дії
def action_check_dir(msg):
    base = resolve_dir(msg.get("dir"))
    try:
        base.mkdir(parents=True, exist_ok=True)
        probe = base / f".write-test-{os.getpid()}"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
    except OSError as exc:
        raise JobError(f"Немає доступу до папки {base}: {exc}") from None
    send_message({"status": "dir_ok", "dir": str(base)})


def action_pick_dir(msg):
    try:
        import tkinter
        from tkinter import filedialog
    except Exception:
        raise JobError("Вікно вибору папки недоступне (немає tkinter). Впишіть шлях вручну.") from None
    try:
        root = tkinter.Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        initial = msg.get("initial") or str(DEFAULT_DIR)
        if not os.path.isdir(initial):
            initial = str(Path.home())
        chosen = filedialog.askdirectory(initialdir=initial, title="Оберіть папку для завантажень", parent=root)
        root.destroy()
    except Exception as exc:  # noqa: BLE001
        raise JobError(f"Не вдалося відкрити вікно вибору папки: {exc}. Впишіть шлях вручну.") from None
    send_message({"status": "dir_picked", "dir": str(Path(chosen)) if chosen else ""})


def _existing_file(msg):
    raw = msg.get("path")
    if not isinstance(raw, str) or not raw:
        raise JobError("Не вказано шлях.")
    path = Path(raw)
    if not path.exists():
        raise JobError("Файл не знайдено (його могли перемістити або видалити).")
    return path


def action_reveal(msg):
    path = _existing_file(msg)
    if os.name == "nt":
        subprocess.Popen(f'explorer /select,"{path}"')  # explorer потребує саме такого формату
    elif sys.platform == "darwin":
        subprocess.Popen(["open", "-R", str(path)])
    else:
        subprocess.Popen(["xdg-open", str(path.parent)])
    send_message({"status": "ok"})


def action_open_path(msg):
    path = _existing_file(msg)
    if path.suffix.lower() not in OPENABLE_EXT:
        raise JobError("Відкривати можна лише зображення, відео та аудіо.")
    if os.name == "nt":
        os.startfile(str(path))  # noqa: S606
    elif sys.platform == "darwin":
        subprocess.Popen(["open", str(path)])
    else:
        subprocess.Popen(["xdg-open", str(path)])
    send_message({"status": "ok"})


def run_download(msg, cancel):
    # Повідомлення старого формату ({url, quality}) без "kind" вважаємо завданням для yt-dlp
    kind = msg.get("kind", "ytdlp")
    try:
        if kind == "ytdlp":
            log(f"yt-dlp: {msg.get('url')} (якість: {msg.get('quality')})")
            path, size = run_ytdlp_job(msg, cancel)
        elif kind == "file":
            log(f"файл: {msg.get('url')}")
            path, size = run_file_job(msg, cancel)
        else:
            raise JobError(f"Невідомий тип завдання: {kind!r}.")
    except Cancelled:
        log("Скасовано користувачем.")
        send_message({"status": "cancelled"})
        return
    except ImportError:
        send_message({"status": "error",
                      "message": "Пакет yt-dlp не знайдено у venv. Виконайте: pip install -r requirements.txt"})
        return
    except JobError as exc:
        log(f"Помилка: {exc}")
        send_message({"status": "error", "message": str(exc)})
        return
    except Exception as exc:  # noqa: BLE001
        log("Неочікувана помилка завдання:\n" + traceback.format_exc())
        send_message({"status": "error", "message": clean_error(exc) or exc.__class__.__name__})
        return

    log(f"Готово: {path}")
    send_message({"status": "done", "file": path, "size": size})


def handle(msg, cancel):
    if not isinstance(msg, dict):
        send_message({"status": "error", "message": "Очікувався JSON-об'єкт."})
        return
    action = msg.get("action", "download")
    try:
        if action == "ping":
            send_message({"status": "pong", "version": HOST_VERSION})
        elif action == "check_dir":
            action_check_dir(msg)
        elif action == "pick_dir":
            action_pick_dir(msg)
        elif action == "reveal":
            action_reveal(msg)
        elif action == "open_path":
            action_open_path(msg)
        elif action == "download":
            run_download(msg, cancel)
        else:
            send_message({"status": "error", "message": f"Невідома дія: {action!r}."})
    except JobError as exc:
        send_message({"status": "error", "message": str(exc)})


def main():
    global _out
    trim_log()
    add_bundled_tools_to_path()
    stdin, _out = setup_stdio()
    cancel = threading.Event()
    inbox = queue.Queue()
    threading.Thread(target=reader_loop, args=(stdin, inbox, cancel), daemon=True).start()

    try:
        msg = inbox.get()  # перше повідомлення = завдання
        if msg is not None:
            handle(msg, cancel)
    except (BrokenPipeError, OSError):
        log("Канал до Chrome закрито.")
    except Exception:  # noqa: BLE001
        log("Неочікуваний виняток:\n" + traceback.format_exc())
        try:
            send_message({"status": "error", "message": "Внутрішня помилка хоста (див. ~/.yt-dlp-host.log)."})
        except Exception:
            pass


if __name__ == "__main__":
    try:
        main()
    finally:
        # os._exit: потік читання stdin може тримати блокування буфера, і звичайне
        # завершення інтерпретатора на Windows іноді зависає/падає. Вивід не буферизований.
        os._exit(0)
