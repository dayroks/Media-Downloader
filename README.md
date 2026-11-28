<div align="center">

<img src="assets/banner.svg" alt="Media Downloader: save images and videos from almost any site, straight from Chrome" width="100%">

<br>

<a href="https://github.com/dayroks/Media-Downloader/releases/latest/download/MediaDownloaderSetup.exe">
  <img src="https://img.shields.io/badge/Download%20for%20Windows-MediaDownloaderSetup.exe-ff4d4f?style=for-the-badge&logo=windows11&logoColor=white" alt="Download MediaDownloaderSetup.exe" height="46">
</a>

<br><br>

<a href="https://github.com/dayroks/Media-Downloader/releases/latest"><img src="https://img.shields.io/github/v/release/dayroks/Media-Downloader?style=for-the-badge&logo=github&color=ff4d4f&label=release" alt="Latest release"></a>
<a href="https://github.com/dayroks/Media-Downloader/actions/workflows/build-windows.yml"><img src="https://img.shields.io/github/actions/workflow/status/dayroks/Media-Downloader/build-windows.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=build" alt="Build status"></a>
<a href="https://github.com/dayroks/Media-Downloader/releases"><img src="https://img.shields.io/github/downloads/dayroks/Media-Downloader/total?style=for-the-badge&color=3ddc97&label=downloads" alt="Total downloads"></a>
<br>
<img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=for-the-badge&logo=windows11&logoColor=white" alt="Windows 10 and 11">
<img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Chrome Manifest V3">
<img src="https://img.shields.io/badge/powered%20by-yt--dlp-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Powered by yt-dlp">
<img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12">

<br><br>

**[Features](#-features)** &nbsp;•&nbsp;
**[Preview](#-preview)** &nbsp;•&nbsp;
**[Install](#-install-in-3-minutes)** &nbsp;•&nbsp;
**[Usage](#-usage)** &nbsp;•&nbsp;
**[How it works](#-how-it-works)** &nbsp;•&nbsp;
**[Build](#-build-it-yourself)** &nbsp;•&nbsp;
**[Troubleshooting](#-troubleshooting)** &nbsp;•&nbsp;
**[FAQ](#-faq)**

</div>

<img src="assets/divider.svg" alt="" width="100%">

## ✨ What is this?

**Media Downloader** is a Chrome extension (Manifest V3) plus a small local app that together let you **save images and videos from almost any website** (Pinterest, Pixabay, Pexels, YouTube and thousands more) with a few clicks.

- 🖼️ **Images:** the popup scans the page, shows thumbnails, and downloads the **highest quality** version it can find.
- 🎬 **Videos:** pages are handled by **[yt-dlp](https://github.com/yt-dlp/yt-dlp)**, with ffmpeg for merging video and audio. Save as **MP4** (or WebM/MKV), or take **only the sound as MP3** (also M4A, Opus, WAV).
- 🔗 **Paste a link:** no need to open the page. Drop in one or many URLs and download them.
- 🔄 **Self-updating yt-dlp:** sites change all the time, so the extension keeps yt-dlp fresh for you.
- 🧰 **Painless setup on Windows:** a single installer sets up everything, **no Python and no admin rights needed**.
- 🔒 **Local by design:** files go straight from the site to your disk. There are no accounts and no third-party servers in between.

> [!WARNING]
> **Personal use only.** Download your own content, Creative Commons or freely licensed material, or things you have permission to save. Content on Pinterest belongs to its authors, and Pexels and Pixabay have their own license terms. You are responsible for how you use this tool. See [Legal](#-legal).

<img src="assets/divider.svg" alt="" width="100%">

## 🚀 Features

<table>
<tr>
<td width="50%" valign="top">

### 🔍 Smart page scanner
Lists every image and video on the page with thumbnails and sizes. Select as many as you like and download them in one go. Tiny icons are hidden automatically.

</td>
<td width="50%" valign="top">

### 💎 Maximum quality
Pinterest `/236x/` → `/originals/`, Pexels without compression parameters, Pixabay `_640` → `_1280`. If the better version is unavailable, the next best one is used.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🎞️ Pick your format
Video as **MP4** (best compatibility), **WebM** or **MKV**. Or keep **only the audio** as **MP3**, M4A, Opus or WAV. Choose **best / 1080p / 720p / 480p** for video.

</td>
<td width="50%" valign="top">

### 🔗 Download by link
A dedicated **Link** tab: paste one or many URLs (YouTube, Pinterest, SoundCloud, direct image or video links, thousands of other sites) and download them in the format you chose.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🔄 Self-updating yt-dlp
Once a day, when nothing is downloading, the extension updates `yt-dlp.exe` in the background. There is also an **Update now** button in settings, plus a version readout.

</td>
<td width="50%" valign="top">

### 📥 Queue with cancel
1–5 parallel downloads, the rest wait in line. Cancel one download or everything at once. A cancelled download cleans up its own partial files.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🖱️ Context menu
Right-click an image or video → **Download…**. Right-click a page or link → **Download video from page (yt-dlp)** or **Download audio only (mp3)**.

</td>
<td width="50%" valign="top">

### 🕘 History
Every download with status, size, format and time. Reveal the file in Explorer, open it, retry it, or remove it from the list.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ⚙️ Your folders, your rules
Choose any save folder, sort files into **Images / Videos / Audio** subfolders, set parallel downloads, default format and default quality.

</td>
<td width="50%" valign="top">

### 🧩 One-click installer
`MediaDownloaderSetup.exe` ships its own Python, downloads yt-dlp, ffmpeg and Deno for you, lets you pick the **Chrome profile**, and registers everything for the current user only.

</td>
</tr>
</table>

<img src="assets/divider.svg" alt="" width="100%">

## 🎨 Preview

### The extension

<div align="center">
<table>
<tr>
<td align="center"><img src="assets/screenshot-page.png" alt="Page tab: scanned images and videos, format and quality pickers" width="270"><br><sub><b>Page</b>: scan, select, pick a format</sub></td>
<td align="center"><img src="assets/screenshot-link.png" alt="Link tab: paste links and download them as MP3" width="270"><br><sub><b>Link</b>: paste URLs, get MP4 or MP3</sub></td>
<td align="center"><img src="assets/screenshot-queue.png" alt="Downloads tab: progress, format and cancel buttons" width="270"><br><sub><b>Downloads</b>: live progress and cancel</sub></td>
</tr>
</table>
</div>

<sub>The extension interface is currently in **Ukrainian**; see the [label cheat sheet](#-interface-labels-ukrainian--english) below. Screenshots use placeholder thumbnails.</sub>

<details>
<summary><b>Settings page</b></summary>

<br>

<div align="center">
  <img src="assets/screenshot-settings.png" alt="Settings: save folder, parallel downloads, default format and quality, yt-dlp auto-update" width="560">
</div>

</details>

### The installer

<div align="center">
  <img src="assets/installer-preview.svg" alt="Installer window: Chrome profile, install folder, components and a progress bar" width="560">
</div>

<img src="assets/divider.svg" alt="" width="100%">

## 📦 Install in 3 minutes

> [!TIP]
> This is the recommended way. You need **Windows 10/11** and **Google Chrome**. You do **not** need Python or administrator rights.

### Step 1 · Download the installer

Go to the **[Releases page](https://github.com/dayroks/Media-Downloader/releases/latest)** and download **`MediaDownloaderSetup.exe`** (about 40 MB) from the **Assets** section.

> [!NOTE]
> Windows SmartScreen may show **"Windows protected your PC"** because the file is not code-signed. Click **More info → Run anyway**. Some antivirus tools also flag executables made with PyInstaller. For a build you can verify yourself, see [Build it yourself](#-build-it-yourself).

### Step 2 · Run the installer

1. Double-click **`MediaDownloaderSetup.exe`**.
2. Pick the **Chrome account (profile)** you want to use the extension in. Profiles are listed as *email — name*.
3. Keep the default install folder (`%LOCALAPPDATA%\MediaDownloader`) or choose another one.
4. Leave the components ticked:

   | Component | Size | Why you need it |
   |---|---|---|
   | **yt-dlp** | ~18 MB | The downloader itself, as a separate `yt-dlp.exe` that **updates itself** |
   | **ffmpeg** | ~200 MB | Merges video and audio, converts to MP3 and other formats |
   | **Deno** | ~40 MB | Lets yt-dlp handle YouTube reliably |
   | **Open Chrome afterwards** | n/a | Opens `chrome://extensions` in the chosen profile |

5. Click **Install** and wait for the progress bar to reach 100%. The installer will:
   - copy the extension and the host app (Python and yt-dlp are built in);
   - download yt-dlp, ffmpeg and Deno into the host's `bin` folder;
   - register the Native Messaging host for **your user only** (`HKCU`, no admin rights);
   - copy the extension folder path to your clipboard.

### Step 3 · Add the extension to Chrome (one manual step)

Chrome does not let any program install an extension silently, so this is done once by you:

1. In the Chrome window that opened (`chrome://extensions`), switch on **Developer mode** (top right).
2. Click **Load unpacked**.
3. In the folder picker, press **Ctrl + V** to paste the path (it is already in your clipboard), for example `C:\Users\<you>\AppData\Local\MediaDownloader\extension`, and confirm.
4. *(Optional)* Pin the extension: puzzle icon → pin.

### Step 4 · Check that everything works

1. Click the extension icon → **⚙ Settings** (*Налаштування*).
2. Choose a save folder (leave it empty to use your **Downloads** folder).
3. Click **Check host** (*Перевірити хост*). You should see the host version, `2.0.0`. 🎉

<details>
<summary><b>Using several Chrome accounts, updating, or uninstalling</b></summary>

<br>

**Another Chrome account.** Run the installer again and choose a different profile. The host and tools are not downloaded a second time. You only repeat *Load unpacked* in the new profile.

**Updating.**
1. Run the newer `MediaDownloaderSetup.exe`. It replaces the extension and host files and keeps ffmpeg and Deno.
2. Open `chrome://extensions` and press the **⟳ reload** button on the extension card.

**Uninstalling.**
- Run `MediaDownloaderSetup.exe --uninstall`, or open the installer and click **Remove** (*Видалити*). It deletes the host, ffmpeg, Deno, the extension files and the registry entry.
- Then remove the extension itself at `chrome://extensions`.

> Do not move the install folder after installing, because the registry entry points to it. To relocate it, uninstall and install again.

</details>

<img src="assets/divider.svg" alt="" width="100%">

## 🎮 Usage

| I want to… | Do this |
|---|---|
| **Download several images** | Open the page → click the extension icon → click thumbnails to select → **Download selected** |
| **Download one image** | Right-click it → **Download image** |
| **Download a video** | Pick **MP4** (or WebM/MKV) and a quality, then click **From page (yt-dlp)** in the popup. Or right-click → **Download video…** |
| **Get only the sound (MP3)** | Pick **MP3** in the format list (the quality list switches off), then download. Or right-click a page or link → **Download audio only (mp3)** |
| **Download by link** | Open the **Link** tab, paste one or many URLs (one per line), choose the format, click **Download**. Direct image links are saved as images, everything else goes through yt-dlp |
| **Grab many videos at once** | On YouTube or Pinterest, tick the video cards (marked ▶ yt-dlp) in the list and download them together |
| **Cancel something** | **Downloads** tab → ✕ on one item, or **Cancel all** |
| **Find a past download** | **History** tab → **Folder** (reveal), **Open**, **↻ Retry** or ✕ (remove from list) |

> [!TIP]
> On sites that load images lazily, **scroll the page first** so the images appear, then open the popup again. Small images (icons) are hidden by default. Use **show small** or change the minimum size in settings.

### ⚙️ Settings

| Setting | What it does |
|---|---|
| **Save folder** | Where files go (**Browse…** or type a path). Empty means your default Downloads folder. |
| **Subfolders** | Sort files into `Images`, `Videos` and `Audio` |
| **Parallel downloads** | 1–5 downloads at the same time |
| **Default format** | MP4, WebM, MKV (video) or MP3, M4A, Opus, WAV (audio only) |
| **Default video quality** | best / 1080p / 720p / 480p |
| **Auto-update yt-dlp** | Checks once a day, only when no download is running |
| **Update now / Show version** | Updates `yt-dlp.exe` immediately or shows the installed version |
| **Minimum image size** | Hides tiny images from the list |
| **Check host** | Confirms the local app is installed and shows its version (and warns if it is too old for the newest features) |

### 🔤 Interface labels (Ukrainian → English)

The extension UI is currently in Ukrainian. Here is a quick translation of the labels used in this guide:

| Ukrainian | English |
|---|---|
| Сторінка | Page |
| Завантаження | Downloads |
| Історія | History |
| Налаштування | Settings |
| Вибрати все / Зняти | Select all / Clear selection |
| показати малі | show small images |
| Завантажити вибрані | Download selected |
| Посилання | Link |
| Формат / Якість | Format / Quality |
| Зі сторінки (yt-dlp) | From page (yt-dlp) |
| Завантажити (N) | Download (N) |
| Очистити | Clear |
| Оновити зараз / Показати версію | Update now / Show version |
| Завантажити лише звук (mp3) | Download audio only (mp3) |
| Скасувати все | Cancel all |
| (відео) / (звук) | (video) / (audio only) |
| Перевірити хост | Check host |
| Папка для збереження | Save folder |
| Огляд… | Browse… |
| Встановити / Видалити / Закрити | Install / Remove / Close |

<img src="assets/divider.svg" alt="" width="100%">

## 🧠 How it works

<div align="center">
  <img src="assets/how-it-works.svg" alt="Flow: Chrome extension, Native Messaging, local host, yt-dlp with ffmpeg and Deno, your folder" width="100%">
</div>

1. The extension scans the page and sends your download requests to a **native host** through Chrome's **Native Messaging**.
2. Chrome starts **one host process per job**, which keeps parallel downloads simple and makes cancelling instant.
3. **Direct files** (images, plain video or audio URLs) are downloaded by the host itself. **Video pages and links** are handed to **yt-dlp** (a separate `yt-dlp.exe` in the host's `bin` folder, next to ffmpeg and Deno). ffmpeg then produces the format you picked: MP4, WebM or MKV for video, MP3, M4A, Opus or WAV for audio only.
4. Progress flows back to the popup, and the file lands in your chosen folder.

Only **images, video and audio** are saved. The host refuses executables and other file types.

**Why a separate `yt-dlp.exe`?** Video sites change often, and a downloader that is frozen inside an installer stops working sooner or later. Keeping yt-dlp as its own file lets the extension update it (`yt-dlp -U`) without rebuilding or reinstalling anything. If you untick yt-dlp in the installer, the host falls back to the yt-dlp copy built into it (it works, but does not update itself).

<img src="assets/divider.svg" alt="" width="100%">

## 🔨 Build it yourself

Don't want to trust a prebuilt file? Build the installer from source. It is quick, and the build is fully scripted.

### Option A · GitHub Actions (recommended)

The workflow [`.github/workflows/build-windows.yml`](.github/workflows/build-windows.yml) builds `MediaDownloaderSetup.exe` on a clean Windows runner.

```mermaid
flowchart LR
    A([Push, tag or Release]) --> B[Windows runner]
    B --> C[PyInstaller:<br/>build the host]
    C --> D{Ping / pong<br/>self-test}
    D -- passes --> E[PyInstaller:<br/>build the installer]
    D -- fails --> X([Build stops])
    E --> F[(MediaDownloaderSetup.exe)]
    F --> G[Artifact]
    F --> H[GitHub Release asset]
```

1. **Fork** the repository or push it to your own GitHub account.
2. Open **Actions → Build MediaDownloaderSetup.exe**. It runs on every push to `main`, on pull requests, when you create a tag or Release, and on demand (**Run workflow**).
3. A finished run keeps the exe under **Artifacts**. Artifacts can only be downloaded by signed-in users who have access to the repository.
4. To publish the exe for everyone, create a **Release** (**Releases → Create a new release**, new tag such as `v1.0.0`, target `main`). After 2–3 minutes the workflow attaches `MediaDownloaderSetup.exe` to it. The repository must be **public** for anonymous downloads.
5. The exe is missing from a Release? Go to **Actions → Build MediaDownloaderSetup.exe → Run workflow** and type the release tag (for example `v1.0.0`) into the **tag** field.

### Option B · Locally on Windows

1. Install **Python 3.9+** from [python.org](https://www.python.org/downloads/) and tick **Add Python to PATH**.
2. Run `installer\build_windows.bat` (double-click). It takes a few minutes.
3. Your installer is at `installer\dist\MediaDownloaderSetup.exe` (about 40 MB).

<details>
<summary><b>What the build does, step by step</b></summary>

<br>

| Step | What happens |
|---|---|
| **1/4** | Creates a build environment and installs PyInstaller, Pillow and yt-dlp |
| **2/4** | Packs the host (`yt_dlp_host.exe`) with Python, a fallback copy of yt-dlp, its extras and certificates inside |
| **3/4** | Self-test: sends a `ping` over the Native Messaging protocol and expects `pong` |
| **4/4** | Packs the installer (`setup.py`) together with the extension and the host into one exe |

</details>

<img src="assets/divider.svg" alt="" width="100%">

## 🧩 Manual installation (without the installer)

<details>
<summary><b>Windows, Linux and macOS: install from source</b></summary>

<br>

1. **Requirements:** Chrome, Python 3.9+, ffmpeg (for merging video and audio, and mp3), and preferably Deno (for YouTube via yt-dlp).
   Windows, from a **regular** (non-admin) PowerShell:
   ```powershell
   winget install Python.Python.3.12 Gyan.FFmpeg DenoLand.Deno
   ```
2. Open `chrome://extensions` → **Developer mode** → **Load unpacked** → choose the `extension/` folder. The extension ID is fixed: `cmcaadkeelohgncmnmondfohnleahdbd`. Check that it matches.
3. Install the native host:
   - **Linux / macOS:**
     ```bash
     cd native-host && ./install_host.sh
     ```
   - **Windows:**
     ```powershell
     cd native-host
     powershell -ExecutionPolicy Bypass -File .\install_host.ps1
     ```
4. **Fully restart** Chrome.
5. Open **⚙ Settings** → choose the save folder → **Check host**.

> The ID no longer depends on the folder path (it comes from the `key` field in `manifest.json`), so the `extension/` folder can be moved freely.

**Manual uninstall**
- **Windows:** `Remove-Item -Recurse "HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.mydomain.ytdlp"`, then delete the install folder.
- **Linux / macOS:** delete `com.mydomain.ytdlp.json` from `NativeMessagingHosts/` and remove `native-host/.venv`.
- Remove the extension at `chrome://extensions`.

</details>

<img src="assets/divider.svg" alt="" width="100%">

## 🩺 Troubleshooting

<details>
<summary><b>Native host problems (connection, access, crashes)</b></summary>

<br>

| Symptom | Fix |
|---|---|
| `Specified native messaging host not found.` | Run the installer (or the manual host installer) and **fully restart Chrome**. |
| `Access to the specified native messaging host is forbidden.` | The ID in `allowed_origins` does not match the extension ID. Reinstall with the installer and load the extension from the installed `extension` folder. |
| `Native host has exited.` | Read the log: `%USERPROFILE%\.yt-dlp-host.log` (Linux/macOS: `~/.yt-dlp-host.log`). |
| **Check host** reports an error | Reinstall, restart Chrome, and make sure you loaded the extension in the same Chrome profile you selected in the installer. |
| "Host is old: format choice and auto-update unavailable" | You updated the extension but not the installer. Run the newest `MediaDownloaderSetup.exe` (it keeps your settings and tools). |
| PowerShell refuses to run the script | `powershell -ExecutionPolicy Bypass -File .\install_host.ps1` |

</details>

<details>
<summary><b>Download problems (images, videos, files)</b></summary>

<br>

| Symptom | Fix |
|---|---|
| `HTTP 403` for an image | The site blocks hotlinking. Open the page that contains the image and download from there. |
| "Server returned HTML instead of a file" | Signing in is required, or the link is temporary. |
| `403` / "unable to extract" for a video | Open **Settings → yt-dlp → Update now**. For YouTube make sure Deno is installed. |
| **Update now** fails | Close other downloads and try again. Make sure the install folder is writable and GitHub is reachable. As a fallback, run the newest installer. |
| MP3 or MP4 conversion fails | ffmpeg is missing. Run the installer with **ffmpeg** ticked. |
| Only one video is downloaded from a playlist link | Intended: playlist links download the single video. |
| `ffmpeg not found` | Install ffmpeg (the installer does it for you) and restart Chrome. |
| File is not where you expect | Check **⚙ → Save folder** (**Check** shows the real path) and **History → Folder**. |
| The popup shows no images | Scroll the page so lazy images load, then reopen the popup. Turn on **show small**. |
| **Browse…** opens nothing | tkinter is missing (Linux: `sudo apt install python3-tk`). Type the path manually. |

</details>

<details>
<summary><b>Installer and build problems</b></summary>

<br>

| Symptom | Fix |
|---|---|
| SmartScreen: "Windows protected your PC" | The exe is not code-signed. Click **More info → Run anyway**. |
| Antivirus flags the exe | Unsigned PyInstaller executables are often flagged. Build it yourself ([Option A or B](#-build-it-yourself)) if you want to verify it. |
| Actions: `UnicodeEncodeError` in the host check | Update to the latest workflow. It sets `PYTHONUTF8=1` and `check_host.py` forces UTF-8 output. |
| The exe is not attached to my Release | **Actions → Run workflow** and enter the release tag, or attach the exe from the build artifact manually. |
| Chrome warns about developer-mode extensions at startup | Standard Chrome behaviour for unpacked extensions. |

</details>

<img src="assets/divider.svg" alt="" width="100%">

## ❓ FAQ

<details>
<summary><b>Why isn't it in the Chrome Web Store?</b></summary>

<br>

Downloader extensions of this kind are not accepted by the store's policies. That is why it is installed locally with **Load unpacked**.

</details>

<details>
<summary><b>Why is there one manual step in Chrome?</b></summary>

<br>

Chrome only lets a user add an extension to a profile (through the Web Store or *Load unpacked*). Workarounds such as editing internal profile files or forcing policies are fragile or unsafe, so the installer deliberately does not use them. It does everything else for you and puts the path in your clipboard.

</details>

<details>
<summary><b>Does it need administrator rights?</b></summary>

<br>

No. The installer writes to your user profile and registers the host under `HKCU`, which affects only your Windows account.

</details>

<details>
<summary><b>Can I use it from private (login-only) content?</b></summary>

<br>

No. The host does not use your browser cookies, so private boards and closed pages are not available. DRM-protected streams cannot be downloaded either.

</details>

<details>
<summary><b>Does it work on Linux, macOS, or other browsers?</b></summary>

<br>

The one-click installer is Windows-only. Linux and macOS can use the [manual installation](#-manual-installation-without-the-installer) with Chrome. Other Chromium browsers may work, but the installer registers the host for Chrome only, so they are not officially supported.

</details>

<details>
<summary><b>A site stopped working. What now?</b></summary>

<br>

Video support depends on **yt-dlp**, which changes often. Open the extension's **Settings → yt-dlp → Update now**. With the installer-based setup this also happens automatically once a day. For a manual install, run `pip install -U yt-dlp` inside the host's virtual environment.

</details>

<details>
<summary><b>How do I get just the audio of a video?</b></summary>

<br>

Choose **MP3** (or M4A, Opus, WAV) in the format list, then download from the page, from the **Link** tab, or via the right-click menu item **Download audio only (mp3)**. ffmpeg extracts the sound from the best available audio stream, so no video is saved.

</details>

<details>
<summary><b>Which format should I pick?</b></summary>

<br>

**MP4** plays almost everywhere, so it is the safe default. **MKV** can hold anything and never needs re-encoding. **WebM** is handy for the web. For audio, **MP3** is the most compatible, **M4A** and **Opus** are more efficient, and **WAV** is uncompressed.

</details>

<details>
<summary><b>Does the auto-update need anything from me?</b></summary>

<br>

No. Once a day, and only while nothing is downloading, the extension asks the host to run `yt-dlp -U`. You can turn it off in **Settings**, and **Update now** does it on demand. It needs the installer's **yt-dlp** component (ticked by default).

</details>

<details>
<summary><b>Why can't Pixabay give me the full resolution?</b></summary>

<br>

Sizes above 1280 px require signing in on the site. The extension takes the best **public** version.

</details>

<img src="assets/divider.svg" alt="" width="100%">

## 📁 Project structure

```text
Media-Downloader/
├── .github/workflows/
│   └── build-windows.yml        # GitHub Actions: builds MediaDownloaderSetup.exe
├── assets/                      # README images (banner, screenshots, diagram)
├── extension/                   # The Chrome extension (Manifest V3)
│   ├── manifest.json
│   ├── background.js            # job queue, Native Messaging, context menu
│   ├── shared.js                # shared code: URL candidates, settings, host requests
│   ├── popup.html / .css / .js  # page scanner, queue, history
│   ├── options.html / .css / .js# settings page
│   └── icons/icon128.png
├── installer/                   # Windows installer (packed into an .exe)
│   ├── setup.py                 # installer window (tkinter, dark UI)
│   ├── installer_core.py        # installation logic
│   ├── build_windows.bat        # local build script
│   ├── check_host.py            # ping/pong self-test used by the build
│   └── requirements-build.txt
├── native-host/                 # The local app that does the downloading
│   ├── yt_dlp_host.py           # direct files + yt-dlp (exe or module) + updater + helper actions
│   ├── com.mydomain.ytdlp.json  # host manifest TEMPLATE (with placeholders)
│   ├── install_host.sh / .ps1   # manual host installers
│   └── requirements.txt
└── README.md
```

<img src="assets/divider.svg" alt="" width="100%">

## 📜 Legal

- This tool is meant for **personal use**: your own content, Creative Commons or freely licensed material, or content you have the author's permission to download.
- Pinterest is an aggregator, so images there belong to their authors. Pexels and Pixabay have their own licenses with their own restrictions. Always check the terms of the specific file.
- Downloading protected content without permission may violate the law and the terms of the websites you use. **The responsibility is yours.**
- Bundled and downloaded tools keep their own licenses: [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense), [FFmpeg](https://ffmpeg.org/) (the GPL build used by the installer) and [Deno](https://deno.com/) (MIT).

<br>

<div align="center">

**If this project saved you time, drop a ⭐ on the repo.**

<sub>Made with ❤️ and a lot of <code>pip install</code>. Powered by <a href="https://github.com/yt-dlp/yt-dlp">yt-dlp</a>.</sub>

</div>
