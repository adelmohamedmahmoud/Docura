#!/usr/bin/env python3
"""Decide the next key for the Android file picker, from a uiautomator dump.

DocumentsUI on the walk's emulator ignores injected taps: the row highlights in the dump and
the picker stays put, while the same row opens the moment Enter is pressed on a focused row.
A blind Enter is not safe, though: with focus on the toolbar it navigates up and finishes the
picker, which comes back to the app as a cancel.

So the walk asks this script what to press next. It prints:
  enter  the row that holds <needle> has focus, so Enter opens it
  down   focus is somewhere else (the toolbar, or another row), so move it down one row

Usage: uiautomator-focus.py "<needle>" < dump.xml
"""
import re
import sys


def bounds_of(tag):
    m = re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', tag)
    if not m:
        return None
    return tuple(int(v) for v in m.groups())


def main() -> int:
    if len(sys.argv) < 2:
        print('down')
        return 0
    needle = sys.argv[1].strip().lower()
    xml = sys.stdin.read()

    target = None
    focused = []
    for node in re.finditer(r'<node[^>]*>', xml):
        tag = node.group(0)
        text = (re.search(r' text="([^"]*)"', tag) or [None, ''])[1]
        desc = (re.search(r' content-desc="([^"]*)"', tag) or [None, ''])[1]
        box = bounds_of(tag)
        if box is None:
            continue
        if needle and needle in text.lower() or needle and needle in desc.lower():
            if target is None:
                target = box
        if 'focused="true"' in tag:
            focused.append(box)

    if target is None:
        print('down')
        return 0

    ty1, ty2 = target[1], target[3]
    for box in focused:
        # A row is focused when its own vertical band overlaps the file's name.
        if box[1] <= ty2 and box[3] >= ty1:
            print('enter')
            return 0
    print('down')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
