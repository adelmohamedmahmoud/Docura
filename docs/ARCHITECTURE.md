# DOCURA architecture

## Layers

```
screens/          presentation only — no I/O, no SQL, no formatting rules
components/       the UI kit; every visual decision comes from the theme
navigation/       tab bar + React Navigation host; TabBar itself is presentational
state/            Zustand stores: settings (persisted), library (in-memory index)
services/         pure logic: formatting, queries, storage stats, capability detection
data/             domain types + repository contract + implementations
design/           tokens, theme builder, Liquid Glass resolver, theme provider
i18n/             copy decks (Arabic default, English peer)
```

The rule that keeps this honest: **screens never touch the file system or the database.**
They read from the library store, which is filled by a `DocumentRepository`. On Android that
repository is SQLite (`data/repository.native.ts`); in tests and the web preview it is
in-memory (`data/repository.ts`). Metro resolves `.native.ts` first, so the same import
statement selects the right implementation per platform.

## Why these choices

**Bare React Native, not Expo.** The document engines this product needs — a PDFium-class
renderer, a converter pipeline, a camera scanner with ML Kit OCR — are native modules that
must be linked into the binary. Bare RN keeps that path open without an eject step.

**Zustand over Redux.** The state here is small and mostly independent slices (settings,
library, selection). Zustand gives that with no boilerplate and no provider tree.

**MMKV for settings, SQLite for the index.** Settings are read on every render and must be
synchronous, so they live in MMKV. The document index is queried, filtered and sorted, so it
lives in SQLite. Neither stores the documents themselves: files stay where the user put
them and are reached through a Storage Access Framework `content://` URI.

**A pure Liquid Glass resolver.** `design/glass.ts` decides whether blur is used from
`(mode, apiLevel, reduceTransparency, batterySaver, reduceMotion)` and returns the concrete
tint/border/specular values plus a human-readable reason. Because it is pure it is unit
tested (5 cases) and the Settings preview can show exactly what the device will do.

**No document data in the app bundle.** The app starts empty. Development fixtures in
`data/fixtures.ts` are used only by the preview harness and are labelled as such.

## Data flow

```
user taps Import
  → Storage Access Framework picker (native)
  → repository.upsertDocument(metadata + content:// URI)
  → libraryStore.setDocuments(...)
  → screens re-render from the store
```

Nothing leaves the device. There is no backend, no analytics, no network permission in the
manifest.

## Error handling

- Repository load failures are caught in `App.tsx` and logged; the library starts empty
  rather than crashing.
- Settings persistence is best-effort: a failed write never breaks the UI.
- Corrupt or unreadable stored settings are discarded field-by-field, keeping only values
  whose type matches the default.

## Native capability registry

`services/nativeBridge.ts` probes `NativeModules` for `DocuraPdf`, `DocuraConverter`,
`DocuraScanner`, `DocuraOffice`. The Tools screen reads it at render time, so a tool appears
as "ready" only in a binary where the engine is actually registered. This is what stops the
UI from advertising a feature that cannot run.

## Performance posture

- Lists are virtualised where they can grow (Browse uses `ScrollView` today; the grid should
  move to `FlatList` with `getItemLayout` once real libraries exceed a few hundred items —
  tracked in LIMITATIONS).
- The library index is queried, not scanned, and every query is indexed on folder, date and
  favourite.
- Blur is never applied to scrolling rows, only to chrome (tab bar, panels), and Adaptive
  mode drops it entirely on old or power-saving devices.
