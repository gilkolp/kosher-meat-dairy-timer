package com.meatdairytimer.app

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.CountDownTimer
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var clockDial: ClockDialView
    private lateinit var tvSubtitle: TextView
    private lateinit var tvStatusPill: TextView
    private lateinit var tvCountdown: TextView
    private lateinit var tvMealSub: TextView
    private lateinit var tvFinishTime: TextView
    private lateinit var tvAlarmEcho: TextView
    private lateinit var tvChickenBadge: TextView
    private lateinit var tvChickenSub: TextView
    private lateinit var tvBeefBadge: TextView
    private lateinit var tvBeefSub: TextView
    private lateinit var tvOffsetBadge: TextView
    private lateinit var alarmBanner: LinearLayout
    private lateinit var panelEditTimes: LinearLayout
    private lateinit var btnTurnOffTimer: Button

    private lateinit var etChickenHours: EditText
    private lateinit var etChickenMins: EditText
    private lateinit var etBeefHours: EditText
    private lateinit var etBeefMins: EditText
    private lateinit var etCustomHours: EditText
    private lateinit var etCustomMins: EditText
    private lateinit var etCustomSecs: EditText

    private var offsetMinutes: Int = 0
    private var countDownTimer: CountDownTimer? = null
    private lateinit var offsetButtons: List<Pair<Button, Int>>

    private val alarmStoppedReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            showIdleUi()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        clockDial = findViewById(R.id.clockDial)
        tvSubtitle = findViewById(R.id.tvSubtitle)
        tvStatusPill = findViewById(R.id.tvStatusPill)
        tvCountdown = findViewById(R.id.tvCountdown)
        tvMealSub = findViewById(R.id.tvMealSub)
        tvFinishTime = findViewById(R.id.tvFinishTime)
        tvAlarmEcho = findViewById(R.id.tvAlarmEcho)
        tvChickenBadge = findViewById(R.id.tvChickenBadge)
        tvChickenSub = findViewById(R.id.tvChickenSub)
        tvBeefBadge = findViewById(R.id.tvBeefBadge)
        tvBeefSub = findViewById(R.id.tvBeefSub)
        tvOffsetBadge = findViewById(R.id.tvOffsetBadge)
        alarmBanner = findViewById(R.id.alarmBanner)
        panelEditTimes = findViewById(R.id.panelEditTimes)
        btnTurnOffTimer = findViewById(R.id.btnTurnOffTimer)

        etChickenHours = findViewById(R.id.etChickenHours)
        etChickenMins = findViewById(R.id.etChickenMins)
        etBeefHours = findViewById(R.id.etBeefHours)
        etBeefMins = findViewById(R.id.etBeefMins)
        etCustomHours = findViewById(R.id.etCustomHours)
        etCustomMins = findViewById(R.id.etCustomMins)
        etCustomSecs = findViewById(R.id.etCustomSecs)

        setupAutoSelect(
            etChickenHours, etChickenMins,
            etBeefHours, etBeefMins,
            etCustomHours, etCustomMins, etCustomSecs
        )

        offsetButtons = listOf(
            findViewById<Button>(R.id.btnOffset0) to 0,
            findViewById<Button>(R.id.btnOffset15) to 15,
            findViewById<Button>(R.id.btnOffset30) to 30,
            findViewById<Button>(R.id.btnOffset60) to 60
        )

        val adConfig = MobileAds.getRequestConfiguration().toBuilder()
            .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G)
            .build()
        MobileAds.setRequestConfiguration(adConfig)
        MobileAds.initialize(this) {}
        findViewById<AdView>(R.id.adView)?.loadAd(AdRequest.Builder().build())

        requestNotificationPermissionIfNeeded()
        refreshMealCardsText()

        findViewById<LinearLayout>(R.id.cardChicken).setOnClickListener {
            val mins = TimerPrefs.getChickenMinutes(this)
            startWaitTimer(mins * 60_000L, "chicken", "עוף (${formatDuration(mins)})")
        }

        findViewById<LinearLayout>(R.id.cardBeef).setOnClickListener {
            val mins = TimerPrefs.getBeefMinutes(this)
            startWaitTimer(mins * 60_000L, "beef", "בקר (${formatDuration(mins)})")
        }

        findViewById<Button>(R.id.btnToggleEditTimes).setOnClickListener {
            panelEditTimes.visibility =
                if (panelEditTimes.visibility == View.VISIBLE) View.GONE else View.VISIBLE
        }

        findViewById<Button>(R.id.btnSaveMealTimes).setOnClickListener {
            val ch = (etChickenHours.text.toString().toIntOrNull() ?: 0).coerceIn(0, 24)
            val cm = (etChickenMins.text.toString().toIntOrNull() ?: 0).coerceIn(0, 59)
            val bh = (etBeefHours.text.toString().toIntOrNull() ?: 0).coerceIn(0, 24)
            val bm = (etBeefMins.text.toString().toIntOrNull() ?: 0).coerceIn(0, 59)

            val chickenTotal = (ch * 60 + cm).coerceAtLeast(1)
            val beefTotal = (bh * 60 + bm).coerceAtLeast(1)

            TimerPrefs.saveMealDurations(this, chickenTotal, beefTotal)
            refreshMealCardsText()
            panelEditTimes.visibility = View.GONE
            Toast.makeText(this, "זמני עוף ובקר נשמרו", Toast.LENGTH_SHORT).show()
        }

        findViewById<Button>(R.id.btnCustomStart).setOnClickListener {
            val h = etCustomHours.text.toString().toLongOrNull() ?: 0L
            val m = etCustomMins.text.toString().toLongOrNull() ?: 0L
            val s = etCustomSecs.text.toString().toLongOrNull() ?: 0L
            val totalMs = ((h * 3600L) + (m * 60L) + s) * 1000L
            if (totalMs > 0L) {
                panelEditTimes.visibility = View.GONE
                startWaitTimer(totalMs, "custom", "זמן מותאם")
            }
        }

        offsetButtons.forEach { (btn, mins) ->
            btn.setOnClickListener {
                offsetMinutes = mins
                updateOffsetButtonsUi()
            }
        }
        updateOffsetButtonsUi()

        btnTurnOffTimer.setOnClickListener {
            turnOffTimerAndAlarm()
        }

        findViewById<Button>(R.id.btnBannerStop).setOnClickListener {
            turnOffTimerAndAlarm()
        }

        findViewById<Button>(R.id.btnBannerSnooze).setOnClickListener {
            stopAlarmServiceOnly()
            alarmBanner.visibility = View.GONE
            startWaitTimer(5 * 60_000L, "custom", "נודניק (5 דק׳)")
        }
    }

    override fun onStart() {
        super.onStart()
        val filter = IntentFilter(AlarmService.ACTION_STOPPED_BROADCAST)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(alarmStoppedReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(alarmStoppedReceiver, filter)
        }
    }

    override fun onStop() {
        super.onStop()
        try {
            unregisterReceiver(alarmStoppedReceiver)
        } catch (_: Exception) {
        }
    }

    override fun onResume() {
        super.onResume()
        val endMs = TimerPrefs.getEndTimeMs(this)
        val totalMs = TimerPrefs.getTotalMs(this)
        val mealType = TimerPrefs.getMealType(this)
        val label = TimerPrefs.getLabel(this)
        val ringing = AlarmService.isRinging || TimerPrefs.isRinging(this)

        when {
            ringing -> showDoneUi(endMs, label)
            endMs > System.currentTimeMillis() -> showRunningUi(endMs, totalMs, mealType, label)
            endMs > 0L && endMs <= System.currentTimeMillis() -> {
                // Timer finished while app was closed, keep finish time visible
                showDoneUi(endMs, label)
            }
            else -> showIdleUi()
        }
    }

    private fun setupAutoSelect(vararg edits: EditText) {
        edits.forEach { et ->
            et.setSelectAllOnFocus(true)
            et.setOnFocusChangeListener { _, hasFocus ->
                if (hasFocus) {
                    et.post { et.selectAll() }
                }
            }
            et.setOnClickListener {
                et.selectAll()
            }
        }
    }

    private fun refreshMealCardsText() {
        val cMin = TimerPrefs.getChickenMinutes(this)
        val bMin = TimerPrefs.getBeefMinutes(this)
        etChickenHours.setText((cMin / 60).toString())
        etChickenMins.setText((cMin % 60).toString())
        etBeefHours.setText((bMin / 60).toString())
        etBeefMins.setText((bMin % 60).toString())

        val cText = formatDuration(cMin)
        val bText = formatDuration(bMin)
        tvChickenBadge.text = cText
        tvChickenSub.text = "התחל ספירה של $cText"
        tvBeefBadge.text = bText
        tvBeefSub.text = "התחל ספירה של $bText"
    }

    private fun formatDuration(totalMinutes: Int): String {
        val h = totalMinutes / 60
        val m = totalMinutes % 60
        return when {
            h > 0 && m > 0 -> "$h ש׳ ו-$m דק׳"
            h > 0 -> "$h שעות"
            else -> "$m דק׳"
        }
    }

    private fun updateOffsetButtonsUi() {
        offsetButtons.forEach { (btn, mins) ->
            val selected = mins == offsetMinutes
            btn.backgroundTintList = ColorStateList.valueOf(
                Color.parseColor(if (selected) "#D97706" else "#1E293B")
            )
            btn.setTextColor(Color.parseColor(if (selected) "#FFFFFF" else "#CBD5E1"))
        }
        tvOffsetBadge.text = if (offsetMinutes == 0) "התחלה מעכשיו" else "סיום לפני $offsetMinutes דק׳"
    }

    private fun startWaitTimer(durationMs: Long, mealType: String, label: String) {
        stopAlarmServiceOnly()
        TimerPrefs.clearLastFinished(this)
        alarmBanner.visibility = View.GONE

        val offsetMs = if (mealType == "custom") 0L else offsetMinutes * 60_000L
        val endMs = System.currentTimeMillis() + durationMs - offsetMs

        if (endMs <= System.currentTimeMillis()) {
            TimerPrefs.saveRunningTimer(this, System.currentTimeMillis(), durationMs, mealType, label)
            TimerPrefs.setRinging(this, true)
            AlarmScheduler.schedule(this, System.currentTimeMillis() + 300L, label)
            showDoneUi(System.currentTimeMillis(), label)
            return
        }

        TimerPrefs.saveRunningTimer(this, endMs, durationMs, mealType, label)
        AlarmScheduler.schedule(this, endMs, label)
        showRunningUi(endMs, durationMs, mealType, label)
    }

    private fun stopAlarmServiceOnly() {
        val stopIntent = Intent(this, AlarmService::class.java).apply {
            action = AlarmService.ACTION_STOP
        }
        stopService(stopIntent)
        AlarmService.isRinging = false
    }

    private fun turnOffTimerAndAlarm() {
        countDownTimer?.cancel()
        AlarmScheduler.cancel(this)
        stopAlarmServiceOnly()
        TimerPrefs.clearTimer(this)
        alarmBanner.visibility = View.GONE
        showIdleUi()
    }

    private fun formatHebrewDateTime(ts: Long): String {
        val fmt = SimpleDateFormat("EEEE, dd.MM.yyyy בשעה HH:mm", Locale("he", "IL"))
        return fmt.format(Date(ts))
    }

    private fun showRunningUi(endMs: Long, totalMs: Long, mealType: String, label: String) {
        countDownTimer?.cancel()
        alarmBanner.visibility = View.GONE
        btnTurnOffTimer.visibility = View.VISIBLE

        val dialColor = when (mealType) {
            "chicken" -> "#F59E0B"
            "beef" -> "#F43F5E"
            else -> "#6366F1"
        }

        tvStatusPill.text = "בשרי כרגע"
        tvStatusPill.setTextColor(Color.parseColor("#FDA4AF"))
        tvMealSub.text = "ממתין — $label"
        tvSubtitle.text = "הספירה פעילה ברקע גם כשהאפליקציה סגורה"

        tvFinishTime.text = formatHebrewDateTime(endMs)
        tvFinishTime.setTextColor(Color.parseColor("#FCD34D"))

        val safeTotal = totalMs.coerceAtLeast(1L)
        val remaining = (endMs - System.currentTimeMillis()).coerceAtLeast(0L)

        countDownTimer = object : CountDownTimer(remaining, 500L) {
            override fun onTick(millisUntilFinished: Long) {
                val totalSec = millisUntilFinished / 1000L
                val hrs = totalSec / 3600L
                val mins = (totalSec % 3600L) / 60L
                val secs = totalSec % 60L
                tvCountdown.text = String.format(Locale.US, "%02d:%02d:%02d", hrs, mins, secs)
                clockDial.setDialState(millisUntilFinished.toFloat() / safeTotal.toFloat(), dialColor)
            }

            override fun onFinish() {
                showDoneUi(endMs, label)
            }
        }.start()
    }

    private fun showDoneUi(endMs: Long, label: String) {
        countDownTimer?.cancel()
        tvCountdown.text = "00:00:00"
        tvStatusPill.text = "מותר חלבי!"
        tvStatusPill.setTextColor(Color.parseColor("#6EE7B7"))
        tvMealSub.text = "סיימת להמתין — $label"
        tvSubtitle.text = "השעון צלצל — לחץ על עצור צלצול"
        tvAlarmEcho.text = "סיימת להמתין אחרי $label"

        val finishedAt = if (endMs > 0L) endMs else System.currentTimeMillis()
        TimerPrefs.saveLastFinished(this, finishedAt, label)
        tvFinishTime.text = if (endMs > 0L) {
            "הסתיים ב-${formatHebrewDateTime(endMs)}"
        } else {
            "הסתיים כעת — מותר חלבי!"
        }
        tvFinishTime.setTextColor(Color.parseColor("#6EE7B7"))

        clockDial.setDialState(1f, "#10B981")
        alarmBanner.visibility = View.VISIBLE
        btnTurnOffTimer.visibility = View.GONE
    }

    private fun showIdleUi() {
        countDownTimer?.cancel()
        alarmBanner.visibility = View.GONE
        btnTurnOffTimer.visibility = View.GONE
        tvStatusPill.text = "ממתין לבחירה"
        tvStatusPill.setTextColor(Color.parseColor("#CBD5E1"))
        tvCountdown.text = "00:00:00"
        tvMealSub.text = "בחר עוף או בקר למעלה"
        tvSubtitle.text = "בחר סוג ארוחה כדי להתחיל ספירה"
        val lastFinishMs = TimerPrefs.getLastFinishMs(this)
        if (lastFinishMs > 0L) {
            val lastLabel = TimerPrefs.getLastFinishLabel(this)
            val prefix = if (lastLabel.isNotBlank()) "סיום קודם ($lastLabel):" else "סיום קודם:"
            tvFinishTime.text = "$prefix\n${formatHebrewDateTime(lastFinishMs)}"
            tvFinishTime.setTextColor(Color.parseColor("#6EE7B7"))
        } else {
            tvFinishTime.text = "—"
            tvFinishTime.setTextColor(Color.WHITE)
        }
        clockDial.setDialState(0f, "#475569")
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    100
                )
            }
        }
    }
}
