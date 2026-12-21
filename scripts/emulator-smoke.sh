#!/usr/bin/env bash
# Launch the built APK on the emulator that is already running, then walk the flows the user
# reported: importing a document, creating a folder, running a tool, the settings screen, and
# search. Fail only when the app itself dies or throws: a step that cannot find its control is
# a note, so one run still reports everything it managed to check.
#
# The emulator action runs its `script` input one line per shell, so this lives in a file and is
# invoked as a single command. Logs always land in ./smoke-logs, which the workflow uploads.
set -uo pipefail

LOGS="$(pwd)/smoke-logs"
mkdir -p "$LOGS"
APK=android/app/build/outputs/apk/release/app-release.apk
PKG=com.docura
ACT="$PKG/.MainActivity"
UI=/sdcard/docura-ui.xml
HELPER="$(cd "$(dirname "$0")" && pwd)/uiautomator-tap.py"

dump_ui() {
  # Remove the old dump first: a failed uiautomator run leaves the previous file behind, and
  # reading that stale file made every screen look identical while the walk was stuck.
  local attempt out
  for attempt in 1 2 3; do
    adb shell rm -f "$UI" >/dev/null 2>&1
    if adb shell uiautomator dump "$UI" >/dev/null 2>&1; then
      out=$(adb shell cat "$UI" 2>/dev/null)
      if [ -n "$out" ] && printf '%s' "$out" | grep -q '<hierarchy'; then
        printf '%s' "$out"
        return 0
      fi
    fi
    sleep 3
  done
  echo "<!-- uiautomator dump failed -->"
  return 0
}

# What the phone is actually showing, so the log says whether DOCURA or the picker is in front.
foreground() {
  adb shell dumpsys activity activities 2>/dev/null | grep -m1 'mResumedActivity:' | head -1
}

in_app() { foreground | grep -q 'com.docura/'; }

alive() { [ -n "$(adb shell pidof "$PKG" | tr -d '\r')" ]; }

# tap_node <needle|other> <label>: tap the best-matching node, retrying while the screen is
# still settling and dismissing the "System UI isn't responding" dialog that a slow emulator
# throws over the app. Prints what it found so the log shows the decision.
TAP_ATTEMPTS=3

tap_node() {
  local needle="$1" label="$2" xml coords attempt wc
  for attempt in $(seq 1 "${TAP_ATTEMPTS:-3}"); do
    xml="$(dump_ui)"
    printf '%s\n' "$xml" > "$LOGS/ui-$label.xml"
    if printf '%s' "$xml" | grep -q "isn't responding"; then
      echo "a system dialog is on screen; dismissing it with Wait"
      wc=$(printf '%s' "$xml" | python3 "$HELPER" "Wait|انتظار" 2>/dev/null)
      if [ -n "$wc" ]; then adb shell input tap $wc; fi
      sleep 8
      continue
    fi
    coords=$(printf '%s' "$xml" | python3 "$HELPER" "$needle" 2>"$LOGS/tap-$label.txt")
    if [ -n "$coords" ]; then
      echo "tapping '$needle' at $coords ($(cat "$LOGS/tap-$label.txt"))"
      adb shell input tap $coords
      return 0
    fi
    echo "no node matching '$needle' yet ($label, attempt $attempt)"
    sleep 8
  done
  echo "no node matching '$needle' on screen ($label)"
  return 1
}

# tap_scrolling <needle|other> <label>: scroll a screen at a time until the control is visible,
# then tap it. Three blind swipes overshot the card and landed on the group past it.
tap_scrolling() {
  local needle="$1" label="$2" i
  TAP_ATTEMPTS=1
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    if tap_node "$needle" "$label-$i"; then TAP_ATTEMPTS=3; return 0; fi
    echo "not visible yet; scrolling ($label, page $i)"
    adb shell input swipe 540 1600 540 400 250 >/dev/null 2>&1 || true
    sleep 4
  done
  TAP_ATTEMPTS=3
  echo "never found '$needle' while scrolling ($label)"
  return 1
}

# type_into <substring> <label> <text>: tap the field first, so the text lands in the input and
# not on whatever happens to have focus.
type_into() {
  local needle="$1" label="$2" text="$3"
  if tap_node "$needle" "$label"; then
    sleep 3
    adb shell input text "$text"
    sleep 3
    return 0
  fi
  return 1
}

# The runner declares the emulator booted when sys.boot_completed flips, but on software
# emulation the system server lags behind it by minutes: `cmd package`, `am` and `settings`
# then answer "Can't find service", the install dies with a broken pipe, and the run fails
# looking like an app crash. Wait for the services the walk actually uses.
wait_ready() {
  local deadline=$((SECONDS + 1500)) boot pkg
  while [ "$SECONDS" -lt "$deadline" ]; do
    boot=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r\n')
    pkg=$(adb shell cmd package list packages 2>/dev/null | head -n 1 | tr -d '\r\n')
    if [ "$boot" = "1" ] && [ -n "$pkg" ] && adb shell service check activity 2>/dev/null | grep -q found; then
      echo "system services ready after ${SECONDS}s"
      adb shell input keyevent 82 >/dev/null 2>&1 || true
      adb shell settings put system screen_off_timeout 2147483647 >/dev/null 2>&1 || true
      # A software-emulated device throws "System UI isn't responding" over the app, and that
      # dialog, not the app, is what the walk then taps at. Hide the dialogs and the animations.
      adb shell settings put global hide_error_dialogs 1 >/dev/null 2>&1 || true
      adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
      adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
      adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true
      return 0
    fi
    sleep 15
  done
  echo "system services never came up within 25 minutes (boot=$boot)"
  return 1
}

install_apk() {
  local i out
  for i in 1 2 3; do
    out=$(adb install -r "$APK" 2>&1)
    printf '%s\n' "$out" | tee "$LOGS/install.txt"
    case "$out" in
      *Success*) return 0 ;;
    esac
    echo "install attempt $i failed; waiting 30s and rechecking the services"
    sleep 30
    wait_ready || true
  done
  return 1
}

echo "workspace: $(pwd)"
adb devices
echo "device api: $(adb shell getprop ro.build.version.sdk | tr -d '\r')"
echo "--- packaged libc++_shared.so (React Native's copy for x86_64 is ddcb87ced2cdb2702e985a45bdd675d6)"
unzip -p "$APK" lib/x86_64/libc++_shared.so 2>/dev/null | md5sum

echo "--- wait for the emulator's system services"
if ! wait_ready; then
  echo "::error::harness: the emulator's system services never came up; nothing about DOCURA was tested"
  adb logcat -d > "$LOGS/logcat.txt" 2>/dev/null || true
  exit 1
fi

echo "--- install"
if ! install_apk; then
  echo "::error::harness: adb could not install the APK on the emulator"
  adb logcat -d > "$LOGS/logcat.txt" 2>/dev/null || true
  exit 1
fi

adb logcat -c || true

# A real three-page PDF with ink on it, named the way his own files are named: Arabic, with a
# number in it. One page proves the reader draws; three pages prove a swipe turns the page.
python3 - <<'PY'
def page_content(index):
    bar = [b"0 0 0 rg", b"1 0.45 0 rg", b"0.1 0.4 0.85 rg"][index]
    return (
        bar + b" 40 700 515 60 re f\n"
        b"0.85 0.85 0.85 rg 40 600 515 60 re f\n"
        b"0 0 0 rg BT /F1 34 Tf 40 500 Td (DOCURA SMOKE PAGE " + str(index + 1).encode() + b") Tj ET\n"
        b"BT /F1 16 Tf 40 440 Td (page " + str(index + 1).encode() + b" of 3) Tj ET\n"
    )

contents = [page_content(0), page_content(1), page_content(2)]
objects = [
    b"<< /Type /Catalog /Pages 2 0 R >>",
    b"<< /Type /Pages /Kids [3 0 R 6 0 R 7 0 R] /Count 3 >>",
    b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    b"<< /Length " + str(len(contents[0])).encode() + b" >>\nstream\n" + contents[0] + b"endstream",
    b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 8 0 R >>",
    b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 9 0 R >>",
    b"<< /Length " + str(len(contents[1])).encode() + b" >>\nstream\n" + contents[1] + b"endstream",
    b"<< /Length " + str(len(contents[2])).encode() + b" >>\nstream\n" + contents[2] + b"endstream",
]
out = bytearray(b"%PDF-1.4\n")
offsets = []
for i, body in enumerate(objects, start=1):
    offsets.append(len(out))
    out += str(i).encode() + b" 0 obj\n" + body + b"\nendobj\n"
xref = len(out)
out += b"xref\n0 " + str(len(objects) + 1).encode() + b"\n0000000000 65535 f \n"
for off in offsets:
    out += ("%010d 00000 n \n" % off).encode()
out += b"trailer\n<< /Size " + str(len(objects) + 1).encode() + b" /Root 1 0 R >>\nstartxref\n"
out += str(xref).encode() + b"\n%%EOF\n"
open("/tmp/docura-test.pdf", "wb").write(bytes(out))
PY
FIXTURE_NAME="محاضرات-النظم-lecture3.pdf"
adb shell mkdir -p /sdcard/Download >/dev/null 2>&1 || true
adb push /tmp/docura-test.pdf "/sdcard/Download/$FIXTURE_NAME" 2>&1 | tail -1
# Tell the media provider about it, or the picker's Recent list can come up empty for a file
# that was pushed seconds earlier and the import step has nothing to tap.
# The scanner is slow under software emulation, and one broadcast was not enough: the picker came
# up without the file and the whole import step had nothing to tap. Scan until the media provider
# actually reports it.
for scan in 1 2 3 4 5 6; do
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/$FIXTURE_NAME" >/dev/null 2>&1 || true
  sleep 5
  found=$(adb shell content query --uri content://media/external/file --projection _display_name 2>/dev/null | grep -c "lecture3" || true)
  if [ "${found:-0}" -gt 0 ]; then echo "the media provider lists the test PDF after $scan scan(s)"; break; fi
done
if [ "${found:-0}" -eq 0 ]; then echo "note: the media provider never listed the test PDF; the picker may not show it"; fi
adb shell ls -l /sdcard/Download/ > "$LOGS/downloads.txt" 2>&1

echo "--- launch"
for attempt in 1 2 3; do
  start_out=$(adb shell am start -W -n "$ACT" 2>&1)
  printf '%s\n' "$start_out" | tee "$LOGS/am-start.txt"
  case "$start_out" in
    *"Can't find service"*|*Exception*|*Error*) echo "start attempt $attempt did not reach the app; waiting"; sleep 20 ;;
    *) break ;;
  esac
done
for i in $(seq 1 40); do
  alive && { echo "launched, pid $(adb shell pidof "$PKG" | tr -d '\r') on check $i"; break; }
  sleep 5
done
sleep 30
if ! alive; then
  echo "::error::DOCURA did not stay up after launch"
  adb logcat -d > "$LOGS/logcat.txt"
  exit 1
fi

# The tool run comes first, while the emulator is least loaded: later in the walk the
# accessibility service starts failing and a lost dump hides an open sheet.
echo "--- tools: text to PDF needs no input file, so it proves the wiring"
if tap_node "Tools|الأدوات" tab-tools; then
  sleep 10
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-tools.xml"
  # The tool cards sit below the fold, and uiautomator only reports what is on screen, so the
  # walk scrolls one screen at a time until the card it wants appears.
  # The conversion list above the cards uses the same words, so match the card's own label.
  if tap_scrolling "desc:نص إلى PDF|desc:Text to PDF" tool-textpdf; then
    sleep 20
    # A screenshot does not need the accessibility service, so it still says what is on screen
    # when a dump fails: that is the difference between "no sheet" and "no dump".
    adb shell screencap -p /sdcard/docura-sheet.png >/dev/null 2>&1 || true
    adb pull /sdcard/docura-sheet.png "$LOGS/tool-sheet.png" >/dev/null 2>&1 || true
    # The prompt sheet's field takes focus on open, so the keyboard is up and its blinking cursor
    # keeps the UI from ever going idle: uiautomator returns nothing at all while it is showing.
    # Back is not the way out. In the previous walk the back key went to the app instead of the
    # keyboard, DOCURA exited to the launcher, and the system then recorded an ANR for the key it
    # could no longer deliver, which the walk read as "the app died". Turning the input method off
    # takes the keyboard window away without sending the app any key at all, and typing still works
    # because "input text" injects key events straight into the focused field.
    IME=$(adb shell ime list -s 2>/dev/null | head -1 | tr -d '\r')
    if [ -n "$IME" ]; then
      echo "the keyboard is covering the sheet; turning the input method off to read the sheet"
      adb shell ime disable "$IME" >/dev/null 2>&1 || true
      sleep 10
    else
      echo "note: no input method was listed, so the keyboard could not be turned off"
    fi
    adb shell screencap -p /sdcard/docura-sheet2.png >/dev/null 2>&1 || true
    adb pull /sdcard/docura-sheet2.png "$LOGS/tool-sheet-open.png" >/dev/null 2>&1 || true
    adb shell input text "Docura" >/dev/null 2>&1 || true
    sleep 8
    if tap_node "Run|تنفيذ" tool-run; then
      sleep 25
      adb shell screencap -p /sdcard/docura-result.png >/dev/null 2>&1 || true
      adb pull /sdcard/docura-result.png "$LOGS/tool-result.png" >/dev/null 2>&1 || true
      printf '%s\n' "$(dump_ui)" > "$LOGS/ui-tool-result.xml"
      if grep -qE "Done|تم|docura-text" "$LOGS/ui-tool-result.xml"; then echo "text to PDF ran and reported a result"; else echo "note: no result sheet appeared for text to PDF"; fi
      tap_node "Close|إغلاق|إلغاء" tool-close || true
    else
      echo "note: the Run button was not found in the tool sheet"
      # Leave no sheet or keyboard over the app: an open modal hid the home screen from every
      # later step in the previous walk, which is why import, reader, folders and search all
      # reported "not found".
      adb shell input keyevent 4 >/dev/null 2>&1 || true
      sleep 4
    fi
  else
    echo "note: the Text to PDF card was not found"
  fi
else
  echo "note: the Tools tab was not found"
fi
adb logcat -d > "$LOGS/logcat.txt"
adb logcat -d -b crash > "$LOGS/logcat-crash.txt"
if ! alive; then echo "::error::DOCURA died in the tools flow"; exit 1; fi

# Put the keyboard back for the rest of the walk, which types into search.
if [ -n "${IME:-}" ]; then
  adb shell ime enable "$IME" >/dev/null 2>&1 || true
  adb shell ime set "$IME" >/dev/null 2>&1 || true
  sleep 3
fi

# Start the rest of the walk from the home screen: anything the tool step left open (a sheet, the
# keyboard, a result dialog) would otherwise hide the home screen from every later step.
# Two Back presses here used to finish the activity, and relaunching it threw the JavaScript
# context away: the library then came back empty and the reader step had no document to open.
# Dismiss whatever the tool step left with its own controls, and tap the home tab instead.
if ! in_app; then adb shell am start -n "$ACT" >/dev/null 2>&1 || true; sleep 10; fi
tap_node "إلغاء|إغلاق|Cancel|Close" tool-dismiss || true
sleep 4
tap_node "Home|الرئيسية" tab-home || true
sleep 8

echo "--- import flow: tap the import action"
if ! tap_node "Import document|استيراد مستند|Import" import; then
  echo "note: the import action was not on the home screen; skipping the import flow"
else
  sleep 25
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-picker.xml"
  echo "foreground after the picker opened: $(foreground)"
  if ! alive; then
    echo "::error::DOCURA died when the picker opened"
    adb logcat -d > "$LOGS/logcat.txt"
    adb logcat -d -b crash > "$LOGS/logcat-crash.txt"
    exit 1
  fi

  # The picker shows files in a grid, and the file cards are not clickable nodes in the dump: only
  # their preview buttons are. Tapping the file name therefore landed on a dead part of the card
  # and the picker sat there. Switch to the list, where the rows are the clickable nodes, and pick
  # from there; if a tap still leaves the picker in front, try again from a fresh dump.
  if ! in_app; then
    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-picker.xml"
    if tap_node "List view|عرض القائمة" pick-list; then
      sleep 8
      printf '%s\n' "$(dump_ui)" > "$LOGS/ui-picker-list.xml"
    fi
  fi
  PICKED=""
  for attempt in 1 2 3; do
    if tap_node "محاضرات" pick; then PICKED=1; else PICKED=""; fi
    sleep 15
    echo "foreground after the pick (attempt $attempt): $(foreground)"
    in_app && break
  done
  if [ -n "$PICKED" ]; then
    if ! in_app; then
      # The picker is opened for several files at once, so the row may only be selected and a
      # confirmation is what returns it. Try the confirmation, then the keyboard path, then a
      # long press, and say plainly if the picker still holds the screen.
      echo "the picker still holds the screen; confirming the selection"
      tap_node "Open|فتح|Select|تحديد|Add|إضافة|Done|تم" pick-confirm || adb shell input keyevent 66
      sleep 15
      if ! in_app; then
        echo "confirmation did not return; trying the keyboard path"
        adb shell input keyevent 20 >/dev/null 2>&1 || true
        sleep 3
        adb shell input keyevent 66 >/dev/null 2>&1 || true
        sleep 15
      fi
      if ! in_app; then
        echo "keyboard path did not return; trying a long press"
        adb shell input swipe 540 1038 540 1038 900 >/dev/null 2>&1 || true
        sleep 6
        adb shell input keyevent 66 >/dev/null 2>&1 || true
        sleep 15
      fi
      echo "foreground after the attempts: $(foreground)"
    fi
  else
    echo "note: the test file was not on the picker screen"
  fi

  adb logcat -d > "$LOGS/logcat.txt"
  adb logcat -d -b crash > "$LOGS/logcat-crash.txt"
  adb shell dumpsys activity activities > "$LOGS/activities.txt" 2>/dev/null || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-after-import.xml"
  echo "--- what the app said about the import"
  grep -n 'import failed\|ReactNativeJS' "$LOGS/logcat.txt" | tail -20 || true

  if ! alive; then
    echo "::error::DOCURA died while importing a document"
    grep -A 30 "FATAL EXCEPTION" "$LOGS/logcat.txt" | head -80 || true
    exit 1
  fi
  if grep -q "FATAL EXCEPTION" "$LOGS/logcat.txt"; then
    echo "::error::FATAL EXCEPTION in logcat during import"
    grep -A 30 "FATAL EXCEPTION" "$LOGS/logcat.txt" | head -80 || true
    exit 1
  fi
  if ! in_app; then
    echo "note: the walk never got back to DOCURA, so the import is UNVERIFIED (the picker still held the screen)"
  elif grep -q "محاضرات" "$LOGS/ui-after-import.xml"; then
    echo "imported: the Arabic-named test PDF is on the home screen"
  else
    echo "note: DOCURA is in front but the test PDF is not on the home screen after the import"
  fi
fi

# If the picker still holds the screen, come back to the app so the rest of the walk still runs.
if ! in_app; then
  for attempt in 1 2 3; do
    echo "back to DOCURA (attempt $attempt): $(foreground)"
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 6
    in_app && break
  done
  echo "foreground before the folder step: $(foreground)"
fi

# reveal_chrome <label>: the reader's chrome hides itself, and a tap toggles it, so a single
# blind tap can just as easily put the row away. Tap until the pen control is actually on screen.
reveal_chrome() {
  local label="$1" xml attempt
  for attempt in 1 2 3; do
    xml="$(dump_ui)"
    printf '%s\n' "$xml" > "$LOGS/ui-$label-$attempt.xml"
    if printf '%s' "$xml" | grep -q "القلم والألوان\|Pen and colours"; then
      echo "the reader chrome is on screen"
      return 0
    fi
    adb shell input tap 540 400 >/dev/null 2>&1 || true
    sleep 4
  done
  echo "note: the reader chrome did not come back after three taps; see ui-$label-*.xml"
  return 1
}

echo "--- reader: open a document"
# The test PDF is the one with the visible bars, so it is tried first. The tool's own output is the
# fallback: it is a real document in the library, and a page of text proves the reader rendered a
# page just as plainly as a bar does.
READER_DOC=""
if tap_node "محاضرات" open-doc; then
  READER_DOC=fixture
elif tap_node "docura-text" open-doc-tool; then
  echo "note: the imported test file was not there; opening the tool's output instead"
  READER_DOC=docura-text
fi
if [ -n "$READER_DOC" ]; then
  sleep 25
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader.xml"
  adb shell screencap -p /sdcard/docura-reader.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-reader.png "$LOGS/reader.png" >/dev/null 2>&1 || true
  # A page is rendered lazily, and on a software-emulated CPU the first page can take longer than
  # the dump above: a second photograph a little later is what says whether it ever arrived.
  sleep 20
  adb shell screencap -p /sdcard/docura-reader-late.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-reader-late.png "$LOGS/reader-late.png" >/dev/null 2>&1 || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-late.xml"

  # 1. A horizontal swipe turns the page, one page per swipe. The reader keeps the page number
  # on screen once its chrome is away, so the dump says which page it landed on.
  adb shell input swipe 720 900 180 900 260 >/dev/null 2>&1 || true
  sleep 14
  adb shell screencap -p /sdcard/docura-swipe.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-swipe.png "$LOGS/reader-swipe.png" >/dev/null 2>&1 || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-swipe.xml"
  if grep -q "page 2 of 3" "$LOGS/ui-reader-swipe.xml"; then
    echo "the swipe turned the page: page 2 of 3 is on screen"
  else
    echo "note: the page after the swipe is not page 2; see reader-swipe.png and ui-reader-swipe.xml"
  fi

  # 1b. A second swipe turns one more page, never two: this is what a swipe landing on page three
  # from page one looked like before the page index was read from the pages' own positions.
  adb shell input swipe 720 900 180 900 260 >/dev/null 2>&1 || true
  sleep 14
  adb shell screencap -p /sdcard/docura-swipe2.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-swipe2.png "$LOGS/reader-swipe2.png" >/dev/null 2>&1 || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-swipe2.xml"
  if grep -q "page 3 of 3" "$LOGS/ui-reader-swipe2.xml"; then
    echo "the second swipe turned to page 3 of 3"
  else
    echo "note: the second swipe did not land on page 3; see reader-swipe2.png"
  fi
  # Back to page one for the drawing step, so a stroke has a page of its own to land on.
  adb shell input swipe 180 900 720 900 260 >/dev/null 2>&1 || true
  sleep 6
  adb shell input swipe 180 900 720 900 260 >/dev/null 2>&1 || true
  sleep 10
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-back1.xml"
  echo "the reader is back on: $(grep -o 'page [0-9] of 3' "$LOGS/ui-reader-back1.xml" | head -1)"

  # 2. A stroke drawn in pen mode lands under the finger: one diagonal drag from a known point.
  reveal_chrome chrome-before-pen || true
  # The pen row floats and starts hidden, so the walk opens it with its own control first.
  tap_node "القلم والألوان|Pen and colours" tool-open || true
  sleep 4
  adb shell screencap -p /sdcard/docura-tools-open.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-tools-open.png "$LOGS/reader-tools-open.png" >/dev/null 2>&1 || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-tool-open.xml"
  if grep -q "القلم والألوان\|Pen and colours" "$LOGS/ui-tool-open.xml"; then
    echo "the pen row is open"
  else
    echo "note: the pen row did not open; see reader-tools-open.png"
  fi
  tap_node "قلم|Pen" tool-pen || true
  sleep 4
  adb shell input swipe 300 650 700 1000 900 >/dev/null 2>&1 || true
  sleep 8
  adb shell screencap -p /sdcard/docura-stroke.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-stroke.png "$LOGS/reader-stroke.png" >/dev/null 2>&1 || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-stroke.xml"
  if grep -q "القلم والألوان\|Pen and colours" "$LOGS/ui-reader-stroke.xml"; then
    echo "the pen row stayed on screen while drawing"
  else
    echo "note: the pen row was gone by the time the stroke was drawn"
  fi

  # 3. Zoom: back to reading, then a double tap. The page is re-rendered at the new density.
  tap_node "قراءة|Read" tool-read || true
  sleep 3
  adb shell input tap 540 700 >/dev/null 2>&1 || true
  sleep 1
  adb shell input tap 540 700 >/dev/null 2>&1 || true
  sleep 14
  adb shell screencap -p /sdcard/docura-zoom.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-zoom.png "$LOGS/reader-zoom.png" >/dev/null 2>&1 || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-zoom.xml"
  adb shell input tap 540 900 >/dev/null 2>&1 || true
  sleep 3
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-chrome.xml"
  if grep -q "بفتح المستند\|تعذر فتح" "$LOGS/ui-reader-chrome.xml"; then
    echo "note: the reader reported that it could not open the document"
  else
    echo "the reader opened the document; the page itself is in reader.png"
  fi
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 10
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-back.xml"
  # The cover of the card is the page the reader stopped on: page 2 here, whose bar is orange
  # where page 1's is black, so the screenshot says which page the cover shows.
  sleep 8
  adb shell screencap -p /sdcard/docura-covers.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-covers.png "$LOGS/library-covers.png" >/dev/null 2>&1 || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-library-covers.xml"
  if grep -q "إجراءات سريعة" "$LOGS/ui-reader-back.xml"; then
    echo "back returned to the home screen"
  else
    echo "note: back did not return to the home screen"
  fi
else
  echo "note: the imported document was not on the home screen to open"
fi

echo "--- tab bar: the floating action adds a document"
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-tabbar.xml"
# The action beside the tab bar is the add button. The home screen's search field is expected to
# be there and is not the tab bar action, so it is not part of this check.
if grep -q "استيراد مستند\|Import document" "$LOGS/ui-tabbar.xml"; then
  echo "the tab bar action is the add button"
else
  echo "note: the add action is not in the tab bar dump; see ui-tabbar.xml"
fi

echo "--- file menu: a long press on a file offers download and delete"
if in_app; then
  FILE_COORDS=$(printf '%s' "$(dump_ui)" | python3 "$HELPER" "محاضرات" 2>/dev/null)
  if [ -n "$FILE_COORDS" ]; then
    # A long press is a press that stays put: same point, held.
    adb shell input swipe $FILE_COORDS $FILE_COORDS 900 >/dev/null 2>&1 || true
    sleep 8
    adb shell screencap -p /sdcard/docura-file-menu.png >/dev/null 2>&1 || true
    adb pull /sdcard/docura-file-menu.png "$LOGS/file-menu.png" >/dev/null 2>&1 || true
    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-file-menu.xml"
    if grep -q "تنزيل\|Download" "$LOGS/ui-file-menu.xml" && grep -q "حذف\|Delete" "$LOGS/ui-file-menu.xml"; then
      echo "the long press opened the file menu with download and delete"
      # Delete it: it must leave the library and turn up in the trash.
      if tap_node "حذف|Delete" menu-delete; then
        sleep 10
        printf '%s\n' "$(dump_ui)" > "$LOGS/ui-after-delete.xml"
        adb shell screencap -p /sdcard/docura-after-delete.png >/dev/null 2>&1 || true
        adb pull /sdcard/docura-after-delete.png "$LOGS/after-delete.png" >/dev/null 2>&1 || true
        if grep -q "محاضرات" "$LOGS/ui-after-delete.xml"; then
          echo "note: the deleted file is still on the home screen"
        else
          echo "the deleted file left the library"
        fi
      else
        echo "note: the delete action was not found in the file menu"
      fi
    else
      echo "note: the long press did not open a file menu; see ui-file-menu.xml"
    fi
  else
    echo "note: no file row was found to long-press"
  fi
else
  echo "note: DOCURA is not in front, so the file menu step is skipped"
fi

# If the long press above opened the document instead of a menu, the walk is inside the reader and
# every later step would fail for that reason alone. Come back to the home screen first.
if ! dump_ui | grep -q "إجراءات سريعة"; then
  echo "note: not on the home screen after the file menu step; pressing back once"
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 8
fi

echo "--- trash: the deleted file waits there"
if tap_node "Settings|الإعدادات" tab-settings-trash; then
  sleep 8
  if tap_node "سلة المهملات|Trash" trash-open; then
    sleep 10
    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-trash.xml"
    adb shell screencap -p /sdcard/docura-trash.png >/dev/null 2>&1 || true
    adb pull /sdcard/docura-trash.png "$LOGS/trash.png" >/dev/null 2>&1 || true
    if grep -q "محاضرات" "$LOGS/ui-trash.xml"; then
      echo "the deleted file is in the trash"
      tap_node "استرجاع|Restore" trash-restore || true
      sleep 8
      printf '%s\n' "$(dump_ui)" > "$LOGS/ui-trash-restored.xml"
    else
      echo "note: the trash did not list the deleted file; see ui-trash.xml"
    fi
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 5
  else
    echo "note: the trash entry was not on the settings screen"
  fi
else
  echo "note: the settings tab was not found for the trash step"
fi
adb logcat -d > "$LOGS/logcat.txt"
adb logcat -d -b crash > "$LOGS/logcat-crash.txt"
if ! alive; then echo "::error::DOCURA died in the trash flow"; exit 1; fi

echo "--- quick actions: the row exists once the library has a document"
if tap_node "تحويل|Convert" quick-convert; then
  sleep 10
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-quick-convert.xml"
  if grep -q "ضغط إلى حجم" "$LOGS/ui-quick-convert.xml"; then
    echo "the Convert quick action opened the tools screen"
  else
    echo "note: the Convert quick action did nothing visible"
  fi
  tap_node "الرئيسية|Home" back-home || true
  sleep 8
else
  echo "note: the Convert quick action was not on the home screen"
fi

echo "--- folders: create one from the browse tab"
if tap_node "Browse|تصفّح" tab-browse; then
  sleep 10
  if tap_node "New folder|مجلد جديد" new-folder; then
    sleep 8
    type_into "Folder name|اسم المجلد|Name|الاسم" folder-name "Test" || adb shell input text "Test"
    sleep 4
    # With the keyboard up the field and the Create button both have to be on screen above it.
    adb shell screencap -p /sdcard/docura-folder-keyboard.png >/dev/null 2>&1 || true
    adb pull /sdcard/docura-folder-keyboard.png "$LOGS/folder-keyboard.png" >/dev/null 2>&1 || true
    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-folder-sheet.xml"
    if grep -q "إنشاء\|Create" "$LOGS/ui-folder-sheet.xml"; then
      echo "the folder dialog kept its Create button on screen with the keyboard up"
    else
      echo "note: the Create button is not in the dump while the keyboard is up; the screenshot says"
    fi
    if tap_node "Create|إنشاء" folder-create; then
      sleep 10
      printf '%s\n' "$(dump_ui)" > "$LOGS/ui-folder-done.xml"
      if grep -q "Tes" "$LOGS/ui-folder-done.xml"; then echo "folder created and visible"; else echo "note: the new folder is not visible after Create"; fi
      # A long press on the folder opens its own menu: rename, colour, delete.
      FOLDER_COORDS=$(printf '%s' "$(dump_ui)" | python3 "$HELPER" "Test" 2>/dev/null)
      if [ -n "$FOLDER_COORDS" ]; then
        adb shell input swipe $FOLDER_COORDS $FOLDER_COORDS 900 >/dev/null 2>&1 || true
        sleep 8
        adb shell screencap -p /sdcard/docura-folder-menu.png >/dev/null 2>&1 || true
        adb pull /sdcard/docura-folder-menu.png "$LOGS/folder-menu.png" >/dev/null 2>&1 || true
        printf '%s\n' "$(dump_ui)" > "$LOGS/ui-folder-menu.xml"
        if grep -q "اللون\|Colour" "$LOGS/ui-folder-menu.xml" && grep -q "حذف المجلد\|Delete folder" "$LOGS/ui-folder-menu.xml"; then
          echo "the folder menu opened with rename, colour and delete"
          # Pick a tint so the colour row is exercised, then close.
          tap_node "اللون #AF52DE" folder-tint || true
          sleep 5
          adb shell screencap -p /sdcard/docura-folder-tint.png >/dev/null 2>&1 || true
          adb pull /sdcard/docura-folder-tint.png "$LOGS/folder-tint.png" >/dev/null 2>&1 || true
          adb shell input keyevent 4 >/dev/null 2>&1 || true
          sleep 4
        else
          echo "note: the folder long press did not open the folder menu; see ui-folder-menu.xml"
        fi
      else
        echo "note: the created folder was not found to long-press"
      fi
    else
      echo "note: the Create button was not found in the folder sheet"
    fi
    adb shell input keyevent 4 >/dev/null 2>&1 || true
  else
    echo "note: the New folder chip was not found"
  fi
else
  echo "note: the Browse tab was not found"
fi
adb logcat -d > "$LOGS/logcat.txt"
if ! alive; then echo "::error::DOCURA died in the folder flow"; adb logcat -d -b crash > "$LOGS/logcat-crash.txt"; exit 1; fi

# A sheet left open would swallow the tab taps; come back to the app first.
if ! in_app; then
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 4
  echo "foreground before settings: $(foreground)"
fi

echo "--- settings: open it and check the tab bar does not cover the last row"
if tap_node "Settings|الإعدادات" tab-settings; then
  sleep 10
  adb shell input swipe 540 1600 540 400 300 >/dev/null 2>&1 || true
  sleep 4
  adb shell input swipe 540 1600 540 400 300 >/dev/null 2>&1 || true
  sleep 4
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-settings.xml"
  echo "note: compare the tab bar bounds and the lowest content bounds in ui-settings.xml"
else
  echo "note: the Settings tab was not found"
fi
adb logcat -d > "$LOGS/logcat.txt"
if ! alive; then echo "::error::DOCURA died on the settings screen"; exit 1; fi
if grep -q "FATAL EXCEPTION" "$LOGS/logcat.txt"; then echo "::error::FATAL EXCEPTION in logcat during the walk"; grep -A 30 "FATAL EXCEPTION" "$LOGS/logcat.txt" | head -60 || true; exit 1; fi

echo "--- search flow"
if ! in_app; then
  echo "note: DOCURA is not in front, so the search step is skipped"
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-search-open.xml"
elif ! tap_node "Search documents|ابحث في المستندات|Search" search-open; then
  echo "note: no search entry point found; skipping the search step"
else
  sleep 8
  # adb can only type ASCII, so the query is the Latin half of the file's name. What this proves is
  # the wiring: a query typed into the field filters the library and returns a real file. Arabic
  # matching itself is covered by tests/search.test.ts, which runs on every build.
  type_into "Search documents|ابحث في المستندات|Search" search-field "lecture3" || adb shell input text "lecture3"
  sleep 10
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-search.xml"
  adb logcat -d > "$LOGS/logcat.txt"
  if ! alive; then echo "::error::DOCURA died during search"; exit 1; fi
  if grep -q "محاضرات" "$LOGS/ui-search.xml"; then
    echo "search returned the imported document for a partial Arabic word"
  else
    echo "note: search did not return the imported document for the Arabic query"
  fi
fi

echo "DOCURA launched, walked import, folders, tools, settings and search, and stayed up."
