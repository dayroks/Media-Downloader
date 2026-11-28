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

1. In the Chrome window that opened (`chrome://extensions`), turn on **Developer mode** (top-right
