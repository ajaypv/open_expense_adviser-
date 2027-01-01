package com.expensetracker.app

import android.graphics.BitmapFactory
import android.util.Base64
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

/**
 * 100% offline on-device OCR plugin backed by Google ML Kit Text Recognition v2 (Latin script).
 * Accepts a base64-encoded image (JPEG/PNG) and returns the full extracted text plus line-level
 * bounding boxes so structured parsers (e.g. Dr. Trust body composition screenshots) can match
 * card labels to values accurately without any cloud upload.
 */
@CapacitorPlugin(name = "OnDeviceOcr")
class OnDeviceOcrPlugin : Plugin() {
    private val recognizer by lazy {
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    }

    @PluginMethod
    fun status(call: PluginCall) {
        call.resolve(JSObject().put("supported", true))
    }

    @PluginMethod
    fun recognizeBase64(call: PluginCall) {
        val raw = call.getString("base64")
        if (raw.isNullOrBlank()) {
            call.reject("Missing base64 image data.", "INVALID_IMAGE")
            return
        }
        val clean = raw.substringAfter("base64,", raw).trim()
        val bytes = try {
            Base64.decode(clean, Base64.DEFAULT)
        } catch (e: IllegalArgumentException) {
            call.reject("Invalid base64 image data.", "INVALID_BASE64", e)
            return
        }
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        if (bitmap == null) {
            call.reject("Could not decode image.", "DECODE_FAILED")
            return
        }

        val image = InputImage.fromBitmap(bitmap, 0)
        recognizer.process(image)
            .addOnSuccessListener { visionText ->
                val lines = JSArray()
                for (block in visionText.textBlocks) {
                    for (line in block.lines) {
                        val box = line.boundingBox
                        val item = JSObject().put("text", line.text)
                        if (box != null) {
                            item.put("left", box.left)
                                .put("top", box.top)
                                .put("right", box.right)
                                .put("bottom", box.bottom)
                        }
                        lines.put(item)
                    }
                }
                val result = JSObject()
                    .put("text", visionText.text)
                    .put("lines", lines)
                    .put("width", bitmap.width)
                    .put("height", bitmap.height)
                bitmap.recycle()
                call.resolve(result)
            }
            .addOnFailureListener { e ->
                bitmap.recycle()
                call.reject(e.message ?: "On-device OCR failed.", "OCR_FAILED", e)
            }
    }
}
