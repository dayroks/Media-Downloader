# -*- coding: utf-8 -*-
"""
Media Downloader — інсталятор (Windows, tkinter GUI, темна тема).
Збирається в MediaDownloaderSetup.exe (build_windows.bat або GitHub Actions).

Запуск:  MediaDownloaderSetup.exe             — встановлення/оновлення
         MediaDownloaderSetup.exe --uninstall — видалення
"""

import queue
import re
import sys
import threading
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

import installer_core as core

# ------------------------------------------------------------------ палітра
BG = "#0f1115"
HEADER = "#14171d"
CARD = "#181b22"
FIELD = "#20242e"
BORDER = "#2a2f3b"
TEXT = "#e8eaf0"
MUTED = "#8b93a5"
ACCENT = "#ff4d4f"
ACCENT_HOVER = "#ff6b6d"
OK = "#3ddc97"
DISABLED_BG = "#2a2f3a"
FONT = "Segoe UI"

TOTAL_STEPS = 4


def enable_hidpi():
    """Чіткий текст на екранах із масштабуванням (Windows)."""
    try:
        import ctypes
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:  # noqa: BLE001
            ctypes.windll.user32.SetProcessDPIAware()
    except Exception:  # noqa: BLE001
        pass


def dark_title_bar(window):
    """Темний заголовок вікна на Windows 10/11 (якщо підтримується)."""
    try:
        import ctypes
        window.update_idletasks()
        hwnd = ctypes.windll.user32.GetParent(window.winfo_id())
        value = ctypes.c_int(1)
        for attribute in (20, 19):  # DWMWA_USE_IMMERSIVE_DARK_MODE
            ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, attribute, ctypes.byref(value), ctypes.sizeof(value))
    except Exception:  # noqa: BLE001
        pass


# ------------------------------------------------------------------ віджети
class FlatButton(tk.Label):
    """Плоска кнопка з ефектом наведення."""

    def __init__(self, master, text, command, primary=False, **kwargs):
        self._primary = primary
        self._command = command
        self._enabled = True
        self._normal = ACCENT if primary else FIELD
        self._hover = ACCENT_HOVER if primary else BORDER
        super().__init__(master, text=text, bg=self._normal, fg="#ffffff" if primary else TEXT,
                         font=(FONT, 10, "bold"), padx=24, pady=10, cursor="hand2", **kwargs)
        self.bind("<Enter>", lambda _e: self._enabled and self.configure(bg=self._hover))
        self.bind("<Leave>", lambda _e: self._enabled and self.configure(bg=self._normal))
        self.bind("<ButtonRelease-1>", self._click)

    def _click(self, event):
        if self._enabled and 0 <= event.x <= self.winfo_width() and 0 <= event.y <= self.winfo_height():
            self._command()

    def set_enabled(self, enabled):
        self._enabled = enabled
        if enabled:
            self.configure(bg=self._normal, fg="#ffffff" if self._primary else TEXT, cursor="hand2")
        else:
            self.configure(bg=DISABLED_BG, fg=MUTED, cursor="arrow")


class Card(tk.Frame):
    """Картка з заголовком."""

    def __init__(self, master, title):
        super().__init__(master, bg=CARD, highlightbackground=BORDER, highlightthickness=1)
        tk.Label(self, text=title.upper(), bg=CARD, fg=MUTED, font=(FONT, 8, "bold")).pack(anchor="w", padx=16, pady=(12, 6))
        self.body = tk.Frame(self, bg=CARD)
        self.body.pack(fill="x", padx=16, pady=(0, 14))


class CheckRow(tk.Frame):
    """Власний чекбокс із заголовком і підписом."""

    def __init__(self, master, variable, title, subtitle):
        super().__init__(master, bg=CARD, cursor="hand2")
        self.var = variable
        self.enabled = True
        self.box = tk.Canvas(self, width=22, height=22, bg=CARD, highlightthickness=0, cursor="hand2")
        self.box.grid(row=0, column=0, rowspan=2, padx=(0, 12), pady=4)
        self.title = tk.Label(self, text=title, bg=CARD, fg=TEXT, font=(FONT, 10), anchor="w", cursor="hand2")
        self.title.grid(row=0, column=1, sticky="w")
        self.subtitle = tk.Label(self, text=subtitle, bg=CARD, fg=MUTED, font=(FONT, 9), anchor="w", cursor="hand2")
        self.subtitle.grid(row=1, column=1, sticky="w")
        for widget in (self, self.box, self.title, self.subtitle):
            widget.bind("<Button-1>", self.toggle)
        self.var.trace_add("write", lambda *_a: self.redraw())
        self.redraw()

    def toggle(self, _event=None):
        if self.enabled:
            self.var.set(not self.var.get())

    def redraw(self):
        self.box.delete("all")
        if self.var.get():
            self.box.create_rectangle(2, 2, 20, 20, fill=ACCENT, outline=ACCENT)
            self.box.create_line(6, 11, 10, 15, 16, 7, fill="#ffffff", width=2)
        else:
            self.box.create_rectangle(2, 2, 20, 20, fill=FIELD, outline=MUTED, width=1)

    def set_enabled(self, enabled):
        self.enabled = enabled
        self.title.configure(fg=TEXT if enabled else MUTED)


# ------------------------------------------------------------------ застосунок
class App(tk.Tk):
    def __init__(self):
        enable_hidpi()
        super().__init__()
        self.title("Media Downloader — встановлення")
        self.configure(bg=BG)
        scale = max(1.0, self.winfo_fpixels("1i") / 96.0)
        self.scale = scale
        self.geometry(f"{int(700 * scale)}x{int(860 * scale)}")
        self.minsize(int(660 * scale), int(780 * scale))

        self.chrome = core.find_chrome_exe()
        self.profiles = core.list_profiles(core.chrome_user_data_dir())
        self.messages = queue.Queue()
        self.busy = False
        self.log_visible = False
        self.step = 0
        self.tools_total = 0
        self.tools_done = 0

        self._load_icon()
        self._setup_styles()
        self._build_header()
        self.main = tk.Frame(self, bg=BG)
        self.main.pack(fill="both", expand=True, padx=24, pady=(18, 18))
        self._build_main()
        self.done_frame = None

        dark_title_bar(self)
        if not self.chrome:
            self.log("Chrome не знайдено — інсталяцію можна виконати, але Chrome доведеться відкрити вручну.")
        self.after(100, self.poll)

    # ------------------------------------------------------------- оформлення
    def _load_icon(self):
        self.icon = None
        self.logo = None
        try:
            path = core.bundled_extension_dir() / "icons" / "icon128.png"
            self.icon = tk.PhotoImage(file=str(path))
            self.iconphoto(True, self.icon)
            self.logo = self.icon.subsample(2, 2)  # 64 px
        except Exception:  # noqa: BLE001
            pass

    def _setup_styles(self):
        style = ttk.Style(self)
        style.theme_use("clam")
        style.configure("Dark.TCombobox", fieldbackground=FIELD, background=FIELD, foreground=TEXT,
                        arrowcolor=MUTED, bordercolor=BORDER, lightcolor=FIELD, darkcolor=FIELD,
                        selectbackground=FIELD, selectforeground=TEXT, padding=8)
        style.map("Dark.TCombobox",
                  fieldbackground=[("readonly", FIELD), ("disabled", CARD)],
                  foreground=[("readonly", TEXT), ("disabled", MUTED)],
                  selectbackground=[("readonly", FIELD)],
                  selectforeground=[("readonly", TEXT)],
                  bordercolor=[("focus", ACCENT)])
        style.configure("Accent.Horizontal.TProgressbar", thickness=10, troughcolor=FIELD, background=ACCENT,
                        bordercolor=FIELD, lightcolor=ACCENT, darkcolor=ACCENT)
        style.configure("Done.Horizontal.TProgressbar", thickness=10, troughcolor=FIELD, background=OK,
                        bordercolor=FIELD, lightcolor=OK, darkcolor=OK)
        style.configure("Dark.Vertical.TScrollbar", background=BORDER, troughcolor=BG, bordercolor=BG,
                        arrowcolor=MUTED, lightcolor=BORDER, darkcolor=BORDER)
        self.option_add("*TCombobox*Listbox.background", FIELD)
        self.option_add("*TCombobox*Listbox.foreground", TEXT)
        self.option_add("*TCombobox*Listbox.selectBackground", ACCENT)
        self.option_add("*TCombobox*Listbox.selectForeground", "#ffffff")
        self.option_add("*TCombobox*Listbox.font", (FONT, 10))

    def _build_header(self):
        tk.Frame(self, bg=ACCENT, height=3).pack(fill="x")
        header = tk.Frame(self, bg=HEADER)
        header.pack(fill="x")
        inner = tk.Frame(header, bg=HEADER)
        inner.pack(fill="x", padx=24, pady=18)
        if self.logo:
            tk.Label(inner, image=self.logo, bg=HEADER).pack(side="left", padx=(0, 16))
        text = tk.Frame(inner, bg=HEADER)
        text.pack(side="left")
        tk.Label(text, text="Media Downloader", bg=HEADER, fg=TEXT, font=(FONT, 20, "bold")).pack(anchor="w")
        tk.Label(text, text="Завантаження зображень і відео з Chrome — встановлення в кілька кліків",
                 bg=HEADER, fg=MUTED, font=(FONT, 10)).pack(anchor="w")
        tk.Frame(self, bg=BORDER, height=1).pack(fill="x")

    def _build_main(self):
        main = self.main

        # --- профіль Chrome
        card = Card(main, "Акаунт Chrome")
        card.pack(fill="x", pady=(0, 12))
        labels = [p["label"] for p in self.profiles] or ["Default"]
        self.profile_var = tk.StringVar(value=labels[0])
        self.profile_box = ttk.Combobox(card.body, textvariable=self.profile_var, values=labels,
                                        state="readonly", style="Dark.TCombobox", font=(FONT, 10))
        self.profile_box.pack(fill="x")
        hint = ("Профілі Chrome не знайдено — буде використано профіль за замовчуванням."
                if not self.profiles else "У цей профіль ви підключите розширення (один крок у Chrome).")
        tk.Label(card.body, text=hint, bg=CARD, fg="#ff8a8c" if not self.profiles else MUTED,
                 font=(FONT, 9)).pack(anchor="w", pady=(6, 0))

        # --- папка
        card = Card(main, "Папка встановлення")
        card.pack(fill="x", pady=(0, 12))
        row = tk.Frame(card.body, bg=CARD)
        row.pack(fill="x")
        self.dir_var = tk.StringVar(value=str(core.default_install_dir()))
        self.dir_entry = tk.Entry(row, textvariable=self.dir_var, bg=FIELD, fg=TEXT, insertbackground=TEXT,
                                  relief="flat", font=(FONT, 10), highlightthickness=1,
                                  highlightbackground=BORDER, highlightcolor=ACCENT)
        self.dir_entry.pack(side="left", fill="x", expand=True, ipady=7)
        self.dir_btn = FlatButton(row, "Змінити…", self.pick_dir)
        self.dir_btn.configure(padx=16, pady=6)
        self.dir_btn.pack(side="left", padx=(8, 0))

        # --- компоненти
        card = Card(main, "Компоненти")
        card.pack(fill="x", pady=(0, 12))
        self.ytdlp_var = tk.BooleanVar(value=True)
        self.ffmpeg_var = tk.BooleanVar(value=True)
        self.deno_var = tk.BooleanVar(value=True)
        self.open_var = tk.BooleanVar(value=True)
        self.checks = [
            CheckRow(card.body, self.ytdlp_var, "yt-dlp  (~18 МБ)",
                     "Свіжа версія, яка сама оновлюється, щоб завантаження не ламались"),
            CheckRow(card.body, self.ffmpeg_var, "ffmpeg  (~200 МБ)", "Потрібен для склейки відео та перетворення в mp3"),
            CheckRow(card.body, self.deno_var, "Deno  (~40 МБ)", "Потрібен yt-dlp для коректної роботи з YouTube"),
            CheckRow(card.body, self.open_var, "Відкрити Chrome після встановлення",
                     "Одразу відкриє chrome://extensions у вибраному профілі"),
        ]
        for index, check in enumerate(self.checks):
            check.pack(fill="x", pady=(0 if index == 0 else 8, 0))

        # --- прогрес
        progress_box = tk.Frame(main, bg=BG)
        progress_box.pack(fill="x", pady=(4, 0))
        top = tk.Frame(progress_box, bg=BG)
        top.pack(fill="x")
        self.status_var = tk.StringVar(value="Усе готово до встановлення")
        tk.Label(top, textvariable=self.status_var, bg=BG, fg=TEXT, font=(FONT, 10), anchor="w").pack(side="left")
        self.percent_var = tk.StringVar(value="")
        tk.Label(top, textvariable=self.percent_var, bg=BG, fg=MUTED, font=(FONT, 10, "bold")).pack(side="right")
        self.progress = ttk.Progressbar(progress_box, mode="determinate", maximum=100,
                                        style="Accent.Horizontal.TProgressbar")
        self.progress.pack(fill="x", pady=(8, 0))

        # --- кнопки
        buttons = tk.Frame(main, bg=BG)
        buttons.pack(fill="x", pady=(18, 0))
        self.install_btn = FlatButton(buttons, "Встановити", self.start_install, primary=True)
        self.install_btn.pack(side="left")
        self.remove_btn = FlatButton(buttons, "Видалити", self.start_uninstall)
        self.remove_btn.pack(side="left", padx=(10, 0))
        FlatButton(buttons, "Закрити", self.destroy).pack(side="right")

        # --- деталі (лог)
        self.toggle_lbl = tk.Label(main, text="▸ Показати деталі", bg=BG, fg=MUTED, font=(FONT, 9), cursor="hand2")
        self.toggle_lbl.pack(anchor="w", pady=(14, 0))
        self.toggle_lbl.bind("<Button-1>", lambda _e: self.toggle_log())
        self.log_frame = tk.Frame(main, bg=BG)
        self.log_box = tk.Text(self.log_frame, height=9, bg="#0b0d11", fg="#b8c0d0", relief="flat",
                               font=("Consolas", 9), state="disabled", wrap="word", padx=10, pady=8,
                               highlightthickness=1, highlightbackground=BORDER)
        scroll = ttk.Scrollbar(self.log_frame, orient="vertical", command=self.log_box.yview,
                               style="Dark.Vertical.TScrollbar")
        self.log_box.configure(yscrollcommand=scroll.set)
        self.log_box.pack(side="left", fill="both", expand=True)
        scroll.pack(side="right", fill="y")

    def toggle_log(self):
        self.log_visible = not self.log_visible
        if self.log_visible:
            self.log_frame.pack(fill="both", expand=True, pady=(6, 0))
            self.toggle_lbl.configure(text="▾ Сховати деталі")
        else:
            self.log_frame.pack_forget()
            self.toggle_lbl.configure(text="▸ Показати деталі")

    # ------------------------------------------------------------- допоміжне
    def log(self, text):
        self.log_box.configure(state="normal")
        self.log_box.insert("end", text + "\n")
        self.log_box.see("end")
        self.log_box.configure(state="disabled")

    def pick_dir(self):
        if self.busy:
            return
        chosen = filedialog.askdirectory(initialdir=self.dir_var.get() or None, title="Папка встановлення")
        if chosen:
            self.dir_var.set(str(Path(chosen) / core.APP_DIR_NAME) if not chosen.endswith(core.APP_DIR_NAME) else chosen)

    def selected_profile_dir(self):
        label = self.profile_var.get()
        for p in self.profiles:
            if p["label"] == label:
                return p["dir"]
        return "Default"

    def set_busy(self, busy):
        self.busy = busy
        self.install_btn.set_enabled(not busy)
        self.remove_btn.set_enabled(not busy)
        self.dir_btn.set_enabled(not busy)
        self.dir_entry.configure(state="disabled" if busy else "normal")
        self.profile_box.configure(state="disabled" if busy else "readonly")
        for check in self.checks:
            check.set_enabled(not busy)

    def set_progress(self, value, status=None):
        value = max(0, min(100, value))
        self.progress.configure(value=value)
        self.percent_var.set(f"{int(value)}%" if value else "")
        if status:
            self.status_var.set(status)

    def handle_log(self, text):
        """Перетворює рядки логу ядра на прогрес і статус."""
        self.log(text)
        match = re.match(r"^(\d)/(\d)\s+(.*)$", text)
        if match:
            self.step = int(match.group(1))
            self.set_progress((self.step - 1) * 100 / TOTAL_STEPS,
                              f"Крок {self.step} з {TOTAL_STEPS} · {match.group(3).rstrip('…')}")
            return
        match = re.match(r"^(ffmpeg|Deno|yt-dlp): завантаження (\d+)%", text)
        if match and self.step == 3:
            fraction = (self.tools_done + int(match.group(2)) / 100) / max(1, self.tools_total)
            self.set_progress((2 + fraction) * 100 / TOTAL_STEPS,
                              f"Крок 3 з {TOTAL_STEPS} · завантажую {match.group(1)} ({match.group(2)}%)")
            return
        if re.match(r"^(ffmpeg|Deno|yt-dlp): (готово|уже встановлено)", text):
            self.tools_done += 1
            fraction = self.tools_done / max(1, self.tools_total)
            self.set_progress((2 + fraction) * 100 / TOTAL_STEPS)

    def poll(self):
        try:
            while True:
                kind, payload = self.messages.get_nowait()
                if kind == "log":
                    self.handle_log(payload)
                elif kind == "installed":
                    self.set_busy(False)
                    self.set_progress(100, "Встановлено")
                    self.progress.configure(style="Done.Horizontal.TProgressbar")
                    self.finish_install(payload)
                elif kind == "removed":
                    self.set_busy(False)
                    self.set_progress(0, "Видалено")
                    messagebox.showinfo("Media Downloader",
                                        "Видалено. Саме розширення видаліть у chrome://extensions.")
                elif kind == "error":
                    self.set_busy(False)
                    self.set_progress(0, "Сталася помилка — подробиці в розділі «Показати деталі»")
                    self.log("ПОМИЛКА: " + payload)
                    messagebox.showerror("Помилка", payload)
        except queue.Empty:
            pass
        self.after(100, self.poll)

    # --------------------------------------------------------------- дії
    def start_install(self):
        if self.busy:
            return
        self.set_busy(True)
        self.progress.configure(style="Accent.Horizontal.TProgressbar")
        self.step = 0
        self.tools_done = 0
        self.tools_total = int(self.ytdlp_var.get()) + int(self.ffmpeg_var.get()) + int(self.deno_var.get())
        self.set_progress(1, "Починаю встановлення…")
        install_dir = self.dir_var.get().strip()
        args = (install_dir, self.ffmpeg_var.get(), self.deno_var.get())
        with_ytdlp = self.ytdlp_var.get()

        def worker():
            try:
                ext_dir = core.install(*args, log=lambda m: self.messages.put(("log", m)), with_ytdlp=with_ytdlp)
                self.messages.put(("installed", str(ext_dir)))
            except Exception as exc:  # noqa: BLE001
                self.messages.put(("error", str(exc)))

        threading.Thread(target=worker, daemon=True).start()

    def finish_install(self, ext_dir):
        profile_dir = self.selected_profile_dir()
        self.clipboard_clear()
        self.clipboard_append(ext_dir)  # шлях одразу в буфері обміну: у Chrome достатньо Ctrl+V
        if self.open_var.get() and self.chrome:
            try:
                core.open_chrome_profile(self.chrome, profile_dir)
            except OSError as exc:
                self.log(f"Не вдалося відкрити Chrome: {exc}")
        self.show_done(ext_dir, profile_dir)

    def show_done(self, ext_dir, profile_dir):
        self.main.pack_forget()
        frame = tk.Frame(self, bg=BG)
        frame.pack(fill="both", expand=True, padx=24, pady=(22, 20))
        self.done_frame = frame

        badge = tk.Canvas(frame, width=72, height=72, bg=BG, highlightthickness=0)
        badge.pack()
        badge.create_oval(4, 4, 68, 68, fill=OK, outline=OK)
        badge.create_line(22, 37, 32, 47, 51, 25, fill="#08130e", width=5, capstyle="round", joinstyle="round")
        tk.Label(frame, text="Майже готово!", bg=BG, fg=TEXT, font=(FONT, 20, "bold")).pack(pady=(10, 2))
        tk.Label(frame, text="Лишився один крок у Chrome — він не дозволяє встановлювати розширення без вашої дії.",
                 bg=BG, fg=MUTED, font=(FONT, 10), wraplength=int(620 * self.scale), justify="center").pack()

        card = Card(frame, "Що зробити в Chrome")
        card.pack(fill="x", pady=(18, 12))
        steps = [
            "У вікні chrome://extensions увімкніть «Режим розробника» (праворуч угорі).",
            "Натисніть «Завантажити розпаковане розширення».",
            "У вікні вибору папки вставте шлях (Ctrl+V — він уже скопійований).",
            "Відкрийте ⚙ у розширенні та натисніть «Перевірити хост».",
        ]
        for number, text in enumerate(steps, 1):
            row = tk.Frame(card.body, bg=CARD)
            row.pack(fill="x", pady=3)
            tk.Label(row, text=str(number), bg=ACCENT, fg="#ffffff", font=(FONT, 9, "bold"), width=3).pack(side="left", padx=(0, 10))
            tk.Label(row, text=text, bg=CARD, fg=TEXT, font=(FONT, 10), anchor="w", justify="left",
                     wraplength=int(540 * self.scale)).pack(side="left", fill="x")

        path_row = tk.Frame(frame, bg=BG)
        path_row.pack(fill="x")
        path_var = tk.StringVar(value=ext_dir)
        entry = tk.Entry(path_row, textvariable=path_var, state="readonly", readonlybackground=FIELD, fg=TEXT,
                         relief="flat", font=("Consolas", 10), highlightthickness=1, highlightbackground=BORDER)
        entry.pack(side="left", fill="x", expand=True, ipady=8)

        def copy_path():
            self.clipboard_clear()
            self.clipboard_append(ext_dir)
            copy_btn.configure(text="Скопійовано ✓")
            self.after(1800, lambda: copy_btn.configure(text="Копіювати шлях"))

        copy_btn = FlatButton(path_row, "Копіювати шлях", copy_path)
        copy_btn.configure(padx=16, pady=7)
        copy_btn.pack(side="left", padx=(8, 0))

        tk.Label(frame, text="Для іншого акаунта Chrome запустіть інсталятор ще раз і виберіть інший профіль.",
                 bg=BG, fg=MUTED, font=(FONT, 9)).pack(anchor="w", pady=(12, 0))

        buttons = tk.Frame(frame, bg=BG)
        buttons.pack(fill="x", pady=(20, 0))
        if self.chrome:
            def open_chrome():
                try:
                    core.open_chrome_profile(self.chrome, profile_dir)
                except OSError as exc:
                    messagebox.showerror("Помилка", f"Не вдалося відкрити Chrome: {exc}")
            FlatButton(buttons, "Відкрити chrome://extensions", open_chrome, primary=True).pack(side="left")
        FlatButton(buttons, "Закрити", self.destroy).pack(side="right")

    def start_uninstall(self):
        if self.busy or not messagebox.askyesno("Видалення", "Видалити хост, ffmpeg та файли розширення?"):
            return
        self.set_busy(True)
        self.set_progress(50, "Видаляю…")
        install_dir = self.dir_var.get().strip()

        def worker():
            try:
                core.uninstall(install_dir, log=lambda m: self.messages.put(("log", m)))
                self.messages.put(("removed", ""))
            except Exception as exc:  # noqa: BLE001
                self.messages.put(("error", str(exc)))

        threading.Thread(target=worker, daemon=True).start()


if __name__ == "__main__":
    app = App()
    if "--uninstall" in sys.argv:
        app.after(300, app.start_uninstall)
    app.mainloop()
