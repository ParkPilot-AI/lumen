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

## Home screen (4K OLED, TV + GeForce NOW)

- Canvas `#0A0D12` (not pure black, so nothing smears while you move), cards `#141921`, GeForce NOW green `#76B900`,
  TV cyan `#38BDF8`. Safe area 48dp × 28dp all round. No photo behind the home screen: a light radial wash turns
  cool blue behind the TV card and deep green behind the GeForce NOW card when they're highlighted.
- **Top bar** (64dp, at 65% until highlighted): greeting; Search; Apps; network dot (green connected, amber offline);
  controller button (green with a pad connected, shows battery, opens Bluetooth settings); TV settings; Lumen
  settings; clock with tabular numbers.
- **Two hero cards**: TV (ONYX by default) and GeForce NOW, which also shows network and *Controller Ready* /
  *No Gamepad*. Highlighted card grows to 105% with a 2.5dp ring in its colour; the other dims to 78%. Hold OK on a
  card to choose a different app for it (also Settings › TV card app / GeForce NOW card app).
- **Dock**: your other favourite apps as small 16:9 banners, dimmed to 60% until highlighted, then the All apps
  tile. Hold OK: Launch, App info, Assign to TV, Assign to GeForce NOW, Move, Remove.
- Up from the cards goes to the top bar, Down to the dock; Down again slides to the lower page: Spotlight,
  **ONYX favourites** (channels, films and series from ONYX's sync; films and series resume in ONYX, channels open as
  an ONYX search), Up next, New tonight, **Trending films** and **Trending series** (Trakt, Client ID only, cached
  6 hours; Hold OK for More like this). Up and Down step one row at a time.
- Home (or coming back from an app) returns to the last highlighted card or tile, even after a restart.

## Artwork (TMDB)

With a free TMDB key (Settings › Set up from your phone › TMDB; the short API key or the long read access token),
films and series in the Spotlight and rows use TMDB's large backdrops (w780 on cards, w1280 in the Spotlight) and
title logos, looked up by the TMDB id from Trakt or ONYX, else title and year. Results are kept on the TV for 30 days
(7 for "not found"). Channel logos are left alone. Without a key, Trakt's large fanart is used.
This product uses the TMDB API but is not endorsed or certified by TMDB.

## Spotlight, search, ONYX and Trakt

- **Spotlight** (top of the home screen): new films (trending on Trakt, released in the last six months) and series
  that started a new season in the last month, most-followed first. It moves on every 9 seconds; ◀ ▶ step through it
  while it's highlighted, OK opens the title as a search in ONYX, Hold OK offers *More like this*. Needs only a Trakt
  Client ID (no sign-in): built in with the `TRAKT_CLIENT_ID` secret, or sent from the phone setup page.
- **Search** (top bar): press OK on the search box to type (an Android text box with the TV keyboard) a title, an
  actor, a mood or "like X but funnier"; Search on the keyboard runs it.
  - *Titles*: every film and series on Trakt, as you type.
  - *Ideas from Claude*: on Search or a suggestion, Claude suggests up to 8 films or series from anything, with a
    line on why, using what you watch in ONYX and Trakt only as a hint of your taste. Runs in the `lumen-picks`
    Supabase function on the ONYX Sync project (`supabase/functions/lumen-picks`, mode `search`), so no AI key is in
    the app; 60 AI searches per household per day.
  - *Search ONYX for "…"*: hands the words to ONYX's own search, for your channels and playlist.
- **Up next** and **New tonight** (from Trakt, after signing in): the next episode of the shows you've been watching,
  and your shows airing today. They open as a search in ONYX.
- ONYX Continue watching is no longer a row on the home screen, but Lumen still reads it (when connected) as a hint
  for AI search.
- **Set up from your phone:** Settings › Set up from your phone shows a QR code; the page on your phone takes the ONYX
  sync code, provider username, profile, a Trakt Client ID and the Unsplash key. It only works while that screen is open and needs the
  4-digit code shown on the TV.
- **Trakt sign-in:** Settings › Trakt shows a code to enter at trakt.tv/activate.

### One-time setup for these

| What | Where |
|---|---|
| Trakt app | developer.trakt.tv/apps (link a GitHub account first) → create an app; any redirect URI is fine for a Development app (e.g. `urn:ietf:wg:oauth:2.0:oob`). Add its **Client ID** as the GitHub secret `TRAKT_CLIENT_ID` and rebuild, or send it from the phone setup page (no rebuild). New Trakt apps have no Client Secret and Lumen doesn't need one (set `TRAKT_CLIENT_SECRET` only if an older app has one). A Development app lets you and up to 16 invited people sign in, which is plenty for a household. |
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
