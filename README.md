# Media Downloader (Personal)

A Chrome extension (Manifest V3) for **personal** downloading of images and videos from almost any website (Pinterest, Pixabay, Pexels, YouTube and more). Files are downloaded by a small local application via **Chrome Native Messaging**: direct files are fetched natively, and videos from web pages are downloaded with **yt-dlp**.

The project ships with a Windows installer (`MediaDownloaderSetup.exe`) that sets everything up for you, built automatically by GitHub Actions.

---

## ⚠️ Legal notice

- Use this tool for **personal purposes only**: your own content, Creative Commons or freely licensed material, or content you have the author's permission to download.
- Pinterest is an aggregator: images there belong to their authors. Pexels and Pixabay have their own licenses with their own restrictions, so always check the terms of the specific file.
- Downloading protected content without permission may violate the law and the terms of the websites. The responsibility is yours.
- The extension **cannot be published in the Chrome Web Store** (store policies). It is installed locally via *Developer mode → Load unpacked*.

---

## Features

- **Page scanner:** the popup lists all images and videos found on the page (thumbnails, sizes). Select several and download them at once.
- **Maximum quality:** Pinterest `/236x/` → `/originals/`, Pexels without compression parameters (original), Pixabay `_640` → `_1280` (larger sizes require signing in on the site). If a better version is unavailable, the next best one is used.
- **Videos in the page list:** on YouTube (home, search, channels, recommendations) and among Pinterest video pins, the extension finds video links and shows them as cards marked "▶ yt-dlp" (the current page's video comes first). Select several and download them with one click. For Pinterest this is a heuristic: the site markup changes, so a video pin may not be detected. In that case open its page and press the yt-dlp button.
- **Video from any page via yt-dlp** with quality selection (best / 1080 / 720 / 480 / mp3): YouTube, Pinterest videos, streaming and blob videos.
- **Context menu:** right-click an image or video → "Download…"; right-click a page or link → "Download video from page (yt-dlp)".
- **Queue:** several files at once (1–5, configurable), the rest wait their turn. Every download can be **cancelled**, and there is a "Cancel all" button. A cancelled download deletes its partial file.
- **History:** all downloads with status, size and time. Buttons: "Folder" (reveal the file), "Open", "↻ Retry", "✕" (remove from the list).
- **Settings (⚙ in the popup):** custom save folder (browse button or manual path), Images / Videos / Audio subfolders, number of parallel downloads, default video quality, minimum image size shown in the list.

---

## Quick start (Windows, recommended)

### 1. Download the installer

Open the **[Releases](../../releases)** page of this repository and download **`MediaDownloaderSetup.exe`** from the latest release (Assets section). Python does **not** need to be installed.

> No release yet? Build it yourself, see [Building the installer](#building-the-installer).

### 2. Run the installer

1. Double-click `MediaDownloaderSetup.exe`.
2. If Windows SmartScreen shows **"Windows protected your PC"**, click **More info → Run anyway**. This is normal for self-built, unsigned executables.
3. Choose the **Chrome account (profile)** you want to use the extension in. The list shows your Chrome profiles as "email — name".
4. Optionally change the installation folder (default: `%LOCALAPPDATA%\MediaDownloader`).
5. Leave the components checked:
   - **ffmpeg** (~200 MB): required for merging video + audio and converting to mp3.
   - **Deno** (~40 MB): required by yt-dlp for reliable YouTube support.
   - **Open Chrome after installation**: opens `chrome://extensions` in the selected profile.
6. Click **Install** and wait until the progress bar reaches 100%. The installer:
   - copies the extension and the host application (it includes its own Python and yt-dlp);
   - downloads ffmpeg and Deno into the host's `bin` folder;
   - registers the Native Messaging host in the Windows registry for the current user (`HKCU`, **no administrator rights needed**);
   - copies the extension folder path to your clipboard.

### 3. Add the extension to Chrome (one manual step)

Chrome does not allow installing an extension into a profile without user action, so this step has to be done once:

1. In the Chrome window that opened (`chrome://extensions`), turn on **Developer mode** (top-right switch).
2. Click **Load unpacked**.
3. In the folder dialog, paste the path with **Ctrl+V** (it is already in your clipboard). It looks like `C:\Users\<you>\AppData\Local\MediaDownloader\extension`. Confirm the selection.
4. Pin the extension to the toolbar if you like (puzzle icon → pin).

### 4. Verify the connection

1. Click the extension icon → **⚙ Settings**.
2. Choose a save folder (empty = your default *Downloads* folder).
3. Click **Check host**. It should report the host version (`2.0.0`). If it does, you are done. 🎉

### Using several Chrome accounts

Run the installer again and select a different profile. The host and tools are not downloaded a second time. You only repeat the "Load unpacked" step in the new profile.

### Updating

1. Run the new `MediaDownloaderSetup.exe` (it updates the extension and host files in place; installed ffmpeg and Deno are kept).
2. Open `chrome://extensions` and click the **⟳ reload** button on the extension card.

### Uninstalling

- Run `MediaDownloaderSetup.exe --uninstall`, or open the installer and click **Remove**. This deletes the host, ffmpeg, Deno, the extension files and the registry entry.
- Then remove the extension itself at `chrome://extensions`.

> Do not move the installation folder after installing: the registry entry points to it. To move it, uninstall and install again.

---

## Usage

- **Images:** open a page (Pinterest, Pexels, Pixabay…) → click the extension icon → click thumbnails to select → **Download selected**. On lazy-loading sites, scroll the page first so the images appear, then reopen the popup. Small images (icons) are hidden; use "show small" or the threshold in settings to change that.
- **Single image:** right-click → "Download image".
- **Video:** use the **Video from page (yt-dlp)** button in the popup (choose the quality), or right-click → "Download video…".
- **Queue / cancel:** the "Downloads" tab (✕ cancels one download, "Cancel all" cancels everything).
- **History:** the "History" tab.

---

## Building the installer

### Automatically with GitHub Actions (recommended)

The workflow `.github/workflows/build-windows.yml` builds `MediaDownloaderSetup.exe` on a Windows runner. It runs on every push to `main`, on pull requests, when a tag or Release is created, and manually.

1. Push the repository to GitHub.
2. Open the **Actions** tab → **Build MediaDownloaderSetup.exe**. The finished run contains the exe in the **Artifacts** section (artifacts can only be downloaded by signed-in users with repository access).
3. To publish the exe for everyone, create a **Release**: *Releases → Create a new release →* new tag (for example `v1.0.0`), target `main` → **Publish release**. After 2–3 minutes the workflow attaches `MediaDownloaderSetup.exe` to that Release, where anyone can download it (the repository must be **Public**).
4. If the exe did not appear in a Release: *Actions → Build MediaDownloaderSetup.exe → Run workflow* and type the existing release tag (for example `v1.0.0`) into the `tag` field.

### Locally on Windows

1. Install Python 3.9+ from python.org (tick **Add to PATH**).
2. Run `installer\build_windows.bat` (double-click). The build takes a few minutes.
3. The result is `installer\dist\MediaDownloaderSetup.exe` (~40 MB).

The build does three things: packs the host (`yt_dlp_host.exe`, with Python and yt-dlp inside) with PyInstaller, checks it with a ping/pong test over the Native Messaging protocol, and then packs the installer together with the extension and the host.

---

## Manual installation (without the installer)

1. **Requirements:** Chrome, Python 3.9+, ffmpeg (merging video + audio, mp3) and preferably Deno (YouTube via yt-dlp).
   Windows (from a **regular**, non-admin PowerShell):
   `winget install Python.Python.3.12 Gyan.FFmpeg DenoLand.Deno`
2. Open `chrome://extensions` → **Developer mode** → **Load unpacked** → select the `extension/` folder. The extension ID is fixed: `cmcaadkeelohgncmnmondfohnleahdbd` (check that it matches).
3. Install the native host:
   - Linux/macOS: `cd native-host && ./install_host.sh`
   - Windows: `cd native-host` and run
     `powershell -ExecutionPolicy Bypass -File .\install_host.ps1`
4. Fully restart Chrome.
5. Open **⚙ Settings** → choose the save folder → **Check host**.

> The ID no longer depends on the folder path (it is defined by the `key` field in `manifest.json`), so the `extension/` folder can be moved freely.

---

## Project structure

```
Media-Downloader/
├── .github/workflows/
│   └── build-windows.yml        # GitHub Actions: builds MediaDownloaderSetup.exe
├── extension/
│   ├── manifest.json
│   ├── background.js            # job queue, Native Messaging, context menu
│   ├── shared.js                # shared code (URL candidates, settings, host requests)
│   ├── popup.html/css/js        # page scanner, queue, history
│   ├── options.html/css/js      # settings
│   └── icons/icon128.png
├── installer/                   # Windows installer (built into an .exe)
│   ├── setup.py                 # installer window (tkinter)
│   ├── installer_core.py        # installation logic
│   ├── build_windows.bat        # local build script
│   ├── check_host.py            # host ping/pong check used by the build
│   └── requirements-build.txt
├── native-host/
│   ├── yt_dlp_host.py           # host: direct files + yt-dlp + helper actions
│   ├── com.mydomain.ytdlp.json  # host manifest TEMPLATE (with placeholders)
│   ├── install_host.sh / .ps1   # manual host installers (Linux/macOS, Windows)
│   └── requirements.txt
└── README.md
```

---

## How it works

1. The extension scans the page and sends download requests to the **native host** via Chrome Native Messaging.
2. Chrome starts one host process per job, which makes parallel downloads and cancelling simple.
3. For direct files (images, plain video/audio URLs) the host downloads the file itself. For video pages it runs **yt-dlp** (with ffmpeg and Deno from the host's `bin` folder).
4. The host reports progress back to the extension, and the file lands in your chosen folder (optionally sorted into Images / Videos / Audio subfolders).

Only images, video and audio are saved: the host rejects executables and other file types.

---

## Limitations

- Content behind a login (private boards, closed pages) is not available: the host does not use browser cookies.
- Streaming video protected by DRM cannot be downloaded.
- Video site support depends on yt-dlp. If a site stops working, update yt-dlp (rebuild the installer, which pulls the latest version, or `pip install -U yt-dlp` for a manual installation).
- Pixabay: the full resolution (over 1280 px) requires signing in on the site. The extension takes the best public version.
- Chrome may show a "disable developer mode extensions" warning at startup for unpacked extensions. This is standard Chrome behaviour.

---

## Troubleshooting

| Symptom | Solution |
|---|---|
| `Specified native messaging host not found.` | Run the installer (or the manual host installer) and fully restart Chrome. |
| `Access to the specified native messaging host is forbidden.` | The ID in `allowed_origins` does not match the extension ID. Reinstall with the installer and make sure the extension was loaded from the installed `extension` folder. |
| `Native host has exited.` | Check the log: `%USERPROFILE%\.yt-dlp-host.log` (Linux/macOS: `~/.yt-dlp-host.log`). |
| "Browse…" button opens nothing | tkinter is missing (Linux: `sudo apt install python3-tk`). Type the path manually and click "Check". |
| `HTTP 403` for an image | The site blocks hotlinking. Open the page that contains the image and download from there. |
| Server returned HTML instead of a file | Sign-in is required, or the link is temporary. |
| 403 / "unable to extract" for a video | Update yt-dlp. For YouTube make sure Deno is installed. |
| `ffmpeg not found` | Install ffmpeg (the installer does it for you) and restart Chrome. |
| File is not where you expect | Check ⚙ → "Save folder" ("Check" shows the actual path) and the "History" tab → "Folder". |
| PowerShell refuses to run the script | `powershell -ExecutionPolicy Bypass -File .\install_host.ps1` |
| SmartScreen / antivirus warns about the exe | Unsigned PyInstaller executables are often flagged. For a build you made yourself this is expected. Use **More info → Run anyway**. |
| Exe is not attached to my Release | Run *Actions → Run workflow* and enter the release tag, or attach the exe from the build artifact manually. |

---

## Manual uninstall

- **Windows:** `MediaDownloaderSetup.exe --uninstall`, or run
  `Remove-Item -Recurse "HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.mydomain.ytdlp"` and delete the installation folder.
- **Linux/macOS:** delete `com.mydomain.ytdlp.json` from the `NativeMessagingHosts/` folder and remove `native-host/.venv`.
- Remove the extension at `chrome://extensions`.

---

## License

Personal-use project. Check the licenses of the bundled tools: [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense), [FFmpeg](https://ffmpeg.org/) (GPL build used by the installer), [Deno](https://deno.com/) (MIT).
