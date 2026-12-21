#!/bin/bash
# Starts a local server, renders the requested preview screens, crops them, stops the server.
cd "$(dirname "$0")/preview-dist"
python3 -m http.server 4173 > /tmp/http.log 2>&1 &
SERVER=$!
sleep 1.2
cd ..
status=0
while IFS='|' read -r name query h; do
  [ -z "$name" ] && continue
  ./shot.sh "$name" "$query" "${h:-844}" || status=1
done < shots.txt
kill $SERVER 2>/dev/null
exit $status
