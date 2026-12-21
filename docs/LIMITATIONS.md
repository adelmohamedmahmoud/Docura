# Known limitations

Stated plainly, because a document app that overstates itself is worse than an incomplete
one.

## Not built yet

1. **PDF reader.** The reader screen exists: continuous vertical scrolling, fit/actual/zoom
   steps, a page counter, a thumbnail rail, and last-page restore through the library index.
   What is missing is the renderer behind it — `DocuraPdf` is not written, so on a device
   `openPdf` resolves to null and the reader is not reachable from the library yet. Search,
   table of contents, bookmarks and the annotation layer are also still missing.

   Correction to an earlier report: the "clipped invoice page" was not a defect in the reader.
   The fixture JPEG had its TOTAL line drawn past the image edge, so the crop was in the test
   document. The page was fixed and fit-to-width now checks out for portrait, landscape, narrow
   and image-only pages.

   Annotations: the model, the store, the overlay and persistence all exist and are
   unit-tested; highlights render in the right place on the page and survive a reload. Creating
   one by dragging is wired through PanResponder but has not been verified by real touch input,
   because the preview harness has no input automation. Flattening builds a correct draw plan;
   burning that plan into a shared copy is native and not built.
2. **Office preview.** DOCX/PPTX/XLSX files are indexed and listed but cannot be opened yet.
3. **Conversion centre.** Every conversion is declared in the UI and labelled "not built
   yet". Nothing converts.
4. **PDF toolkit.** Merge, split, compress, password, watermark, page numbers — all declared,
   all labelled unbuilt.
5. **Scanner and OCR.** No camera capture, edge detection, perspective correction or Arabic
   OCR.
6. **Import from the device.** The Storage Access Framework picker is not wired to the
   Import button yet; the library has no real files behind it in this build.
7. **Full-text search.** Search covers file names only; there is no content index.
8. **Biometric app lock.** The setting persists, but no authentication prompt is wired.
9. **Print and share.** Not implemented.
10. **The nine approved additions** — share-target intake (manifest filters exist, the intent
    is not handled yet), 30-day trash, compress to a target size, PDF form filling and finger
    signature, read-aloud and tap-to-translate, OCR over existing PDFs, annotation survival
    across moves plus backup/restore, and the on-device/opt-in network policy. All are planned
    in [ROADMAP.md](ROADMAP.md); none is claimed as working.

## Built but unverified on a device

- **SQLite repository.** The schema and queries are written; they have never run on an
  Android device because no APK could be built here.
- **Native blur.** `@react-native-community/blur` is wired for API 31+; only the CSS
  equivalent has been visually verified.
- **MMKV persistence.** The adapter has a web fallback that was exercised; the MMKV path was
  not.
- **Fonts.** Inter and IBM Plex Sans Arabic are bundled and the family names match the TTFs'
  internal names, but font rendering on Android has not been seen.

## Architectural debt

- Browse uses `ScrollView` for both grid and list. For libraries over a few hundred documents
  this should become `FlatList` with `getItemLayout`.
- The memory repository and the SQLite repository must be kept in step by hand; a shared
  contract test would catch drift.
- Multi-select's Move action has no destination picker yet.
