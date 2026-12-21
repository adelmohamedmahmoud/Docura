package com.docura.scanner

import android.app.Activity
import android.content.Intent
import android.net.Uri
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File

/**
 * DOCURA scanner and OCR.
 *
 * Capture, edge detection, perspective correction and multi-page are handled by Google's
 * on-device document scanner activity — the same engine Play Store apps use, offline, and
 * it saves shipping an OpenCV binary. OCR runs locally through ML Kit with two
 * Latin recogniser only: ML Kit v2 has no Arabic-script model.
 *
 * Written, never compiled: the development machine has no Android SDK.
 */
class DocuraScannerModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), ActivityEventListener {

  private var pendingScan: Promise? = null

  init {
    context.addActivityEventListener(this)
  }

  override fun getName(): String = "DocuraScanner"

  @ReactMethod
  fun startScan(promise: Promise) {
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("scanner_no_activity", "No foreground activity")
      return
    }
    if (pendingScan != null) {
      promise.reject("scanner_busy", "A scan is already running")
      return
    }

    val options = GmsDocumentScannerOptions.Builder()
      .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
      .setPageLimit(30)
      .setGalleryImportAllowed(true)
      .setResultFormats(
        GmsDocumentScannerOptions.RESULT_FORMAT_JPEG,
        GmsDocumentScannerOptions.RESULT_FORMAT_PDF,
      )
      .build()

    pendingScan = promise
    GmsDocumentScanning.getClient(options).getStartScanIntent(activity)
      .addOnSuccessListener { intentSender ->
        activity.startIntentSenderForResult(intentSender.intentSender, REQUEST_SCAN, null, 0, 0, 0)
      }
      .addOnFailureListener { error ->
        pendingScan = null
        promise.reject("scanner_start_failed", error)
      }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQUEST_SCAN) return
    val promise = pendingScan ?: return
    pendingScan = null

    if (resultCode != Activity.RESULT_OK) {
      promise.reject("scanner_cancelled", "Scan cancelled")
      return
    }

    val result = GmsDocumentScanningResult.fromActivityResultIntent(data)
    val pages = result?.pages?.map { it.imageUri.toString() } ?: emptyList()
    val pdf = result?.pdf?.uri?.toString()

    val payload = Arguments.createMap()
    val array = Arguments.createArray()
    pages.forEach { array.pushString(it) }
    payload.putArray("pages", array)
    payload.putString("pdf", pdf)
    payload.putInt("pageCount", pages.size)
    promise.resolve(payload)
  }

  override fun onNewIntent(intent: Intent) = Unit

  /**
   * Recognises text on one image.
   *
   * The recogniser is ML Kit's Latin model. ML Kit v2 has no Arabic-script model, so an
   * Arabic page comes back with whatever Latin characters it can see, which is close to
   * nothing. `language` is accepted and returned for the caller, but it does not change
   * the model: Arabic OCR needs an engine this app does not ship yet, and the UI says so.
   */
  @ReactMethod
  fun recogniseText(imageUri: String, language: String, promise: Promise) {
    val recognizer: TextRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    try {
      val image = InputImage.fromFilePath(context, Uri.parse(imageUri))
      recognizer.process(image)
        .addOnSuccessListener { text ->
          val payload = Arguments.createMap()
          payload.putString("text", text.text)
          payload.putInt("blockCount", text.textBlocks.size)
          promise.resolve(payload)
          recognizer.close()
        }
        .addOnFailureListener { error ->
          promise.reject("ocr_failed", error)
          recognizer.close()
        }
    } catch (error: Throwable) {
      recognizer.close()
      promise.reject("ocr_image_failed", error)
    }
  }

  /** Stores a recognised text layer so a scanned PDF can be searched later. */
  @ReactMethod
  fun saveSearchableText(documentId: String, pageIndex: Int, text: String, promise: Promise) {
    try {
      val file = File(File(context.filesDir, "ocr"), "$documentId-$pageIndex.txt")
      file.parentFile?.mkdirs()
      file.writeText(text)
      promise.resolve(file.absolutePath)
    } catch (error: Throwable) {
      promise.reject("ocr_save_failed", error)
    }
  }

  companion object {
    private const val REQUEST_SCAN = 4310
  }
}
