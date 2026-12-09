package com.meatdairytimer.app

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

class ClockDialView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    private var progress: Float = 1f
    private var arcColor: Int = Color.parseColor("#475569")

    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 22f
        color = Color.parseColor("#1E293B")
    }

    private val progressPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 22f
        strokeCap = Paint.Cap.ROUND
        color = arcColor
    }

    private val minorTickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 3f
        color = Color.parseColor("#334155")
    }

    private val majorTickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 5f
        color = Color.parseColor("#64748B")
    }

    private val arcRect = RectF()

    fun setDialState(ratio: Float, colorHex: String) {
        progress = ratio.coerceIn(0f, 1f)
        arcColor = Color.parseColor(colorHex)
        progressPaint.color = arcColor
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val cx = width / 2f
        val cy = height / 2f
        val radius = min(cx, cy) - 24f

        // 60 clock tick marks
        val outerR = radius + 16f
        for (i in 0 until 60) {
            val angle = Math.toRadians((i * 6).toDouble())
            val isMajor = i % 5 == 0
            val innerR = if (isMajor) radius + 4f else radius + 9f
            val x1 = (cx + innerR * cos(angle)).toFloat()
            val y1 = (cy + innerR * sin(angle)).toFloat()
            val x2 = (cx + outerR * cos(angle)).toFloat()
            val y2 = (cy + outerR * sin(angle)).toFloat()
            canvas.drawLine(x1, y1, x2, y2, if (isMajor) majorTickPaint else minorTickPaint)
        }

        // Ring track
        val ringR = radius - 14f
        arcRect.set(cx - ringR, cy - ringR, cx + ringR, cy + ringR)
        canvas.drawOval(arcRect, trackPaint)

        // Progress arc
        if (progress > 0f) {
            canvas.drawArc(arcRect, -90f, 360f * progress, false, progressPaint)
        }
    }
}
