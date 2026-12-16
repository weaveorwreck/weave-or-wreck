#!/usr/bin/env python3
"""Weave or Wreck 1.3 patch: drop the Adsterra Social Bar, add the suggestion box.

Run:  python3 patch_v13.py index.html sugkey.txt > index.html.new

Every anchor is asserted, so this either applies cleanly or fails loudly.
Nothing else in the page is touched: the game code, the bottom banner tag and
the Android download button stay exactly as they were.
"""
import sys

SRC = sys.argv[1]
KEYFILE = sys.argv[2]
KEY = open(KEYFILE, encoding="utf-8").read().strip()
assert KEY and len(KEY) > 20, "web3forms access key missing"

s = open(SRC, encoding="utf-8").read()

# ---------------------------------------------------------------- 1. social bar
# Adsterra's Social Bar served gambling and scare-copy creatives. Only the
# bottom 320x50 banner stays, so the tag goes.
SB = '<script data-cfasync="false" src="https://bauval.org/14/7be771672ded24966ec779becd75775f"></script>\n'
if SB in s:
    s = s.replace(SB, "", 1)
assert "bauval.org/14/" not in s, "social bar tag still present"
assert s.count('ff97c95c78046e232e10a59b5588ff5a') >= 2, "bottom banner tag missing"

# ------------------------------------------------------------ 2. suggestion box
CSS_ANCHOR = "#home{padding-bottom:60px !important}"
assert s.count(CSS_ANCHOR) == 1, "ad strip css anchor"
CSS = CSS_ANCHOR + """
#wowsug{pointer-events:auto;border:1px solid #2a6a8f;background:rgba(18,50,74,.55);color:#c9f2ff;
  border-radius:999px;font-size:9.5px;font-weight:800;letter-spacing:.14em;cursor:pointer;
  padding:6px 12px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;font-family:inherit}
#wowsug:active{transform:scale(.97)}
#wowsug i{font-style:normal;font-size:11px}
#wowsugbox{position:fixed;inset:0;z-index:2147483600;display:none;align-items:center;justify-content:center;
  background:rgba(3,6,12,.84);padding:18px;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
#wowsugbox.show{display:flex}
#wowsugcard{width:100%;max-width:340px;background:linear-gradient(180deg,#0b1526,#070c16);
  border:1px solid rgba(49,230,255,.30);border-radius:16px;padding:16px 16px 14px;
  box-shadow:0 18px 60px rgba(0,0,0,.65);color:#eaf2ff}
#wowsugtop{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
#wowsugtop b{font-size:12px;letter-spacing:.22em;color:#31e6ff}
#wowsugclose{background:none;border:0;color:#8fa6c8;font-size:22px;line-height:1;cursor:pointer;padding:0 2px}
#wowsuglead{font-size:11.5px;line-height:1.45;color:#9fb4d2;margin-bottom:9px}
#wowsugtext{width:100%;height:88px;resize:none;border-radius:10px;border:1px solid rgba(49,230,255,.22);
  background:rgba(5,10,20,.85);color:#eaf2ff;font:inherit;font-size:12.5px;line-height:1.4;padding:9px;outline:none}
#wowsugtext:focus{border-color:rgba(49,230,255,.6)}
#wowsugname{width:100%;margin-top:8px;border-radius:10px;border:1px solid rgba(255,255,255,.12);
  background:rgba(5,10,20,.85);color:#eaf2ff;font:inherit;font-size:12px;padding:8px 9px;outline:none}
.wowsughp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none}
#wowsugsend{width:100%;margin-top:10px;border:0;border-radius:10px;padding:10px;cursor:pointer;
  background:linear-gradient(90deg,#31e6ff,#a6ff4d);color:#04121a;font-weight:900;letter-spacing:.16em;font-size:11.5px}
#wowsugsend:active{transform:scale(.99)}
#wowsugnote{min-height:14px;margin-top:8px;font-size:11px;color:#8fa6c8;letter-spacing:.04em}
#wowsugnote.err{color:#ff8a8a}"""
s = s.replace(CSS_ANCHOR, CSS, 1)

BTN_ANCHOR = '<a id="wowdl" href="WeaveOrWreck.apk" download="WeaveOrWreck.apk" rel="noopener"><i>&#8615;</i>ANDROID APP</a>'
assert s.count(BTN_ANCHOR) == 1, "android download button anchor"
s = s.replace(
    BTN_ANCHOR,
    BTN_ANCHOR + '\n    <button id="wowsug" type="button" aria-label="Send a suggestion"><i>&#128161;</i>SUGGEST</button>',
    1,
)

BOX_ANCHOR = '<div id="wowad"><div id="wowslot"></div></div>'
assert s.count(BOX_ANCHOR) == 1, "ad strip anchor"
BOX = BOX_ANCHOR + """
<div id="wowsugbox" role="dialog" aria-modal="true" aria-label="Send a suggestion">
 <div id="wowsugcard">
  <div id="wowsugtop"><b>SUGGESTION</b><button id="wowsugclose" type="button" aria-label="Close">&#215;</button></div>
  <div id="wowsuglead">Something you want in the game? Tell us in a line or two.</div>
  <textarea id="wowsugtext" maxlength="600" placeholder="e.g. a rainy night stage, or a bike"></textarea>
  <input id="wowsugname" maxlength="40" placeholder="Name (optional)" />
  <input id="wowsughp" class="wowsughp" tabindex="-1" autocomplete="off" aria-hidden="true" placeholder="Leave this empty" />
  <button id="wowsugsend" type="button">SEND</button>
  <div id="wowsugnote" role="status"></div>
 </div>
</div>"""
s = s.replace(BOX_ANCHOR, BOX, 1)

JS = """
<script id="wowsugjs">
/* Suggestion box: one textarea, posted to Web3Forms which mails it to the studio.
   Junk is dropped in the page as well as on the way in: a hidden field bots fill,
   a minimum length, no links, a human-speed delay, and one message a minute. */
(function(){
  var KEY = "%s";
  var box = document.getElementById("wowsugbox");
  if (!box) return;
  var btn = document.getElementById("wowsug"), ta = document.getElementById("wowsugtext");
  var nm = document.getElementById("wowsugname"), hp = document.getElementById("wowsughp");
  var send = document.getElementById("wowsugsend"), note = document.getElementById("wowsugnote");
  var shut = document.getElementById("wowsugclose"), opened = 0, busy = false;
  function say(t, err){ note.textContent = t || ""; note.className = err ? "err" : ""; }
  function open(){ box.classList.add("show"); opened = Date.now(); say(""); try{ ta.focus(); }catch(e){} }
  function close(){ box.classList.remove("show"); }
  btn.addEventListener("click", function(e){ e.preventDefault(); open(); });
  shut.addEventListener("click", close);
  box.addEventListener("click", function(e){ if (e.target === box) close(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape") close(); });
  send.addEventListener("click", function(){
    if (busy) return;
    var txt = (ta.value || "").replace(/\\s+/g, " ").trim();
    if (hp.value) { return; }                                   /* bot filled the trap */
    if (txt.length < 8) { say("A few more words, please.", 1); return; }
    if (/https?:|www\\.|\\[url|<a /i.test(txt)) { say("Links are not accepted.", 1); return; }
    if (Date.now() - opened < 2500) { say("Too quick - try once more.", 1); return; }
    var last = 0; try { last = +(localStorage.getItem("wowSugT") || 0); } catch(e){}
    if (Date.now() - last < 60000) { say("You already sent one. Thanks!", 1); return; }
    busy = true; say("Sending...");
    var body = {
      access_key: KEY,
      subject: "Weave or Wreck suggestion",
      from_name: "Weave or Wreck player",
      name: (nm.value || "").trim().slice(0, 40) || "anonymous",
      message: txt.slice(0, 600),
      where: location.protocol === "file:" ? "apk" : "web"
    };
    fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(body)
    }).then(function(r){ return r.json(); }).then(function(j){
      busy = false;
      if (j && j.success) {
        say("Thanks - that is in.");
        ta.value = ""; nm.value = "";
        try { localStorage.setItem("wowSugT", String(Date.now())); } catch(e){}
        setTimeout(close, 1400);
      } else { say("Could not send. Try again later.", 1); }
    }).catch(function(){ busy = false; say("No connection. Try again when you are online.", 1); });
  });
})();
</script>
""" % KEY
TAIL = "</script>\n</body>\n</html>"
assert s.rstrip().endswith(TAIL.strip()), "page tail anchor"
idx = s.rindex(TAIL)
s = s[: idx + len("</script>\n")] + JS + "</body>\n</html>\n"

open(sys.stdout.fileno(), "w", encoding="utf-8").write(s) if False else None
sys.stdout.buffer.write(s.encode("utf-8"))
