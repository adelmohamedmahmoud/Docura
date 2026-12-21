# DOCURA roadmap

The owner approved nine additions on top of the original specification. Everything is in
scope; nothing is promised for a slice until it runs.

## Rule for every slice

**A slice is complete when it works end to end on a real device**, not when its screen is
drawn. No slice starts before the previous one is complete. Anything visible but not yet
running keeps the honest label ("غير متاح الآن" / "Not available yet").

## Build order

| # | Slice | Contains | Depends on |
| --- | --- | --- | --- |
| 1 | **Five screens** | Home, Browse, Tools, Favorites, Settings, Search — design system, navigation, glass modes, i18n/RTL, library logic, settings persistence | — (built) |
| 2 | **Core document engine** | Import picker (wired), share-target intake, PDF renderer (contract + reader UI built, native module missing), annotations | slice 1 |
| 3 | **Scanner** | Camera capture, edge detection, perspective correction, multi-page, PDF generation, Arabic + English OCR | slice 2 |
| 4 | **PDF toolkit** | Merge, split, extract, reorder, delete, rotate, compress to a target size, password, watermark, page numbers, headers/footers, extract text/images | slice 2 |
| 5 | **Conversion** | DOCX/PPTX/XLSX to and from PDF, images to PDF, PDF to text/DOCX, CSV and XLSX, office format upgrades | slice 4 |
| 6 | **Reading aids** | Read-aloud, tap-a-word translation, PDF form filling, finger signature | slice 2 |
| 7 | **Study and safety** | OCR over existing PDFs, trash with 30-day recovery, backup and restore of app data | slices 3, 4 |

## The nine additions, and what each one actually requires

1. **Share-target intake.** `ACTION_SEND` and `ACTION_SEND_MULTIPLE` filters are now in the
   manifest, plus `VIEW` filters so DOCURA can be chosen as the default PDF opener. The JS
   side must receive the intent URI on cold start and on resume, then run the same import
   path as the picker. *Built:* manifest filters. *Not built:* intent handling.
2. **Trash.** Deletes move the index row to a trashed state with a timestamp instead of
   removing it; a sweep purges rows older than 30 days; restore clears the timestamp; empty
   trash purges immediately. The file on disk is only removed when the user explicitly asks
   for that — the default keeps the original untouched. *Not built.*
3. **Compress to a target size.** Binary search over render quality and image downsampling
   until the output is under the requested bytes, with a floor: if the target cannot be
   reached at readable quality, say so and offer the smallest achievable size rather than
   shipping mush. *Not built.*
4. **Forms and signature.** AcroForm field detection and fill through the PDF engine, plus a
   finger-drawn signature stamped as an annotation and flattened on share. *Not built.*
5. **Read-aloud and translation.** Android TTS for read-aloud with the device's Arabic and
   English voices. Word translation needs either an on-device dictionary or an opt-in network
   call, which is addition 8's decision, so it stays opt-in and off by default. *Not built.*
6. **OCR over existing PDFs.** Render page, OCR, add a text layer. The honest problem: Arabic
   OCR commonly returns broken ligatures (lam-alef), presentation forms instead of base
   letters, and reversed word order on mixed lines. The plan is to normalise presentation
   forms and verify against real Arabic PDFs; where it fails the app shows the raw result with
   a clear warning instead of pretending the text is clean. *Not built, and not claimed until
   measured.*
7. **Never lose work.** Annotations keyed to a document identity that survives a move or
   rename (content hash plus size, not path), flattening into a shared copy without mutating
   the original, and a documented export and import of the app's own database and annotation
   files. *Not built.*
8. **On-device by default.** Every processing path is local. Any network call is a per-feature
   opt-in with a visible switch and a plain-language explanation; nothing is uploaded
   silently. Today the app has no network permission at all, which is the strongest form of
   this promise. *Built, by absence.*
9. **Slice discipline.** The table above is the contract.

## Where the work stands (handoff note)

- Slice 1 complete and verified in the JS layer: 6 screens, design system, glass engine,
  library logic, settings persistence, i18n/RTL. 22 unit tests green, typecheck clean.
- Slice 2 in progress: import picker wired (unverified on device), share-target manifest
  filters added, PDF engine contract written, reader screen built and verified against real
  rasterised pages for scroll, page counter, thumbnail rail, auto-hiding chrome and last-page
  restore.
- Open defect carried forward: an image-only page whose bitmap aspect differs slightly from
  the declared page box bleeds past the right edge in the web preview. Needs either a fix in
  the reader's image sizing or confirmation that it is a react-native-web-only artefact.
- Next action: implement `DocuraPdf` (page count, rendered page bitmap at a requested scale,
  text layer), register it in `MainApplication`, and point `pdfEngine.native.ts` at it. Then
  the annotation layer: model keyed by content hash, overlay in page-relative coordinates,
  undo/redo, flatten-on-share.

## What is verified today

Slice 1, on the JS layer only: see [TEST-RESULTS.md](TEST-RESULTS.md). Slice 2 onward is
blocked on a device build, because the PDF engine, the scanner and the converters are native
modules that cannot run in the preview harness.
