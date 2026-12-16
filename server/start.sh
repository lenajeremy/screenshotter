#!/bin/sh
# Starts the server in its Docker image: Chrome as `browser`, with none of the server's keys, and the
# server as `node`. Chrome is started again whenever it ends (it's closed after a while unused).
set -eu
CHROME_PORT=9222
ARGS=$(setpriv --reuid=node --regid=node --clear-groups node -e 'import("/app/dist/mcp/render/chrome-args.js").then((m) => console.log(m.ARGS.join("\n")))')
(
  IFS='
'
  set -f
  while true; do
    env -i PATH=/usr/bin:/bin HOME=/home/browser LANG=C.UTF-8 \
      setpriv --reuid=browser --regid=browser --clear-groups \
      /usr/bin/chromium-headless-shell --no-sandbox --remote-debugging-address=127.0.0.1 --remote-debugging-port="$CHROME_PORT" --user-data-dir=/home/browser/profile $ARGS about:blank >/dev/null 2>&1 || true
    sleep 0.3
  done
) &
export CHROME_URL="http://127.0.0.1:$CHROME_PORT"
# otel.ts starts OpenTelemetry first, when Pier gives the deployment OTEL_EXPORTER_OTLP_ENDPOINT.
exec setpriv --reuid=node --regid=node --clear-groups env HOME=/home/node node --import ./dist/otel.js dist/main.js
