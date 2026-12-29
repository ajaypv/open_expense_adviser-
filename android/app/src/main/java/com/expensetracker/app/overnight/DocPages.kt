package com.expensetracker.app.overnight

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * Turns a document into page pictures the model can look at: a PDF is drawn page by page with Android's own PDF renderer, a photo is shrunk and
 * re-saved as a JPEG. Nothing here touches the model or the network.
 */
object DocPages {
    /** The most pages read from one document (each page takes a while on a phone). */
    const val MAX_PAGES = 4
    private const val LONG_SIDE = 1600

    fun pages(ctx: Context, bytes: ByteArray, mime: String): List<ByteArray> =
        if (mime.contains("pdf", ignoreCase = true)) fromPdf(ctx, bytes) else listOfNotNull(fromImage(bytes))

    private fun jpeg(b: Bitmap): ByteArray = ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.JPEG, 88, it) }.toByteArray()

    private fun fromImage(bytes: ByteArray): ByteArray? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        if (bounds.outWidth <= 0) return null
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= LONG_SIDE) sample *= 2
        val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return null
        return try { jpeg(bmp) } finally { bmp.recycle() }
    }

    private fun fromPdf(ctx: Context, bytes: ByteArray): List<ByteArray> {
        val tmp = File(ctx.cacheDir, "doc-read.pdf")
        tmp.writeBytes(bytes)
        val out = ArrayList<ByteArray>()
        try {
            ParcelFileDescriptor.open(tmp, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                PdfRenderer(fd).use { r ->
                    for (i in 0 until minOf(r.pageCount, MAX_PAGES)) {
                        r.openPage(i).use { p ->
                            val scale = LONG_SIDE.toFloat() / maxOf(p.width, p.height)
                            val bmp = Bitmap.createBitmap((p.width * scale).toInt().coerceAtLeast(1), (p.height * scale).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
                            Canvas(bmp).drawColor(Color.WHITE)
                            p.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            out.add(jpeg(bmp))
                            bmp.recycle()
                        }
                    }
                }
            }
        } finally {
            tmp.delete()
        }
        return out
    }

    /** How many pages the document really has, for the "page 2 of 5" line (a photo is one). */
    fun pageCount(ctx: Context, bytes: ByteArray, mime: String): Int {
        if (!mime.contains("pdf", ignoreCase = true)) return 1
        val tmp = File(ctx.cacheDir, "doc-count.pdf")
        tmp.writeBytes(bytes)
        return try { ParcelFileDescriptor.open(tmp, ParcelFileDescriptor.MODE_READ_ONLY).use { PdfRenderer(it).use { r -> r.pageCount } } } catch (e: Exception) { 0 } finally { tmp.delete() }
    }
}
