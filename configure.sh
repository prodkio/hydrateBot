#!/bin/sh
# Fills in your own values and writes workflow/hydrateBot.configured.json, ready to import into n8n.
# Usage: ./configure.sh <telegram_chat_id> [timezone]
#   telegram_chat_id  your numeric Telegram user id (ask @userinfobot)
#   timezone          IANA name, e.g. Europe/Berlin (default America/Los_Angeles)
set -eu
if [ $# -lt 1 ]; then
  echo "Usage: ./configure.sh <telegram_chat_id> [timezone]" >&2
  exit 1
fi
CHAT_ID=$1
TZ_NAME=${2:-America/Los_Angeles}
case "$CHAT_ID" in ''|*[!0-9-]*) echo "telegram_chat_id must be a number" >&2; exit 1;; esac
case "$TZ_NAME" in *[!A-Za-z0-9_/+-]*) echo "timezone looks wrong: $TZ_NAME" >&2; exit 1;; esac

DIR=$(cd "$(dirname "$0")" && pwd)
sed -e "s|YOUR_TELEGRAM_CHAT_ID|$CHAT_ID|g" \
    -e "s|America/Los_Angeles|$TZ_NAME|g" \
    "$DIR/workflow/hydrateBot.json" > "$DIR/workflow/hydrateBot.configured.json"
echo "Wrote workflow/hydrateBot.configured.json. Import that file into n8n."
