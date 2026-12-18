#!/usr/bin/env python3
"""Weave or Wreck 1.4 - art direction pass ("Sunset Run").

Rewrites the stage palettes, ground, road, city lighting and the roadside light
colours in src/race3d.js, and restyles the start-screen logo and the in-run HUD
in src/index.html. Every anchor is asserted, so it either applies cleanly or
fails loudly. Geometry, physics, controls and the SDK are untouched.
"""
import io, sys

R3 = "src/race3d.js"
SH = "src/index.html"


def edit(path, pairs):
    s = io.open(path, encoding="utf-8").read()
    for old, new in pairs:
        assert old in s, "anchor missing in %s: %r" % (path, old[:70])
        s = s.replace(old, new, 1)
    io.open(path, "w", encoding="utf-8").write(s)


# ---------------------------------------------------------------- art: palette
edit(R3, [
    # horizon
    ("var HORIZON = 0x170c2b;", "var HORIZON = 0x4a2a18;"),

    # three stages become three times of day on the same desert highway
    ("""  var STAGE_LOOK = [
    { fog: 0x121a2c, sky: [[0, "#0d1322"], [0.3, "#1c2742"], [0.58, "#131a2b"], [1, "#070910"]],
      left: 0x6fd0e6, right: 0x9d93e8, haloL: "rgba(150,220,240,0.45)", haloR: "rgba(180,170,240,0.45)" },
    { fog: 0x1a1c30, sky: [[0, "#111428"], [0.3, "#242a45"], [0.58, "#181b30"], [1, "#08090f"]],
      left: 0xdfbc84, right: 0xc79ab0, haloL: "rgba(235,215,175,0.42)", haloR: "rgba(215,180,200,0.42)" },
    { fog: 0x131c2e, sky: [[0, "#0c1422"], [0.3, "#1d2a44"], [0.58, "#141c2e"], [1, "#07090f"]],
      left: 0x8fb6f0, right: 0xd9c48a, haloL: "rgba(170,200,240,0.40)", haloR: "rgba(230,215,170,0.40)" }
  ];""",
     """  /* SUNSET RUN: one desert highway at three times of day - golden hour, magenta
     dusk, then blue night. The sky, the fog, the ground and the rail lights all
     move together, so each stage reads as a different hour, not a different skin. */
  var STAGE_LOOK = [
    { fog: 0x6b3a22, sky: [[0, "#ffd08a"], [0.3, "#f08a4c"], [0.58, "#8c4136"], [1, "#2a1218"]],
      ground: 0x4a2f20, road: 0x1d1a1c, dash: 0xfff0d0,
      left: 0xffd9a0, right: 0xff8a5c, haloL: "rgba(255,200,140,0.50)", haloR: "rgba(255,140,100,0.45)" },
    { fog: 0x5a2740, sky: [[0, "#f2a0c0"], [0.3, "#b25a86"], [0.58, "#5e2f4c"], [1, "#1a0d1a"]],
      ground: 0x3d2430, road: 0x1b171c, dash: 0xffe4e8,
      left: 0xffc2e0, right: 0xffa27a, haloL: "rgba(255,180,220,0.46)", haloR: "rgba(255,160,120,0.42)" },
    { fog: 0x14202e, sky: [[0, "#22405e"], [0.3, "#16293f"], [0.58, "#0d1826"], [1, "#05080e"]],
      ground: 0x1c1a1e, road: 0x14161b, dash: 0xdce8ff,
      left: 0xffe0b0, right: 0x9fd0ff, haloL: "rgba(255,215,160,0.44)", haloR: "rgba(160,205,255,0.40)" }
  ];"""),

    # ground plane takes the stage's earth colour instead of a fixed blue-black
    ("var ground = new T.Mesh(new T.PlaneGeometry(2400, 2400), new T.MeshBasicMaterial({ color: 0x121a2e }));",
     "var ground = new T.Mesh(new T.PlaneGeometry(2400, 2400), new T.MeshBasicMaterial({ color: LK.ground }));"),

    # asphalt and lane dashes
    ("flat(TRK.ribbon(HALF, 0, 40), new T.MeshLambertMaterial({ color: 0x1c2437 }));",
     "flat(TRK.ribbon(HALF, 0, 40), new T.MeshLambertMaterial({ color: LK.road }));"),
    ("var dashMat = new T.MeshBasicMaterial({ color: 0xf2f8ff, transparent: true, opacity: 0.85 });",
     "var dashMat = new T.MeshBasicMaterial({ color: LK.dash, transparent: true, opacity: 0.85 });"),

    # the city becomes a skyline of warm-lit silhouettes rather than neon
    ("""    var sets = [
      { glow: "#57e8ff", count: 70 },
      { glow: "#ff6ad5", count: 60 },
      { glow: "#ffd98a", count: 50 }
    ];
    var roofCols = [0x2ff0ff, 0xff3fb0, 0xffc94a];""",
     """    var sets = [
      { glow: "#ffd9a0", count: 70 },
      { glow: "#ffb877", count: 60 },
      { glow: "#ffe9c4", count: 50 }
    ];
    var roofCols = [0xff9a4a, 0xff6f4a, 0xffcf8a];"""),
    ("col.setHex(si === 0 ? 0x6ee9ff : si === 1 ? 0xff7ad8 : 0xffdca0);",
     "col.setHex(si === 0 ? 0x8a6a4c : si === 1 ? 0x7a5a44 : 0x9a7a58);"),

    # street-light streaks warm up with the rest of the scene
    ("var streakMat = new T.MeshBasicMaterial({ color: 0xd8f6ff, transparent: true, opacity: 0.55,",
     "var streakMat = new T.MeshBasicMaterial({ color: 0xffe0b8, transparent: true, opacity: 0.55,"),

    # low warm sun, cool sky bounce
    ("sc.add(new T.HemisphereLight(0xa8d8ff, 0x241035, 0.9));",
     "sc.add(new T.HemisphereLight(0xffcf9a, 0x2a1608, 0.95));"),
    ("var dl = new T.DirectionalLight(0xc8e8ff, 0.55); dl.position.set(-12, 26, 10); sc.add(dl);",
     "var dl = new T.DirectionalLight(0xffb070, 0.95); dl.position.set(-20, 13, 8); sc.add(dl);"),
])

# ------------------------------------------------- art: warm default HUD accent
# New players start on the Sunset theme so the HUD accent matches the art direction.
# The picker still offers all six themes, and a returning player keeps their own choice.
edit("src/game.js", [
    ('chars: ["rookie"], char: "rookie", theme: "night"', 'chars: ["rookie"], char: "rookie", theme: "sunset"'),
    ('this.theme = store.get("tw_theme", "night");', 'this.theme = store.get("tw_theme", "sunset");'),
    ('if (!themeById(this.theme) || themeById(this.theme).id !== this.theme) this.theme = "night";',
     'if (!themeById(this.theme) || themeById(this.theme).id !== this.theme) this.theme = "sunset";'),
])

# ------------------------------------------------------ shell: logo and the HUD
edit(SH, [
    # ---- title lockup
    ("""  .hbrand{margin-top:16px;}
  .hbrand b{display:block;font-size:clamp(26px,4.4vh,38px);font-weight:900;letter-spacing:.01em;line-height:.95;color:#eaf2ff;text-shadow:0 0 26px rgba(var(--cyan-rgb),.28);}
  .hbrand b em{font-style:normal;color:var(--cyan);}
  .hbrand span{display:block;font-size:9px;letter-spacing:.24em;color:#7f96b8;font-weight:800;margin-top:6px;}""",
     """  .hbrand{margin-top:14px;}
  .hlogo{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap;line-height:.9;}
  .hlogo-w{font-size:clamp(30px,5.2vh,46px);font-weight:900;letter-spacing:-.025em;color:#fff4e4;
    text-shadow:0 3px 0 rgba(0,0,0,.45),0 0 30px rgba(255,150,80,.30);}
  .hlogo-or{font-size:clamp(10px,1.6vh,12px);font-weight:900;letter-spacing:.20em;color:#160b06;
    background:linear-gradient(180deg,#ffc76b,#ff8a3c);border-radius:3px;padding:3px 6px;transform:translateY(-6px);}
  .hlogo-k{font-size:clamp(30px,5.2vh,46px);font-weight:900;letter-spacing:-.025em;color:transparent;
    -webkit-text-stroke:1.6px #ff8a5c;text-shadow:0 0 30px rgba(255,110,60,.28);}
  .hlogo-rule{display:flex;gap:4px;margin:9px 0 7px;max-width:190px;}
  .hlogo-rule i{height:3px;flex:1;border-radius:2px;background:linear-gradient(90deg,#ffc76b,#ff5c3c);}
  .hlogo-rule i:nth-child(2){opacity:.7;} .hlogo-rule i:nth-child(3){opacity:.45;} .hlogo-rule i:nth-child(4){opacity:.25;}
  .hlogo-sub{display:block;font-size:9px;letter-spacing:.22em;color:#c8a88c;font-weight:800;}"""),

    # the old landscape rule hid every span in .hbrand; the new logo is made of spans,
    # so it must hide only the tagline
    (".hbrand span{display:none;}", ".hbrand .hlogo-sub{display:none;}"),
    (".hbrand b{font-size:20px;}", ".hlogo-w,.hlogo-k{font-size:clamp(24px,5.6vh,40px);}"),

    ("""  <div class="hbrand"><b>WEAVE<br><em>OR WRECK</em></b><span>SIX CARS &middot; THREE STAGES &middot; ONE BOSS</span></div>""",
     """  <div class="hbrand">
    <div class="hlogo"><span class="hlogo-w">WEAVE</span><span class="hlogo-or">OR</span><span class="hlogo-k">WRECK</span></div>
    <div class="hlogo-rule"><i></i><i></i><i></i><i></i></div>
    <span class="hlogo-sub">SUNSET RUN &middot; SIX CARS &middot; THREE STAGES</span>
  </div>"""),

    ("""<button id="playbtn" class="mtile live"><b>RACE</b><span>THREE NEON STAGES &middot; BEAT THE BOSS</span></button>""",
     """<button id="playbtn" class="mtile live"><b>RACE</b><span>SUNSET RUN &middot; THREE STAGES &middot; ONE BOSS</span></button>"""),

    # ---- race HUD: the capsule pills become small squared readout chips
    ("""  .rpill{font-size:11px;font-weight:900;letter-spacing:.14em;color:#eaf2ff;background:rgba(8,13,24,.78);
    border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:6px 12px;font-variant-numeric:tabular-nums;}""",
     """  .rpill{font-size:10.5px;font-weight:900;letter-spacing:.18em;color:#f8ecdd;background:rgba(26,13,8,.66);
    border:1px solid rgba(255,180,110,.28);border-radius:5px;padding:5px 11px;font-variant-numeric:tabular-nums;
    backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);}"""),

    ("""  .rpill{border-radius:999px !important;
    box-shadow:0 5px 0 rgba(5,9,18,.5), 0 8px 14px rgba(0,0,0,.35),
               inset 0 2px 4px rgba(255,255,255,.14), inset 0 -4px 8px rgba(0,0,0,.3) !important;}""",
     """  .rpill{border-radius:5px !important;background:rgba(26,13,8,.66) !important;
    border:1px solid rgba(255,180,110,.28) !important;box-shadow:0 2px 10px rgba(0,0,0,.38) !important;}"""),

    ("#rpos{color:var(--lime);}", "#rpos{color:#ffd9a0;}"),
    ("#rstage{color:#cfe0ff;}", "#rstage{color:#ffc76b;}"),
    ("#rextra{color:#7fe6ff;}", "#rextra{color:#ffb877;}"),

    # ---- HUD: squared chips, a rule under the score, no rounded pill look
    ("""  #score{
    font-size:clamp(30px,7.2vh,54px);font-weight:800;letter-spacing:-.02em;
    text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 22px rgba(var(--cyan-rgb),.35);
    font-variant-numeric:tabular-nums;
  }""",
     """  #score{
    font-size:clamp(32px,7.6vh,56px);font-weight:900;letter-spacing:-.03em;
    text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 26px rgba(255,150,80,.30);
    font-variant-numeric:tabular-nums;
  }
  #multwrap #score{padding-bottom:4px;border-bottom:3px solid rgba(255,180,110,.85);}"""),

    ("""  #mult{
    font-size:clamp(20px,4.4vh,34px);font-weight:900;letter-spacing:-.02em;color:#0b1220;
    background:var(--cyan);display:inline-block;padding:2px 10px;border-radius:10px;
    transform:skewX(-8deg);transition:transform .12s ease, background .2s ease, color .2s ease;
    font-variant-numeric:tabular-nums;
  }""",
     """  #mult{
    font-size:clamp(18px,3.8vh,28px);font-weight:900;letter-spacing:-.02em;color:#ffd9a0;
    background:rgba(28,12,6,.62);border:2px solid #ff9a4a;display:inline-block;padding:1px 9px;
    border-radius:4px;transform:none;transition:transform .12s ease, background .2s ease, color .2s ease;
    font-variant-numeric:tabular-nums;
  }
  #mult.big{background:#ff9a4a;color:#160b06;}"""),

    ("#comboTrack{height:5px;border-radius:3px;background:rgba(255,255,255,.14);margin-top:8px;overflow:hidden;}",
     "#comboTrack{height:4px;border-radius:1px;background:rgba(255,255,255,.16);margin-top:8px;overflow:hidden;}"),

    ("#comboFill{height:100%;width:0%;background:linear-gradient(90deg,var(--cyan),var(--mag));border-radius:3px;}",
     "#comboFill{height:100%;width:0%;background:linear-gradient(90deg,#ffc76b,#ff5c3c);border-radius:1px;}"),

    ("#coinsRow{display:flex;align-items:center;gap:6px;margin-top:8px;font-size:clamp(11px,1.9vh,14px);font-weight:800;color:#ffd24a;letter-spacing:.06em;}",
     "#coinsRow{display:flex;align-items:center;gap:6px;margin-top:9px;padding-top:7px;border-top:1px solid rgba(255,180,110,.22);font-size:clamp(11px,1.9vh,14px);font-weight:800;color:#ffc76b;letter-spacing:.08em;}"),

    ("#best{font-size:clamp(10px,1.7vh,13px);letter-spacing:.16em;font-weight:700;color:#8fa6c8;margin-top:6px;}",
     "#best{font-size:clamp(10px,1.7vh,13px);letter-spacing:.18em;font-weight:700;color:#c8a88c;margin-top:6px;}"),
])

print("patch applied")
