package com.nova.vpn

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import android.util.Log

/**
 * Offline/local test tunnel only. It routes a private test subnet, not internet traffic.
 * No VPN gateway, exit server, or external IP masking is provided.
 */
class NovaVpnService : VpnService() {
    private var tunnel: ParcelFileDescriptor? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> stopTunnel()
            ACTION_START -> startLocalTestTunnel()
        }
        return START_NOT_STICKY
    }

    private fun startLocalTestTunnel() {
        if (tunnel != null) return
        try {
            tunnel = Builder()
                .setSession("NOVA VPN local test")
                .addAddress("10.77.0.2", 32)
                .addRoute("10.77.0.0", 24)
                .addDnsServer("10.77.0.1")
                .setMtu(1400)
                .establish()
            Log.i(TAG, "Local test tunnel established; no remote gateway.")
        } catch (e: Exception) {
            Log.e(TAG, "Tunnel setup failed", e)
            stopTunnel()
        }
    }

    private fun stopTunnel() {
        tunnel?.close()
        tunnel = null
        stopSelf()
    }

    override fun onDestroy() {
        stopTunnel()
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "com.nova.vpn.START_LOCAL_TEST"
        const val ACTION_STOP = "com.nova.vpn.STOP_LOCAL_TEST"
        private const val TAG = "NovaVpnService"
    }
}
