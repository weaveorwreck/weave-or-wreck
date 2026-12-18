#!/usr/bin/env python3
"""Weave or Wreck 1.4b - portal checklist pass.

Four items from the portals checklist, all CSS or one small guard:
 1. legibility at 800x450 and 821x462 (the two smallest sizes CrazyGames names)
 2. safe-area padding for the CrazyGames mobile app
 3. rewarded-ad button parity (the "no thanks" button must match the watch button)
 4. the low-quality path must also trigger on software rendering, not only on low fps
Anchors are asserted; nothing else changes.
"""
import io

SH = "src/index.html"
GJ = "src/game.js"


def edit(path, pairs):
    s = io.open(path, encoding="utf-8").read()
    for old, new in pairs:
        assert old in s, "anchor missing in %s: %r" % (path, old[:70])
        s = s.replace(old, new, 1)
    io.open(path, "w", encoding="utf-8").write(s)


edit(SH, [
    # ---- 1. legibility: never let the readouts shrink below 10px, and keep the
    # progress bar tall enough to read at 450px height
    ("""  @media (max-width:520px){ #racehud{gap:5px;padding-left:8px;padding-right:8px;} .rpill{font-size:9.5px;padding:5px 8px;letter-spacing:.10em;} }""",
     """  @media (max-width:520px){ #racehud{gap:5px;padding-left:8px;padding-right:8px;} .rpill{font-size:10px;padding:5px 8px;letter-spacing:.09em;} }
  /* small windows (800x450, 821x462): keep every readout at 10px or more, tighten only the padding */
  @media (max-height:520px){ .rpill{font-size:10px;padding:4px 8px;letter-spacing:.10em;} }
  @media (max-height:460px){ .rpill{font-size:10px;padding:3px 7px;letter-spacing:.08em;} #glbar{top:44px;height:12px;} }"""),

    # ---- 2. safe area: the CrazyGames mobile app draws over the top and bottom edges
    ("""  #racehud{position:absolute;left:0;right:0;top:0;display:none;justify-content:space-between;gap:8px;
    padding:calc(8px + var(--safe-area-inset-top, 0px)) 12px 0;z-index:4;pointer-events:none;}""",
     """  #racehud{position:absolute;left:0;right:0;top:0;display:none;justify-content:space-between;gap:8px;
    padding:calc(8px + env(safe-area-inset-top, 0px)) calc(12px + env(safe-area-inset-right, 0px)) 0 calc(12px + env(safe-area-inset-left, 0px));
    z-index:4;pointer-events:none;}"""),

    ("#home{position:absolute;inset:0;display:none;z-index:2;padding:10px;place-items:center;",
     "#home{position:absolute;inset:0;display:none;z-index:2;padding:calc(10px + env(safe-area-inset-top, 0px)) calc(10px + env(safe-area-inset-right, 0px)) calc(10px + env(safe-area-inset-bottom, 0px)) calc(10px + env(safe-area-inset-left, 0px));place-items:center;"),

    # ---- 3. rewarded-ad parity: the "no thanks" path becomes a real button of the
    # same size and weight as the watch button, only quieter in colour
    ("""  #revivecoins{
    pointer-events:auto;display:block;width:100%;margin-top:8px;border:0;background:none;
    color:#8fa6c8;font-size:11px;letter-spacing:.1em;font-weight:700;text-decoration:underline;
    cursor:pointer;padding:4px;""",
     """  #revivecoins{
    pointer-events:auto;display:block;width:100%;margin-top:8px;border:1px solid rgba(255,255,255,.22);background:rgba(12,20,34,.55);
    color:#cfe0ff;font-size:clamp(13px,2.2vh,16px);letter-spacing:.12em;font-weight:900;text-decoration:none;
    border-radius:14px;cursor:pointer;padding:14px 6px;"""),
])

# ---- 4. software rendering must not wait for the fps watcher
edit(GJ, [
    ("""  function detectLowEnd() {
    var mem = navigator.deviceMemory || 4;
    var cores = navigator.hardwareConcurrency || 4;
    return mem <= 3 || cores <= 4;
  }""",
     """  function detectLowEnd() {
    var mem = navigator.deviceMemory || 4;
    var cores = navigator.hardwareConcurrency || 4;
    if (mem <= 3 || cores <= 4) return true;
    /* software rendering (no GPU, a blocked driver, a locked-down school laptop):
       the scene cannot hold 60 fps there, so start light instead of waiting to fail */
    try {
      var c = document.createElement("canvas");
      var gl = c.getContext("webgl") || c.getContext("experimental-webgl");
      if (!gl) return true;
      var ext = gl.getExtension("WEBGL_debug_renderer_info");
      var name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
      if (/swiftshader|software|basic render|llvmpipe/i.test(name)) return true;
      if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) return true;
    } catch (e) { return true; }
    return false;
  }"""),
])

print("checklist patch applied")
