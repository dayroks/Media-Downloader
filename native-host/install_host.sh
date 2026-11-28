#!/usr/bin/env bash
# Встановлення native-host для YT Downloader (Linux / macOS).
# Використання: ./install_host.sh [EXTENSION_ID]   (ID необов'язковий: він фіксований)
set -euo pipefail

HOST_NAME="com.mydomain.ytdlp"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXT_ID="${1:-}"

err() { echo "ПОМИЛКА: $*" >&2; exit 1; }

# --- 1. EXTENSION_ID ---
# ID розширення фіксований (поле "key" у manifest.json); аргумент потрібен лише для власної збірки
EXT_ID="${EXT_ID:-cmcaadkeelohgncmnmondfohnleahdbd}"
EXT_ID="$(echo "$EXT_ID" | tr -d '[:space:]')"
[[ "$EXT_ID" =~ ^[a-p]{32}$ ]] || err "EXTENSION_ID має бути рівно 32 літери a-p."

# --- 2. Python 3.9+ ---
PYTHON_BIN="${PYTHON:-python3}"
command -v "$PYTHON_BIN" >/dev/null 2>&1 || err "не знайдено $PYTHON_BIN. Встановіть Python 3.9+."
"$PYTHON_BIN" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' \
  || err "потрібен Python 3.9 або новіший."

# --- 3. venv + yt-dlp ---
if [[ ! -x "$DIR/.venv/bin/python" ]]; then
  echo "Створюю venv..."
  "$PYTHON_BIN" -m venv "$DIR/.venv"
fi
"$DIR/.venv/bin/python" -m pip install --upgrade pip >/dev/null 2>&1 || true
"$DIR/.venv/bin/python" -m pip install -r "$DIR/requirements.txt"

chmod +x "$DIR/yt_dlp_host.py"

# --- 4. Лаунчер: запускає хост усередині venv ---
# Chrome стартує хост з мінімальним PATH, тому додаємо типові каталоги (для ffmpeg).
LAUNCHER="$DIR/run_host.sh"
cat > "$LAUNCHER" <<EOF
#!/usr/bin/env bash
export PATH="\$PATH:/usr/local/bin:/opt/homebrew/bin:/opt/local/bin:\$HOME/.local/bin"
exec "$DIR/.venv/bin/python" "$DIR/yt_dlp_host.py" "\$@"
EOF
chmod +x "$LAUNCHER"

# --- 5. Генерація й копіювання маніфесту ---
case "$(uname -s)" in
  Linux)  TARGET_DIR="$HOME/.config/google-chrome/NativeMessagingHosts" ;;
  Darwin) TARGET_DIR="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts" ;;
  *)      err "непідтримувана ОС: $(uname -s). Для Windows використайте install_host.ps1." ;;
esac
mkdir -p "$TARGET_DIR"

"$DIR/.venv/bin/python" - "$DIR/$HOST_NAME.json" "$TARGET_DIR/$HOST_NAME.json" "$LAUNCHER" "$EXT_ID" <<'PYEOF'
import json, sys
src, dst, launcher, ext_id = sys.argv[1:5]
with open(src, encoding="utf-8") as f:
    data = json.load(f)
data["path"] = launcher
data["allowed_origins"] = [f"chrome-extension://{ext_id}/"]
with open(dst, "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)
    f.write("\n")
PYEOF
chmod 644 "$TARGET_DIR/$HOST_NAME.json"

# --- 6. Підсумок ---
echo
echo "Готово."
echo "  Маніфест: $TARGET_DIR/$HOST_NAME.json"
echo "  Лаунчер:  $LAUNCHER"
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo
  echo "УВАГА: ffmpeg не знайдено. Він потрібен для об'єднання відео+аудіо та mp3."
  echo "  Ubuntu/Debian: sudo apt install ffmpeg   |   macOS: brew install ffmpeg"
fi
echo
echo "Наступні кроки:"
echo "  1) Повністю перезапустіть Chrome."
echo "  2) Відкрийте відео на YouTube → іконка розширення → якість → «Завантажити відео»."
echo "  Файли: ~/Downloads/yt-downloader/   Лог хоста: ~/.yt-dlp-host.log"
