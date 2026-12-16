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

The APK is signed with a release key kept at `/downloads/android-signing/wow-release.jks`, password in
`kspass.txt` beside it. Android only installs an update over an existing app when the update carries
the same signing identity, so **every future APK must be signed with this same key**. A rebuild with a
new key will refuse to install over the copy already on a phone, and the only fix is uninstalling it.
Certificate SHA-256: `db7518c3aa89d23e0476e1442161ef6bfbf5a64ebc9e35f631444c6b93db4d92`.

## Play Protect prompt (expected, not a defect)

Downloading an APK directly from a website, rather than from Play Store, makes Android show a warning
before install ("this type of file can harm your device") and Play Protect scans the app on install,
sometimes offering to send it for checking. That is Android's standard behaviour for any sideloaded
APK, including well-behaved ones. It is not a sign that this build is broken, and nothing on the site
can suppress it. The only way to remove it is a Play Store listing, which needs a one-time developer
fee and is not part of this project.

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
