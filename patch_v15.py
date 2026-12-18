#!/usr/bin/env python3
"""Weave or Wreck 1.5 - the last three things a tester notices, plus the WebGL notice.

 1. A first-run control overlay (keyboard and touch), shown once, dismissible.
 2. A van silhouette in traffic, so the road is not all the same car shape.
 3. Menu panels restyled to the Sunset Run art direction (warm, not clay blue).
 4. A visible notice when WebGL is unavailable and the game drops to the 2D fallback.
Anchors asserted; nothing else touched.
"""
import io

SH = "src/index.html"
R3 = "src/race3d.js"
GJ = "src/game.js"


def edit(path, pairs):
    s = io.open(path, encoding="utf-8").read()
    for old, new in pairs:
        assert old in s, "anchor missing in %s: %r" % (path, old[:70])
        s = s.replace(old, new, 1)
    io.open(path, "w", encoding="utf-8").write(s)


# ---------------------------------------------------------------- 2. van body
edit(R3, [
    ("""    supercar: {
      len: 4.6, wid: 2.00, wr: 0.34, track: 2.02, wb: 2.72, roofY: 0.80, roofK: 0.76, endK: 0.90,
      wingW: 2.10, wingD: 0.54, wingY: 0.94, tailH: 0.22,
      profile: [[-2.30,0.24],[-2.30,0.46],[-2.02,0.52],[-0.95,0.66],[-0.35,0.96],[0.55,1.00],[1.50,0.86],[2.18,0.80],[2.30,0.34],[2.30,0.24]]
    }
  };""",
     """    supercar: {
      len: 4.6, wid: 2.00, wr: 0.34, track: 2.02, wb: 2.72, roofY: 0.80, roofK: 0.76, endK: 0.90,
      wingW: 2.10, wingD: 0.54, wingY: 0.94, tailH: 0.22,
      profile: [[-2.30,0.24],[-2.30,0.46],[-2.02,0.52],[-0.95,0.66],[-0.35,0.96],[0.55,1.00],[1.50,0.86],[2.18,0.80],[2.30,0.34],[2.30,0.24]]
    },
    /* a tall boxy van: the traffic mix needs one shape that is obviously not a car */
    van: {
      len: 5.4, wid: 2.15, wr: 0.44, track: 2.04, wb: 3.30, roofY: 1.34, roofK: 0.97, endK: 0.99,
      wingW: 0.01, wingD: 0.01, wingY: 0.02,
      profile: [[-2.70,0.34],[-2.70,1.52],[-2.42,1.70],[1.86,1.72],[2.40,1.30],[2.58,0.62],[2.70,0.40],[2.70,0.34]]
    }
  };"""),

    ("""  var MODEL = { hatch: "hatch", coupe: "coupe", supercar: "supercar", boss: "supercar" };""",
     """  var MODEL = { hatch: "hatch", coupe: "coupe", supercar: "supercar", boss: "supercar", van: "van" };"""),

    ("""      var mesh = makeCar(S.stage === 3 ? 0x8c5cff : colors[(i + 1) % colors.length], 0x0e0e16, S.stage === 3 ? 1.55 : 1, S.stage === 3 ? "boss" : "coupe");""",
     """      var mesh = makeCar(S.stage === 3 ? 0x8c5cff : colors[(i + 1) % colors.length], 0x0e0e16, S.stage === 3 ? 1.55 : 1,
        S.stage === 3 ? "boss" : (i % 3 === 0 ? "van" : "coupe"));"""),
])

# ------------------------------------- 3. menu panels in the Sunset Run palette
edit(SH, [
    ("""  :root{ --clay1:#44608c; --clay2:#2e4366; --clay3:#0d1524; }""",
     """  :root{ --clay1:#4a3226; --clay2:#2b1a14; --clay3:#150c08; }"""),
    ("""    background:linear-gradient(180deg,var(--clay1),var(--clay2)) !important;
    border:0 !important;""",
     """    background:linear-gradient(180deg,var(--clay1),var(--clay2)) !important;
    border:1px solid rgba(255,180,110,.16) !important;"""),
    ("""  .seat.filled{background:linear-gradient(180deg,#2b4064,#1d2c49) !important;}""",
     """  .seat.filled{background:linear-gradient(180deg,#3a2a20,#241812) !important;}"""),
])

# ------------------------------------------- 1 + 4. overlay and the WebGL notice
edit(SH, [
    ("""<div id="rot">""",
     """<div id="wowctl" aria-hidden="true">
  <div id="wowctlcard">
    <b>HOW TO PLAY</b>
    <div class="wowrow"><span class="wowkey">&#8592; &#8594;</span><span class="wowk">or</span><span class="wowkey">A D</span><span class="wowt">change lane</span></div>
    <div class="wowrow"><span class="wowkey">SPACE</span><span class="wowt">nitro</span></div>
    <div class="wowrow"><span class="wowkey">&#128241;</span><span class="wowt">drag left / right on a phone</span></div>
    <button id="wowctlgot">GOT IT</button>
  </div>
</div>
<div id="wowno3d" role="status"></div>
<script>
/* first-run controls: shown once per browser, never again after GOT IT */
(function(){
  var el = document.getElementById("wowctl"), got = document.getElementById("wowctlgot");
  if (!el || !got) return;
  try { if (localStorage.getItem("wowCtl") === "1") return; } catch (e) {}
  function shut(){ el.classList.remove("show"); try { localStorage.setItem("wowCtl","1"); } catch(e){} }
  got.addEventListener("click", function(ev){ ev.stopPropagation(); shut(); });
  el.addEventListener("click", function(ev){ if (ev.target === el) shut(); });
  window.addEventListener("keydown", shut, { once: true });
  setTimeout(function(){ el.classList.add("show"); }, 700);
})();
</script>
<div id="rot">"""),
])

edit(SH, [
    ("""#wowsugnote.err{color:#ff8a8a}""",
     """#wowsugnote.err{color:#ff8a8a}
#wowctl{position:fixed;inset:0;z-index:2147483500;display:none;place-items:center;padding:18px;
  background:rgba(6,3,2,.72);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
#wowctl.show{display:grid}
#wowctlcard{width:100%;max-width:330px;border-radius:16px;padding:16px;
  background:linear-gradient(180deg,#2a1a12,#150c08);border:1px solid rgba(255,180,110,.28);
  box-shadow:0 18px 60px rgba(0,0,0,.6);color:#f6e6d2}
#wowctlcard b{display:block;font-size:12px;letter-spacing:.22em;color:#ffc76b;margin-bottom:10px}
.wowrow{display:flex;align-items:center;gap:8px;margin:7px 0;font-size:12px;color:#e8d6c2}
.wowkey{font-size:11px;font-weight:900;letter-spacing:.08em;padding:4px 8px;border-radius:5px;
  background:rgba(255,180,110,.14);border:1px solid rgba(255,180,110,.35);color:#ffd9a0;white-space:nowrap}
.wowk{font-size:10px;color:#a98a72}
.wowt{color:#cbb39c;font-size:11.5px;letter-spacing:.04em}
#wowctlgot{margin-top:12px;width:100%;border:0;border-radius:10px;padding:11px;cursor:pointer;
  background:linear-gradient(90deg,#ffc76b,#ff7a3c);color:#180b05;font-weight:900;letter-spacing:.16em;font-size:12px}
#wowno3d{position:fixed;left:50%;transform:translateX(-50%);bottom:64px;z-index:2147483400;display:none;
  padding:7px 13px;border-radius:6px;background:rgba(30,14,8,.9);border:1px solid rgba(255,180,110,.35);
  color:#ffd9a0;font-size:11px;letter-spacing:.06em;font-weight:700;max-width:88vw;text-align:center}
#wowno3d.show{display:block}"""),
])

edit(GJ, [
    # tell the player when the 3D scene could not start
    ("""    if (!window.RACE3D) { startRaceLevel(level || SAVE.rlvl || 1, 5); return; }""",
     """    if (!window.RACE3D) {
      var no3d = document.getElementById("wowno3d");
      if (no3d) {
        no3d.textContent = "3D is not available on this device - running the light version";
        no3d.classList.add("show");
        setTimeout(function () { no3d.classList.remove("show"); }, 6000);
      }
      startRaceLevel(level || SAVE.rlvl || 1, 5);
      return;
    }"""),
])

print("1.5 patch applied")
