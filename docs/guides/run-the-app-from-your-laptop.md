# Run the app from your laptop

> **Summary.** How to load your local code into VineMe (Dev) on a real phone, with Metro running on your laptop: Android by cable, Android over Wi-Fi, and iOS. Also why "Error loading app: connection reset" happens and how to fix it. To try someone's PR without a laptop, use [Test a PR on your phone](./test-a-pr-on-your-phone.md) instead.

## Before you start

- **VineMe (Dev) is installed** on the phone ([install it](./mobile-dev-app.md#install-it)). Expo Go and the live app can't load this project.
- **The installed build matches your branch's native code.** If your branch adds a native library or changes `app.config.ts`, install a dev build made from that branch first, or the app crashes after loading.
- **Dependencies and env are in place:** `npm ci` at the repo root, and `apps/mobile/.env` exists ([Get set up](./environment-setup.md#local-setup-from-scratch)).
- **Android only:** `adb` is installed (Android Studio's platform-tools, or `brew install android-platform-tools`) and **USB debugging** is on (Settings → About phone → tap **Build number** seven times, then Settings → Developer options → **USB debugging**).

## Which way to connect

| Phone | Use | Command |
| --- | --- | --- |
| Android, cable | adb (most reliable) | `npm run dev:mobile:adb`, then press `a` |
| Android, no cable | adb over Wi-Fi (wireless debugging) | `adb pair` and `adb connect` once, then the same as above |
| iPhone | Same Wi-Fi as the laptop | `npm run dev:mobile`, then scan the QR code |
| Anything, when the above fails | Tunnel through the internet (slower) | `npm run dev:mobile:tunnel`, then scan the QR code |

Run all commands from the repo root.

## Android by cable

1. Plug the phone in and check it's listed as `device`:

   ```bash
   adb devices -l
   ```

   If it says `unauthorized`, unlock the phone and accept the "Allow USB debugging?" prompt.
2. Start Metro on localhost:

   ```bash
   npm run dev:mobile:adb
   ```

3. When Metro shows the QR code, **press `a`** in that terminal. Expo runs `adb reverse` for you and opens VineMe (Dev) on the phone, pointed at `127.0.0.1:8081`. The first load builds the whole bundle and can take a minute.

You don't need to run `adb reverse` yourself, and you don't need to scan the QR code. Pressing `r` in the terminal reloads the app. If you close the app, press `a` again, or open VineMe (Dev) and tap the `127.0.0.1:8081` server in its list.

## Android over Wi-Fi (wireless debugging)

This keeps using adb, so it avoids the Wi-Fi problems that break the QR code. You need Android 11 or later, and the phone and laptop on the same network.

1. On the phone: Settings → Developer options → **Wireless debugging** → turn it on → **Pair device with pairing code**. Keep that screen open.
2. On the laptop, pair using the IP address, port and code shown in that dialog:

   ```bash
   adb pair 192.168.1.23:37000     # the pairing port; type the 6-digit code when asked
   ```

3. Connect, using the IP address and port shown on the main **Wireless debugging** screen (this port is different from the pairing port):

   ```bash
   adb connect 192.168.1.23:41234
   adb devices -l                  # should list the phone as "device"
   ```

4. Then do steps 2 and 3 of [Android by cable](#android-by-cable): `npm run dev:mobile:adb`, press `a`.

Pairing is needed once per laptop. The connect port changes each time wireless debugging is turned off and on, or the phone restarts, so repeat step 3 then. Wireless debugging also turns itself off when the phone leaves that Wi-Fi network.

## iPhone

iOS has no `adb reverse`, so the phone has to reach Metro over the network. A cable doesn't help.

1. Put the phone and laptop on the same Wi-Fi. Not a guest network, and turn off any VPN on either.
2. Start Metro:

   ```bash
   npm run dev:mobile
   ```

3. Scan the QR code with the iPhone camera and open it in VineMe (Dev).
4. The first time, iOS asks whether VineMe (Dev) may **find devices on your local network**. Tap **Allow**. If you tapped Don't Allow, turn it back on in Settings → Privacy & Security → **Local Network** → VineMe (Dev).
5. If macOS asks whether `node` may accept incoming connections, click **Allow**.

If it still won't connect, use the tunnel.

## Tunnel (any phone, any network)

```bash
npm run dev:mobile:tunnel
```

Scan the QR code as usual. Traffic goes through the internet, so it works on networks that block phone-to-laptop traffic (office, café, hotspot, VPN), but reloads are slower. The first time, Expo asks to install `@expo/ngrok`: answer yes.

## Why "connection reset" happens

The QR code from `expo start` points at your laptop's **Wi-Fi IP address** (for example `http://192.168.1.10:8081`), not at `localhost`. So:

- **`adb reverse` doesn't help the QR code.** `adb reverse tcp:8081 tcp:8081` makes `localhost:8081` *on the phone* reach the laptop through the cable. The QR code never uses `localhost`, so it goes over Wi-Fi anyway, and fails whenever the network gets in the way (macOS firewall, a VPN, guest Wi-Fi, or Expo picking the wrong network interface).
- **Expo removes the reverse when Metro stops.** Pressing `a` makes Expo run `adb reverse` for you, and when you quit Metro (Ctrl+C) Expo runs `adb reverse --remove`. So a reverse you set up by hand can quietly disappear after a restart.
- **A reverse with no Metro behind it gives "connection reset".** If the app opens `localhost:8081` while the reverse is in place but Metro isn't listening (not started yet, restarting, or quit), adb accepts the connection on the phone and then drops it.

That's why trying different combinations eventually worked. `npm run dev:mobile:adb` plus pressing `a` avoids all three: the URL is `127.0.0.1:8081`, the reverse is set up after Metro is listening, and it's set up again every time you press `a`.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| "Error loading app: connection reset" (Android) | The app opened `localhost:8081` but Metro wasn't running behind the reverse, or the app opened the Wi-Fi URL from the QR code and the network dropped it | Leave Metro running, press `a` in its terminal. Don't scan the QR code when on adb |
| "Could not connect to the server" or a timeout | Metro stopped, or the phone can't reach the laptop's IP | Check Metro is still running. On Android use `npm run dev:mobile:adb`; on iOS check the Wi-Fi steps or use the tunnel |
| Pressing `a` says no device, or `adb devices` is empty | Cable is charge-only, USB debugging is off, or wireless debugging dropped | Try another cable, check USB debugging, or `adb connect` again with the new port |
| `adb devices` shows `unauthorized` | The phone hasn't trusted this laptop | Unlock the phone and accept the prompt. If it doesn't appear: Developer options → **Revoke USB debugging authorisations**, then reconnect |
| `adb devices` shows `offline` | The adb server is in a bad state | `adb kill-server && adb start-server`, then start again |
| Pressing `a` asks which device | More than one phone or emulator is connected | Pick one, or disconnect the others |
| QR code opens a different app, or nothing | Another app on the phone (Expo Go, or another VineMe app) took the link | Open VineMe (Dev) first and pick the server from its list instead of using the camera |
| iOS loads forever, no error | Local Network permission is off for VineMe (Dev) | Settings → Privacy & Security → Local Network → VineMe (Dev) on |
| QR code shows an IP that isn't your Wi-Fi address (VPN, Docker or Ethernet adapter) | Expo picked the wrong network interface | Turn off the VPN, or start with `REACT_NATIVE_PACKAGER_HOSTNAME=<your Wi-Fi IP> npm run dev:mobile` |
| App loads, then red screen about a missing native module | The installed dev build is older than your branch's native code | Install a dev build that matches (see [Before you start](#before-you-start)) |
| Changes don't show up | Metro's cache is stale | Stop Metro and start with `npm --workspace=@vineme/mobile run start:dev-client` (it adds `--clear`) |
| Sign-in or data requests fail but the app loads | `apps/mobile/.env` points at local Supabase on `127.0.0.1`, which the phone can't reach | Point it at the dev project, or on Android also run `adb reverse tcp:54321 tcp:54321` (Expo only manages port 8081) |

## Scripts

| Root script | Runs (in `apps/mobile`) | Use for |
| --- | --- | --- |
| `npm run dev:mobile` | `expo start` | iPhone on the same Wi-Fi |
| `npm run dev:mobile:adb` | `expo start --dev-client --localhost` | Android by cable or wireless debugging |
| `npm run dev:mobile:tunnel` | `expo start --dev-client --tunnel` | When the phone can't reach the laptop |
