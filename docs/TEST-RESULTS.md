# Test results

## What was actually run

```
$ npm run typecheck      # tsc --noEmit, strict, noUncheckedIndexedAccess
(no output — 0 errors)

$ npm test               # node --test, 12 files
# tests 94
# pass 94
# fail 0
```

Coverage of the unit suite — pure logic only, no UI, no device:

- **Arabic search normalisation**: diacritics stripped, alef/hamza forms unified,
  alef-maqsura and ta-marbuta folded; a query typed without hamza matches a name written with
  one.
- **Filtering**: kind, favourites and folder filters compose correctly.
- **Sorting**: name (Arabic-aware collator), size and date, both directions.
- **Recents**: prefers last-opened, falls back to modified date.
- **Duplicate candidates**: requires both a normalised name match and an identical size.
- **Kind counts** and **storage summary**: totals, per-group bytes, largest file, empty
  library, clamped usage ratio, zero-capacity guard.
- **Conversion honesty**: no unsupported conversion can ever report as runnable, every
  unsupported conversion carries a stated reason, Office to PDF is refused with the real reason,
  an on-device conversion with no module in the build reports "pending", text to PDF declares its
  Latin-only limit, and unknown ids resolve to null.
- **Compression to a target**: a file already under target is reported met without calling the
  engine, a reachable target is met on the first attempt, an overshooting attempt re-plans from
  the measured size and steps down, an impossible target returns the smallest copy with the
  shortfall stated, quality never falls below the readable floor, the attempt cap holds, an
  engine failure is reported as failed, and an invalid size is refused.
- **Flattening**: no annotations and no engine are each refused with their own reason, a plain
  highlight flattens clean, an Arabic note warns because the burner would garble it, a Latin
  note does not, and a signature is flagged as burned at a fixed size.
- **Colour**: a custom colour round-trips through HSV without drift, invalid hex is rejected
  rather than stored, hue wraps instead of producing garbage, short and long hex forms parse, the
  check mark picks a readable contrast colour, and recently-used colours are newest-first,
  deduplicated and capped.
- **Byte formatting**: decimal units at boundaries, Arabic-Indic digits and Arabic units.
- **Kind detection**: every supported extension, plus unknown and extension-less names.
- **Relative dates**: minutes, hours, days, both languages.
- **Liquid Glass resolver**: Standard never blurs; Liquid blurs on a capable device; Adaptive
  refuses below API 31 and blurs above it; reduce-transparency overrides every mode; battery
  saver pauses blur but keeps the luminous edge.

## What was verified visually

Every screen was rendered at 390×844 @2x through the web preview harness (the real
components, react-native-web, Chrome) in light and dark, Arabic and English, and inspected.
That review is what caught four real defects: text colours resolving to `undefined` in dark
mode, RTL flex rows double-mirroring on web, the empty search icon in the tab bar's action
circle, and a grid that sized its tiles from the window instead of its container.

## Reader verification with real documents

Four PDFs were generated as fixtures (`assets/sample-docs/`): a 3-page text PDF, a 2-page
Arabic PDF, a 2-page image-only "scanned" invoice, and a 120-page PDF. The first three were
rasterised with `pdftoppm` and served to the reader through a preview page source, which is
how the reader was inspected: page layout and aspect ratio, RTL page order, the floating
chrome, the page counter and the thumbnail rail, in light and dark.

What this proves: the reader's own behaviour and layout against real page bitmaps.
What it does not prove: that the app can rasterise a PDF itself. On device that step belongs
to the native module, which does not exist yet. The 120-page document could not be exercised
in the preview at all (only three of its pages were rasterised), so large-document memory and
paging behaviour remain unverified.

## Annotations

10 more unit tests cover the annotation model: drag-to-rect in any direction, clamping beyond
the page edges, ignoring a tap that would create an invisible mark, per-page filtering,
document identity preferring a content hash, undo/redo including the branch drop after a new
action, undo on an empty history, and a round trip through the stored JSON form with corrupt
input rejected instead of throwing.

The overlay was verified visually: seeded highlights and an underline land on the correct text
lines of a real Arabic page at the reader's page box.

## Annotation persistence and flattening

Eleven tests cover storage and the flatten plan: save and reload, per-document isolation,
an empty set clearing the record rather than leaving an empty file, missing and corrupt
records loading as empty, clearing, the opacity each mark kind flattens to, an underline
becoming a hairline at the bottom of its rect, ink and notes becoming their own operations,
and a share always requesting a flattened copy of exactly the marked pages.

## PDF toolkit planning

Ten tests cover the arithmetic that would otherwise corrupt a document: page-range parsing
including open ends, out-of-bounds and nonsense input rejected rather than clamped, merge
requiring two files, reorder and delete preserving order, rotation targeting only the chosen
pages, and compress-to-target choosing a quality that lands under the target — plus refusing
an impossible target and stating the smallest readable size instead of promising it.

## Eraser and pen size

Nine tests cover the eraser and the size control: tapping a highlight removes the whole mark, a
tap away from any mark changes nothing, erasing mid-stroke splits the ink and keeps both ends,
two erases produce three pieces, erasing where the eraser does not touch ink leaves it intact,
one erase is one history step and undo restores the original stroke, the pen size survives
serialisation, and hit testing follows the segment between vertices rather than only the
vertices themselves.

One test caught a real bug: a slow drag along a straight line could pass *between* sampled
vertices and erase nothing. Strokes are now densified before splitting, so a finger erasing
across a line always cuts it.

## What is NOT tested

- Anything on Android. No APK could be built here (no JDK compiler, no SDK, no Gradle, 1.9 GB
  RAM), so the SQLite repository, MMKV persistence, native blur and font rendering are
  unverified.
- No integration or end-to-end tests exist yet; there is no device or emulator to run them on.
- No performance measurements. No frame timings, memory or startup numbers are claimed.
