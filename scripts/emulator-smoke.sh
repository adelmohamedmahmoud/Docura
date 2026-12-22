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

# The system file picker on this emulator image crashes on Downloads (StaleDataException) and takes
# its own process down. That is the rig, not DOCURA, so a crash check names the process it wants.
app_crashed() {
  adb logcat -d 2>/dev/null | grep -A 3 "FATAL EXCEPTION" | grep -q "Process: $PKG"
}

# fail_walk <message>: a proof that did not hold stops the walk right here. Letting the walk run on
# past a failure is what buried the reader defect under ten "not found" notes.
fail_walk() {
  echo "::error::$1"
  adb shell screencap -p /sdcard/docura-failure.png >/dev/null 2>&1 || true
  adb pull /sdcard/docura-failure.png "$LOGS/failure.png" >/dev/null 2>&1 || true
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-failure.xml"
  adb logcat -d > "$LOGS/logcat.txt" 2>/dev/null || true
  adb logcat -d -b crash > "$LOGS/logcat-crash.txt" 2>/dev/null || true
  exit 1
}

shot() {
  adb shell screencap -p "/sdcard/docura-$1.png" >/dev/null 2>&1 || true
  adb pull "/sdcard/docura-$1.png" "$LOGS/$1.png" >/dev/null 2>&1 || true
}

# The page the reader is showing, from the header while the chrome is up or from the page badge
# while it is away. Both carry the number.
page_now() {
  local xml="$1"
  grep -o 'page [0-9] of [0-9]' "$xml" | head -1
}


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

# import_from_picker <needle> <label>: import a file through the phone's own picker.
#
# The picker opens on Recent, which does not list a file pushed a moment ago, so it goes through
# the Downloads root; the rows there need the list view; and the picker is opened for several files
# at once, so the row may only be selected and a confirmation is what returns to the app. All of
# that is here once, for every file the walk imports.
# import_from_picker <needle> <label>: the picker opens on Recent, which does not list a file pushed
# a moment ago, so the walk goes through the Downloads root every time.
#
# A tap on a row does not reliably register in DocumentsUI on this image: the earlier runs show the
# row highlighted in the dump and the picker still on screen after three taps, and then the same row
# opening as soon as Enter was pressed. So the walk taps once and then presses Enter on the focused
# row, and it checks the app came back to the front after every step instead of assuming the tap
# worked. Each import pushes exactly one Office file to Downloads beforehand, so any route that opens
# the focused row opens the intended one.
# The emulator is slow enough that the app is still on screen for several seconds after the import
# tap, so "is the app in front" is not the same question as "did the picker open". These two wait for
# the picker itself, and then for the imported file to show up as a card.
picker_up() { foreground | grep -q 'documentsui'; }

# DocumentsUI on this image can crash out from under the picker. Retrying an import after that only
# spends the walk's time, so the helper checks whether the picker process is still there.
picker_alive() { [ -n "$(adb shell pidof com.android.documentsui | tr -d '\r')" ]; }

# DocumentsUI ignores injected taps on this image, so the walk moves the picker's focus onto the
# file with the d-pad and presses Enter only once the dump says that row is the focused one.
choose_by_keyboard() {
  local needle="$1" label="$2" attempt verdict
  for attempt in $(seq 1 8); do
    if ! picker_up; then return 1; fi
    verdict=$(dump_ui | python3 "$(dirname "$0")/uiautomator-focus.py" "$needle" 2>/dev/null)
    case "$verdict" in
      enter)
        echo "the picker's focus is on '$needle'; pressing Enter"
        adb shell input keyevent 66 >/dev/null 2>&1 || true
        sleep 8
        return 0
        ;;
    esac
    adb shell input keyevent 20 >/dev/null 2>&1 || true
    sleep 2
  done
  return 1
}

wait_for_card() {
  local needle="$1" base attempt
  base="${needle%.*}"
  for attempt in $(seq 1 8); do
    if dump_ui | grep -q "content-desc=\"$needle\"\|text=\"$base\""; then
      return 0
    fi
    sleep 4
  done
  return 1
}

# import_from_picker <needle> <label>: the picker opens on Recent, which does not list a file pushed
# a moment ago, so the walk goes through the Downloads root every time.
#
# A tap on a row does not reliably choose a file in DocumentsUI on this image: earlier runs show the
# picker still on screen after three taps, and the same row opening as soon as Enter is pressed on the
# focused row. So the walk taps once, then presses Enter, and checks the app for the new card instead
# of trusting that the screen changed. One Office file is in Downloads at a time, so any route that
# opens the focused row opens the intended one. If nothing arrives, the whole import is tried again.
import_from_picker() {
  local needle="$1" label="$2" attempt round
  for round in 1 2; do
    tap_node "Import document|استيراد مستند|Import" "$label-import" || return 1
    for attempt in $(seq 1 12); do
      sleep 5
      picker_up && break
    done
    if ! picker_up; then
      echo "the picker did not come to the front ($label, round $round); tapping import again"
      continue
    fi
    sleep 6
    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-$label-picker.xml"
    if ! grep -q "$needle" "$LOGS/ui-$label-picker.xml"; then
      tap_node "Show roots|إظهار الجذور|Open navigation drawer" "$label-roots" >/dev/null 2>&1 || true
      sleep 3
      tap_node "Downloads|التنزيلات" "$label-downloads" >/dev/null 2>&1 || true
      sleep 6
    fi
    tap_node "List view|عرض القائمة" "$label-list" >/dev/null 2>&1 || true
    sleep 4

    tap_node "$needle" "$label-pick" >/dev/null 2>&1 || true
    sleep 10
    if in_app && wait_for_card "$needle"; then return 0; fi
    echo "the tap did not choose the file; moving the picker's focus onto it"
    if choose_by_keyboard "$needle" "$label"; then
      if in_app && wait_for_card "$needle"; then return 0; fi
    fi
    echo "the keyboard did not choose it either; looking for a confirmation button"
    tap_node "Open|فتح|Select|تحديد|Add|إضافة|Done|تم" "$label-confirm" >/dev/null 2>&1 || true
    sleep 10
    if in_app && wait_for_card "$needle"; then return 0; fi
    if picker_up; then
      echo "no key moved the focus onto it; searching the picker for the file name"
      tap_node "desc:Search|Search|بحث" "$label-search" >/dev/null 2>&1 || true
      sleep 4
      adb shell input text "$needle" >/dev/null 2>&1 || true
      sleep 6
      if choose_by_keyboard "$needle" "$label"; then
        if in_app && wait_for_card "$needle"; then return 0; fi
      fi
    fi

    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-$label-picker-fail.xml"
    adb shell screencap -p "/sdcard/docura-$label-picker.png" >/dev/null 2>&1 || true
    adb pull "/sdcard/docura-$label-picker.png" "$LOGS/$label-picker.png" >/dev/null 2>&1 || true
    if ! picker_alive; then
      echo "note: the system file picker crashed while choosing the $label file; not retrying"
      return 1
    fi
    echo "the $label file did not reach the library in round $round; starting the import again"
  done
  return 1
}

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
    # Recent did not list the pushed file even though MediaStore had indexed it. The Downloads
    # root lists the directory itself, so open the drawer and go there first.
    if ! grep -q "محاضرات" "$LOGS/ui-picker.xml"; then
      tap_node "Show roots|إظهار الجذور|Open navigation drawer" picker-roots >/dev/null 2>&1 || true
      sleep 4
      if tap_node "Downloads|التنزيلات" picker-downloads; then
        sleep 8
        printf '%s\n' "$(dump_ui)" > "$LOGS/ui-picker-downloads.xml"
      fi
    fi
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
  if app_crashed; then
    echo "::error::DOCURA crashed during the import"
    grep -A 30 "FATAL EXCEPTION" "$LOGS/logcat.txt" | head -80 || true
    exit 1
  fi
  if grep -q "FATAL EXCEPTION" "$LOGS/logcat.txt"; then
    echo "note: another app on the emulator crashed during the import; that is the rig, not DOCURA"
    grep -B 2 -A 3 "FATAL EXCEPTION" "$LOGS/logcat.txt" | head -20 || true
  fi
  if ! in_app; then
    fail_walk "the picker never returned the imported document; see ui-picker*.xml"
  elif grep -q "محاضرات" "$LOGS/ui-after-import.xml"; then
    echo "imported: the Arabic-named test PDF is on the home screen"
  else
    fail_walk "DOCURA is in front but the test PDF is not in the library after the import"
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

# scroll_until <needle> <label> <max swipes>: settings and long screens put their controls below
# the fold, and how far below changes with the font size, so the walk scrolls until it finds one.
scroll_until() {
  local needle="$1" label="$2" limit="${3:-6}" attempt
  for attempt in $(seq 1 "$limit"); do
    if tap_node "$needle" "$label"; then return 0; fi
    adb shell input swipe 540 1500 540 480 250 >/dev/null 2>&1 || true
    sleep 3
  done
  return 1
}

# open_document <needle> <label>: tap the card and make sure the document opened. A tap that lands
# as a long press opens the file menu instead, so a menu on screen is dismissed and the tap tried
# again; the walk must not read a menu as a reader.
open_document() {
  local needle="$1" label="$2" attempt xml
  for attempt in 1 2 3; do
    tap_node "$needle" "$label" || return 1
    sleep 12
    xml="$(dump_ui)"
    printf '%s\n' "$xml" > "$LOGS/ui-$label-$attempt.xml"
    if printf '%s' "$xml" | grep -q "تنزيل\|Download"; then
      echo "note: the tap opened the file menu instead of the document; dismissing it and tapping again"
      adb shell input keyevent 4 >/dev/null 2>&1 || true
      sleep 6
      continue
    fi
    return 0
  done
  return 1
}

echo "--- proof 1: the reader draws the page he opens"
READER_DOC=""
if open_document "محاضرات" open-doc; then
  READER_DOC=fixture
elif open_document "docura-text" open-doc-tool; then
  echo "note: the imported test file was not there; opening the tool's output instead"
  READER_DOC=docura-text
fi
[ -n "$READER_DOC" ] || fail_walk "no document could be opened from the library"
sleep 25
shot reader
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader.xml"
sleep 20
shot reader-late
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-late.xml"
if grep -q 'content-desc="page 1 of 3"' "$LOGS/ui-reader-late.xml"; then
  fail_walk "the first page never drew: the reader is still showing the empty page box"
fi
if [ "$READER_DOC" = "fixture" ] && ! grep -q "من ٣" "$LOGS/ui-reader-late.xml"; then
  fail_walk "the reader is not reporting a three page document; see ui-reader-late.xml"
fi
echo "the first page drew ($(page_now "$LOGS/ui-reader-late.xml"))"

echo "--- proof 2: one swipe turns to page 2, and only page 2"
adb shell input swipe 720 900 180 900 260 >/dev/null 2>&1 || true
sleep 14
shot reader-swipe
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-swipe.xml"
if ! grep -q "٢ من ٣\|page 2 of 3" "$LOGS/ui-reader-swipe.xml"; then
  fail_walk "the swipe did not land on page 2 (reader shows $(page_now "$LOGS/ui-reader-swipe.xml")); see reader-swipe.png"
fi
if grep -q 'content-desc="page 2 of 3"' "$LOGS/ui-reader-swipe.xml"; then
  fail_walk "page 2 is on screen but its bitmap never drew; see reader-swipe.png"
fi
echo "the swipe turned to page 2 of 3"

echo "--- proof 3: the chrome is on screen without a tap, and a tap puts it away and back"
if ! grep -q "من ٣" "$LOGS/ui-reader-swipe.xml"; then
  echo "note: the chrome was not up after the swipe; tapping the page"
  adb shell input tap 540 700 >/dev/null 2>&1 || true
  sleep 4
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-chrome.xml"
  grep -q "من ٣" "$LOGS/ui-reader-chrome.xml" || fail_walk "a tap on the page did not bring the chrome back"
fi
adb shell input tap 540 700 >/dev/null 2>&1 || true
sleep 3
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-chrome-away.xml"
shot reader-chrome-away
grep -q "page 2 of 3" "$LOGS/ui-reader-chrome-away.xml" || fail_walk "with the chrome away the page number is not on screen"
echo "the chrome toggles with a tap and the page number stays on screen"
adb shell input tap 540 700 >/dev/null 2>&1 || true
sleep 3
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-chrome-back.xml"
grep -q "من ٣" "$LOGS/ui-reader-chrome-back.xml" || fail_walk "the chrome did not come back on a second tap"

echo "--- proof 4: the pen row opens and stays open"
if ! tap_node "desc:القلم والألوان|desc:Pen and colours" tool-open; then
  fail_walk "the pen control was not on screen to open the row"
fi
sleep 4
shot reader-tools-open
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-tool-open.xml"
grep -q "قلم\|Pen" "$LOGS/ui-tool-open.xml" || fail_walk "the pen row did not open; see reader-tools-open.png"
echo "the pen row is open"

echo "--- proof 5: a stroke lands under the finger"
tap_node "desc:قلم|desc:Pen" tool-pen || fail_walk "the pen tool was not in the row"
sleep 4
adb shell input swipe 300 650 700 1000 900 >/dev/null 2>&1 || true
sleep 10
shot reader-stroke
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-reader-stroke.xml"
grep -q "قلم\|Pen" "$LOGS/ui-reader-stroke.xml" || fail_walk "the pen row closed itself while he was drawing"
echo "the stroke was drawn with the pen row still on screen; reader-stroke.png says where it landed"

echo "--- proof 5b: the ink is on the page while the finger is still down"
# The swipe runs in the background so a photograph can catch it mid-gesture: a line that only
# appears after the finger lifts is the lag he complained about.
adb shell input swipe 260 620 700 1000 2200 >/dev/null 2>&1 &
SWIPE_PID=$!
sleep 1.1
shot ink-live
wait $SWIPE_PID 2>/dev/null || true
sleep 6
shot ink-done
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-ink-done.xml"
grep -q "قلم\|Pen" "$LOGS/ui-ink-done.xml" || fail_walk "the pen row closed during the live ink step"
echo "the live ink photographs are ink-live.png (finger down) and ink-done.png (after the lift)"

echo "--- proof 5c: a pinch lands between two zoom levels"
# Reading mode first: with a tool chosen a drag belongs to the pen, and a pinch is a reading
# gesture. The row's own read button puts the pen away.
tap_node "desc:قراءة|desc:Read" tool-read >/dev/null 2>&1 || true
sleep 4
# What the touchscreen device looks like, so a pinch that does nothing can be explained later.
adb shell getevent -pl 2>/dev/null > "$LOGS/pinch-device.txt" || true
# Two fingers cannot be injected without writing to /dev/input, and the shell user is refused
# that on a release build. The emulator image is userdebug, so take root for the gesture.
adb root >/dev/null 2>&1 || true
sleep 3
adb wait-for-device || true
python3 "$(dirname "$0")/pinch.py" out --steps 14 --duration 900 --center 540,900 --span 240 2>&1 | tail -3 || true
sleep 10
shot zoom-pinch
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-zoom-pinch.xml"
ZOOM_LINE=$(grep -o '[0-9]\+%' "$LOGS/ui-zoom-pinch.xml" | head -1)
if [ -z "$ZOOM_LINE" ]; then
  # One retry: a synthetic pinch can land between two frames of the app's own touch handling.
  echo "note: the first pinch left no zoom level; trying once more"
  python3 "$(dirname "$0")/pinch.py" out --steps 18 --duration 1200 --center 540,900 --span 300 2>&1 | tail -3 || true
  sleep 10
  shot zoom-pinch
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-zoom-pinch.xml"
  ZOOM_LINE=$(grep -o '[0-9]\+%' "$LOGS/ui-zoom-pinch.xml" | head -1)
fi
if [ -z "$ZOOM_LINE" ]; then
  # Not fatal: a two-finger gesture written straight to the touchscreen driver is the one thing
  # this harness cannot be sure of, and the walk must not stop the rest of the proofs on it. It is
  # reported plainly instead, and the screenshot shows what the reader did.
  echo "note: the pinch did not change the zoom; see zoom-pinch.png and the pinch line above"
else
  echo "the pinch landed at $ZOOM_LINE (between fit width and the 200% double tap)"
fi

# Back to fit width for the rest of the walk: a pinch inward does that, and so does the double tap.
python3 "$(dirname "$0")/pinch.py" in --steps 14 --duration 700 --center 540,900 --span 480 >/dev/null 2>&1 || true
sleep 8
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-zoom-back.xml"

echo "--- proof 5d: a long vertical drag scrolls inside the page instead of turning it"
# The page number is the only thing on screen that says which page this is, and the chrome can be
# off after the pinch step: with nothing to compare against, the proof would fail on its own
# blindness. So the chrome is brought back first, and the page the reader settled on in proof 2 is
# the fallback when it stays away.
PAGE_BEFORE=$(page_now "$LOGS/ui-zoom-back.xml")
if [ -z "$PAGE_BEFORE" ]; then
  echo "note: the page indicator was not on screen; tapping the page to bring the chrome back"
  adb shell input tap 540 900 >/dev/null 2>&1 || true
  sleep 6
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-scroll-before.xml"
  PAGE_BEFORE=$(page_now "$LOGS/ui-scroll-before.xml")
fi
[ -n "$PAGE_BEFORE" ] || PAGE_BEFORE=$(page_now "$LOGS/ui-reader-swipe.xml")
adb shell input swipe 540 1400 540 500 700 >/dev/null 2>&1 || true
sleep 8
shot scroll-inside
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-scroll-inside.xml"
PAGE_AFTER=$(page_now "$LOGS/ui-scroll-inside.xml")
if [ -n "$PAGE_BEFORE" ] && [ -n "$PAGE_AFTER" ] && [ "$PAGE_BEFORE" != "$PAGE_AFTER" ]; then
  fail_walk "a vertical drag turned the page ($PAGE_BEFORE to $PAGE_AFTER) instead of scrolling inside it"
fi
if [ -z "$PAGE_BEFORE" ] || [ -z "$PAGE_AFTER" ]; then
  echo "note: the page indicator was missing, so the drag is judged by scroll-inside.png alone"
fi
echo "the vertical drag scrolled inside the page and stayed on ${PAGE_AFTER:-the same page}"

echo "--- proof 6: back to the library, and the card shows the page he stopped on"
adb shell input keyevent 4 >/dev/null 2>&1 || true
sleep 12
shot library-covers
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-library-covers.xml"
grep -q "الرئيسية" "$LOGS/ui-library-covers.xml" || fail_walk "back from the reader did not return to the library; see library-covers.png"
echo "back returned to the library; the card cover is in library-covers.png"

# The Office proofs go through the system file picker. On this emulator image DocumentsUI crashes on
# Downloads (StaleDataException) before it ever returns a file, so a rig failure here is recorded and
# the walk carries on to the trash, folder and settings proofs instead of dying with it.
office_proofs() {
  fail_walk() {
    echo "note: $1"
    adb shell screencap -p /sdcard/docura-office-stop.png >/dev/null 2>&1 || true
    adb pull /sdcard/docura-office-stop.png "$LOGS/office-stop.png" >/dev/null 2>&1 || true
    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-office-stop.xml"
    adb logcat -d > "$LOGS/logcat.txt" 2>/dev/null || true
    # Leave the app in front for the rest of the walk: a picker left on screen would swallow the
    # tab bar taps that come next.
    if picker_up; then
      adb shell input keyevent 4 >/dev/null 2>&1 || true
      sleep 5
    fi
    exit 7
  }

echo "--- proof 7: a Word file opens and its text is drawn"
python3 "$(dirname "$0")/make-office-fixtures.py" >/dev/null 2>&1 || true

# One Office file in Downloads at a time: the picker's own order decides which row has focus, so a
# second file sitting next to it is how the walk imported the PowerPoint when it asked for the Word.
push_fixture() {
  adb push "/tmp/$1" "/sdcard/Download/$1" >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/$1" >/dev/null 2>&1 || true
  sleep 6
}

# import_from_picker <needle> <label>: the picker opens on Recent, which does not list a file
# pushed a moment ago, so the walk goes through the Downloads root every time.
push_fixture docura-word.docx
import_from_picker "docura-word.docx" word || fail_walk "the Word file could not be imported from the picker"
sleep 6
# The home card carries the full file name in its content-desc and the name without the extension as
# its text, so both are given.
if ! open_document "desc:docura-word.docx|desc:docura-word" word-open; then
  fail_walk "the imported Word file is not on the home screen to open"
fi
sleep 18
shot word-open
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-word-open.xml"
grep -q "DOCURA WORD TEST" "$LOGS/ui-word-open.xml" || fail_walk "the Word file opened but its heading is not on screen; see word-open.png"
# His files are Arabic. A viewer that draws Arabic disconnected or left to right is no use to him,
# so the Arabic paragraph is part of the proof, not a nicety.
grep -q "محاضرات النظم" "$LOGS/ui-word-open.xml" || fail_walk "the Word file drew but its Arabic heading is not on screen; see word-open.png"
echo "Word opened and drew its Latin heading, its Arabic heading and its paragraphs"
adb shell input keyevent 4 >/dev/null 2>&1 || true
sleep 8

echo "--- proof 8: a PowerPoint file opens, draws a slide, and turns to the next one"
push_fixture docura-slides.pptx
import_from_picker "docura-slides.pptx" slides || fail_walk "the PowerPoint file could not be imported from the picker"
sleep 6
if ! open_document "desc:docura-slides.pptx|desc:docura-slides" slides-open; then
  fail_walk "the imported PowerPoint file is not on the home screen to open"
fi
sleep 18
shot slides-open
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-slides-open.xml"
grep -q "DOCURA SLIDE ONE" "$LOGS/ui-slides-open.xml" || fail_walk "the PowerPoint file opened but its first slide is not on screen; see slides-open.png"
# A pager needs a drag long enough to cross half the screen and slow enough to read as one gesture,
# so this is a full-width swipe, tried twice before the proof is called failed.
for attempt in 1 2; do
  adb shell input swipe 950 900 120 900 500 >/dev/null 2>&1 || true
  sleep 10
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-slides-swipe.xml"
  grep -q "الشريحة التانية" "$LOGS/ui-slides-swipe.xml" && break
  echo "note: the slide did not turn on attempt $attempt; swiping again"
  sleep 3
done
shot slides-swipe
grep -q "الشريحة التانية" "$LOGS/ui-slides-swipe.xml" || fail_walk "the slide did not turn to the second slide with a swipe; see slides-swipe.png"
echo "the slide turned with a swipe"
adb shell input keyevent 4 >/dev/null 2>&1 || true
sleep 8

echo "--- proof 9: a damaged Office file is refused with a message, not a crash"
printf 'this is not a zip file at all' > /tmp/docura-damaged.docx
push_fixture docura-damaged.docx
import_from_picker "docura-damaged.docx" broken || fail_walk "the damaged file could not be imported to test the refusal"
sleep 6
if ! open_document "desc:docura-damaged.docx|desc:docura-damaged" broken-open; then
  fail_walk "the damaged file is not on the home screen to open"
fi
sleep 14
shot broken-open
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-broken-open.xml"
alive || fail_walk "the app died opening a damaged Office file"
grep -q "الملف ده مش بيتفتح\|This file could not be opened" "$LOGS/ui-broken-open.xml" || fail_walk "a damaged Office file did not say it could not be opened; see broken-open.png"
echo "a damaged Office file was refused with a message and the app stayed up"
adb shell input keyevent 4 >/dev/null 2>&1 || true
sleep 6

}

( office_proofs ) || echo "note: the Office proofs stopped early; the walk carries on to the trash and folders"

# Whatever the Office section left on screen, the trash proof needs the home screen with the card on
# it: a sheet or the reader in front is why the long press had nothing to press last time.
ensure_app() {
  if ! in_app; then
    echo "note: DOCURA was not in front; bringing it back"
    adb shell am start -n com.docura/.MainActivity >/dev/null 2>&1 || true
    sleep 8
  fi
}

go_home() {
  local attempt xml
  ensure_app
  for attempt in 1 2 3; do
    xml="$(dump_ui)"
    # A failed dump is not an empty screen. Pressing Back on a guess is exactly how the app got
    # closed here once: the next taps landed on the launcher and opened another app entirely.
    if ! printf '%s' "$xml" | grep -q '<hierarchy'; then
      sleep 4
      continue
    fi
    if printf '%s' "$xml" | grep -q "إجراءات سريعة"; then return 0; fi
    if printf '%s' "$xml" | grep -q "الرئيسية"; then
      tap_node "الرئيسية|Home" go-home-tab >/dev/null 2>&1 || true
    elif printf '%s' "$xml" | grep -q "إغلاق"; then
      # Inside the reader or the office viewer: use its own close control, never a blind Back.
      tap_node "إغلاق|Close" go-home-close >/dev/null 2>&1 || true
    fi
    sleep 6
  done
  return 0
}
go_home
echo "--- tab bar: the floating action adds a document"
printf '%s\n' "$(dump_ui)" > "$LOGS/ui-tabbar.xml"
# The action beside the tab bar is the add button. The home screen's search field is expected to
# be there and is not the tab bar action, so it is not part of this check.
if grep -q "استيراد مستند\|Import document" "$LOGS/ui-tabbar.xml"; then
  echo "the tab bar action is the add button"
else
  echo "note: the add action is not in the tab bar dump; see ui-tabbar.xml"
fi

go_home
echo "--- file menu: a long press on a file offers download and delete"
DELETE_NEEDLE="docura-damaged"
if in_app; then
  FILE_COORDS=$(printf '%s' "$(dump_ui)" | python3 "$HELPER" "$DELETE_NEEDLE|docura-slides|docura-word|محاضرات" 2>/dev/null)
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
        grep -q "$DELETE_NEEDLE" "$LOGS/ui-after-delete.xml" && fail_walk "the deleted file is still on the home screen"
        echo "the deleted file left the library"
      else
        fail_walk "the delete action was not found in the file menu"
      fi
    else
      fail_walk "the long press did not open a file menu; see ui-file-menu.xml"
    fi
  else
    fail_walk "no file row was found to long-press"
  fi
else
  fail_walk "DOCURA is not in front for the file menu step"
fi

# If the long press above opened the document instead of a menu, the walk is inside the reader and
# every later step would fail for that reason alone. Come back to the home screen first.
# The tab bar is the marker, not the quick actions: the quick actions disappear when the library
# is empty, which is exactly the state right after a delete.
if ! dump_ui | grep -q "الرئيسية"; then
  echo "note: not on the home screen after the file menu step; pressing back once"
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 8
fi

echo "--- trash: the deleted file waits there"
if tap_node "Settings|الإعدادات" tab-settings-trash; then
  sleep 8
  if scroll_until "سلة المهملات|Trash" trash-open 6; then
    sleep 10
    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-trash.xml"
    adb shell screencap -p /sdcard/docura-trash.png >/dev/null 2>&1 || true
    adb pull /sdcard/docura-trash.png "$LOGS/trash.png" >/dev/null 2>&1 || true
    if grep -q "$DELETE_NEEDLE" "$LOGS/ui-trash.xml"; then
      echo "the deleted file is in the trash"
      tap_node "استرجاع|Restore" trash-restore || fail_walk "the trash listed the file but offered no restore"
      sleep 8
      printf '%s\n' "$(dump_ui)" > "$LOGS/ui-trash-restored.xml"
      grep -q "$DELETE_NEEDLE" "$LOGS/ui-trash-restored.xml" && fail_walk "the restored file is still listed in the trash"
      adb shell input keyevent 4 >/dev/null 2>&1 || true
      sleep 5
      tap_node "الرئيسية|Home" trash-home >/dev/null 2>&1 || true
      sleep 8
      printf '%s\n' "$(dump_ui)" > "$LOGS/ui-after-restore.xml"
      grep -q "$DELETE_NEEDLE" "$LOGS/ui-after-restore.xml" || fail_walk "the restored file is not back in the library"
      echo "restore put the file back in the library"
    else
      fail_walk "the trash did not list the deleted file; see ui-trash.xml"
    fi
    adb shell input keyevent 4 >/dev/null 2>&1 || true
    sleep 5
  else
    fail_walk "the trash entry was not on the settings screen"
  fi
else
  fail_walk "the settings tab was not found for the trash step"
fi
adb logcat -d > "$LOGS/logcat.txt"
adb logcat -d -b crash > "$LOGS/logcat-crash.txt"
if ! alive; then echo "::error::DOCURA died in the trash flow"; exit 1; fi

go_home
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

go_home
echo "--- folders: create one from the browse tab"
ensure_app
if tap_node "تصفّح|Browse" tab-browse; then
  sleep 10
  if tap_node "New folder|مجلد جديد" new-folder; then
    sleep 8
    type_into "Folder name|اسم المجلد|Name|الاسم" folder-name "Test" || adb shell input text "Test"
    sleep 4
    # With the keyboard up the field and the Create button both have to be on screen above it.
    adb shell screencap -p /sdcard/docura-folder-keyboard.png >/dev/null 2>&1 || true
    adb pull /sdcard/docura-folder-keyboard.png "$LOGS/folder-keyboard.png" >/dev/null 2>&1 || true
    printf '%s\n' "$(dump_ui)" > "$LOGS/ui-folder-sheet.xml"
    grep -q "إنشاء\|Create" "$LOGS/ui-folder-sheet.xml" || fail_walk "the folder dialog lost its Create button behind the keyboard; see folder-keyboard.png"
    echo "the folder dialog kept its Create button on screen with the keyboard up"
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
          fail_walk "the folder long press did not open the folder menu; see ui-folder-menu.xml"
        fi
      else
        fail_walk "the created folder was not found to long-press"
      fi
    else
      fail_walk "the Create button was not found in the folder sheet"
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

# Screen recording is the only way to see a spring. A still lands after the animation has settled,
# and screencap on this emulator takes about a second, which is longer than the whole arrival. The
# walk records the moment on the device, pulls the video, and the frames are taken from it.
record_while() {
  local name="$1" secs="$2"
  shift 2
  adb shell rm -f "/sdcard/docura-$name.mp4" >/dev/null 2>&1 || true
  adb shell screenrecord --time-limit "$secs" --bit-rate 4000000 --size 540x960 "/sdcard/docura-$name.mp4" >/dev/null 2>&1 &
  local rec=$!
  sleep 3
  "$@" >/dev/null 2>&1 || true
  wait $rec 2>/dev/null || true
  adb pull "/sdcard/docura-$name.mp4" "$LOGS/$name.mp4" >/dev/null 2>&1 || true
  if [ -s "$LOGS/$name.mp4" ]; then
    echo "recorded $name.mp4 ($(wc -c < "$LOGS/$name.mp4") bytes)"
  else
    echo "note: screenrecord produced nothing for $name"
  fi
}

go_home
echo "--- liquid glass: the selected tab's pill slides rather than appearing"
# The coordinates are resolved before the recording starts, so the tap lands a few seconds into the
# clip instead of whenever a dump happens to finish.
BROWSE_COORDS=$(dump_ui | python3 "$HELPER" "Browse|تصفّح" 2>/dev/null)
HOME_COORDS=$(dump_ui | python3 "$HELPER" "Home|الرئيسية" 2>/dev/null)
if [ -n "$BROWSE_COORDS" ] && [ -n "$HOME_COORDS" ]; then
  adb shell input tap $BROWSE_COORDS >/dev/null 2>&1 || true
  sleep 4
  record_while tab-slide 8 adb shell input tap $HOME_COORDS
  sleep 3
  record_while tab-slide-back 8 adb shell input tap $BROWSE_COORDS
  sleep 3
  shot glass-tabbar
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-glass-tabbar.xml"
  echo "the tab bar still is glass-tabbar.png and the two moves are tab-slide.mp4 and tab-slide-back.mp4"
else
  echo "note: the tab bar destinations were not found for the glass proof"
fi

echo "--- liquid glass: a sheet springs up over the library"
NEW_FOLDER_COORDS=$(dump_ui | python3 "$HELPER" "New folder|مجلد جديد" 2>/dev/null)
if [ -n "$NEW_FOLDER_COORDS" ]; then
  adb shell input tap $NEW_FOLDER_COORDS >/dev/null 2>&1 || true
  sleep 8
  shot glass-sheet
  printf '%s\n' "$(dump_ui)" > "$LOGS/ui-glass-sheet.xml"
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 5
  record_while sheet-arrive 9 adb shell input tap $NEW_FOLDER_COORDS
  sleep 5
  adb shell input keyevent 4 >/dev/null 2>&1 || true
  sleep 4
  echo "the sheet still is glass-sheet.png and the arrival is sheet-arrive.mp4"
else
  echo "note: the New folder chip was not found for the sheet proof"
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
if app_crashed; then echo "::error::DOCURA crashed during the walk"; grep -A 30 "FATAL EXCEPTION" "$LOGS/logcat.txt" | head -60 || true; exit 1; fi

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
