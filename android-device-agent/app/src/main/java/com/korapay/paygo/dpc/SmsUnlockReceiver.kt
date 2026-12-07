package com.korapay.paygo.dpc

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Telephony
import android.telephony.SmsMessage

/**
 * Receives provider-issued offline unlock tokens without opening a composer.
 *
 * The preferred transport is a binary/data SMS addressed to port 8901. A text
 * fallback is accepted only when it contains the explicit KPAY-UNLOCK prefix;
 * both paths use the same device-bound HMAC token and lease sequence checks.
 */
class SmsUnlockReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val token = extractToken(intent) ?: return
        val leaseStore = EncryptedLeaseStore(context.applicationContext)
        val lease = leaseStore.loadLease() ?: return
        if (!lease.integrityValid || lease.tamperLocked) return
        if (leaseStore.getPinLockoutRemainingSec() > 0L) return

        val result = OfflineTokenVerifier.verifyAndComputeExtension(
            rawToken = token,
            deviceId = lease.deviceId,
            imei = lease.imei,
            currentLeaseSeq = lease.leaseSeq,
            provisioningKeyHex = lease.provisioningKeyHex
        )
        if (result.valid) {
            leaseStore.extendLeaseOffline(result.extensionDays, result.newLeaseSeq)
            context.sendBroadcast(
                Intent(OfflineLeaseWatchdogService.ACTION_REMOTE_UNLOCKED).apply {
                    setPackage(context.packageName)
                }
            )
        } else {
            leaseStore.recordFailedPinAttempt()
        }
    }

    private fun extractToken(intent: Intent): String? {
        val action = intent.action ?: return null
        val pdus = intent.extras?.get("pdus") as? Array<*> ?: return null
        val format = intent.getStringExtra("format")
        val messages = pdus.mapNotNull { pdu ->
            try {
                SmsMessage.createFromPdu(pdu as ByteArray, format)
            } catch (_: Exception) {
                null
            }
        }
        if (messages.isEmpty()) return null

        if (action == Telephony.Sms.Intents.DATA_SMS_RECEIVED_ACTION) {
            val data = messages.firstOrNull()?.userData ?: return null
            return data.toString(Charsets.UTF_8).trim().takeIf(::isToken)
        }

        val body = messages.joinToString(separator = "") { it.messageBody.orEmpty() }.trim()
        val prefix = "KPAY-UNLOCK:"
        return body.removePrefix(prefix).trim().takeIf { body.startsWith(prefix) && isToken(it) }
    }

    private fun isToken(value: String): Boolean =
        value.replace("-", "").replace(" ", "").length == 10 &&
            value.replace("-", "").replace(" ", "").all(Char::isDigit)
}
