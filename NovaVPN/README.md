# NOVA VPN — Android test build

This branch contains a separate Android app module under `NovaVPN/`.

## Build APK
GitHub Actions workflow: **NOVA VPN APK**. It builds `NovaVPN/app` and uploads the debug APK artifact.

## Current state
- Modern Compose UI
- Import and local storage of WireGuard .conf files
- Android VPN service declaration
- Server selector UI
- No false connected status: WireGuard userspace runtime is not yet integrated.

## Important: using this Android phone as a VPN server
An ordinary Android app cannot transparently host a full WireGuard gateway on the same phone without additional privileges/network setup. Android's `VpnService` is primarily a client-side TUN API. A practical phone-hosted server experiment generally requires a rooted device or a Linux userspace environment (for example Termux with suitable capabilities), inbound UDP reachability, IP forwarding/NAT, and a second client device. Carrier CGNAT may prevent inbound access.

The same phone cannot reliably act as both the VPN gateway and the client whose whole-device traffic is routed through that gateway. For an on-device UI smoke test use the app itself; for a real tunnel test use a second device on the same LAN and a separately configured server process.

Do not expose private keys or client configuration files in Git.
