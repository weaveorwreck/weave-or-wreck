# Weave or Wreck - changelog

Everything below is the record of what changed in the game and the site. It is kept here so the
project stays readable: what was built, why, and what must not be broken later.

## Files and where they live

- `index.html` in this repository is the whole game: one self-contained file (three.js inline, car
  models inline as base64 glTF). The site serves it at https://weaveorwreck.github.io/weave-or-wreck/
- `WeaveOrWreck.apk` in this repository is the Android build of the same file. Same URL directory,
  so the download link is https://weaveorwreck.github.io/weave-or-wreck/WeaveOrWreck.apk
- `patch_v11.py` is the patch script that produced 1.1 from 1.0. It asserts every anchor it replaces,
  so it either applies cleanly or fails loudly. Use it, do not hand-edit the 1.6 MB file.

## Signing key (do not lose this)

The APK is signed with a release key kept in the studio's private Google Drive, account
sarthakgarg.0505@gmail.com, folder **Weave or Wreck build**
(https://drive.google.com/drive/folders/18VBqbu-R3EeF6Nr1AJV9crElNholCAX5), as `wow-release.jks` with
its password in `kspass.txt` beside it. It is deliberately not in this repository: a public keystore
would let anyone sign an update that Android accepts as ours.

The key was regenerated on 16 December 2026 because the first one was lost with a wiped workspace.
Android only installs an update over an existing app when it carries the same signing identity, so
**every future APK must be signed with this key**. This one is newer than the copy on a phone, so the
first install of the next build needs the old app uninstalled once.

- Alias `wowe`, RSA 2048, valid until 2054.
- Certificate SHA-256: `6FCB36E52FDF8142307429D1D52D22BB8259DEDC2CC57F6D9955C01EADEDA14F`
- If a run cannot find the file, download it from the Drive folder above; do not generate another key.

## Play Protect prompt (expected, not a defect)

Downloading an APK directly from a website, rather than from Play Store, makes Android show a warning
before install ("this type of file can harm your device") and Play Protect scans the app on install,
sometimes offering to send it for checking. That is Android's standard behaviour for any sideloaded
APK, including well-behaved ones. It is not a sign that this build is broken, and nothing on the site
can suppress it. The only way to remove it is a Play Store listing, which needs a one-time developer
fee and is not part of this project.

## 1.6 - 19 December 2026

Saturday update: the accessibility fix, one real win for slow machines, and the first APK since the key changed.

- First-run card: the container was marked `aria-hidden="true"`, so a card a player must act on was invisible
  to screen readers and to accessibility tooling. The flag now follows the card (`false` while it is up,
  `true` once it is dismissed).
- Slow devices: after the first three seconds of the 3D race, if the measured frame rate is under 40 the
  renderer drops to 1x pixel ratio once and stays there. High-DPI phones were paying 2-2.25x the pixels for
  no visible gain at phone size, which is the cheapest honest win for a weak phone or a portal's test laptop.
  A fast device is untouched.
- patch_v17.py is the script for both changes. Verified in headless Chrome at 390x844 and 800x450, and on the
  live page at 800x450 (stage 1 drives, van and coupes, HUD legible).
- APK: rebuilt as versionName 1.6 / versionCode 5 and signed with the release key in the studio Drive
  (certificate SHA-256 6FCB36E5...DA14F). The wrapper, icon and dex are the ones that already ran on the phone;
  only the manifest version and the bundled index.html changed. NOT device-tested this cycle - there is no
  Android device or emulator in the workspace, so it was checked structurally (signature, badging, asset size,
  resource ids) and nothing more. Because the signing key changed, the old app must be uninstalled once before
  this one installs.

## 1.5b - 18 December 2026

The fix for a regression 1.5 shipped with, and the reason the light race now announces itself.

- Broken 3D race (fixed): 1.5 tinted the player's marker ring with `ringTex("#ffe0b0")`, but `ringTex`
  takes an rgb triple, so the call threw on the first frame of the 3D start and every player dropped
  into the top-down race. The call site is now `ringTex(hexRgb("#ffe0b0"))`.
- The 3D start can no longer fail silently: `startRace3D` checks for a real WebGL context and wraps
  the 3D start in try/catch, so a device without WebGL, or any error while starting, shows
  "3D is not available on this device - running the light version" and starts the light race. The
  1.5 hook only tested `window.RACE3D`, which is always defined, so it never fired.
- Van: its rear glass plane lay flat across the roof and read as a hole. The van now skips that pane
  (`rearGlass: false`) and its roof line is lower, so it reads as a boxy van beside the coupes.
- Patch scripts: `patch_v14c.py` (ring call site), `patch_v15.py` (van), new `patch_v16.py` (WebGL
  guard and the wrapped 3D start). Build with `apply.sh` then the patches in order, then `build.py`.

## 1.5 - 18 December 2026

The last three things a portal tester notices, plus an honest notice when 3D is unavailable.

- First-run control overlay: on the first visit the game shows HOW TO PLAY once - arrow keys or A/D
  to change lane, SPACE for nitro, drag on a phone - and a GOT IT button. It is remembered in
  localStorage, so it never appears again, and any key or a tap outside dismisses it.
- Traffic silhouettes: a tall boxy van joins the coupe and the boss car, so the road is no longer one
  shape in different colours. The van is a real body profile in race3d (MODEL.van has no glTF model,
  so it is built procedurally), not a scaled coupe.
- Menu panels: the clay-blue gradient is gone. Cards, tiles, chips and seats are warm ember now, with
  a hairline warm border, so the interface belongs to the Sunset Run art instead of fighting it.
- WebGL notice: when the 3D scene cannot start and the game drops to the 2D lane-dodger, a small
  banner says "3D is not available on this device - running the light version" for six seconds. A
  tester is never silently shown a simpler game.
- patch_v15.py is the script; anchors asserted. build.py still produces the shipped file.

## 1.4 - 18 December 2026

Art direction pass and the portal quality checklist. Same game, same pipeline; the 3D race,
the dodging mode, keyboard and touch controls and the CrazyGames SDK are untouched.

Art direction: "Sunset Run". The neon cyber-city is gone. The highway is now one desert road at
three times of day - golden hour, magenta dusk, blue night - and the sky, fog, ground, asphalt,
lane dashes, roadside light streaks and the sun itself move together with the stage, so each
stage reads as a different hour rather than a different skin. Buildings are dark silhouettes with
warm lit windows instead of neon cyan and pink slabs. New players start on the Sunset HUD theme so
the interface matches; the theme picker still offers all six.

Start screen: the plain title is now a lockup - WEAVE solid, a small OR chip, WRECK outlined in
ember, a four-segment rule under it and the tagline "SUNSET RUN - SIX CARS - THREE STAGES".
The RACE tile says the same thing.

HUD: the capsules are gone. Score is heavier with a warm rule under it, the multiplier is a squared
ember chip, coins sit under a hairline divider, and the in-race readouts (stage, position, speed,
nitro, distance) are small squared chips in warm glass instead of blue pills. The player's marker
ring is warm headlight now instead of a cyan puddle.

Portal checklist items fixed:
- Legibility at 800x450 and 821x462: readouts never go below 10px, and the progress bar keeps its
  height at 450px. Checked by screenshot at 800x450.
- Safe area: the race HUD and the home panel now pad with env(safe-area-inset-*) on all four edges,
  for the CrazyGames mobile app.
- Rewarded-ad parity: the "revive for 250 coins" path is a full-size button matching the watch
  button in size, font and weight, only quieter in colour. It was an underlined text link.
- Weak hardware: detectLowEnd now also returns true on software rendering (SwiftShader, llvmpipe,
  a missing WebGL context, MAX_TEXTURE_SIZE under 4096) instead of only on low memory or cores, so
  the light path starts light rather than waiting for the fps watcher.

Build: `build.py` splices src/track.js, src/race3d.js and src/game.js into the shell and writes
dist/index.html. The three modules are committed at the repo root as well, so the shipped file can
be rebuilt from readable sources. patch_v14.py (art, logo, HUD), patch_v14b.py (checklist) and
patch_v14c.py (marker ring) are the scripts that produced it, all anchor-asserted.

## 1.3.1 - 16 December 2026 (site)

Suggestion box, on all three surfaces from one file.

- The home panel has a SUGGEST button under the Android download button. It opens a one-field form -
  what you want in the game, plus an optional name - and posts to a Web3Forms key (form "Weave or
  Wreck suggestions", account sarthakgarg.0505@gmail.com) that mails the studio. The box lives in the
  single `index.html`, so the site, the itch build and the Android app all carry it; the app shows it
  whenever it is online, because that is the live page.
- Junk control, in the page and on the service: a hidden field only a bot fills, a minimum length,
  links refused, a delay so the form cannot be fired the instant it opens, one message a minute per
  browser, and Web3Forms' own spam filter. A sender may stay anonymous (no account, no email), but
  nothing readable means nothing is sent, and a submission with no usable suggestion in it is
  ignored at the studio end.
- `patch_v13.py` is the script that added it: asserted anchors, no hand edits to the 1.6 MB file.
- Root domain fixed: `https://weaveorwreck.github.io/` returned 404, because the repository is
  `weave-or-wreck` and GitHub Pages serves a user site from a repository named
  `weaveorwreck.github.io`. That repository now exists and holds one 1 KB page that redirects to
  `/weave-or-wreck/`; checked in a browser at phone size, it lands on the game.

## 1.3 - 16 December 2026

One ad, and only where it belongs.

- Social Bar and the 300x250 interstitial are gone. The network served scare-copy and casino
  creatives in both, which is not acceptable on this game. The only ad left is the 320x50 banner
  fixed to the bottom of the site page (Adsterra unit 32898966).
- APK: versionName 1.3, versionCode 4, same release key. When the phone is online the app opens
  https://weaveorwreck.github.io/weave-or-wreck/?app=1 and plays there, so the ad comes from the
  approved domain. When it is offline, or the page does not load within 7 seconds, it plays the
  bundled copy at `file:///android_asset/index.html`, which contains no ad code at all. The bundled
  copy is the 1.1 game file unchanged, so the app is fully playable with no network.
- `?app=1` hides the ANDROID APP download button inside the app.
- `ad.html` is retired: it is now a redirect to the game, so no ad-only page sits on the site.

## 1.2 - 16 December 2026

Ads are live on both surfaces. Every tag below is a real Adsterra unit created against the approved
site `weaveorwreck.github.io` (website id 6285791); no placeholder tags remain anywhere in the build.

Site (`index.html`):
- A 320x50 banner strip fixed to the bottom of the page (unit 32898966, key
  `ff97c95c78046e232e10a59b5588ff5a`) and the Adsterra Social Bar (unit 32898965).
- The home panel gets 60px of bottom padding so the strip never covers the mode tiles.

APK:
- versionName 1.2, versionCode 3, signed with the same release key as 1.0 and 1.1.
- The game itself is still the same offline single file: no network needed to play.
- Every 3rd run, the app opens its ad WebView on `ad.html` in this directory, which carries the
  300x250 banner (unit 32898967, key `d9bcc1382aec526fb174179897c404d6`). The ad is loaded from the
  live https site rather than from the local file, because an ad tag served from `file://` has no
  origin for the network to serve against.
- The ad can be closed after 5 seconds, and a 30-second native timeout closes it no matter what, so
  a failed load can never trap the player.

Files:
- `ad.html` - the page the app's ad WebView loads (300x250 + CLOSE).
- `patch_ads2.py` - takes the unit tags as JSON and regenerates `index.html`, `ad.html` and the APK
  asset, asserting each anchor. Use it, do not hand-edit.

## 1.1 - 16 December 2026

Game:
- Portrait is a real mode, not a rotated canvas. The app now follows the phone's orientation
  (`fullSensor`), the home panel stacks its mode tiles full width instead of clipping them, and the
  chase camera in portrait is higher, further back and follows the car sideways, so the full width of
  the road reads on a tall screen.
- Road: the track was eight tight 180-degree hairpins joined by roughly 55 m of straight, which read as
  one bend straight into the next. It is now two wide sweepers (radius 78 / 92 / 108 m by stage) with
  ~300 m straights between them, and the highway is wider: HALF 7 -> 8.6, so each of the four lanes is
  4.3 m instead of 3.5 m. There is room to weave now.
- Cars: the body paint is a clearcoated physical material with the generated sky environment reflecting
  in it, glass is darker and glossier, and trim is proper metal. Shapes, names and garage behaviour are
  unchanged.

APK:
- versionName 1.1, versionCode 2, signed with the same release key as 1.0.
- Orientation unlocked (`fullSensor`), so the app rotates with the phone.
- Ad slots are wired but inert: an interstitial every 3rd run, rewarded ads on the game's own
  2x-coins and revive buttons, all switched on by pasting a network tag into the config block in the
  page. Nothing loads until that tag exists.

Site:
- The home panel has an "ANDROID APP" button that downloads the APK from this same directory.

## 1.0 - 16 December 2026

- First Android build: the single-file game wrapped in a WebView, offline, signed, 477 KB.
- Added to itch.io (browser build) and the site; APK download button added.
- Known at the time and fixed in 1.1: landscape-locked, tight hairpins, flat car paint, clipped
  portrait home panel.
