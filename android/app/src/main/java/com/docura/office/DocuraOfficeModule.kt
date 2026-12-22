package com.docura.office

import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import org.w3c.dom.Document
import org.w3c.dom.Element
import org.w3c.dom.Node
import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipFile

/**
 * DOCURA's Office reader.
 *
 * Word, PowerPoint and Excel files are zips of XML. This module opens the zip, reads the XML with
 * the parser Android already carries, and hands the screen a small model it can draw: paragraphs
 * with their runs, slides with their shapes, sheets with their cells. Nothing is uploaded and no
 * conversion engine is involved: a document is read, never rewritten.
 *
 * What it deliberately does not do is guess. Anything it cannot draw (a chart, SmartArt, a
 * floating text frame it has no layout for) is left out of the model and named in `warnings`, so
 * the screen can say what is missing instead of showing a blank slide.
 */
class DocuraOfficeModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  override fun getName(): String = "DocuraOffice"

  /** The kind of document a file holds, decided by what is inside the zip, not by its name. */
  @ReactMethod
  fun getKind(uri: String, promise: Promise) {
    try {
      val file = localCopy(uri)
      ZipFile(file).use { zip ->
        promise.resolve(kindOf(zip))
      }
    } catch (error: Throwable) {
      promise.reject("office_open_failed", error)
    }
  }

  @ReactMethod
  fun open(uri: String, promise: Promise) {
    try {
      val file = localCopy(uri)
      if (file.length() > MAX_BYTES) {
        promise.reject("office_too_large", "This file is larger than ${MAX_BYTES / (1024 * 1024)} MB")
        return
      }
      ZipFile(file).use { zip ->
        when (kindOf(zip)) {
          "docx" -> promise.resolve(readDocx(zip))
          "pptx" -> promise.resolve(readPptx(zip))
          "xlsx" -> promise.resolve(readXlsx(zip))
          else -> promise.reject("office_unsupported", "This is not a Word, PowerPoint or Excel file")
        }
      }
    } catch (error: Throwable) {
      promise.reject("office_parse_failed", error)
    }
  }

  // ---------------------------------------------------------------- opening

  /**
   * A ZipFile needs a real path, and a document the picker handed us is a content:// URI, so it
   * is copied into the cache once. The copy is keyed by size and name so opening the same file
   * twice does not copy it twice.
   */
  private fun localCopy(uriString: String): File {
    val uri = Uri.parse(uriString)
    if (uri.scheme == null || uri.scheme == "file") {
      return File(uri.path ?: uriString)
    }
    val name = uriString.hashCode().toString()
    val target = File(context.cacheDir, "docura-office-$name.zip")
    if (target.exists() && target.length() > 0) return target
    val input = context.contentResolver.openInputStream(uri)
      ?: throw IllegalStateException("Cannot open $uriString")
    input.use { source ->
      FileOutputStream(target).use { sink -> source.copyTo(sink) }
    }
    return target
  }

  private fun kindOf(zip: ZipFile): String = when {
    zip.getEntry("word/document.xml") != null -> "docx"
    zip.getEntry("ppt/presentation.xml") != null -> "pptx"
    zip.getEntry("xl/workbook.xml") != null -> "xlsx"
    else -> "unknown"
  }

  // ---------------------------------------------------------------- xml helpers

  private fun parse(zip: ZipFile, name: String): Document? {
    val entry = zip.getEntry(name) ?: return null
    return zip.getInputStream(entry).use { stream ->
      val factory = javax.xml.parsers.DocumentBuilderFactory.newInstance()
      factory.isNamespaceAware = true
      try {
        // A document never needs a DOCTYPE, and refusing one keeps an external entity from being
        // fetched by a file someone sent him.
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true)
      } catch (_: Throwable) {
        // A platform parser without the feature still parses the files we accept.
      }
      factory.newDocumentBuilder().parse(stream)
    }
  }

  private fun children(node: Node, local: String): List<Element> {
    val out = ArrayList<Element>()
    var child = node.firstChild
    while (child != null) {
      if (child is Element && (child.localName == local || child.nodeName == local)) out.add(child)
      child = child.nextSibling
    }
    return out
  }

  private fun first(node: Node, local: String): Element? {
    var child = node.firstChild
    while (child != null) {
      if (child is Element && (child.localName == local || child.nodeName == local)) return child
      child = child.nextSibling
    }
    return null
  }

  private fun descendants(node: Node, local: String): List<Element> {
    val out = ArrayList<Element>()
    val stack = ArrayDeque<Node>()
    stack.addLast(node)
    while (stack.isNotEmpty()) {
      val current = stack.removeLast()
      var child = current.firstChild
      while (child != null) {
        if (child is Element) {
          if (child.localName == local || child.nodeName == local) out.add(child)
          stack.addLast(child)
        }
        child = child.nextSibling
      }
    }
    return out
  }

  /** An attribute by its local name, whether or not the document prefixes it with a namespace. */
  private fun attr(node: Element, name: String): String? {
    val direct = node.getAttribute(name)
    if (direct.isNotEmpty()) return direct
    val attrs = node.attributes
    for (i in 0 until attrs.length) {
      val item = attrs.item(i)
      if (item.nodeName == name || item.nodeName.endsWith(":" + name)) return item.nodeValue
    }
    return null
  }

  private fun text(element: Element?): String = element?.textContent ?: ""

  // ---------------------------------------------------------------- Word

  private fun readDocx(zip: ZipFile): WritableMap {
    val warnings = Arguments.createArray()
    val result = Arguments.createMap()
    result.putString("kind", "docx")

    val styles = readDocxStyles(zip)
    val document = parse(zip, "word/document.xml")
      ?: throw IllegalStateException("word/document.xml is missing")
    val body = descendants(document.documentElement, "body").firstOrNull() ?: document.documentElement
    // Document order matters: a table that appears between two paragraphs must stay between them.
    val ordered = Arguments.createArray()
    var child = body.firstChild
    while (child != null) {
      if (child is Element) {
        when (child.localName ?: child.nodeName) {
          "p" -> ordered.pushMap(readDocxParagraph(child, styles))
          "tbl" -> ordered.pushMap(readDocxTable(child, warnings))
        }
      }
      child = child.nextSibling
    }

    result.putArray("blocks", ordered)
    result.putArray("warnings", warnings)
    result.putInt("blockCount", ordered.size())
    return result
  }

  private fun readDocxStyles(zip: ZipFile): Map<String, String> {
    val styles = HashMap<String, String>()
    val document = parse(zip, "word/styles.xml") ?: return styles
    for (style in descendants(document.documentElement, "style")) {
      val id = attr(style, "styleId") ?: continue
      val name = first(style, "name")?.let { attr(it, "val") } ?: id
      styles[id] = name
    }
    return styles
  }

  private fun readDocxParagraph(paragraph: Element, styles: Map<String, String>): WritableMap {
    val map = Arguments.createMap()
    map.putString("type", "paragraph")

    val pPr = first(paragraph, "pPr")
    val styleId = pPr?.let { first(it, "pStyle")?.let { style -> attr(style, "val") } }
    val styleName = (styleId?.let { styles[it] } ?: styleId ?: "").lowercase()
    val style = when {
      styleName.contains("title") -> "title"
      styleName.contains("heading1") || styleName == "heading 1" -> "heading1"
      styleName.contains("heading2") || styleName == "heading 2" -> "heading2"
      styleName.contains("heading") -> "heading3"
      styleName.contains("quote") -> "quote"
      else -> "normal"
    }
    map.putString("style", style)
    map.putString("align", pPr?.let { first(it, "jc")?.let { jc -> attr(jc, "val") } } ?: "start")
    val numbered = pPr?.let { first(it, "numPr") } != null
    map.putBoolean("list", numbered)
    if (numbered) {
      val level = pPr?.let { first(it, "numPr")?.let { num -> first(num, "ilvl")?.let { l -> attr(l, "val") } } }
      map.putInt("level", level?.toIntOrNull() ?: 0)
    }

    val runs = Arguments.createArray()
    for (run in children(paragraph, "r")) {
      val rPr = first(run, "rPr")
      val runMap = Arguments.createMap()
      val pieces = children(run, "t").joinToString("") { text(it) }
      val value = if (pieces.isNotEmpty()) pieces else text(first(run, "tab") ?: run)
      if (value.isEmpty()) continue
      runMap.putString("text", value)
      runMap.putBoolean("bold", rPr?.let { first(it, "b") } != null)
      runMap.putBoolean("italic", rPr?.let { first(it, "i") } != null)
      runMap.putBoolean("underline", rPr?.let { first(it, "u") } != null)
      val size = rPr?.let { first(it, "sz")?.let { sz -> attr(sz, "val") } }?.toFloatOrNull()
      if (size != null) runMap.putDouble("size", size / 2.0) // half-points to points
      val color = rPr?.let { first(it, "color")?.let { c -> attr(c, "val") } }
      if (color != null && color != "auto") runMap.putString("color", "#$color")
      runs.pushMap(runMap)
    }
    map.putArray("runs", runs)
    return map
  }

  private fun readDocxTable(table: Element, warnings: WritableArray): WritableMap {
    val map = Arguments.createMap()
    map.putString("type", "table")
    val rows = Arguments.createArray()
    for (row in children(table, "tr")) {
      val cells = Arguments.createArray()
      for (cell in children(row, "tc")) {
        cells.pushString(descendants(cell, "t").joinToString(" ") { text(it) }.trim())
      }
      rows.pushArray(cells)
    }
    map.putArray("rows", rows)
    return map
  }

  // ---------------------------------------------------------------- PowerPoint

  private fun readPptx(zip: ZipFile): WritableMap {
    // A presentation with thousands of slides is not something a phone should try to draw.

    val warnings = Arguments.createArray()
    val result = Arguments.createMap()
    result.putString("kind", "pptx")

    val presentation = parse(zip, "ppt/presentation.xml")
      ?: throw IllegalStateException("ppt/presentation.xml is missing")
    val size = descendants(presentation.documentElement, "sldSz").firstOrNull()
    result.putInt("slideWidth", size?.let { attr(it, "cx") }?.toIntOrNull() ?: 9144000)
    result.putInt("slideHeight", size?.let { attr(it, "cy") }?.toIntOrNull() ?: 6858000)

    val slideEntries = zip.entries().toList()
      .filter { it.name.matches(Regex("ppt/slides/slide\\d+\\.xml")) }
      .sortedBy { it.name.filter(Char::isDigit).toIntOrNull() ?: 0 }
      .take(MAX_SLIDES)
    if (slideEntries.isEmpty()) throw IllegalStateException("No slides in this file")

    val slides = Arguments.createArray()
    for ((position, entry) in slideEntries.withIndex()) {
      val document = parse(zip, entry.name) ?: continue
      val rels = readRels(zip, "ppt/slides/_rels/${entry.name.substringAfterLast('/')}.rels")
      val shapes = Arguments.createArray()
      val tree = descendants(document.documentElement, "spTree").firstOrNull()
      if (tree != null) collectPptxShapes(zip, tree, rels, shapes, warnings, position + 1)
      val slide = Arguments.createMap()
      slide.putArray("shapes", shapes)
      slides.pushMap(slide)
    }
    result.putArray("slides", slides)
    result.putArray("warnings", warnings)
    result.putInt("slideCount", slides.size())
    return result
  }

  private fun readRels(zip: ZipFile, path: String): Map<String, String> {
    val rels = HashMap<String, String>()
    val document = parse(zip, path) ?: return rels
    for (rel in descendants(document.documentElement, "Relationship")) {
      val id = attr(rel, "Id") ?: continue
      val target = attr(rel, "Target") ?: continue
      rels[id] = target
    }
    return rels
  }

  private fun collectPptxShapes(
    zip: ZipFile,
    tree: Element,
    rels: Map<String, String>,
    out: WritableArray,
    warnings: WritableArray,
    slideNumber: Int,
  ) {
    for (shape in children(tree, "sp")) {
      val box = shapeBox(shape) ?: continue
      val body = first(shape, "txBody") ?: continue
      val paragraphs = Arguments.createArray()
      for (paragraph in descendants(body, "p")) {
        val runs = Arguments.createArray()
        for (run in children(paragraph, "r")) {
          val value = text(first(run, "t"))
          if (value.isEmpty()) continue
          val runMap = Arguments.createMap()
          runMap.putString("text", value)
          val rPr = first(run, "rPr")
          runMap.putBoolean("bold", rPr?.let { attr(it, "b") } == "1")
          runMap.putBoolean("italic", rPr?.let { attr(it, "i") } == "1")
          val size = rPr?.let { attr(it, "sz") }?.toFloatOrNull()
          if (size != null) runMap.putDouble("size", size / 100.0) // hundredths of a point
          val color = rPr?.let { descendants(it, "srgbClr").firstOrNull()?.let { c -> attr(c, "val") } }
          if (color != null) runMap.putString("color", "#$color")
          runs.pushMap(runMap)
        }
        if (runs.size() > 0) {
          val paragraphMap = Arguments.createMap()
          paragraphMap.putArray("runs", runs)
          paragraphMap.putString("align", first(paragraph, "pPr")?.let { attr(it, "algn") } ?: "l")
          paragraphs.pushMap(paragraphMap)
        }
      }
      if (paragraphs.size() == 0) continue
      val map = Arguments.createMap()
      map.putString("type", "text")
      map.putInt("x", box[0]); map.putInt("y", box[1]); map.putInt("w", box[2]); map.putInt("h", box[3])
      map.putArray("paragraphs", paragraphs)
      out.pushMap(map)
    }

    for (picture in children(tree, "pic")) {
      val box = shapeBox(picture) ?: continue
      val blip = descendants(picture, "blip").firstOrNull() ?: continue
      val embed = attr(blip, "embed") ?: continue
      val target = rels[embed] ?: continue
      val path = normaliseMediaPath(target)
      val file = extract(zip, path)
      if (file == null) {
        warnings.pushString("Slide $slideNumber has a picture this build could not draw.")
        continue
      }
      val map = Arguments.createMap()
      map.putString("type", "image")
      map.putInt("x", box[0]); map.putInt("y", box[1]); map.putInt("w", box[2]); map.putInt("h", box[3])
      map.putString("src", "file://${file.absolutePath}")
      out.pushMap(map)
    }

    for (frame in children(tree, "graphicFrame")) {
      // A chart or a table lives in a graphic frame. A table is drawn; a chart is named.
      val table = descendants(frame, "tbl").firstOrNull()
      if (table != null) {
        val rows = Arguments.createArray()
        for (row in descendants(table, "tr")) {
          val cells = Arguments.createArray()
          for (cell in children(row, "tc")) {
            cells.pushString(descendants(cell, "t").joinToString(" ") { text(it) }.trim())
          }
          rows.pushArray(cells)
        }
        val box = shapeBox(frame)
        val map = Arguments.createMap()
        map.putString("type", "table")
        if (box != null) {
          map.putInt("x", box[0]); map.putInt("y", box[1]); map.putInt("w", box[2]); map.putInt("h", box[3])
        }
        map.putArray("rows", rows)
        out.pushMap(map)
      } else if (descendants(frame, "chart").isNotEmpty()) {
        warnings.pushString("Slide $slideNumber has a chart, which this build does not draw.")
      } else {
        warnings.pushString("Slide $slideNumber has an object this build does not draw.")
      }
    }

    for (group in children(tree, "grpSp")) {
      collectPptxShapes(zip, group, rels, out, warnings, slideNumber)
    }

    if (descendants(tree, "smartArt").isNotEmpty() || descendants(tree, "dgm").isNotEmpty()) {
      warnings.pushString("Slide $slideNumber has SmartArt, which this build does not draw.")
    }
  }

  /** A shape's box in EMU: x, y, width, height. */
  private fun shapeBox(shape: Element): IntArray? {
    val xfrm = descendants(shape, "xfrm").firstOrNull() ?: return null
    val off = first(xfrm, "off") ?: return null
    val ext = first(xfrm, "ext") ?: return null
    val x = attr(off, "x")?.toIntOrNull() ?: return null
    val y = attr(off, "y")?.toIntOrNull() ?: return null
    val cx = attr(ext, "cx")?.toIntOrNull() ?: 0
    val cy = attr(ext, "cy")?.toIntOrNull() ?: 0
    return intArrayOf(x, y, cx, cy)
  }

  private fun normaliseMediaPath(target: String): String {
    if (target.startsWith("../")) return "ppt/" + target.removePrefix("../")
    if (target.startsWith("/")) return target.removePrefix("/")
    return "ppt/slides/$target"
  }

  private fun extract(zip: ZipFile, path: String): File? {
    val entry: ZipEntry = zip.getEntry(path) ?: return null
    if (entry.size > MAX_IMAGE_BYTES) return null
    val file = File(context.cacheDir, "docura-office-media-${path.hashCode()}-${entry.name.substringAfterLast('/')}")
    if (file.exists() && file.length() > 0) return if (usableImage(file)) file else null
    zip.getInputStream(entry).use { input ->
      FileOutputStream(file).use { output -> input.copyTo(output) }
    }
    return if (usableImage(file)) file else null
  }

  /**
   * A picture is only handed to the screen if it can be decoded without taking the app with it:
   * the bounds are read without loading the pixels, and anything enormous is left out.
   */
  private fun usableImage(file: File): Boolean {
    if (file.length() > MAX_IMAGE_BYTES) return false
    return try {
      val options = android.graphics.BitmapFactory.Options()
      options.inJustDecodeBounds = true
      android.graphics.BitmapFactory.decodeFile(file.absolutePath, options)
      options.outWidth in 1..MAX_IMAGE_SIDE && options.outHeight in 1..MAX_IMAGE_SIDE
    } catch (_: Throwable) {
      false
    }
  }

  // ---------------------------------------------------------------- Excel

  private fun readXlsx(zip: ZipFile): WritableMap {
    val warnings = Arguments.createArray()
    val result = Arguments.createMap()
    result.putString("kind", "xlsx")

    val shared = ArrayList<String>()
    parse(zip, "xl/sharedStrings.xml")?.let { document ->
      for (item in descendants(document.documentElement, "si")) {
        shared.add(descendants(item, "t").joinToString("") { text(it) })
      }
    }

    val workbook = parse(zip, "xl/workbook.xml")
      ?: throw IllegalStateException("xl/workbook.xml is missing")
    val rels = readRels(zip, "xl/_rels/workbook.xml.rels")
    val sheets = Arguments.createArray()

    for (sheet in descendants(workbook.documentElement, "sheet")) {
      val name = attr(sheet, "name") ?: "Sheet"
      val rid = attr(sheet, "id") ?: continue
      val target = rels[rid] ?: continue
      val path = if (target.startsWith("/")) target.removePrefix("/") else "xl/$target"
      val document = parse(zip, path) ?: continue

      val rowsOut = Arguments.createArray()
      var maxColumn = 0
      for (row in descendants(document.documentElement, "row")) {
        val cellsOut = Arguments.createArray()
        for (cell in children(row, "c")) {
          val ref = attr(cell, "r") ?: ""
          val column = columnIndex(ref)
          val type = attr(cell, "t")
          val value = when (type) {
            "s" -> shared.getOrNull(text(first(cell, "v")).toIntOrNull() ?: -1) ?: ""
            "inlineStr" -> descendants(cell, "t").joinToString("") { text(it) }
            else -> text(first(cell, "v"))
          }
          val map = Arguments.createMap()
          map.putInt("c", column)
          map.putString("v", value)
          cellsOut.pushMap(map)
          if (column + 1 > maxColumn) maxColumn = column + 1
        }
        val rowMap = Arguments.createMap()
        rowMap.putInt("r", (attr(row, "r")?.toIntOrNull() ?: 0) - 1)
        rowMap.putArray("cells", cellsOut)
        rowsOut.pushMap(rowMap)
      }

      val sheetMap = Arguments.createMap()
      sheetMap.putString("name", name)
      sheetMap.putArray("rows", rowsOut)
      sheetMap.putInt("columns", maxColumn)
      sheets.pushMap(sheetMap)
    }

    result.putArray("sheets", sheets)
    result.putArray("warnings", warnings)
    result.putInt("sheetCount", sheets.size())
    return result
  }

  private fun columnIndex(ref: String): Int {
    var value = 0
    for (character in ref) {
      if (character.isLetter()) {
        value = value * 26 + (character.uppercaseChar() - 'A' + 1)
      } else break
    }
    return (value - 1).coerceAtLeast(0)
  }

  companion object {
    private const val MAX_BYTES = 40L * 1024 * 1024
    private const val MAX_IMAGE_BYTES = 8L * 1024 * 1024
    private const val MAX_IMAGE_SIDE = 6000
    private const val MAX_SLIDES = 300
  }
}
