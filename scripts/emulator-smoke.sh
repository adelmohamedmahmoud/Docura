#!/usr/bin/env bash
# Launch the built APK on the emulator that is already running, and fail if it does not stay up.
#
# The emulator action runs its `script` input one line per shell, so this lives in a file and is
# invoked as a single command. Logs always land in ./smoke-logs, which the workflow uploads.
set -uo pipefail

LOGS="$(pwd)/smoke-logs"
mkdir -p "$LOGS"
APK=android/app/build/outputs/apk/release/app-release.apk
PKG=com.docura
ACT="$PKG/.MainActivity"

echo "workspace: $(pwd)"
adb devices
echo "device api: $(adb shell getprop ro.build.version.sdk | tr -d '\r')"
echo "--- packaged libc++_shared.so (must be React Native's copy, md5 ddcb87ced2cdb2702e985a45bdd675d6 for x86_64)"
unzip -p "$APK" lib/x86_64/libc++_shared.so 2>/dev/null | md5sum
echo "--- install"
adb install -r "$APK" 2>&1 | tee "$LOGS/install.txt"
adb logcat -c || true
echo "--- start"
adb shell am start -W -n "$ACT" 2>&1 | tee "$LOGS/am-start.txt"

# Under software emulation the first frame can take a while; poll instead of assuming a fixed wait.
PID=""
for i in $(seq 1 60); do
  PID=$(adb shell pidof "$PKG" | tr -d '\r')
  if [ -n "$PID" ]; then echo "process up on check $i: $PID"; break; fi
  if adb logcat -d -b crash 2>/dev/null | grep -q "$PKG"; then echo "crash buffer mentions $PKG"; break; fi
  sleep 5
done

# Then let it sit: a crash in the first frames is exactly what this is looking for.
sleep 30
PID_AFTER=$(adb shell pidof "$PKG" | tr -d '\r')
adb logcat -d > "$LOGS/logcat.txt" 2>/dev/null || true
adb logcat -d -b crash > "$LOGS/logcat-crash.txt" 2>/dev/null || true
adb shell dumpsys activity activities > "$LOGS/activities.txt" 2>/dev/null || true
echo "pid first=[$PID] after 30s=[$PID_AFTER]"
grep -E "topResumedActivity|mResumedActivity" "$LOGS/activities.txt" | head -5 || true
grep -A 25 "FATAL EXCEPTION" "$LOGS/logcat.txt" | head -80 || true

if [ -z "$PID" ] || [ -z "$PID_AFTER" ]; then
  echo "::error::DOCURA is not running after launch"
  exit 1
fi
if grep -q "FATAL EXCEPTION" "$LOGS/logcat.txt"; then
  echo "::error::FATAL EXCEPTION in logcat"
  exit 1
fi

RESUMED=""
for i in $(seq 1 24); do
  adb shell dumpsys activity activities > "$LOGS/activities.txt" 2>/dev/null || true
  if grep -qE "(topResumedActivity|mResumedActivity).*com\.docura" "$LOGS/activities.txt"; then RESUMED=yes; break; fi
  sleep 5
done
if [ -z "$RESUMED" ]; then
  echo "::error::MainActivity never became the resumed activity"
  exit 1
fi
echo "DOCURA launched, stayed up and reached the foreground."
