package com.nova.vpn

import android.content.Intent
import android.net.VpnService

/**
 * Android VPN service entry point.
 * This build deliberately does not report a fake connected state: WireGuard userspace
 * tunnel runtime and a reachable peer endpoint must be configured before traffic can tunnel.
 */
class NovaVpnService : VpnService() {
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        stopSelf()
        return START_NOT_STICKY
    }
}
