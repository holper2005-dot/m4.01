[README.md](https://github.com/user-attachments/files/36297140/README.md)
# Hollow Watch

A first-person paranormal investigation horror game for Android, inspired by the gameplay of Phasmophobia (original code and original procedural assets). Built from scratch with a custom **WebGL2 engine in JavaScript** and a thin **Kotlin WebView shell**. No Unity, Unreal or Godot.

**Current state: Milestone 4** — the house is fully furnished (six rooms, ~40 pieces of furniture and decor, working lights, switches, drawers) and the ghost has five distinct behaviours. Still **not a full game**: no equipment, evidence, sanity or win/lose rules. See [STATUS.md](STATUS.md) for what works and what was actually tested (and what was not: APK build, real phones, Windows).

## Run it in a browser (desktop or phone)
```bash
npm run serve        # then open http://localhost:8080
```
Desktop: WASD move · Shift sprint · C crouch · **E use** · F flashlight · I inventory · click the canvas for mouse look.
Touch: left half = move stick, right half = look, buttons: Use, Sprint, Crouch, Light, Bag.
URL options: `?debug` (overlay), `?q=low|med|high`, `?auto=1` (auto quality), `?scale=0.7`, `?ghost=off`, `?nosound`, `?level=test` (M1 rooms), `?seed=1`. In-game: gear button = graphics and volume.
Hunting is announced by a sound stinger and lights flickering — run, or close doors behind you.

## Build the APK (no local Android setup needed)
1. Push this repository to GitHub.
2. Open the **Actions** tab → **CI** (runs automatically on push, or use *Run workflow*).
3. When the `android-apk` job finishes, download the **hollow-watch-debug-apk** artifact and unzip it. The workflow installs the web build tools, rebuilds `web/dist/app.js`, packages the complete `web/` directory into `assets/www/`, and checks that `index.html` and `dist/app.js` are present inside the APK.
4. Copy `app-debug.apk` to your phone and install it (allow "install unknown apps" when asked).

A previously supplied APK was missing the HTML entry point and game bundle, which caused the black screen. The Gradle build now has an explicit web-asset sync and verification step. This correction still needs a successful GitHub Actions build and a real-device launch test; do not treat the APK as verified until both are completed.

To build locally instead: install Android Studio (JDK 17, SDK 34), then `gradle -p android assembleDebug`.

## Tests
```bash
npm install              # esbuild + acorn (dev tools)
npm test                 # rebuilds web/dist/app.js, then runs the unit tests (Node 22+)
pip install playwright pillow numpy && playwright install chromium
npm run e2e              # headless-browser tests (M1, M2, M3); screenshots go to docs/screenshots
npm run audio            # regenerate the WAV files (needs numpy + scipy)
```

## Layout
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Roadmap: M2 house + doors ✔ · M3 ghost AI + audio + graphics ✔ · M4 furnished house + ghost types ✔ · M4 equipment · M5 investigation · M6 progression/Android polish · M7 optimisation · M8 environments · M9 multiplayer.

## Licence
Add your own licence before publishing. All textures are generated in code and all sounds by `tools/gen_audio.py` (CC0); there are no third-party assets.
