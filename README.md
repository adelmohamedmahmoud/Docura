# DOCURA

**Your documents. One beautiful space.**

A React Native + TypeScript document workspace for Android: reading, managing, converting,
scanning and organising documents in one Apple-grade interface, in Arabic and English with
full RTL.

## Status — be precise about this

This repository is a real application under construction, not a prototype and not a
finished product. What exists and is verified is listed below; what does not exist yet is
listed in [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

| Area | State |
| --- | --- |
| Design system (tokens, typography, spacing, radii, semantic colours, accent system) | Built |
| Liquid Glass engine — Standard / Liquid Glass / Adaptive, with capability fallbacks | Built, unit-tested |
| Navigation shell + floating glass tab bar | Built |
| Home, Browse (grid + list + multi-select), Tools, Favorites, Settings, Search | Built |
| Library state, filtering, sorting, Arabic-aware search, storage summary | Built, unit-tested |
| Settings persistence (MMKV on device, localStorage in preview) | Built |
| SQLite library index (schema + queries) | Written, not yet run on a device |
| PDF renderer, annotations, converters, scanner/OCR, Office preview | **Not built** — native engines pending (slice 2 onward) |
| Share-target intake, trash, compress-to-size, forms/signature, read-aloud, PDF OCR, backup | **Planned** — see [docs/ROADMAP.md](docs/ROADMAP.md) |
| Android APK | **Not built** — see [docs/BUILD.md](docs/BUILD.md) |

The Tools screen reads the native capability registry at runtime and labels every tool that
has no engine behind it as "not built yet". Nothing in the UI claims a feature that does not
work.

## Quick start

```bash
npm install
npm run typecheck     # strict TypeScript, no errors
npm test              # 22 unit tests over the pure logic
npm run preview       # browser preview of the real components (Vite + react-native-web)
```

The preview harness in `preview/` renders the **same** components Metro bundles for Android
through react-native-web, so UI review does not need a device. Only the navigation host
differs: React Navigation on device, a small state machine in the harness.

## Project layout

```
src/
  design/      tokens, theme builder, Liquid Glass resolver, theme provider
  components/  the UI kit (Glass, Text, Icon, Button, SearchField, FileTile, …)
  navigation/  tab bar, navigator, route types
  screens/     Home, Browse, Tools, Favorites, Settings, Search
  state/       Zustand stores (settings, library)
  data/        domain types, repository contract, SQLite + memory implementations
  services/    formatting, library queries, storage stats, native capability detection
  i18n/        Arabic + English copy deck
android/       complete Gradle project (application module, manifest, Kotlin entry points)
preview/       web preview harness (development only, not shipped)
tests/         node:test unit tests
docs/          architecture, build, design system, formats, limitations, test results
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — layers, data flow, decisions and why.
- [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) — every token, and how Liquid Glass resolves.
- [docs/BUILD.md](docs/BUILD.md) — how to build the APK, and what this machine was missing.
- [docs/FORMATS.md](docs/FORMATS.md) — supported formats matrix.
- [docs/LIMITATIONS.md](docs/LIMITATIONS.md) — what is not built, stated plainly.
- [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md) — what was run, and what it does not cover.
- [docs/EAS.md](docs/EAS.md) — assessment of a hosted build service.
- [docs/NATIVE-STATUS.md](docs/NATIVE-STATUS.md) — the native modules, and the honest fact that
  none of them has ever been compiled.
- [docs/ROADMAP.md](docs/ROADMAP.md) — the nine approved additions, the build order, and the
  slice rule: nothing is claimed until it runs on a device.

## Licence notes

Inter and IBM Plex Sans Arabic are bundled under the SIL Open Font License 1.1
(`assets/fonts/`). The icon set in `src/components/Icon.tsx` is original to this project.
