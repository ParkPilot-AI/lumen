# Lumen — a photo-led home screen for NVIDIA SHIELD TV

A calm, simple launcher: a full-screen Unsplash photo, a large live clock, controller batteries, and one row of
your favourite apps shown as their own official Android TV banners. Includes a matching Unsplash screensaver.

## What's in it

- **Home:** clock and date (top left), controller battery + network + settings (top right), favourites row
  (bottom). The highlighted app's name fades in above the row.
- **App tiles:** exactly 16:9, the shape of an Android TV banner (320×180 dp), so each app's official banner is
  shown whole, never cropped. Banners are read from the installed apps at 640×360. Phone-only apps without a
  banner show their icon on a wash of the icon's own colour.
- **All apps:** the Apps button in the top bar, the grid tile at the end of your favourites, or Y. Five banners per row.
- **Favourites:** hold OK (or press X) on any tile → Add / Remove / Move / App info.
  First run picks GeForce NOW, RetroArch, YouTube, ONYX, Moonlight and Steam Link if installed.
- **Backgrounds:** Settings › Photo topic (any Unsplash topic), Choose a photo (pick one to keep), Change photo
  (every hour / every day / off), Next photo now. Photos cross-fade with a slow drift.
- **Screensaver:** a real SHIELD screensaver — Settings › Device Preferences › Screen saver › **Lumen photos**.
  Unsplash slideshow (new photo every 25 s) with a large clock that drifts slightly every minute so nothing sits
  on the same pixels. Settings › Preview screensaver shows it inside Lumen.
- **Controllers:** one battery indicator per game controller (the SHIELD remote isn't shown). The level is
  read from the controller over Bluetooth LE (Battery Service), so it's the controller's own figure; it shows
  "?" for a pad that doesn't report one, and a message appears at 10 %. Button hints in menus switch to Xbox glyphs when you use an Xbox controller.
- **Motion:** tiles rise in on start, focus springs, rows and grids glide, panels slide, apps open with a
  zoom-and-fade, and Lumen fades back in when you return.

## What's next: ONYX, Trakt and "What shall we watch?"

- **Continue watching** (from ONYX): what you're part-way through in ONYX on any of your devices, read from
  ONYX's sync (the same household sync code and profile). Choosing one opens ONYX and resumes it (needs ONYX with
  the `tv.onyx.app.action.OPEN` intent, ONYX PR #88; an older ONYX just opens).
- **Up next** and **New tonight** (from Trakt): the next episode of the shows you've been watching, and your shows
  airing today. They open as a search in ONYX.
- **What shall we watch?** (button under the clock): pick a mood and how long you have; Claude chooses three things
  from your Continue watching, ONYX favourites and Trakt, with a line on why. Runs in the `lumen-picks` Supabase
  function on the ONYX Sync project (`supabase/functions/lumen-picks`), so no AI key is in the app.
- **Set up from your phone:** Settings › Set up from your phone shows a QR code; the page on your phone takes the ONYX
  sync code, provider username, profile and the Unsplash key. It only works while that screen is open and needs the
  4-digit code shown on the TV.
- **Trakt sign-in:** Settings › Trakt shows a code to enter at trakt.tv/activate.

### One-time setup for these

| What | Where |
|---|---|
| Trakt app | developer.trakt.tv/apps (link a GitHub account first) → create an app; any redirect URI is fine for a Development app (e.g. `urn:ietf:wg:oauth:2.0:oob`). Add its **Client ID** as the GitHub secret `TRAKT_CLIENT_ID` and rebuild. New Trakt apps have no Client Secret and Lumen doesn't need one (set `TRAKT_CLIENT_SECRET` only if an older app has one). A Development app lets you and up to 16 invited people sign in, which is plenty for a household. |
| Claude for picks | Supabase → project ONYX Sync → Edge Functions → Secrets: add `ANTHROPIC_API_KEY`. Optional: `LUMEN_AI_MODEL` (default `claude-haiku-5-5`), `LUMEN_AI_DAILY_LIMIT` (default 60 a household a day). |
| ONYX | Merge ONYX PR #88 and update ONYX on the TV, so Lumen can open titles directly. |

Images from Trakt and from your provider are downloaded and cached by Lumen (Trakt asks apps not to hotlink).

## Controls

| | SHIELD remote | Xbox controller |
|---|---|---|
| Move | D-pad | D-pad / left stick |
| Open | OK | A |
| Back | Back | B |
| Tile options | Hold OK | X |
| All apps | Apps button in the top bar, or the grid tile | Y or View |
| Settings | ▲ to the gear | Menu |
| Home | Home | Xbox button (if passed through) |

## Unsplash access key (needed for photos)

1. Sign in at <https://unsplash.com/developers> → **New Application** → accept the API terms.
2. Copy the **Access Key** (not the Secret key).
3. Either add it as the GitHub secret `UNSPLASH_ACCESS_KEY` before building (recommended), or type it on the TV
   in Lumen › Settings › Unsplash access key.

A new Unsplash app is in demo mode: 50 API requests an hour. Lumen asks for at most 30 photos per topic every
12 hours and keeps them, so normal use is a handful of requests a day. Image loads don't count.

Lumen follows the Unsplash API guidelines: photos load straight from Unsplash, each photo used is reported
through its download endpoint, and every photo shows "Photo by … on Unsplash".

Without a key, Lumen uses soft gradient backgrounds.

## Build

Push this folder to a GitHub repository and add the `UNSPLASH_ACCESS_KEY` secret (Settings › Secrets and
variables › Actions). The **Build Lumen APK** workflow publishes
`https://github.com/<you>/<repo>/releases/download/latest-apk/Lumen.apk`.

Signing: add the secrets `LUMEN_KEYSTORE_B64` (base64 of a PKCS#12 key store, alias `lumen`) and
`LUMEN_KEYSTORE_PASSWORD` so every build has the same signature and updates install over the top.

Locally: Android Studio, or `UNSPLASH_ACCESS_KEY=… gradle assembleRelease` (JDK 17, Android SDK 35, Gradle 8.11+).

## Install on the SHIELD

1. Install **Downloader** (AFTVnews) from Google Play.
2. Settings › Device Preferences › Security & restrictions › Unknown sources › allow Downloader.
3. In Downloader, enter the `Lumen.apk` address above and install.
4. **Home button:** Lumen › Settings › Home button opens Lumen → turn on **Lumen Home button** in Accessibility.
   (Or, with ADB: `adb shell pm disable-user --user 0 com.google.android.tvlauncher`; undo with `pm enable`.)
5. **Screensaver:** Lumen › Settings › Use Lumen as the screensaver → choose **Lumen photos**.

Lumen and Arena are separate apps (`app.lumen.launcher` / `gg.arena.launcher`) and can be installed together;
point the Home button at the one you want.

## Customising

Everything visual is in `app/src/main/assets/web/` — `style.css`, `app.js` (launcher), `saver.js`
(screensaver), `core.js` (settings, Unsplash, clock). Open `index.html` in a desktop browser for a live preview
with sample artwork (arrow keys, Enter, Esc, O for options, A for all apps, S for settings, Z for screensaver;
`?pad=two`, `?pad=low`, `?pad=none`, `?net=ethernet`).
