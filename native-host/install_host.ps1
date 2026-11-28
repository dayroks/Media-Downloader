<#
.SYNOPSIS
  Встановлення native-host для YT Downloader (Windows).
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\install_host.ps1 -ExtensionId abcdefghijklmnopabcdefghijklmnop
#>
param([string]$ExtensionId = "")

$ErrorActionPreference = "Stop"
$HostName = "com.mydomain.ytdlp"
$Dir = $PSScriptRoot

function Fail($msg) { Write-Host "ПОМИЛКА: $msg" -ForegroundColor Red; exit 1 }

# --- 1. EXTENSION_ID ---
# ID розширення фіксований (поле "key" у manifest.json); параметр потрібен лише для власної збірки
if (-not $ExtensionId) { $ExtensionId = "cmcaadkeelohgncmnmondfohnleahdbd" }
$ExtensionId = $ExtensionId.Trim()
if ($ExtensionId -notmatch '^[a-p]{32}$') { Fail "EXTENSION_ID має бути рівно 32 літери a-p." }

# --- 2. Python 3.9+ ---
$pyExe = $null
$pyArgs = @()
if (Get-Command py -ErrorAction SilentlyContinue) { $pyExe = "py"; $pyArgs = @("-3") }
elseif (Get-Command python -ErrorAction SilentlyContinue) { $pyExe = "python" }
else { Fail "Python не знайдено. Встановіть Python 3.9+ з python.org (з опцією Add to PATH)." }

$ok = & $pyExe @pyArgs -c "import sys; print(int(sys.version_info >= (3, 9)))"
if ($ok -ne "1") { Fail "Потрібен Python 3.9 або новіший." }

# --- 3. venv + yt-dlp ---
$venvPython = Join-Path $Dir ".venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "Створюю venv..."
    & $pyExe @pyArgs -m venv (Join-Path $Dir ".venv")
    if ($LASTEXITCODE -ne 0) { Fail "Не вдалося створити venv." }
}
& $venvPython -m pip install --upgrade pip | Out-Null
& $venvPython -m pip install -r (Join-Path $Dir "requirements.txt")
if ($LASTEXITCODE -ne 0) { Fail "pip install не вдався." }

# --- 4. .bat-обгортка ---
# Chrome запускає хост за "path" з маніфесту. Це має бути виконуваний файл,
# тому .bat запускає python.exe з venv. (pythonw.exe не підходить: він не має
# stdin/stdout, а Native Messaging працює саме через них.)
$bat = Join-Path $Dir "yt_dlp_host.bat"
$batContent = "@echo off`r`n`"%~dp0.venv\Scripts\python.exe`" `"%~dp0yt_dlp_host.py`" %*`r`n"
[System.IO.File]::WriteAllText($bat, $batContent, [System.Text.Encoding]::ASCII)

# --- 5. Генерація маніфесту (без BOM!) ---
$manifest = Get-Content (Join-Path $Dir "$HostName.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$manifest.path = $bat
$manifest.allowed_origins = @("chrome-extension://$ExtensionId/")
$jsonPath = Join-Path $Dir "$HostName.installed.json"
$json = $manifest | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($jsonPath, $json, (New-Object System.Text.UTF8Encoding($false)))

# --- 6. Реєстрація в реєстрі (HKCU, права адміністратора не потрібні) ---
$key = "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$HostName"
New-Item -Path $key -Value $jsonPath -Force | Out-Null   # значення за замовчуванням = шлях до json

Write-Host ""
Write-Host "Готово." -ForegroundColor Green
Write-Host "  Маніфест: $jsonPath"
Write-Host "  Реєстр:   $key"
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
    Write-Host ""
    Write-Host "УВАГА: ffmpeg не знайдено. Встановіть: winget install Gyan.FFmpeg" -ForegroundColor Yellow
}
Write-Host ""
Write-Host "Наступні кроки:"
Write-Host "  1) Повністю перезапустіть Chrome."
Write-Host "  2) Відкрийте відео на YouTube -> іконка розширення -> якість -> «Завантажити відео»."
Write-Host "  Файли: $HOME\Downloads\yt-downloader   Лог хоста: $HOME\.yt-dlp-host.log"
