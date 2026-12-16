#!/usr/bin/env python3
"""Weave or Wreck 1.1 patch.

Applies the 1.1 changes to a copy of the 1.0 single-file build and writes the
new build. Every replacement asserts its anchor, so a changed source fails loudly
instead of silently producing a half-patched game.

  1. Track: two wide sweeping hairpins instead of eight tight ones, with long
     straights between them (was: 180-degree turns every ~55 m).
  2. Highway: HALF 7 -> 8.6, so each of the four lanes is 4.3 m wide.
  3. Portrait: camera pulled back and raised so the road reads on a tall screen.
  4. Cars: body paint becomes a clearcoated physical material, glass and trim
     get real reflectance; shapes, names and garage behaviour are unchanged.
  5. Portrait home panel: the mode tiles stack full width instead of a half tile.
"""
import re, sys

SRC = sys.argv[1] if len(sys.argv) > 1 else '/downloads/game/build-1.0.html'
DST = sys.argv[2] if len(sys.argv) > 2 else '/downloads/game/build-1.1.html'

h = open(SRC, encoding='utf-8').read()
orig = len(h)
applied = []

def sub(old, new, label, count=1):
    global h
    n = h.count(old)
    assert n == count, '%s: expected %d occurrence(s), found %d' % (label, count, n)
    h = h.replace(old, new, count)
    applied.append(label)

# ---- 1. track geometry -------------------------------------------------
sub("var R = [28, 36, 46][Math.min(2, stage - 1)];      /* turn radius grows with the stage */",
    "var R = [78, 92, 108][Math.min(2, stage - 1)];     /* wide sweeping hairpins, radius grows with the stage */",
    'track radius')
sub("var turns = 8;", "var turns = 2;", 'track turn count')
sub("var lead = 170, tail = 280;", "var lead = 240, tail = 300;", 'track lead/tail straights')
sub("straights joined by 8 circular 180-degree turns =====",
    "long straights joined by 2 wide 180-degree sweepers =====",
    'track header comment')
sub("var L = Math.max(26, (len - arcTotal) / (turns + 1));  /* straight between turns */",
    "var L = Math.max(140, (len - arcTotal) / (turns + 1));  /* straight between turns: never back-to-back bends */",
    'track straight length floor')
sub("/* the track: nine straights joined by eight circular 180-degree turns, laid out once per stage */",
    "/* the track: long straights joined by two wide circular sweepers, laid out once per stage */",
    'track build comment')

# ---- 2. wider highway --------------------------------------------------
sub("var HALF = 7, LANES = 4;", "var HALF = 8.6, LANES = 4;", 'highway width')

# ---- 3. portrait camera ------------------------------------------------
sub("if (R.port) { R.cam.fov = 74; R.cy = 5.6; R.cz = 10.6; R.cl = 1.5; R.cfz = -15; }",
    "if (R.port) { R.cam.fov = 84; R.cy = 9.6; R.cz = 13.2; R.cl = 2.5; R.cfz = -17; }",
    'portrait camera resize')
sub("var baseFov = R.port ? 74 : 62;", "var baseFov = R.port ? 84 : 62;", 'portrait camera fov per frame')
sub("R.cam.lookAt(carP.x + cfx * aheadL + S.off * 0.35, R.cl, carP.z + cfz2 * aheadL);",
    "R.cam.lookAt(carP.x + cfx * aheadL + S.off * (R.port ? 0.78 : 0.35), R.cl, carP.z + cfz2 * aheadL);",
    'portrait camera lateral follow')

# ---- 4. car materials --------------------------------------------------
old_body = """      if (n.isMesh && n.material && n.material.name === "body") {
        n.material = n.material.clone();
        n.material.color.setHex(color);
      }"""
new_body = """      if (n.isMesh && n.material && n.material.name === "body") {
        /* clearcoated paint: the imported material is flat, so give the body a
           real coat and let the generated sky environment reflect in it */
        var src2 = n.material;
        var paint = new T.MeshPhysicalMaterial({
          color: new T.Color(color),
          map: src2.map || null,
          metalness: 0.55,
          roughness: 0.30,
          envMapIntensity: 1.35,
          clearcoat: 0.9,
          clearcoatRoughness: 0.18,
          side: src2.side,
          transparent: !!src2.transparent,
          opacity: src2.opacity === undefined ? 1 : src2.opacity
        });
        paint.name = "body";
        n.material = paint;
      }"""
sub(old_body, new_body, 'car body paint')

old_carbon = """      if (n.isMesh && n.material && n.material.name === "carbon") {
        n.material = n.material.clone();
        n.material.color.setHex(color).multiplyScalar(0.62);
      }"""
new_carbon = """      if (n.isMesh && n.material && n.material.name === "carbon") {
        n.material = n.material.clone();
        n.material.color.setHex(color).multiplyScalar(0.62);
        if ("metalness" in n.material) { n.material.metalness = 0.45; n.material.roughness = 0.45; }
        if ("envMapIntensity" in n.material) { n.material.envMapIntensity = 1.1; }
      }
      if (n.isMesh && n.material && /glass|window/i.test(n.material.name || "")) {
        n.material = n.material.clone();
        n.material.transparent = true;
        n.material.opacity = 0.45;
        n.material.color = new T.Color(0x0a1826);
        if ("metalness" in n.material) { n.material.metalness = 0.9; n.material.roughness = 0.08; }
        if ("envMapIntensity" in n.material) { n.material.envMapIntensity = 1.6; }
      }
      if (n.isMesh && n.material && /chrome|trim|metal/i.test(n.material.name || "")) {
        n.material = n.material.clone();
        if ("metalness" in n.material) { n.material.metalness = 0.95; n.material.roughness = 0.18; }
        if ("envMapIntensity" in n.material) { n.material.envMapIntensity = 1.5; }
      }"""
sub(old_carbon, new_carbon, 'car carbon/glass/trim')

# ---- 5. portrait home layout ------------------------------------------
PORTRAIT_CSS = """
    /* 1.1 portrait: mode tiles stack full width inside the existing panel, nothing clipped */
    body.portrait #home .hmid{flex-direction:column;gap:8px;padding:0;}
    body.portrait #home .hmid .mtile.live{flex:0 0 auto;width:100%;}
    body.portrait #home .mrow{display:grid;grid-template-columns:1fr;gap:8px;}
    body.portrait #home .mrow .mtile{width:100%;}
    body.portrait #home .hfoot{flex-direction:column;align-items:stretch;gap:8px;padding-right:0;}
    body.portrait #home .hfoot #wowdl,body.portrait #home .hfoot #homehow{align-self:flex-start;}
  """
assert h.count("</style>") == 1
sub("</style>", PORTRAIT_CSS + "</style>", 'portrait css')

open(DST, 'w', encoding='utf-8').write(h)
print('applied %d patches:' % len(applied))
for a in applied:
    print('  -', a)
print('bytes %d -> %d' % (orig, len(h)))
