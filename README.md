# Media Downloader (Personal)

A Chrome extension (Manifest V3) for the **personal** downloading of images and videos from any website
(Pinterest, Pixabay, Pexels, YouTube, etc.). Files are downloaded via a local Python application using
**Native Messaging**: direct file links are handled directly, while videos embedded on pages are processed via **yt-dlp**.

## ⚠️ Legal Disclaimer

- Use only for **personal purposes**: your own materials, Creative Commons content, content under free licenses,
or content for which you have obtained permission from the author.
- Pinterest acts as an aggregator; images hosted there belong to their respective creators. Pexels and Pixabay have their own
licenses with specific restrictions—please check the terms for each individual file.
- Downloading protected content without permission may violate the law and website terms of service. The user assumes full responsibility.
- **This extension cannot be published on the Chrome Web Store** (due to store policies). It can only be used locally: Developer mode → Load unpacked.

## Features

- **Page Scanning:** The popup displays all images and videos found on the page (including thumbnails and dimensions); you can select multiple items to download.
- **Maximum Quality:** Automatically retrieves the best available version—for example, converting Pinterest `/236x/` URLs to `/originals/`, fetching original Pexels files (without compression parameters),
and upgrading Pixabay `_640` versions to `_1280` (higher resolutions are typically only available when logged into the site). If a higher-quality version is unavailable, the next best version is selected. - **Videos on the current page:** On YouTube (homepage, search, channels, recommendations) and among Pinterest video pins, the extension detects video links and displays them as cards marked "▶ yt-dlp" (the video on the current page appears first). Select multiple items and download them with a single click; quality can be set via a selector. For Pinterest, this relies on heuristics—since the site's markup changes, a video pin might occasionally go undetected. In such cases, open the specific video page and click the "yt-dlp" button.
- **Download videos from the page via yt-dlp** (with quality selection: best / 1080 / 720 / 480 / mp3) — works for YouTube, Pinterest videos, as well as streaming and "blob" videos.
- **Context menu:** Right-click an image/video → "Download…"; right-click anywhere on a page or on a link → "Download video from page (yt-dlp)."
- **Queue:** Download multiple files simultaneously (1–5, configurable), with the rest waiting in the queue. Individual downloads can be **cancelled**, and there is also an "Cancel all" option.
- **History:** View all downloads, including their status, file size, and timestamp. Options include: "Folder" (locate file), "Open," "↻ Retry," and "✕" (remove from list).
- **Settings** (⚙ in the popup): Set a **custom save folder** (via "Browse…" or by entering the path manually), organize files into subfolders (Images / Videos / Audio),
configure the number of simultaneous downloads, set the default video quality, and define the minimum image size for inclusion in the list. ## Structure

```
yt-downloader/
├── extension/
│   ├── manifest.json
│   ├── background.js            # task queue, Native Messaging, context menu
│   ├── shared.js                # shared code (URL candidates, settings, host requests)
│   ├── popup.html/css/js        # page scanner, queue, history
│   ├── options.html/css/js      # settings
│   └── icons/icon128.png
├── installer/                   # auto-installer for Windows (builds into an .exe)
│   ├── setup.py                 # window for selecting a Chrome profile
│   ├── installer_core.py        # installation logic
│   ├── build_windows.bat        # builds MediaDownloaderSetup.exe
│   └── check_host.py
├── native-host/
│   ├── yt_dlp_host.py           # host: direct file handling + yt-dlp + utility actions
│   ├── com.mydomain.ytdlp.json  # host manifest TEMPLATE (with placeholders)
│   ├── install_host.sh / .ps1   # installers (Linux/macOS, Windows)
│   └── requirements.txt
└── README.md
```

## Auto-installer for Windows (recommended)

`MediaDownloaderSetup.exe` handles everything, leaving only one step to be performed inside Chrome:

| Handled by the installer | Handled by you |
|---|---|
| Copies the host, including embedded Python and yt-dlp (no separate Python installation required) | In Chrome: **Load unpacked** (one click + Ctrl+V) |
| Downloads ffmpeg and Deno | |
| Registers the host in the registry (HKCU; administrator privileges are not required) | |
| Displays a list of your Chrome profiles (email — name) and opens the selected one at `chrome://extensions` | |
| Copies the extension path to the clipboard | |

**Why it isn't fully automated:** Chrome does not allow an extension to be installed in a profile without user action. This can only be done via the Chrome Web Store (where an extension like this would not be approved) or by using the "Load unpacked" option. Workarounds—such as editing internal profile files or enforcing installation via policies—are either unreliable on a standard PC or pose security risks; therefore, they are not used here. The extension ID is fixed (defined by the `key` field in `manifest.json`) as `cmcaadkeelohgncmnmondfohnleahdbd`. Since this ID remains the same across any PC or profile, the host is already configured for it, and there is no need to copy the ID manually.

### How to generate the .exe file (one-time process, on Windows)
1. Install Python 3.9+ from python.org (ensure the "Add to PATH" option is selected).
2. Run `installer\build_windows.bat` (double-click). The build process takes a few minutes.
3. The resulting file will be located at `installer\dist\MediaDownloaderSetup.exe` (~100 MB). You can copy this file to other PCs—Python is not required on the target machines.

### Usage
1. Run `MediaDownloaderSetup.
