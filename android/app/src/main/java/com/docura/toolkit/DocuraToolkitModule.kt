package com.docura.toolkit

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.tom_roush.pdfbox.multipdf.PDFMergerUtility
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.encryption.AccessPermission
import com.tom_roush.pdfbox.pdmodel.encryption.StandardProtectionPolicy
import com.tom_roush.pdfbox.pdmodel.font.PDType1Font
import com.tom_roush.pdfbox.pdmodel.font.Standard14Fonts
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.pdmodel.graphics.image.LosslessFactory
import com.tom_roush.pdfbox.util.PDFBoxResourceLoader
import java.io.File
import java.io.FileOutputStream
import org.json.JSONArray

/**
 * DOCURA PDF toolkit.
 *
 * Page-level editing runs on PDFBox-Android: merge, extract, delete, rotate, password,
 * watermark and page numbers are all real operations on the document model.
 *
 * Compression to a target size rasterises each page at a scale derived from the quality
 * the planner chose, then rebuilds the PDF from those bitmaps. That is honest about what
 * it is: text stops being selectable in a compressed copy, so the caller must tell the
 * user, and the original is never touched.
 *
 * Written, never compiled: the development machine has no Android SDK.
 */
class DocuraToolkitModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  private var folderPromise: Promise? = null
  private val pickFolderCode = 7412

  /** The folder picker is a system activity, so its answer arrives here, not inline. */
  private val folderListener: ActivityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity?, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != pickFolderCode) return
      val promise = folderPromise ?: return
      folderPromise = null
      val tree = data?.data
      if (resultCode != Activity.RESULT_OK || tree == null) {
        promise.reject("toolkit_cancelled", "No folder was chosen")
        return
      }
      try {
        // Keep the grant across restarts and reboots; without this the uri dies with the process.
        context.contentResolver.takePersistableUriPermission(
          tree,
          Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
        )
        val result = Arguments.createMap()
        result.putString("uri", tree.toString())
        result.putString("name", displayNameFor(tree))
        promise.resolve(result)
      } catch (error: Throwable) {
        promise.reject("toolkit_permission", error)
      }
    }
  }

  init {
    PDFBoxResourceLoader.init(context)
    context.addActivityEventListener(folderListener)
  }

  /** The folder's own name, so the sheet can show where files will land. */
  private fun displayNameFor(tree: Uri): String {
    val name = DocumentsContract.getTreeDocumentId(tree).substringAfterLast(':')
    return name.ifEmpty { "Downloads" }
  }

  override fun getName(): String = "DocuraToolkit"

  override fun invalidate() {
    context.removeActivityEventListener(folderListener)
    super.invalidate()
  }

  private fun outFile(name: String): File =
    File(context.cacheDir, "docura-$name-${System.currentTimeMillis()}.pdf")

  private fun open(uri: String): PDDocument =
    context.contentResolver.openInputStream(Uri.parse(uri))!!.use { PDDocument.load(it) }

  /**
   * Merges in the order the user chose. PDFMergerUtility keeps each source document's
   * resources intact, which a naive page copy loses.
   */
  @ReactMethod
  fun merge(uris: ReadableArray, promise: Promise) {
    try {
      val merger = PDFMergerUtility()
      for (index in 0 until uris.size()) {
        val uri = uris.getString(index) ?: continue
        context.contentResolver.openInputStream(Uri.parse(uri))!!.use { merger.addSource(it) }
      }
      val output = outFile("merged")
      merger.destinationFileName = output.absolutePath
      merger.mergeDocuments(null)
      promise.resolve(output.absolutePath)
    } catch (error: Throwable) {
      promise.reject("toolkit_merge_failed", error)
    }
  }

  /** Extracts the given 0-based pages, in the order given, into a new document. */
  @ReactMethod
  fun extractPages(uri: String, pages: ReadableArray, promise: Promise) {
    try {
      open(uri).use { source ->
        PDDocument().use { target ->
          for (index in 0 until pages.size()) {
            val pageIndex = pages.getInt(index)
            if (pageIndex in 0 until source.numberOfPages) target.importPage(source.getPage(pageIndex))
          }
          val output = outFile("extract")
          target.save(output)
          promise.resolve(output.absolutePath)
        }
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_extract_failed", error)
    }
  }

  @ReactMethod
  fun deletePages(uri: String, pages: ReadableArray, promise: Promise) {
    try {
      open(uri).use { document ->
        val remove = (0 until pages.size()).map { pages.getInt(it) }.sortedDescending()
        for (index in remove) {
          if (index in 0 until document.numberOfPages && document.numberOfPages > 1) {
            document.removePage(index)
          }
        }
        val output = outFile("deleted")
        document.save(output)
        promise.resolve(output.absolutePath)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_delete_failed", error)
    }
  }

  @ReactMethod
  fun rotatePages(uri: String, pages: ReadableArray, degrees: Int, promise: Promise) {
    try {
      open(uri).use { document ->
        for (index in 0 until pages.size()) {
          val pageIndex = pages.getInt(index)
          if (pageIndex in 0 until document.numberOfPages) {
            val page = document.getPage(pageIndex)
            page.rotation = (page.rotation + degrees) % 360
          }
        }
        val output = outFile("rotated")
        document.save(output)
        promise.resolve(output.absolutePath)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_rotate_failed", error)
    }
  }

  @ReactMethod
  fun protect(uri: String, userPassword: String, ownerPassword: String, promise: Promise) {
    try {
      open(uri).use { document ->
        val permission = AccessPermission().apply { canPrint = true }
        val policy = StandardProtectionPolicy(ownerPassword, userPassword, permission).apply {
          encryptionKeyLength = 128
        }
        document.protect(policy)
        val output = outFile("protected")
        document.save(output)
        promise.resolve(output.absolutePath)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_protect_failed", error)
    }
  }

  /** Stamps a diagonal watermark and/or page numbers on every page. */
  @ReactMethod
  fun stamp(uri: String, watermark: String, addPageNumbers: Boolean, promise: Promise) {
    try {
      open(uri).use { document ->
        document.pages.forEachIndexed { index, page ->
          PDPageContentStream(document, page, PDPageContentStream.AppendMode.APPEND, true, true).use { stream ->
            val width = page.mediaBox.width
            val height = page.mediaBox.height

            if (watermark.isNotEmpty()) {
              stream.setNonStrokingColor(160, 160, 160)
              stream.beginText()
              stream.setFont(PDType1Font.HELVETICA_BOLD, 42f)
              stream.setTextMatrix(com.tom_roush.pdfbox.util.Matrix.getRotateInstance(Math.toRadians(45.0), 40f, height / 2))
              stream.showText(watermark)
              stream.endText()
            }

            if (addPageNumbers) {
              stream.setNonStrokingColor(90, 90, 90)
              stream.beginText()
              stream.setFont(PDType1Font.HELVETICA, 10f)
              stream.newLineAtOffset(width - 70, 24f)
              stream.showText("${index + 1} / ${document.numberOfPages}")
              stream.endText()
            }
          }
        }
        val output = outFile("stamped")
        document.save(output)
        promise.resolve(output.absolutePath)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_stamp_failed", error)
    }
  }

  /**
   * Compresses by rasterising. `scale` comes from the planner: 1.0 keeps full size,
   * lower values shrink each page bitmap. Returns the real output size so the caller can
   * compare it with the target and step down if it missed.
   */
  @ReactMethod
  fun compress(uri: String, scale: Double, quality: Int, promise: Promise) {
    var descriptor: ParcelFileDescriptor? = null
    var renderer: PdfRenderer? = null
    try {
      descriptor = context.contentResolver.openFileDescriptor(Uri.parse(uri), "r")
      renderer = PdfRenderer(descriptor!!)

      PDDocument().use { document ->
        for (index in 0 until renderer.pageCount) {
          renderer.openPage(index).use { page ->
            val width = (page.width * scale).toInt().coerceAtLeast(120)
            val height = (page.height * scale).toInt().coerceAtLeast(120)
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            bitmap.eraseColor(Color.WHITE)
            page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

            val newPage = PDPage().apply {
              mediaBox = com.tom_roush.pdfbox.pdmodel.common.PDRectangle(width.toFloat(), height.toFloat())
            }
            document.addPage(newPage)

            val image = LosslessFactory.createFromImage(document, bitmap)
            PDPageContentStream(document, newPage).use { stream ->
              stream.drawImage(image, 0f, 0f, width.toFloat(), height.toFloat())
            }
            bitmap.recycle()
          }
        }

        val output = outFile("compressed")
        document.save(output)
        val result = Arguments.createMap()
        result.putString("path", output.absolutePath)
        result.putInt("sizeBytes", output.length().toInt())
        promise.resolve(result)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_compress_failed", error)
    } finally {
      renderer?.close()
      descriptor?.close()
    }
  }

  /** Builds a PDF from images, one page each, sized to the image. */
  @ReactMethod
  fun imagesToPdf(uris: ReadableArray, promise: Promise) {
    try {
      PDDocument().use { document ->
        for (index in 0 until uris.size()) {
          val uri = uris.getString(index) ?: continue
          val bitmap = context.contentResolver.openInputStream(Uri.parse(uri))!!.use {
            android.graphics.BitmapFactory.decodeStream(it)
          }
          val page = PDPage().apply {
            mediaBox = com.tom_roush.pdfbox.pdmodel.common.PDRectangle(bitmap.width.toFloat(), bitmap.height.toFloat())
          }
          document.addPage(page)
          val image = LosslessFactory.createFromImage(document, bitmap)
          PDPageContentStream(document, page).use { stream ->
            stream.drawImage(image, 0f, 0f, bitmap.width.toFloat(), bitmap.height.toFloat())
          }
          bitmap.recycle()
        }
        val output = outFile("images")
        document.save(output)
        promise.resolve(output.absolutePath)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_images_failed", error)
    }
  }

  /** Text to PDF, Latin only for now: Arabic needs a font with shaping. */
  @ReactMethod
  fun textToPdf(text: String, promise: Promise) {
    try {
      PDDocument().use { document ->
        val page = PDPage()
        document.addPage(page)
        PDPageContentStream(document, page).use { stream ->
          stream.beginText()
          stream.setFont(PDType1Font.HELVETICA, 12f)
          stream.newLineAtOffset(56f, page.mediaBox.height - 64f)
          text.split("\n").forEach { line ->
            stream.showText(line.take(90))
            stream.newLineAtOffset(0f, -16f)
          }
          stream.endText()
        }
        val output = outFile("text")
        document.save(output)
        promise.resolve(output.absolutePath)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_text_failed", error)
    }
  }


  /**
   * Extracts every page's text in reading order. Returns the joined text and the page
   * count so the caller can tell "empty document" from "no text layer" (a scan).
   */
  @ReactMethod
  fun pdfToText(uri: String, promise: Promise) {
    try {
      open(uri).use { document ->
        val stripper = PDFTextStripper()
        stripper.sortByPosition = true
        val text = stripper.getText(document)
        val result = Arguments.createMap()
        result.putString("text", text)
        result.putInt("pageCount", document.numberOfPages)
        result.putBoolean("empty", text.isBlank())
        promise.resolve(result)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_text_extract_failed", error)
    }
  }

  /**
   * Renders each page to a PNG at `scale` times its natural size and returns the file
   * paths in page order. One page at a time: a 300-page file costs one bitmap, not 300.
   */
  @ReactMethod
  fun pdfToImages(uri: String, scale: Double, promise: Promise) {
    var descriptor: ParcelFileDescriptor? = null
    var renderer: PdfRenderer? = null
    try {
      descriptor = context.contentResolver.openFileDescriptor(Uri.parse(uri), "r")
      renderer = PdfRenderer(descriptor!!)
      val paths = Arguments.createArray()

      for (index in 0 until renderer.pageCount) {
        renderer.openPage(index).use { page ->
          val width = (page.width * scale).toInt().coerceIn(120, 5000)
          val height = (page.height * scale).toInt().coerceIn(120, 5000)
          val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
          bitmap.eraseColor(Color.WHITE)
          page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

          val file = File(context.cacheDir, "docura-page-$index-${System.currentTimeMillis()}.png")
          FileOutputStream(file).use { stream ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)
          }
          bitmap.recycle()
          paths.pushString(file.absolutePath)
        }
      }

      promise.resolve(paths)
    } catch (error: Throwable) {
      promise.reject("toolkit_image_export_failed", error)
    } finally {
      renderer?.close()
      descriptor?.close()
    }
  }

  /**
   * Burns the annotation draw plan into a new copy of the document. The plan is built in
   * page-relative coordinates by the TypeScript layer (tested there); this only maps
   * them onto the page and draws. The original file is never modified.
   *
   * Text notes use a standard PDF font, which cannot shape Arabic script. The caller is
   * told this before flattening; there is no silent fallback.
   */
  @ReactMethod
  fun burnAnnotations(uri: String, opsJson: String, promise: Promise) {
    try {
      open(uri).use { document ->
        val ops = JSONArray(opsJson)
        val streams = HashMap<Int, PDPageContentStream>()

        try {
          for (index in 0 until ops.length()) {
            val op = ops.getJSONObject(index)
            val pageIndex = op.getInt("page")
            if (pageIndex < 0 || pageIndex >= document.numberOfPages) continue
            val page = document.getPage(pageIndex)
            val box = page.mediaBox
            val pageWidth = box.width
            val pageHeight = box.height

            val stream = streams.getOrPut(pageIndex) {
              PDPageContentStream(document, page, PDPageContentStream.AppendMode.APPEND, true, true)
            }
            val color = parseColor(op.optString("color", "#000000"))
            val opacity = op.optDouble("opacity", 1.0).toFloat().coerceIn(0f, 1f)

            when (op.getString("type")) {
              "rect" -> {
                val rect = op.getJSONObject("rect")
                val x = (rect.getDouble("x") * pageWidth).toFloat()
                val w = (rect.getDouble("w") * pageWidth).toFloat()
                val h = (rect.getDouble("h") * pageHeight).toFloat()
                val y = (pageHeight - rect.getDouble("y") * pageHeight - h).toFloat()
                stream.setNonStrokingColor(color[0], color[1], color[2])
                stream.setStrokingColor(color[0], color[1], color[2])
                // PDFBox-Android has no alpha state helper; rects are drawn solid at the
                // plan's colour, which the plan already lightens for highlights.
                stream.addRect(x, y, w, h)
                stream.fill()
              }
              "stroke" -> {
                val points = op.getJSONArray("points")
                if (points.length() > 1) {
                  val width = op.optDouble("width", 2.0).toFloat() * (pageWidth / 390f)
                  stream.setStrokingColor(color[0], color[1], color[2])
                  stream.setLineWidth(width.coerceAtLeast(0.4f))
                  stream.setLineCapStyle(1)
                  stream.setLineJoinStyle(1)
                  for (i in 0 until points.length()) {
                    val point = points.getJSONObject(i)
                    val px = (point.getDouble("x") * pageWidth).toFloat()
                    val py = (pageHeight - point.getDouble("y") * pageHeight).toFloat()
                    if (i == 0) stream.moveTo(px, py) else stream.lineTo(px, py)
                  }
                  stream.stroke()
                }
              }
              "text" -> {
                val at = op.getJSONObject("at")
                val px = (at.getDouble("x") * pageWidth).toFloat()
                val py = (pageHeight - at.getDouble("y") * pageHeight).toFloat()
                val size = (pageHeight * 0.018).toFloat().coerceAtLeast(6f)
                stream.beginText()
                stream.setNonStrokingColor(color[0], color[1], color[2])
                stream.setFont(PDType1Font(Standard14Fonts.FontName.HELVETICA), size)
                stream.newLineAtOffset(px, py - size)
                stream.showText(op.getString("text"))
                stream.endText()
              }
            }
          }
        } finally {
          streams.values.forEach { it.close() }
        }

        val output = outFile("annotated")
        document.save(output)
        val result = Arguments.createMap()
        result.putString("path", output.absolutePath)
        result.putInt("sizeBytes", output.length().toInt())
        promise.resolve(result)
      }
    } catch (error: Throwable) {
      promise.reject("toolkit_burn_failed", error)
    }
  }

  /** `#RRGGBB` to float RGB, defaulting to black rather than throwing mid-draw. */
  private fun parseColor(hex: String): FloatArray {
    val cleaned = hex.removePrefix("#")
    if (cleaned.length != 6) return floatArrayOf(0f, 0f, 0f)
    return try {
      floatArrayOf(
        cleaned.substring(0, 2).toInt(16) / 255f,
        cleaned.substring(2, 4).toInt(16) / 255f,
        cleaned.substring(4, 6).toInt(16) / 255f,
      )
    } catch (error: NumberFormatException) {
      floatArrayOf(0f, 0f, 0f)
    }
  }


  /**
   * Hands a finished file to another app through the system share sheet.
   *
   * Android will not share a `file://` path with another app, so the file is exposed
   * through this app's FileProvider and shared as a `content://` URI with a one-shot
   * read grant. Only the cache directory is exposed; the user's documents never are.
   */
  @ReactMethod
  fun shareFile(path: String, mimeType: String, title: String, promise: Promise) {
    val activity = currentActivity
    if (activity == null) {
      promise.reject("toolkit_no_activity", "No foreground activity")
      return
    }
    try {
      val file = File(path)
      if (!file.exists()) {
        promise.reject("toolkit_missing_file", "Nothing to share at that path")
        return
      }
      val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.docura.files", file)
      val intent = Intent(Intent.ACTION_SEND).apply {
        type = mimeType
        putExtra(Intent.EXTRA_STREAM, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      activity.startActivity(Intent.createChooser(intent, title))
      promise.resolve(uri.toString())
    } catch (error: Throwable) {
      promise.reject("toolkit_share_failed", error)
    }
  }


  /**
   * Saves a file into the phone's public Downloads folder, with no share sheet.
   *
   * Android 10 and newer: MediaStore's Downloads collection, which needs no permission and
   * shows the file in the Downloads app and in any file manager. Older versions: the public
   * Downloads directory, which does need WRITE_EXTERNAL_STORAGE, so the permission is asked
   * only here, only at the moment of saving, and the call reports exactly what it did.
   */
  @ReactMethod
  fun saveToDownloads(path: String, fileName: String, mimeType: String, treeUri: String, promise: Promise) {
    val context = reactApplicationContext
    try {
      val source = File(path)
      if (!source.exists()) {
        promise.reject("toolkit_missing_file", "Nothing to save at that path")
        return
      }
      if (treeUri.isNotEmpty()) {
        saveIntoTree(source, fileName, mimeType, treeUri, promise)
        return
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val values = ContentValues().apply {
          put(MediaStore.Downloads.DISPLAY_NAME, fileName)
          put(MediaStore.Downloads.MIME_TYPE, mimeType)
          put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val resolver = context.contentResolver
        val target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
          ?: throw IllegalStateException("The Downloads collection refused the file")
        resolver.openOutputStream(target).use { output ->
          requireNotNull(output) { "The Downloads collection opened no stream" }
          source.inputStream().use { input -> input.copyTo(output) }
        }
        values.clear()
        values.put(MediaStore.Downloads.IS_PENDING, 0)
        resolver.update(target, values, null, null)
        val result = Arguments.createMap()
        result.putString("fileName", fileName)
        result.putDouble("sizeBytes", source.length().toDouble())
        result.putString("location", "Downloads")
        promise.resolve(result)
        return
      }

      if (context.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) !=
        PackageManager.PERMISSION_GRANTED
      ) {
        promise.reject(
          "toolkit_permission",
          "Saving to Downloads on Android 9 and older needs storage permission",
        )
        return
      }
      @Suppress("DEPRECATION")
      val directory = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
      if (!directory.exists()) directory.mkdirs()
      val target = File(directory, fileName)
      source.inputStream().use { input -> target.outputStream().use { output -> input.copyTo(output) } }
      val result = Arguments.createMap()
      result.putString("fileName", fileName)
      result.putDouble("sizeBytes", target.length().toDouble())
      result.putString("location", directory.absolutePath)
      promise.resolve(result)
    } catch (error: Throwable) {
      promise.reject("toolkit_download_failed", error)
    }
  }

  /** Writes into a folder the user picked, through the permission that folder's uri carries. */
  private fun saveIntoTree(source: File, fileName: String, mimeType: String, treeUri: String, promise: Promise) {
    try {
      val resolver = context.contentResolver
      val tree = Uri.parse(treeUri)
      if (!hasTreePermission(tree)) {
        promise.reject("toolkit_folder_lost", "The chosen folder is no longer accessible")
        return
      }
      val parent = DocumentsContract.buildDocumentUriUsingTree(
        tree,
        DocumentsContract.getTreeDocumentId(tree),
      )
      val created = DocumentsContract.createDocument(resolver, parent, mimeType, fileName)
        ?: throw IllegalStateException("The chosen folder refused the file")
      resolver.openOutputStream(created).use { output ->
        requireNotNull(output) { "The chosen folder opened no stream" }
        source.inputStream().use { input -> input.copyTo(output) }
      }
      val result = Arguments.createMap()
      result.putString("fileName", fileName)
      result.putDouble("sizeBytes", source.length().toDouble())
      result.putString("location", displayNameFor(tree))
      result.putString("uri", created.toString())
      promise.resolve(result)
    } catch (error: Throwable) {
      promise.reject("toolkit_download_failed", error)
    }
  }

  private fun hasTreePermission(tree: Uri): Boolean {
    val granted = context.contentResolver.persistedUriPermissions
    return granted.any { it.uri == tree && it.isWritePermission && it.isReadPermission }
  }

  @ReactMethod
  fun pickDownloadFolder(promise: Promise) {
    val activity = currentActivity
    if (activity == null) {
      promise.reject("toolkit_no_activity", "The folder picker needs a visible screen")
      return
    }
    if (folderPromise != null) {
      promise.reject("toolkit_busy", "A folder picker is already open")
      return
    }
    folderPromise = promise
    try {
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
        addFlags(
          Intent.FLAG_GRANT_READ_URI_PERMISSION or
            Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
        )
      }
      activity.startActivityForResult(intent, pickFolderCode)
    } catch (error: Throwable) {
      folderPromise = null
      promise.reject("toolkit_picker_failed", error)
    }
  }

  @ReactMethod
  fun downloadFolderUsable(treeUri: String, promise: Promise) {
    try {
      promise.resolve(hasTreePermission(Uri.parse(treeUri)))
    } catch (error: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun forgetDownloadFolder(treeUri: String, promise: Promise) {
    try {
      val tree = Uri.parse(treeUri)
      context.contentResolver.releasePersistableUriPermission(
        tree,
        Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
      )
      promise.resolve(true)
    } catch (error: Throwable) {
      // Losing a grant that is already gone is not a failure the caller can act on.
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun getPageCount(uri: String, promise: Promise) {
    try {
      open(uri).use { document -> promise.resolve(document.numberOfPages) }
    } catch (error: Throwable) {
      promise.reject("toolkit_count_failed", error)
    }
  }
}
