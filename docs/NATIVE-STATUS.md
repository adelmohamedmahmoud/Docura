# Native code status — written, never compiled

This machine has **no JDK compiler, no Android SDK and no Gradle**, so not one line of the
Kotlin below has ever been compiled or run. It is written as a real implementation against
real APIs, not as a placeholder, but it is unverified until a build proves it.

Nothing in the UI claims these features work. The capability registry
(`src/services/nativeBridge.ts`) reports a module as available only when it is actually
registered in the running binary, so a build without them shows "غير متاح الآن" and never a
button that fails.

## Exact inventory

| File | Lines | Public methods (JS names) | Backed by |
| --- | --- | --- | --- |
| `android/app/src/main/java/com/docura/pdf/DocuraPdfModule.kt` | 134 | `getPageCount`, `renderPage`, `getPageText` (rejects on purpose), `clearCache` | Android `PdfRenderer` |
| `android/app/src/main/java/com/docura/pdf/DocuraPdfPackage.kt` | 14 | — | ReactPackage registration |
| `android/app/src/main/java/com/docura/toolkit/DocuraToolkitModule.kt` | 475 | `merge`, `extractPages`, `deletePages`, `rotatePages`, `protect`, `stamp`, `compress`, `imagesToPdf`, `textToPdf`, `pdfToText`, `pdfToImages`, `burnAnnotations`, `getPageCount` | PDFBox-Android + `PdfRenderer` |
| `android/app/src/main/java/com/docura/toolkit/DocuraToolkitPackage.kt` | 13 | — | ReactPackage registration |
| `android/app/src/main/java/com/docura/scanner/DocuraScannerModule.kt` | 146 | `startScan`, `recogniseText`, `saveSearchableText` | ML Kit document scanner, ML Kit text recognition (Latin + Arabic) |
| `android/app/src/main/java/com/docura/scanner/DocuraScannerPackage.kt` | 13 | — | ReactPackage registration |
| `android/app/src/main/java/com/docura/MainApplication.kt` | 44 | — | Registers all three packages |
| `android/app/src/main/java/com/docura/MainActivity.kt` | 20 | — | Hosts the scanner activity result |

Total: **859 lines of Kotlin, none of it compiled.**

The JavaScript side that calls it is typechecked and unit-tested where it can be:
`src/services/nativeToolkit.ts`, `src/services/nativeScanner.ts`, `src/services/flattenService.ts`,
`src/services/compressRunner.ts`, `src/services/conversion.ts`. Every one of them throws a named
error instead of calling into a missing module.

## Known risks, stated up front

1. **Imports and API surface.** `GmsDocumentScannerOptions`, `PDFMergerUtility`, `Standard14Fonts`
   and the ML Kit recognisers are written from their documented APIs. The document scanner
   package name is the most likely compile failure.
2. **`compress` loses text.** Rasterising rebuilds the PDF from bitmaps, so text stops being
   selectable in the compressed copy. The UI says so, and the original is never modified.
3. **`textToPdf` is Latin only.** Arabic needs an embedded shaping font; `PDType1Font` cannot do
   it. Real limitation, not a placeholder.
4. **Burn-in has no alpha.** This PDFBox version exposes no alpha state, so a highlight flattens
   solid in the plan's (already lightened) colour.
5. **Burn-in text cannot shape Arabic.** Notes are drawn with Helvetica; an Arabic note would
   flatten to garbage. `flattenReadiness` warns before that can happen.
6. **`startScan` holds a Promise across an Activity result.** If the process dies mid-scan the
   promise is lost; a real build should persist the request.
7. **Cache growth.** Rendered pages and exports land in the cache directory; `clearCache` exists
   but nothing calls it on a schedule yet.
8. **`getPageText` on `DocuraPdf` rejects on purpose.** `PdfRenderer` cannot extract text;
   whole-document extraction lives in the toolkit.

## What a device test must cover, in this order

1. `./gradlew assembleDebug` compiles with no errors. Nothing else can be trusted before this.
2. App launches, library lists files, and the capability registry shows which engines registered.
3. Open a PDF: page count, first page render, scroll, zoom, and a 200+ page file without an OOM.
4. Annotate: highlight, ink, note, signature, erase, undo, then reopen the document and confirm
   the marks came back.
5. Flatten and share: the copy shows the marks, the original is unchanged, and an Arabic note
   triggers the warning rather than a broken file.
6. Toolkit: merge two files, extract pages, rotate, protect with a password, compress to a target
   and compare the real output size with the estimate.
7. Scanner: scan three pages, confirm perspective correction, then OCR one Arabic page and one
   English page.
8. Then, and only then, the features can be described as working.


## Save to Downloads (added this session, never compiled)

`DocuraToolkitModule.saveToDownloads(path, fileName, mimeType)` writes a file into the phone's
public Downloads collection.

- Android 10+ (API 29): `MediaStore.Downloads` insert with `IS_PENDING`, stream copy, then the
  row is published. No permission is involved.
- Android 9 and older: `Environment.getExternalStoragePublicDirectory(DIRECTORY_DOWNLOADS)`.
  This path needs `WRITE_EXTERNAL_STORAGE`, declared in the manifest with `maxSdkVersion="28"`.
  **Gap:** the module currently rejects with `toolkit_permission` when the permission is absent
  instead of showing the system request. The in-place request (`ActivityCompat.requestPermissions`
  plus a pending-promise holder) is not written yet, so on those versions the save fails with the
  reason rather than asking. That is the next thing to finish here.
- Neither path has been compiled or run. The TypeScript side (`downloadOriginal`,
  `downloadFlattened`) and the sheet are wired and rendered, but a save that succeeds on a device
  is unverified.

## Download destination (folder picker)

Written, never compiled. There is no Android SDK on this machine, so none of the Kotlin below
has been built, run, or tested on a device.

- `pickDownloadFolder()` launches `ACTION_OPEN_DOCUMENT_TREE`, and on the result calls
  `takePersistableUriPermission` with read and write flags, so the choice survives process
  death and reboot. The answer comes back through an `ActivityEventListener`, not inline.
- `downloadFolderUsable(uri)` answers whether the stored tree still has a persisted read+write
  grant. A revoked or deleted folder answers false.
- `forgetDownloadFolder(uri)` releases the grant when the user goes back to Downloads.
- `saveToDownloads(path, name, mime, treeUri)`: with a tree uri it creates the document with
  `DocumentsContract.createDocument` inside that tree; with an empty tree uri it keeps the
  existing path (MediaStore Downloads on API 29+, public Downloads directory plus
  `WRITE_EXTERNAL_STORAGE` on older versions). One method, one file path, both destinations.
- The decision to fall back is pure TypeScript (`src/services/downloadTarget.ts`, tested):
  a stored folder whose grant is gone resolves to Downloads and the UI says so.

Not verified on a device: the picker's own UI, the persisted grant surviving a reboot, writing
into a user-chosen tree, and the release path. The preview harness shows the sheet and its
destination row with seeded state only.
