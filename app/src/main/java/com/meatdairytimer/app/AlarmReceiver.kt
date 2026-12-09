package com.meatdairytimer.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val label = intent.getStringExtra("meal_label") ?: TimerPrefs.getLabel(context)
        TimerPrefs.setRinging(context, true)

        val serviceIntent = Intent(context, AlarmService::class.java).apply {
            putExtra("meal_label", label)
        }
        ContextCompat.startForegroundService(context, serviceIntent)
    }
}
