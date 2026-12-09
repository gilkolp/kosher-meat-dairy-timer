package com.meatdairytimer.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            val endMs = TimerPrefs.getEndTimeMs(context)
            if (endMs > System.currentTimeMillis()) {
                AlarmScheduler.schedule(context, endMs, TimerPrefs.getLabel(context))
            }
        }
    }
}
