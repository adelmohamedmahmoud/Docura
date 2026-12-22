#!/usr/bin/env python3
"""A two-finger pinch on the emulator, written as the kernel's own multitouch protocol.

`adb shell input` can only produce a single pointer, so a pinch cannot be asked for with it. This
writes protocol-B touch events straight to the touchscreen device with sendevent: two slots go
down, they move apart or together over a number of steps, and both lift. Every event for one step
is sent in a single adb shell call, because one call per event is slow enough to break the gesture
into something the app sees as a series of taps.

Usage:
  pinch.py in|out [--steps N] [--duration MS] [--center X,Y] [--span PX]
"""
import subprocess
import sys

EV_SYN = 0
EV_KEY = 1
EV_ABS = 3
ABS_MT_SLOT = 47
ABS_MT_TRACKING_ID = 57
ABS_MT_POSITION_X = 53
ABS_MT_POSITION_Y = 54
BTN_TOUCH = 330


def shell(command: str) -> str:
    return subprocess.run(command, shell=True, capture_output=True, text=True).stdout


def touch_device() -> str | None:
    output = shell("adb shell getevent -pl 2>/dev/null")
    device = None
    for line in output.splitlines():
        if line.startswith("add device"):
            device = line.split()[-1]
        if "ABS_MT_POSITION_X" in line and device:
            return device
    return None


def main() -> int:
    args = sys.argv[1:]
    if not args or args[0] not in ("in", "out"):
        print(__doc__, file=sys.stderr)
        return 2
    direction = args[0]
    steps = 12
    duration = 700
    center = (540, 900)
    span = 220
    index = 1
    while index < len(args):
        flag = args[index]
        value = args[index + 1] if index + 1 < len(args) else ""
        if flag == "--steps":
            steps = max(2, int(value))
        elif flag == "--duration":
            duration = max(100, int(value))
        elif flag == "--center":
            x, y = value.split(",")
            center = (int(x), int(y))
        elif flag == "--span":
            span = max(40, int(value))
        index += 2

    device = touch_device()
    if not device:
        print("no multitouch device found", file=sys.stderr)
        return 1

    cx, cy = center
    start = span / 2
    end = span if direction == "out" else max(60, span / 3)
    if direction == "in":
        start, end = end, start

    events: list[str] = []

    def emit(*pairs: tuple[int, int, int]) -> None:
        for kind, code, value in pairs:
            events.append(f"sendevent {device} {kind} {code} {value}")

    def syn() -> None:
        events.append(f"sendevent {device} {EV_SYN} 0 0")

    # Both fingers down, a little apart, then they travel to the target span.
    emit((EV_ABS, ABS_MT_SLOT, 0), (EV_ABS, ABS_MT_TRACKING_ID, 100),
         (EV_ABS, ABS_MT_POSITION_X, int(cx - start)), (EV_ABS, ABS_MT_POSITION_Y, cy))
    emit((EV_ABS, ABS_MT_SLOT, 1), (EV_ABS, ABS_MT_TRACKING_ID, 101),
         (EV_ABS, ABS_MT_POSITION_X, int(cx + start)), (EV_ABS, ABS_MT_POSITION_Y, cy))
    emit((EV_KEY, BTN_TOUCH, 1))
    syn()

    for step in range(1, steps + 1):
        half = start + (end - start) * step / steps
        emit((EV_ABS, ABS_MT_SLOT, 0), (EV_ABS, ABS_MT_POSITION_X, int(cx - half)),
             (EV_ABS, ABS_MT_SLOT, 1), (EV_ABS, ABS_MT_POSITION_X, int(cx + half)))
        syn()

    # -1 lifts a slot. sendevent parses decimal, so a hex value would arrive as zero and leave
    # the finger down.
    emit((EV_ABS, ABS_MT_SLOT, 0), (EV_ABS, ABS_MT_TRACKING_ID, -1))
    emit((EV_ABS, ABS_MT_SLOT, 1), (EV_ABS, ABS_MT_TRACKING_ID, -1))
    emit((EV_KEY, BTN_TOUCH, 0))
    syn()

    # One adb call for the whole gesture, with a short pause between steps so the app sees a
    # gesture and not a single jump.
    pause = duration / 1000.0 / steps
    inner = f"; sleep {pause:.3f}; ".join(events)

    # /dev/input is not writable by the shell user on a release Android build, and the emulator
    # runs a userdebug image where root is available. Ask for it rather than give up on the
    # gesture: without root there is no way to inject two fingers at once.
    as_root = "uid=0" not in shell("adb shell id")
    command = f"adb shell su 0 sh -c '{inner}'" if as_root else f"adb shell '{inner}'"
    result = subprocess.run(command, shell=True, capture_output=True, text=True)
    if result.returncode != 0:
        print(result.stderr or result.stdout, file=sys.stderr)
        return result.returncode
    mode = "as root" if as_root else "as shell"
    print(f"pinch {direction} on {device} {mode}: span {int(start)} to {int(end)} around {cx},{cy}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
