#!/usr/bin/env python3
"""Find the centre of the best-matching node in a uiautomator dump.

Reads the XML on stdin, takes a pipe-separated list of needles as argv[1], and prints
"x y" for the best match. The match is chosen by score, not by document order, because the
Android file picker puts the thumbnail first: its content-desc is "Preview the file x.pdf"
and tapping it opens a preview instead of choosing the file, while the row text x.pdf is
what actually selects it. Preview nodes are skipped outright.

The matched text and content-desc go to stderr, so the caller can log the decision.
"""
import re
import sys


def main() -> int:
    if len(sys.argv) < 2:
        print('usage: uiautomator-tap.py "needle|other needle" < dump.xml', file=sys.stderr)
        return 2
    raw = [n.strip() for n in sys.argv[1].split('|') if n.strip()]
    # "desc:" restricts a needle to content-desc. The tools screen lists a conversion row and a
    # tool card with the same words, and only the card is a button.
    desc_only = all(n.lower().startswith('desc:') for n in raw)
    needles = [n[5:].lower() if n.lower().startswith('desc:') else n.lower() for n in raw]
    xml = sys.stdin.read()
    best = None
    for node in re.finditer(r'<node[^>]*>', xml):
        tag = node.group(0)
        text = (re.search(r'text="([^"]*)"', tag) or [None, ''])[1]
        desc = (re.search(r'content-desc="([^"]*)"', tag) or [None, ''])[1]
        low_text, low_desc = text.lower(), desc.lower()
        if low_desc.startswith('preview the file') or low_desc.startswith('معاينة'):
            continue
        score = 0
        for needle in needles:
            if desc_only:
                if low_desc == needle:
                    score = max(score, 4)
                elif low_desc and needle in low_desc:
                    score = max(score, 3)
                continue
            if low_text == needle:
                score = max(score, 4)
            elif low_text and needle in low_text:
                score = max(score, 3)
            elif low_desc and needle in low_desc:
                score = max(score, 1)
        if score == 0:
            continue
        bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        if not bounds:
            continue
        if best is None or score > best[0]:
            x1, y1, x2, y2 = map(int, bounds.groups())
            best = (score, (x1 + x2) // 2, (y1 + y2) // 2, text, desc)
    if best is None:
        return 1
    print(best[1], best[2])
    print(f'{best[3]}|{best[4]}', file=sys.stderr)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
