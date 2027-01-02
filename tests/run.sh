#!/bin/bash
# فحص كل التصليحات القديمة قبل أي رفع. لازم كله يطلع PASS.
# Run: bash tests/run.sh   (needs node, ffmpeg, playwright)
cd "$(dirname "$0")"; T=$(dirname "$0"); export REPO="$(cd .. && pwd)"; W=$(mktemp -d); cp *.js "$W/"
for f in person face_full red pan far close; do ffmpeg -loglevel error -y -i media/$f.mp4 -pix_fmt yuv420p "$W/$f.y4m"; done
(cd .. && PORT=3000 setsid nohup node server.js >/dev/null 2>&1 & echo $! > "$W/srv.pid"); sleep 3
export NODE_PATH="$(cd .. && pwd)/node_modules:/opt/node-tools/node_modules:${NODE_PATH}"; cd "$W"; fail=0
chk() { if echo "$2" | grep -q "$3"; then echo "PASS  $1"; else echo "FAIL  $1"; echo "$2" | tail -3; fail=1; fi; }
chk "all game code parses"      "$(node parse.js 2>&1)" "all files parse"
chk "face scan saves"            "$(timeout 200 node facet.js 2>&1)"        "saved after"
chk "face finder ready fast (<1s)" "$(timeout 120 node ftime.js 2>&1)" "\"lite\":[0-9]\{1,3\},"
chk "face scan saves <13s"         "$(FACE_WAIT=3000 timeout 200 node facet.js 2>&1)" "saved after \([0-9]\|1[0-2]\)\."
chk "face scan works on slow net" "$(timeout 200 node faceslow.js 2>&1)" "slow net ok"
chk "shoot person 7+/8"          "$(timeout 300 node shoot.js person.y4m)"  "hits [78] /8"
chk "shoot far person 7+/8"      "$(timeout 300 node shoot.js far.y4m)"     "hits [78] /8"
chk "shoot close person 7+/8"    "$(timeout 300 node shoot.js close.y4m)"   "hits [78] /8"
chk "no hit on empty wall"       "$(timeout 300 node shoot.js red.y4m)"     "hits 0 /8"
chk "reload all guns, no errors" "$(timeout 900 node rec4.js 2>&1)"         "errors \[\]"
chk "grenade stays on its spot"  "$(timeout 300 node nadev2.js 2>&1)"       "grenade HIT"
L="$(timeout 300 node look.js 2>&1)"
chk "start screen fills iPhone"  "$L" "start screen full"
chk "loading screen goes away"    "$L" "loading screen gone"
chk "red hit arrow shows"        "$L" "hit arrow ok"
chk "zoom back after reload"      "$L" "zoom back after reload"
chk "every gun follows the phone" "$L" "follow the phone 5 /5 errors \[\]"
pkill -f "node server.js"; rm -rf "$W"
[ $fail = 0 ] && echo "ALL PASS" || { echo "SOMETHING BROKE"; exit 1; }
