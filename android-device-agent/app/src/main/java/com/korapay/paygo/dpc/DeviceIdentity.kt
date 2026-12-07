package com.korapay.paygo.dpc

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat

object DeviceIdentity {
    fun serialNumber(context: Context): String {
        val serial = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Build.getSerial() else legacySerial()
        } catch (_: SecurityException) {
            legacySerial()
        }
        return serial.takeIf { it.isNotBlank() && it != Build.UNKNOWN } ?:
            throw IllegalStateException("Hardware serial number is unavailable.")
    }

    @Suppress("DEPRECATION")
    private fun legacySerial(): String = Build.SERIAL

    fun imei(context: Context): String {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) {
            throw SecurityException("READ_PHONE_STATE is required for hardware-bound enrollment.")
        }
        val telephony = context.getSystemService(TelephonyManager::class.java)
        val value = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) telephony?.imei else legacyDeviceId(telephony)
        } catch (_: SecurityException) {
            null
        }
        return value?.takeIf { it.matches(Regex("[0-9]{14,17}")) }
            ?: throw IllegalStateException("IMEI is unavailable on this device.")
    }

    @Suppress("DEPRECATION")
    private fun legacyDeviceId(telephony: TelephonyManager?): String? = telephony?.deviceId
}
