@echo off
rem ====================================================================
rem  Збірка MediaDownloaderSetup.exe (запускати на Windows, один раз).
rem  Потрібен лише Python 3.9+ (python.org, з опцією Add to PATH).
rem  Результат: installer\dist\MediaDownloaderSetup.exe
rem ====================================================================
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if errorlevel 1 (
  echo Не знайдено Python launcher "py". Встановіть Python 3.9+ з python.org.
  exit /b 1
)

echo [1/4] Створюю середовище збірки...
py -3 -m venv .buildenv || exit /b 1
call .buildenv\Scripts\activate.bat
python -m pip install --upgrade pip >nul
python -m pip install -r requirements-build.txt || exit /b 1

echo [2/4] Збираю хост (yt_dlp_host.exe з вбудованим Python і yt-dlp)...
pyinstaller --noconfirm --clean --onedir --console --name yt_dlp_host ^
  --distpath build\host_dist --workpath build\work_host --specpath build ^
  --collect-all yt_dlp --collect-all yt_dlp_ejs --collect-all certifi ^
  ..\native-host\yt_dlp_host.py || exit /b 1

echo [3/4] Перевіряю хост...
python check_host.py build\host_dist\yt_dlp_host\yt_dlp_host.exe || exit /b 1

echo [4/4] Збираю інсталятор...
pyinstaller --noconfirm --clean --onefile --noconsole --name MediaDownloaderSetup ^
  --distpath dist --workpath build\work_setup --specpath build ^
  --icon "%~dp0..\extension\icons\icon128.png" ^
  --add-data "%~dp0..\extension;extension" ^
  --add-data "%~dp0build\host_dist\yt_dlp_host;host" ^
  setup.py || exit /b 1

echo.
echo Готово: %~dp0dist\MediaDownloaderSetup.exe
endlocal
