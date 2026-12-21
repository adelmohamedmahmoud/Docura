package com.docura.pdf

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileOutputStream

/**
 * DOCURA PDF engine.
 *
 * Rendering uses Android's built-in PdfRenderer: no third-party binary, no licence
 * to ship, and it runs entirely on device. It renders one page at a time, which is
 * exactly the contract the reader needs — a page bitmap at a requested scale, never
 * the whole document in memory.
 *
 * Each call opens the document, renders the requested page, and closes it again, so
 * a 300-page file costs the same memory as a 3-page one. The trade-off is a few
 * milliseconds of setup per page; the reader prefetches the next page.
 *
 * Not yet exercised on a device: this file has never been compiled or run (the
 * development machine has no Android SDK). Treat it as written, not verified.
 */
class DocuraPdfModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  override fun getName(): String = "DocuraPdf"

  private fun open(uriString: String): Pair<ParcelFileDescriptor, PdfRenderer> {
    val uri = Uri.parse(uriString)
    val descriptor = if (uri.scheme == "content") {
      context.contentResolver.openFileDescriptor(uri, "r")
        ?: throw IllegalStateException("Cannot open $uriString")
    } else {
      val file = File(uri.path ?: uriString)
      ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }
    return descriptor to PdfRenderer(descriptor)
  }

  @ReactMethod
  fun getPageCount(uri: String, promise: Promise) {
    try {
      val (descriptor, renderer) = open(uri)
      try {
        promise.resolve(renderer.pageCount)
      } finally {
        renderer.close()
        descriptor.close()
      }
    } catch (error: Throwable) {
      promise.reject("pdf_open_failed", error)
    }
  }

  /**
   * Renders one page to a PNG in the app's cache directory and returns its path,
   * pixel size and the page box in points (used for the reader's aspect ratio).
   */
  @ReactMethod
  fun renderPage(uri: String, index: Int, targetWidthPx: Int, promise: Promise) {
    var descriptor: ParcelFileDescriptor? = null
    var renderer: PdfRenderer? = null
    try {
      val opened = open(uri)
      descriptor = opened.first
      renderer = opened.second

      if (index < 0 || index >= renderer.pageCount) {
        promise.reject("pdf_page_out_of_range", "Page $index of ${renderer.pageCount}")
        return
      }

      renderer.openPage(index).use { page ->
        val width = targetWidthPx.coerceAtLeast(1)
        val height = (width.toFloat() * page.height / page.width).toInt().coerceAtLeast(1)

        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        // White matters: a transparent bitmap renders black text on black.
        bitmap.eraseColor(Color.WHITE)
        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

        val output = File(context.cacheDir, "docura-page-$index-${System.currentTimeMillis()}.png")
        FileOutputStream(output).use { stream ->
          bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)
        }
        bitmap.recycle()

        val result = Arguments.createMap()
        result.putString("path", "file://${output.absolutePath}")
        result.putInt("widthPx", width)
        result.putInt("heightPx", height)
        result.putInt("widthPt", page.width)
        result.putInt("heightPt", page.height)
        result.putInt("pageCount", renderer.pageCount)
        promise.resolve(result)
      }
    } catch (error: Throwable) {
      promise.reject("pdf_render_failed", error)
    } finally {
      renderer?.close()
      descriptor?.close()
    }
  }

  /**
   * Android's PdfRenderer cannot extract text. Text search and the OCR path need a
   * separate extractor, so this reports that honestly instead of returning "".
   */
  @ReactMethod
  fun getPageText(uri: String, index: Int, promise: Promise) {
    promise.reject("pdf_text_unsupported", "Text extraction is not implemented in this engine yet")
  }

  /** Clears rendered page bitmaps from the cache. */
  @ReactMethod
  fun clearCache(promise: Promise) {
    try {
      context.cacheDir.listFiles()
        ?.filter { it.name.startsWith("docura-page-") }
        ?.forEach { it.delete() }
      promise.resolve(true)
    } catch (error: Throwable) {
      promise.reject("pdf_cache_failed", error)
    }
  }
}
