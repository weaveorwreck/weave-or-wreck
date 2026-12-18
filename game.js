
/* Traffic Weave - a one-thumb endless lane-weaver. Vanilla JS, no assets, no network. */
(function () {
  "use strict";

  var QS = new URLSearchParams(location.search);
  var TEST = QS.has("test");
  var SIM = parseFloat(QS.get("sim") || "0");
  var BOT = QS.has("bot") || SIM > 0;
  var SCENE = QS.get("scene") || "";
  var SEED = parseInt(QS.get("seed") || "0", 10) || 0;
  var _rs = SEED || (Date.now() & 0x7fffffff);
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var _R = mulberry32(_rs);
  function rnd() { return SEED ? _R() : Math.random(); }
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var rand = function (a, b) { return a + rnd() * (b - a); };
  var randi = function (a, b) { return Math.floor(a + rnd() * (b - a + 1)); };
  var sign = function (v) { return v < 0 ? -1 : (v > 0 ? 1 : 0); };

  var cv = document.getElementById("c");
  var ctx = cv.getContext("2d", { alpha: false, desynchronized: true });
  var $ = function (id) { return document.getElementById(id); };
  var elScore = $("score"), elBest = $("best"), elMult = $("mult"), elFill = $("comboFill");
  var elHint = $("hint"), elOver = $("over"), elFscore = $("fscore"), elFbest = $("fbest");
  var elNew = $("newbest"), elRank = $("rank"), elNext = $("nextms");
  var elRetry = $("retry"), elAdnote = $("adnote"), elBlocker = $("blocker"), elMute = $("mute");
  var elCoins = $("coins"), elCoinsEarned = $("coinsEarned"), elReviveAd = $("revivead");
  var elReviveCoins = $("revivecoins"), elReviveNote = $("revivenote"), elAdCoins = $("adcoins");
  var elGarageBtn = $("garagebtn"), elGaragePanel = $("garagePanel"), elGlist = $("glist"), elBlist = $("blist");
  var elBoostRow = $("boostrow"), elLvlLine = $("lvlline"), elRotate = $("rotate"), elLvlUp = $("lvlup");
  var elLvlBar = document.querySelector("#lvlbar i");
  var elGcoins = $("gcoins"), elGclose = $("gclose"), elBlockText = $("blocktext");
  var elHome = $("home"), elPlay = $("playbtn"), elHomeGarage = $("homegarage"), elHomeHow = $("homehow");
  var elHbest = $("hbest"), elHcoins = $("hcoins"), elHlevel = $("hlevel"), elHnext = $("hnext"), elHcar = $("hcar");
  var elBar = document.querySelector("#bestBar i");

  /* ------------------------------------------------------------------ store */
  var store = (function () {
    var cloud = null;
    return {
      /* the cloud data module is the primary store on CrazyGames, but localStorage is always written as
         the fallback, so a data module that silently drops writes can never lose a player's progress */
      get: function (k, d) {
        var v = null;
        try { if (cloud) v = cloud.getItem(k); } catch (e) { v = null; }
        if (v == null) { try { v = window.localStorage.getItem(k); } catch (e) {} }
        return v == null ? d : v;
      },
      set: function (k, v) {
        try { window.localStorage.setItem(k, String(v)); } catch (e) {}
        try { if (cloud) cloud.setItem(k, String(v)); } catch (e) {}
      },
      attach: function (m) { if (m) cloud = m; }
    };
  })();

  /* ------------------------------------------------------------------ audio */
  var Snd = (function () {
    var ac = null, master = null, engine = null, noiseBuf = null;
    var muted = false, userMuted = false;

    function ensure() {
      if (ac) return true;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = muted ? 0 : 0.85;
        master.connect(ac.destination);
        var n = Math.floor(ac.sampleRate * 0.7);
        noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = (rnd() * 2 - 1) * (1 - i / n);
        return true;
      } catch (e) { ac = null; return false; }
    }
    function unlock() {
      if (!ensure()) return;
      if (ac.state === "suspended") { try { ac.resume(); } catch (e) {} }
    }
    function now() { return ac ? ac.currentTime : 0; }

    function env(g, t0, a, d, peak) {
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    }

    function blip(freq, dur, type, vol, slideTo) {
      if (!ac || muted) return;
      var t0 = now();
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || "square";
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      env(g, t0, 0.005, dur, vol || 0.12);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    }

    function noise(dur, vol, f0, f1, q) {
      if (!ac || muted || !noiseBuf) return;
      var t0 = now();
      var s = ac.createBufferSource(); s.buffer = noiseBuf;
      var f = ac.createBiquadFilter(); f.type = "bandpass"; f.Q.value = q || 1.2;
      f.frequency.setValueAtTime(f0, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t0 + dur);
      var g = ac.createGain(); env(g, t0, 0.008, dur, vol || 0.2);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t0); s.stop(t0 + dur + 0.05);
    }

    return {
      unlock: unlock,
      isMuted: function () { return muted; },
      setUserMuted: function (v) { userMuted = v; this.applyMute(); },
      setSdkMute: function (v) { this._sdk = !!v; this.applyMute(); },
      applyMute: function () {
        muted = !!this._sdk || !!userMuted;
        if (master) master.gain.value = muted ? 0 : 0.85;
        if (muted) this.stopEngine();
      },
      startEngine: function () {
        if (!ensure() || muted || engine) return;
        var o1 = ac.createOscillator(); o1.type = "sawtooth"; o1.frequency.value = 48;
        var o2 = ac.createOscillator(); o2.type = "square"; o2.frequency.value = 71;
        var f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 260; f.Q.value = 5;
        var g = ac.createGain(); g.gain.value = 0.0001;
        o1.connect(f); o2.connect(f); f.connect(g); g.connect(master);
        o1.start(); o2.start();
        g.gain.setTargetAtTime(0.05, now(), 0.25);
        engine = { o1: o1, o2: o2, f: f, g: g };
      },
      stopEngine: function () {
        if (!engine || !ac) { engine = null; return; }
        var e = engine; engine = null;
        try {
          e.g.gain.setTargetAtTime(0.0001, now(), 0.06);
          setTimeout(function () { try { e.o1.stop(); e.o2.stop(); } catch (x) {} }, 320);
        } catch (x) {}
      },
      enginePower: function (p) {
        if (!engine || !ac) return;
        p = clamp(p, 0, 1);
        var f = 40 + p * 105;
        engine.o1.frequency.setTargetAtTime(f, now(), 0.09);
        engine.o2.frequency.setTargetAtTime(f * 1.49, now(), 0.09);
        engine.f.frequency.setTargetAtTime(230 + p * 820, now(), 0.12);
      },
      whoosh: function (combo) { noise(0.26, 0.16, 1400 + combo * 140, 320, 2.2); },
      crash: function () {
        noise(0.5, 0.34, 900, 90, 0.9);
        blip(180, 0.4, "sawtooth", 0.2, 40);
      },
      pickup: function () { blip(660, 0.08, "square", 0.1); setTimeout(function () { blip(990, 0.1, "square", 0.09); }, 70); },
      boost: function () { blip(220, 0.45, "sawtooth", 0.13, 880); },
      over: function () { blip(320, 0.18, "triangle", 0.1, 150); },
      best: function () {
        var seq = [523, 659, 784, 1046];
        seq.forEach(function (f, i) { setTimeout(function () { blip(f, 0.14, "triangle", 0.11); }, i * 95); });
      }
    };
  })();

  /* -------------------------------------------------------------------- sdk */
  var CG = (function () {
    var sdk = null, env = "disabled", ready = false, pending = [];
    var settings = { muteAudio: false };

    function safe(fn) {
      try { return fn(); } catch (e) { return null; }
    }
    function run(fn) {
      if (ready) safe(fn);
      else pending.push(fn);
    }
    function flush() {
      var q = pending; pending = [];
      q.forEach(function (f) { safe(f); });
    }

    function boot() {
      if (!window.CrazyGames || !window.CrazyGames.SDK) return false;
      sdk = window.CrazyGames.SDK;
      Promise.resolve()
        .then(function () { return sdk.init(); })
        .then(function () {
          ready = true;
          var e = null;
          try { e = sdk.getEnvironment(); } catch (x) {}
          if (e && typeof e.then === "function") return e;
          return e || "crazygames";
        })
        .then(function (e) {
          env = (typeof e === "string" && e) ? e : "crazygames";
          try { if (sdk.game && sdk.game.settings) settings = sdk.game.settings; } catch (x) {}
          if (settings && settings.muteAudio) Snd.setSdkMute(true);
          try {
            if (sdk.game && sdk.game.addSettingsChangeListener) {
              sdk.game.addSettingsChangeListener(function (s) {
                settings = s || settings;
                Snd.setSdkMute(!!(settings && settings.muteAudio));
              });
            }
          } catch (x) {}
          try { if (sdk.data && env === "crazygames") store.attach(sdk.data); } catch (x) {}
          flush();
          if (window.__twOnSdk) window.__twOnSdk();
        })
        .catch(function () { env = "disabled"; });
      return true;
    }

    return {
      boot: boot,
      env: function () { return env; },
      onCrazyGames: function () { return env === "crazygames"; },
      loadingStart: function () { run(function () { sdk.game.loadingStart(); }); },
      loadingStop: function () { run(function () { sdk.game.loadingStop(); }); },
      gameplayStart: function () { run(function () { sdk.game.gameplayStart(); }); },
      gameplayStop: function () { run(function () { sdk.game.gameplayStop(); }); },
      happytime: function () { run(function () { sdk.game.happytime(); }); },
      requestAd: function (type, done) {
        var called = false;
        var finish = function (res) {
          if (called) return;
          called = true;
          done(res || { status: "error", code: "other" });
        };
        if (!ready || env !== "crazygames") { finish({ status: "error", code: "disabled" }); return; }
        var t = setTimeout(function () { finish({ status: "timeout", code: "timeout" }); }, 12000);
        var started = false;
        safe(function () {
          sdk.ad.requestAd(type, {
            adStarted: function () {
              started = true;
              Snd.setSdkMute(true);
              clearTimeout(t);
              t = setTimeout(function () { finish({ status: "timeout", code: "timeout" }); }, 180000);
            },
            adFinished: function () {
              clearTimeout(t);
              Snd.setSdkMute(!!(settings && settings.muteAudio));
              finish({ status: "finished" });
            },
            adError: function (err) {
              clearTimeout(t);
              Snd.setSdkMute(!!(settings && settings.muteAudio));
              finish({ status: "error", code: (err && err.code) || "other" });
            }
          });
        });
      }
    };
  })();

  /* ------------------------------------------------------------------- ads */
  var Ads = {
    state: "unknown",
    note: "",
    ready: function () {
      if (window.__fakeAds) return true;
      return CG.onCrazyGames() && this.state !== "disabled" && this.state !== "adblock";
    },
    onError: function (code) {
      if (code === "adsDisabled") {
        this.state = "disabled";
        this.note = "Rewarded ads are not available on this version of the game.";
      } else if (code === "adblock") {
        this.state = "adblock";
        this.note = "An ad blocker is blocking ads.";
      }
      refreshAdUi();
    },
    probe: function () {
      var self = this;
      try {
        var sdk = window.CrazyGames && window.CrazyGames.SDK;
        if (sdk && sdk.ad && sdk.ad.hasAdblock) {
          Promise.resolve(sdk.ad.hasAdblock()).then(function (b) {
            if (b) { self.state = "adblock"; self.note = "An ad blocker is blocking ads."; refreshAdUi(); }
          }).catch(function () {});
        }
      } catch (e) {}
    }
  };

  /* ------------------------------------------------------------------ state */
  /* the ladder climbs from a cheap hatch to a hypercar: every step up costs more and looks it.
     ids are kept from earlier saves so nobody loses the car they already own. */
  var VEHICLES = [
    { id: "hatch",   name: "City Hatch",  type: "car",  price: 0,     lvl: 1, a: "#4deaff", b: "#0a6d8a", wf: 0.60, speed: 1.00, steer: 1.00, hit: 0.74 },
    { id: "scoot",   name: "Starter Bike", type: "bike", price: 0,    lvl: 1, a: "#9fb4d8", b: "#33415e", wf: 0.42, speed: 1.04, steer: 1.22, hit: 0.96 },
    { id: "courier", name: "Courier Bike", type: "bike", price: 450,  lvl: 3, a: "#b4ff5c", b: "#2f6b12", wf: 0.40, speed: 1.10, steer: 1.28, hit: 0.98 },
    { id: "cab",     name: "GT Coupe",    type: "car",  price: 1800,  lvl: 5, a: "#ffcf5e", b: "#7d5200", wf: 0.64, speed: 0.99, steer: 0.94, hit: 0.72 },
    { id: "sport",   name: "Sport Bike",  type: "bike", price: 3000,  lvl: 7, a: "#ff6aa8", b: "#7c1140", wf: 0.38, speed: 1.20, steer: 1.38, hit: 1.00 },
    { id: "muscle",  name: "Supercar",    type: "car",  price: 6500,  lvl: 9, a: "#ff7a45", b: "#8d2a1c", wf: 0.66, speed: 1.07, steer: 0.96, hit: 0.72 },
    { id: "hyper",   name: "Hyperbike",   type: "bike", price: 9000,  lvl: 12, a: "#eaf6ff", b: "#5a6a8a", wf: 0.36, speed: 1.30, steer: 1.45, hit: 1.04 },
    { id: "hypercar",name: "Hypercar",    type: "car",  price: 16000, lvl: 12, a: "#eaf6ff", b: "#5a6a8a", wf: 0.68, speed: 1.16, steer: 1.02, hit: 0.72 }
  ];
  var BOOSTERS = [
    { id: "shield", name: "Shield", price: 400, blurb: "Absorbs one crash per run" },
    { id: "slowmo", name: "Slow-Mo Start", price: 600, blurb: "First 6 seconds at 70% speed" },
    { id: "dblcoin", name: "Double Coins", price: 900, blurb: "Coins earned at 2x all run" }
  ];
  /* two modes and nothing else: the highway dodger, and the six-car circuit race */
  var MODES = [
    { id: "dodge", name: "DODGING", sub: "ONE THUMB \u00b7 WEAVE THROUGH TRAFFIC", time: 0, score: true },
    { id: "race",  name: "RACING",  sub: "SIX CARS \u00b7 START LAST \u00b7 OVERTAKE TO FIRST", time: 0, race: true }
  ];
  function modeById(id) {
    for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i];
    return MODES[0];
  }
  var RARITY = {
    common:    { label: "COMMON",    col: "#9fb4d8" },
    rare:      { label: "RARE",      col: "#4deaff" },
    epic:      { label: "EPIC",      col: "#b48cff" },
    legendary: { label: "LEGENDARY", col: "#ffd24a" }
  };
  var CHARS = [
    { id: "rookie",  name: "Rookie",      rar: "common",    price: 0,    skin: "#f0c39a", suit: "#3a4a63", hair: "#2b2f3a", accent: "#4deaff" },
    { id: "bolt",    name: "Bolt",        rar: "common",    price: 300,  skin: "#e8b489", suit: "#4a3320", hair: "#1f1a16", accent: "#ffcf5e" },
    { id: "wrench",  name: "Wrench",      rar: "common",    price: 500,  skin: "#e8b489", suit: "#5a3b22", hair: "#1f1a16", accent: "#ffd24a" },
    { id: "valet",   name: "Valet",       rar: "common",    price: 500,  skin: "#c98f66", suit: "#20304a", hair: "#151515", accent: "#eaf2ff" },
    { id: "cabbie",  name: "Cabbie",      rar: "common",    price: 700,  skin: "#d8a074", suit: "#3b3b1e", hair: "#0f0f0f", accent: "#ffcf5e" },
    { id: "racer",   name: "Street Racer",rar: "rare",      price: 1200, skin: "#e5ab7f", suit: "#8a1230", hair: "#141414", accent: "#ff6aa8" },
    { id: "courier", name: "Night Runner",rar: "rare",      price: 1500, skin: "#8a5a3a", suit: "#123a2a", hair: "#0e0e0e", accent: "#a6ff4d" },
    { id: "cruiser", name: "Cruiser",     rar: "rare",      price: 2000, skin: "#f2d0b0", suit: "#1b4a6b", hair: "#c9a24a", accent: "#7fe8ff" },
    { id: "vandal",  name: "Vandal",      rar: "rare",      price: 2500, skin: "#c98f66", suit: "#4a1a5e", hair: "#2a0f36", accent: "#ff6bd0" },
    { id: "drifter", name: "Drifter",     rar: "epic",      price: 4000, skin: "#f2d0b0", suit: "#3a1c6b", hair: "#c9c9d8", accent: "#b48cff" },
    { id: "owl",     name: "Night Owl",   rar: "epic",      price: 4000, skin: "#d9a273", suit: "#101a2e", hair: "#0b0b0b", accent: "#4deaff" },
    { id: "cyber",   name: "Cyber",       rar: "epic",      price: 5000, skin: "#b9c6d8", suit: "#101a2e", hair: "#2b3550", accent: "#7fe8ff" },
    { id: "ghost",   name: "Ghost",       rar: "legendary", price: 7000, skin: "#eef4ff", suit: "#2b3550", hair: "#dfe8ff", accent: "#8df3ff" },
    { id: "phantom", name: "Phantom",     rar: "legendary", price: 9000, skin: "#dfe6f2", suit: "#1a1030", hair: "#0a0a12", accent: "#b48cff" },
    { id: "overlord",name: "Overlord",    rar: "legendary", price: 9000, skin: "#c98a5a", suit: "#5a0f1e", hair: "#111111", accent: "#ffd24a" }
  ];
  var ACCS = [
    { id: "cap",     name: "Cap",          price: 0,    acc: "cap",      col: "#4deaff", slot: "HEAD" },
    { id: "beanie",  name: "Beanie",       price: 200,  acc: "beanie",   col: "#ffd24a", slot: "HEAD" },
    { id: "band",    name: "Headband",     price: 350,  acc: "band",     col: "#ff6aa8", slot: "HEAD" },
    { id: "shades",  name: "Shades",       price: 500,  acc: "shades",   col: "#0d1220", slot: "EYES" },
    { id: "phones",  name: "Headphones",   price: 700,  acc: "phones",   col: "#a6ff4d", slot: "EARS" },
    { id: "goggles", name: "Goggles",      price: 900,  acc: "shades",   col: "#7fe8ff", slot: "EYES" },
    { id: "helmet",  name: "Race Helmet",  price: 1200, acc: "helmet",   col: "#ff6aa8", slot: "HEAD" },
    { id: "mask",    name: "Face Mask",    price: 1500, acc: "mask",     col: "#b48cff", slot: "FACE" },
    { id: "visor",   name: "Neon Visor",   price: 1800, acc: "visor",    col: "#4deaff", slot: "EYES" },
    { id: "horns",   name: "Horns",        price: 2200, acc: "horns",    col: "#ff5f3d", slot: "HEAD" },
    { id: "halo",    name: "Halo",         price: 3000, acc: "halo",     col: "#ffe9a3", slot: "HEAD" },
    { id: "crown",   name: "Crown",        price: 4000, acc: "crown",    col: "#ffd24a", slot: "HEAD" }
  ];
  var THEMES = [
    { id: "night",  name: "Night",   bg1: "#070b14", bg2: "#0b1220", as1: "#191e2b", as2: "#202634", edge: "rgba(70,200,255,0.45)",  sw: "#31e6ff", acc: "#31e6ff", acc2: "#a6ff4d", mag: "#ff3d8b" },
    { id: "sunset", name: "Sunset",  bg1: "#1a0a14", bg2: "#2a1020", as1: "#2a1e26", as2: "#352634", edge: "rgba(255,140,80,0.50)",  sw: "#ff8c50", acc: "#ff9a4d", acc2: "#ffd24a", mag: "#ff5a8a" },
    { id: "toxic",  name: "Toxic",   bg1: "#04120a", bg2: "#071a10", as1: "#14231a", as2: "#1c2f22", edge: "rgba(140,255,120,0.45)", sw: "#8cff78", acc: "#8cff78", acc2: "#d8ff4d", mag: "#ff6bd0" },
    { id: "ice",    name: "Ice",     bg1: "#061018", bg2: "#0a1a26", as1: "#16222e", as2: "#1d2b39", edge: "rgba(190,235,255,0.55)", sw: "#bfeaff", acc: "#bfeaff", acc2: "#7fe8ff", mag: "#9f9dff" },
    { id: "violet", name: "Violet",  bg1: "#0c0716", bg2: "#150c26", as1: "#1e1830", as2: "#272040", edge: "rgba(180,140,255,0.50)", sw: "#b48cff", acc: "#b48cff", acc2: "#7fe8ff", mag: "#ff6aa8" },
    { id: "ember",  name: "Ember",   bg1: "#120806", bg2: "#1e0d08", as1: "#2a1a14", as2: "#34211a", edge: "rgba(255,120,60,0.50)",  sw: "#ff7a45", acc: "#ff7a45", acc2: "#ffcf5e", mag: "#ff5f3d" }
  ];
  function charById(id) {
    for (var i = 0; i < CHARS.length; i++) if (CHARS[i].id === id) return CHARS[i];
    return CHARS[0];
  }
  function currentChar() { return charById(SAVE.char); }
  function themeById(id) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return THEMES[0];
  }
  function mixHex(hex, target, f) {
    var n = parseInt(String(hex).replace("#", ""), 16);
    var t = parseInt(String(target).replace("#", ""), 16);
    var r = Math.round(((n >> 16) & 255) * (1 - f) + ((t >> 16) & 255) * f);
    var g = Math.round(((n >> 8) & 255) * (1 - f) + ((t >> 8) & 255) * f);
    var b = Math.round((n & 255) * (1 - f) + (t & 255) * f);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function hexRgb(hex) {
    var n = parseInt(String(hex).replace("#", ""), 16);
    return ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255);
  }
  function accById(id) {
    for (var i = 0; i < ACCS.length; i++) if (ACCS[i].id === id) return ACCS[i];
    return null;
  }
  function wornAcc() { return accById(SAVE.acc); }
  function ownsAcc(id) { return (SAVE.accs || []).indexOf(id) >= 0; }
  var LEVELS = [0, 300, 900, 1800, 3000, 4500, 6400, 8600, 11200, 14200, 17600, 21400, 25600];
  var MILESTONES = [500, 1500, 3000, 5000, 8000, 12000];
  var MILESTONE_COINS = [40, 90, 150, 250, 400, 600];
  var COIN_BOOST_SECS = 15;
  var REVIVE_COST = 250;
  var AD_COINS = 200;
  var AD_PER_DAY = 5;

  function vehicle() {
    for (var i = 0; i < VEHICLES.length; i++) if (VEHICLES[i].id === SAVE.veh) return VEHICLES[i];
    return VEHICLES[0];
  }
  function vehById(id) {
    for (var i = 0; i < VEHICLES.length; i++) if (VEHICLES[i].id === id) return VEHICLES[i];
    return null;
  }

  var PALETTE = ["#4deaff", "#a6ff4d", "#ffd24a", "#ff6aa8", "#ff7a45", "#b48cff", "#eaf2ff", "#ff4d4d"];
  function shade(hex, f) {
    var n = parseInt(String(hex).replace("#", ""), 16);
    var r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return "rgb(" + Math.min(255, r) + "," + Math.min(255, g) + "," + Math.min(255, b) + ")";
  }
  function vehCol(v) {
    var c = (SAVE.colors && SAVE.colors[v.id]) || null;
    if (!c) return { a: v.a, b: v.b };
    return { a: c, b: shade(c, 0.45) };
  }

  var SAVE = {
    coins: 0, owned: ["hatch", "scoot"], veh: "hatch", best: 0, bestBy: {}, colors: {}, rlvl: 1,
    adDate: "", adUsed: 0, runs: 0, boost: [], xp: 0,
    chars: ["rookie"], char: "rookie", theme: "sunset", accs: ["cap"], acc: "",
    upg: {},
    load: function () {
      this.coins = parseInt(store.get("tw_coins", "0"), 10) || 0;
      var o = store.get("tw_owned", "hatch,scoot");
      this.owned = o ? String(o).split(",").filter(function (x) { return !!vehById(x); }) : ["hatch", "scoot"];
      if (this.owned.indexOf("hatch") < 0) this.owned.push("hatch");
      if (this.owned.indexOf("scoot") < 0) this.owned.push("scoot");
      try { this.colors = JSON.parse(store.get("tw_colors", "{}")) || {}; } catch (e) { this.colors = {}; }
      var ch = store.get("tw_chars", "rookie");

      var up = store.get("tw_upg", "");
      try { this.upg = up ? JSON.parse(up) : {}; } catch (e) { this.upg = {}; }
      if (!this.upg || typeof this.upg !== "object") this.upg = {};      this.chars = ch ? String(ch).split(",").filter(function (x) { return !!charById(x) && charById(x).id === x; }) : ["rookie"];
      if (this.chars.indexOf("rookie") < 0) this.chars.push("rookie");
      var ce = store.get("tw_char", "rookie");
      this.char = (this.chars.indexOf(ce) >= 0) ? ce : "rookie";
      var ac = store.get("tw_accs", "cap");
      this.accs = ac ? String(ac).split(",").filter(function (x) { return !!accById(x) && accById(x).id === x; }) : ["cap"];
      if (this.accs.indexOf("cap") < 0) this.accs.push("cap");
      var wa = store.get("tw_acc", "");
      this.acc = (wa && this.accs.indexOf(wa) >= 0) ? wa : "";
      this.theme = store.get("tw_theme", "sunset");
      if (!themeById(this.theme) || themeById(this.theme).id !== this.theme) this.theme = "sunset";
      var v = store.get("tw_veh", "hatch");
      this.veh = (this.owned.indexOf(v) >= 0) ? v : "hatch";
      this.best = parseInt(store.get("tw_best", "0"), 10) || 0;
      try { this.bestBy = JSON.parse(store.get("tw_bestby", "{}")) || {}; } catch (e) { this.bestBy = {}; }
      this.adDate = store.get("tw_addate", "") || "";
      this.adUsed = parseInt(store.get("tw_adused", "0"), 10) || 0;
      this.runs = parseInt(store.get("tw_runs", "0"), 10) || 0;
      this.rlvl = parseInt(store.get("tw_rlvl", "1"), 10) || 1;
      this.xp = parseInt(store.get("tw_xp", "0"), 10) || 0;
      var b = store.get("tw_boost", "");
      this.boost = b ? String(b).split(",").filter(function (x) { return !!boosterById(x); }) : [];
      var today = todayKey();
      if (this.adDate !== today) { this.adDate = today; this.adUsed = 0; this.save(); }
    },
    save: function () {
      store.set("tw_coins", this.coins);
      store.set("tw_owned", this.owned.join(","));
      store.set("tw_veh", this.veh);
      store.set("tw_best", this.best);
      store.set("tw_bestby", JSON.stringify(this.bestBy));
      store.set("tw_addate", this.adDate);
      store.set("tw_adused", this.adUsed);
      store.set("tw_runs", this.runs);
      store.set("tw_rlvl", this.rlvl || 1);
      store.set("tw_boost", this.boost.join(","));
      store.set("tw_xp", this.xp);
      store.set("tw_colors", JSON.stringify(this.colors || {}));
      store.set("tw_chars", this.chars.join(","));
      store.set("tw_upg", JSON.stringify(this.upg || {}));
      store.set("tw_char", this.char);
      store.set("tw_theme", this.theme);
      store.set("tw_accs", this.accs.join(","));
      store.set("tw_acc", this.acc);
    }
  };

  function levelFor(xp) {
    var l = 1;
    for (var i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i]) l = i + 1;
    return l;
  }
  function levelInfo() {
    var xp = SAVE.xp || 0;
    var lvl = levelFor(xp);
    var lo = LEVELS[lvl - 1] || 0;
    var hi = LEVELS[lvl] != null ? LEVELS[lvl] : null;
    var frac = hi == null ? 1 : clamp((xp - lo) / Math.max(1, hi - lo), 0, 1);
    return { lvl: lvl, xp: xp, lo: lo, hi: hi, frac: frac };
  }
  function nextUnlock() {
    for (var i = 0; i < VEHICLES.length; i++) {
      if ((SAVE.owned || []).indexOf(VEHICLES[i].id) < 0) return VEHICLES[i];
    }
    return null;
  }

  function boosterById(id) {
    for (var i = 0; i < BOOSTERS.length; i++) if (BOOSTERS[i].id === id) return BOOSTERS[i];
    return null;
  }
  function hasBoost(id) { return SAVE.boost.indexOf(id) >= 0; }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }

  var RANKS = [[0, "ROOKIE"], [300, "RIDER"], [800, "WEAVER"], [1600, "ACE"], [3000, "LEGEND"], [6000, "PHANTOM"]];

  var G = {
    gm: "endless", timeLeft: 0, finishReason: "",
    W: 0, H: 0, dpr: 1, roadX: 0, roadW: 0, laneW: 0,
    mode: "play", paused: false, t: 0, dist: 0,
    score: 0, mult: 1, combo: 0, comboT: 0, best: 0, bestAt: 0,
    px: 0, ptx: 0, py: 0, pw: 0, ph: 0, tilt: 0,
    shake: 0, flash: 0, flashCol: "255,255,255", boost: 0, crashT: 0, slowmo: 0,
    spawnT: 1.5, safeLane: 1, canT: 9, adDue: 0, deaths: 0,
    cars: [], cans: [], parts: [], pops: [], trail: [],
    rotPaused: false, hintShown: false, taps: 0, hudScore: -1, hudMult: -1, armed: false,
    coinsRun: 0, nearMisses: 0, revivesLeft: 2, reviveOffered: false, bestBefore: 0,
    shield: 0, invuln: 0, slowT: 0, coinMul: 1, coinBoostT: 0, msIndex: 0, msBanner: 0
  };

  function laneCenter(i) { return G.roadX + G.laneW * (i + 0.5); }
  function baseSpeed() { return G.H * 0.60; }
  function curSpeed() {
    var p = clamp(G.t / 105, 0, 1);
    var s = baseSpeed() * (1 + 1.15 * p) * vehicle().speed * (modeById(G.gm).fast || 1) * (1 + 0.045 * upgRank("engine"));
    if (G.boost > 0) s *= 1.32;
    return s;
  }

  /* ----------------------------------------------------------------- resize */
  var bgGrad = null, vignette = null, lightSprite = null, glowSprite = null;
  var PERF = { low: false, frames: 0, t0: 0, auto: true };
  function detectLowEnd() {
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
  }

  function makeRadial(size, inner, outer) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    var g = c.getContext("2d");
    var rg = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    rg.addColorStop(0, inner);
    rg.addColorStop(1, outer);
    g.fillStyle = rg;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function resize() {
    G.dpr = Math.min(window.devicePixelRatio || 1, PERF.low ? 1.25 : 2);
    G.W = cv.clientWidth || window.innerWidth;
    G.H = cv.clientHeight || window.innerHeight;
    cv.width = Math.max(1, Math.round(G.W * G.dpr));
    cv.height = Math.max(1, Math.round(G.H * G.dpr));
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    G.roadW = Math.min(G.W * 0.70, G.H * 0.95, 560);
    G.roadX = (G.W - G.roadW) / 2;
    G.laneW = G.roadW / 3;
    G.pw = G.laneW * vehicle().wf;
    G.ph = G.pw * (vehicle().type === "bike" ? 1.55 : 1.95);
    G.py = G.H - Math.min(G.H * 0.16, 175);
    G.ptx = clamp(G.ptx || laneCenter(1), G.roadX + G.pw / 2, G.roadX + G.roadW - G.pw / 2);
    G.px = clamp(G.px || G.ptx, G.roadX + G.pw / 2, G.roadX + G.roadW - G.pw / 2);

    bgGrad = ctx.createLinearGradient(0, 0, 0, G.H);
    var TH0 = themeById(SAVE.theme);
    bgGrad.addColorStop(0, TH0.bg1);
    bgGrad.addColorStop(0.55, TH0.bg2);
    bgGrad.addColorStop(1, shade(TH0.bg1, 0.7));

    vignette = ctx.createRadialGradient(G.W / 2, G.H * 0.52, G.H * 0.22, G.W / 2, G.H * 0.52, G.H * 0.85);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.62)");

    for (var i = 0; i < G.cars.length; i++) G.cars[i].x = laneCenter(G.cars[i].lane);
    for (var k = 0; k < G.cans.length; k++) G.cans[k].x = laneCenter(G.cans[k].lane || 1);
    if (G.cans.length) G.cans.forEach(function (c, idx) { if (c.lane != null) c.x = laneCenter(c.lane); });

    checkOrientation();
    document.body.classList.toggle("portrait", window.innerWidth <= window.innerHeight);

    lightSprite = makeRadial(256, "rgba(120,175,255,0.20)", "rgba(120,175,255,0)");
    glowSprite = makeRadial(128, "rgba(255,255,255,0.85)", "rgba(255,255,255,0)");
  }

  function checkOrientation() {
    /* orientation-adaptive: no rotate gate, the layout follows the screen */
    if (elRotate) elRotate.classList.remove("show");
    if (G.rotPaused) {
      G.rotPaused = false;
      if (G.mode === "play") { CG.gameplayStart(); Snd.startEngine(); }
    }
  }

  /* ------------------------------------------------------------------ pools */
  function makeCar(lane, kind) {
    var w, h, spd, col;
    if (kind === "truck") {
      w = G.laneW * 0.80; h = w * 2.6; spd = 0.16; col = ["#2b3550", "#3a4566"];
    } else if (kind === "bike") {
      w = G.laneW * 0.34; h = w * 2.1; spd = 0.62; col = ["#4a2a52", "#6b3a78"];
    } else {
      w = G.laneW * 0.60; h = w * 1.95; spd = 0.34; col = ["#3a2233", "#552c46"];
    }
    var palette = [["#e0563f", "#8d2a1c"], ["#3f6ee0", "#1c3a8d"], ["#d8b23f", "#8d6a1c"], ["#8a4fd6", "#4b238d"], ["#3fbf9a", "#1c7d61"]];
    var p = palette[randi(0, palette.length - 1)];
    return {
      x: laneCenter(lane), y: -h, w: w, h: h, lane: lane, kind: kind || "sedan",
      spd: spd, col: p, passed: false, dead: false, wob: rand(0, 6.28)
    };
  }

  var prevBlock = [];
  function uniq(a) {
    var o = [];
    for (var i = 0; i < a.length; i++) if (o.indexOf(a[i]) < 0) o.push(a[i]);
    return o;
  }

  function topCarInLane(lane) {
    var top = null;
    for (var i = 0; i < G.cars.length; i++) {
      var c = G.cars[i];
      if (c.lane !== lane || c.dead) continue;
      if (c.y > G.py) continue;
      if (!top || c.y < top.y) top = c;
    }
    return top;
  }

  function spawnWave() {
    var wantTwo = G.t > 18 && rnd() < 0.50;
    var block = null, i, j, u, opts;
    if (wantTwo) {
      opts = [];
      for (i = 0; i < 3; i++) for (j = i + 1; j < 3; j++) {
        u = uniq(prevBlock.concat([i, j]));
        if (u.length <= 2) opts.push([i, j]);
      }
      if (opts.length) block = opts[randi(0, opts.length - 1)];
    }
    if (!block) {
      opts = [];
      for (i = 0; i < 3; i++) {
        u = uniq(prevBlock.concat([i]));
        if (u.length <= 2) opts.push([i]);
      }
      block = opts.length ? opts[randi(0, opts.length - 1)] : [randi(0, 2)];
    }
    prevBlock = block;

    for (i = 0; i < block.length; i++) {
      var l = block[i];
      var top = topCarInLane(l);
      var r = rnd();
      var kind = (r < 0.16 && G.t > 10) ? "truck" : ((r > 0.88 && G.t > 6) ? "bike" : "sedan");
      var car = makeCar(l, kind);
      if (top) {
        if (top.y > -car.h * 2.3) continue;
        car.spd = top.spd;
      }
      car.y = -car.h - rand(0, 40);
      G.cars.push(car);
    }
    var free = [0, 1, 2].filter(function (x) { return block.indexOf(x) < 0 && prevBlock.indexOf(x) < 0; });
    G.safeLane = free.length ? free[randi(0, free.length - 1)] : G.safeLane;
  }

  function spawnCan() {
    var lane = G.safeLane;
    G.cans.push({ x: laneCenter(lane), lane: lane, y: -40, r: G.laneW * 0.19, t: 0, dead: false });
  }

  function burst(x, y, n, col, spd) {
    for (var i = 0; i < n; i++) {
      if (G.parts.length > 220) break;
      var a = rand(0, 6.283), s = rand(0.3, 1) * (spd || 260);
      G.parts.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(0.25, 0.7), max: 0.7, r: rand(1.5, 4.5), col: col || "255,200,120", g: rand(60, 220)
      });
    }
  }

  function pop(text, x, y, col, size) {
    if (G.pops.length > 18) G.pops.shift();
    G.pops.push({ x: x, y: y, text: text, col: col || "#31e6ff", life: 0.9, max: 0.9, size: size || 15 });
  }

  /* ----------------------------------------------------------------- update */
  function refreshHome() {
    var li = levelInfo();
    if (elHbest) elHbest.textContent = Math.floor(SAVE.best);
    if (elHcoins) elHcoins.textContent = SAVE.coins;
    if (elHlevel) elHlevel.innerHTML = "<small>LEVEL</small>" + li.lvl;
    var xpf = document.getElementById("hxpfill");
    if (xpf) {
      var prev = li.lvl > 1 ? LEVELS[li.lvl - 2] : 0;
      var nxt = LEVELS[li.lvl - 1] || prev + 1;
      var pct = Math.max(0, Math.min(100, ((li.xp - prev) / Math.max(1, nxt - prev)) * 100));
      xpf.style.width = pct.toFixed(1) + "%";
    }
    if (elHcar) elHcar.textContent = vehicle().name.toUpperCase();
    var elHch = document.getElementById("hchar");
    if (elHch) elHch.textContent = currentChar().name.toUpperCase() + "  \u00b7  " + (RARITY[currentChar().rar] || RARITY.common).label;
    drawHomePreview();
    var nu = nextUnlock();
    if (elHnext) {
      if (!nu) elHnext.textContent = "ALL CARS EARNED";
      else if (li.lvl < nu.lvl) elHnext.textContent = "NEXT CAR: " + nu.name.toUpperCase() + "  \u00b7  LEVEL " + nu.lvl + "  \u00b7  " + Math.max(0, (LEVELS[nu.lvl - 1] || 0) - li.xp) + " XP TO GO";
      else elHnext.textContent = "NEXT CAR: " + nu.name.toUpperCase() + "  \u00b7  READY IN GARAGE";
    }
  }

  function renderModes() {
    var row = document.getElementById("mrow");
    if (!row) return;
    row.innerHTML = "";
    /* the primary tile is the 3D race: it is what a reviewer meets first */
    var primary = MODES[0];
    for (var pm = 0; pm < MODES.length; pm++) if (MODES[pm].race) primary = MODES[pm];
    for (var i = 0; i < MODES.length; i++) {
      if (MODES[i] === primary) continue;
      (function (m) {
        var b = document.createElement("button");
        b.className = "mtile open";
        b.innerHTML = "<i class=\"lk\">PLAY</i><b>" + m.name + "</b><span>" + m.sub + "</span>";
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          Snd.unlock();
          if (m.race) startRace3D(SAVE.rlvl || 1);
          else startRun(m.id);
        });
        row.appendChild(b);
      })(MODES[i]);
    }
    var pt = document.getElementById("playbtn");
    if (pt) pt.innerHTML = "<b>" + primary.name + "</b><span>" + primary.sub + "</span>";
  }

  function showHome() {
    G.mode = "home";
    G.cars.length = 0; G.cans.length = 0; G.parts.length = 0; G.pops.length = 0; G.trail.length = 0;
    G.score = 0; G.mult = 1; G.combo = 0; G.comboT = 0; G.boost = 0; G.crashT = 0; G.shake = 0; G.flash = 0;
    G.armed = false; G.paused = false; G.hudScore = -1; G.hudMult = -1;
    G.px = laneCenter(1); G.ptx = G.px; G.tilt = 0;
    elOver.classList.remove("show");
    if (elGaragePanel) elGaragePanel.classList.remove("show");
    if (window.RACE3D && RACE3D.showroomStop) RACE3D.showroomStop();
    refreshHome();
    renderModes();
    buildThemePalette();
    var tb = document.getElementById("topbar");
    if (tb) tb.style.visibility = "hidden";
    /* leaving a race from its exit button used to leave the race HUD and the touch pad on top of the menu */
    var rhHome = document.getElementById("racehud"); if (rhHome) rhHome.classList.remove("on");
    var tcHome = document.getElementById("tctrl"); if (tcHome) tcHome.classList.remove("on");
    var barHome = document.getElementById("glbar"); if (barHome) barHome.classList.remove("on");
    var nbHome = document.getElementById("rnitro"); if (nbHome) nbHome.style.display = "none";
    if (elHome) elHome.classList.add("show");
    checkOrient();
    hideHint();
    Snd.stopEngine();
    /* the city runs behind the menu: the first frame a reviewer sees is the game, not a black panel */
    try { if (window.RACE3D && RACE3D.menuBackdrop) RACE3D.menuBackdrop({ stage: ((SAVE.rlvl || 1) - 1) % 3 + 1, color: vehCol(vehicle()), body: bodyFor(vehicle()) }); } catch (e) {}
  }

  function startRun(modeId) {
    /* the 3D menu backdrop leaves its canvas on top of the 2D canvas, so the dodger
       used to run invisibly behind the city: stop it and hide it before we draw */
    try { if (window.RACE3D && RACE3D.stop) RACE3D.stop(); } catch (e) {}
    G.gm = modeId || G.gm || "endless";
    var mc = modeById(G.gm);
    G.timeLeft = mc.time || 0;
    G.finishReason = "";
    G.mode = "play";
    G.t = 0; G.dist = 0; G.score = 0; G.mult = 1; G.combo = 0; G.comboT = 0;
    G.cars.length = 0; G.cans.length = 0; G.parts.length = 0; G.pops.length = 0; G.trail.length = 0;
    G.px = laneCenter(1); G.ptx = G.px; G.tilt = 0;
    G.spawnT = 1.6; G.safeLane = 1; G.canT = rand(7, 11); prevBlock = [];
    G.armed = false;
    G.coinsRun = 0; G.nearMisses = 0; G.revivesLeft = (mc.oneHit ? 0 : 2 + Math.floor(upgRank("body") / 2)); G.reviveOffered = false;
    G.shield = (mc.oneHit ? 0 : (hasBoost("shield") ? 1 : 0));
    G.slowT = hasBoost("slowmo") ? 6 : 0;
    G.coinMul = hasBoost("dblcoin") ? 2 : 1;
    G.coinBoostT = 0; G.msIndex = 0; G.msBanner = 0; G.invuln = 0;
    G.best = SAVE.best;
    raceControls(false);
    applyVehicle();
    checkOrient();
    G.shake = 0; G.flash = 0; G.boost = 0; G.crashT = 0;
    G.paused = false;
    if (elHome) elHome.classList.remove("show");
    var tb2 = document.getElementById("topbar");
    if (tb2) tb2.style.visibility = "visible";
    elOver.classList.remove("show");
    Snd.startEngine();
    CG.gameplayStart();
    updateTimerHud();
    if (!TEST) { G.hintShown = true; showHint("TAP LEFT / RIGHT TO WEAVE", 60000); }
  }

  function nearMiss(car) {
    G.combo++;
    G.nearMisses++;
    G.coinsRun += 3 * G.coinMul * (G.coinBoostT > 0 ? 2 : 1);
    G.comboT = 2.7;
    G.mult = Math.min(1 + G.combo * 0.5, 8);
    var bonus = Math.round((5 + 3 * G.mult) * (modeById(G.gm).nearOnly ? 2.5 : 1));
    G.score += bonus;
    G.flash = Math.min(0.30, 0.08 + G.combo * 0.02);
    G.flashCol = "120,240,255";
    G.shake = Math.min(5.5, 1.6 + G.combo * 0.3);
    pop("NEAR MISS +" + bonus, car.x, car.y + car.h * 0.5, "#5cf0ff", 14 + Math.min(6, G.combo));
    Snd.whoosh(G.combo);
    if (G.combo >= 2) G.slowmo = 0.07;
    burst(car.x, car.y + car.h * 0.4, 5, "150,235,255", 150);
    if (G.combo === 5 || G.combo === 10 || G.combo === 15) pop("COMBO x" + G.mult.toFixed(1), G.W / 2, G.H * 0.34, "#ffd24a", 20);
  }

  function crash(car) {
    if (G.mode !== "play") return;
    if (G.shield > 0 && !modeById(G.gm).oneHit) {
      G.shield = 0;
      G.invuln = 1.6;
      G.shake = 9;
      G.flash = 0.34;
      G.flashCol = "120,240,255";
      Snd.crash();
      Snd.pickup();
      burst(G.px, G.py, 22, "120,240,255", 320);
      pop("SHIELD USED", G.W / 2, G.H * 0.42, "#5cf0ff", 20);
      if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) {} }
      if (car && car.y !== undefined) { car.y = G.H + 200; car.passed = true; }
      return;
    }
    if (TEST) {
      var near = [];
      G.cars.forEach(function (c) { if (Math.abs(c.y - G.py) < (c.h + G.ph) / 2 + 60) near.push(c.lane); });
      window.__boxed = uniq(near).length;
    }
    if (TEST) window.__crash = { t: +G.t.toFixed(2), px: Math.round(G.px), cx: Math.round(car.x), cy: Math.round(car.y), cw: Math.round(car.w), ch: Math.round(car.h), kind: car.kind, lane: car.lane, W: Math.round(G.W), H: Math.round(G.H), rx: Math.round(G.roadX), lw: Math.round(G.laneW), py: Math.round(G.py), pw: Math.round(G.pw), ph: Math.round(G.ph), n: G.cars.length, boxed: window.__boxed };
    G.mode = "crash";
    G.crashT = 0;
    G.shake = 15;
    G.flash = 0.45;
    G.flashCol = "255,120,90";
    Snd.crash();
    Snd.stopEngine();
    if (navigator.vibrate) { try { navigator.vibrate(55); } catch (e) {} }
    burst(G.px, G.py - G.ph * 0.2, 26, "255,190,110", 420);
    burst(G.px, G.py - G.ph * 0.2, 14, "255,90,60", 300);
    CG.gameplayStop();
  }

  function die() {
    G.mode = "dead";
    checkOrient();
    G.deaths++;
    G.adDue++;
    var s = Math.floor(G.score);
    G.coinsRun = Math.floor(G.coinsRun);
    SAVE.coins += G.coinsRun;
    var vid = vehicle().id;
    var prevV = SAVE.bestBy[vid] || 0;
    if (s > prevV) SAVE.bestBy[vid] = s;
    if (s > SAVE.best) SAVE.best = s;
    SAVE.runs = (SAVE.runs || 0) + 1;
    var lvlBefore = levelInfo().lvl;
    SAVE.xp = (SAVE.xp || 0) + s;
    var lvlAfter = levelInfo().lvl;
    G.levelUp = null;
    if (lvlAfter > lvlBefore) {
      var bonus = 0;
      for (var lv = lvlBefore + 1; lv <= lvlAfter; lv++) bonus += 500 * (lv - 1);
      SAVE.coins += bonus;
      G.levelUp = { lvl: lvlAfter, coins: bonus };
    }
    SAVE.save();
    G.best = SAVE.best;
    updateTimerHud();
    showOver(s, prevV);
  }

  function reviveNow() {
    G.mode = "play";
    G.crashT = 0;
    G.cars.length = 0; G.cans.length = 0; G.pops.length = 0;
    G.spawnT = 1.5;
    G.mult = 1; G.combo = 0; G.comboT = 0;
    G.shake = 0; G.flash = 0.35; G.flashCol = "120,255,200";
    G.armed = true;
    G.px = laneCenter(1); G.ptx = G.px;
    elOver.classList.remove("show");
    hideHint();
    Snd.startEngine();
    CG.gameplayStart();
    pop("BACK IN", G.W / 2, G.H * 0.34, "#a6ff4d", 22);
  }

  function update(dt) {
    if (G.mode === "race") { if (!G.paused && !G.rotPaused) updateRace(dt); return; }
    if (G.mode === "rcrace") { if (!G.paused && !G.rotPaused) rcUpdate(dt); return; }
    if (G.mode === "dead" || G.mode === "home" || G.mode === "lobby" || G.paused || G.rotPaused) return;

    if (G.mode === "crash") {
      G.crashT += dt;
      G.shake *= 0.90;
      stepParticles(dt);
      if (G.crashT > 0.85) die();
      return;
    }

    if (G.slowT > 0) { G.slowT -= dt; dt *= 0.70; }
    if (G.invuln > 0) G.invuln -= dt;
    if (G.coinBoostT > 0) G.coinBoostT -= dt;
    if (G.msBanner > 0) G.msBanner -= dt;

    if (!G.armed) {
      stepParticles(dt);
      G.flash = Math.max(0, G.flash - dt * 3.4);
      G.shake *= 0.9;
      syncHud();
      return;
    }

    G.t += dt;
    var spd = curSpeed();
    var ddist = spd * dt;
    G.dist += ddist;
    G.coinsRun += (ddist / 220) * G.coinMul * (G.coinBoostT > 0 ? 2 : 1);

    /* score */
    if (!modeById(G.gm).nearOnly) G.score += spd * dt * 0.06 * G.mult;

    /* timed modes end when the clock runs out */
    if (modeById(G.gm).time) {
      G.timeLeft -= dt;
      updateTimerHud();
      if (G.timeLeft <= 0) {
        G.timeLeft = 0;
        updateTimerHud();
        G.finishReason = "time";
        G.coinsRun = Math.floor(G.coinsRun);
        die();
        return;
      }
    }

    /* score milestones pay coins and start a 2x coin stretch */
    while (G.msIndex < MILESTONES.length && G.score >= MILESTONES[G.msIndex]) {
      var mc = MILESTONE_COINS[G.msIndex];
      G.coinsRun += mc * G.coinMul;
      G.coinBoostT = COIN_BOOST_SECS;
      G.flash = 0.26; G.flashCol = "255,210,74";
      G.shake = 4;
      pop(MILESTONES[G.msIndex] + "!  +" + (mc * G.coinMul) + " COINS", G.W / 2, G.H * 0.36, "#ffd24a", 20);
      pop("2X COINS FOR " + COIN_BOOST_SECS + "S", G.W / 2, G.H * 0.42, "#a6ff4d", 15);
      Snd.pickup(); Snd.boost();
      G.msIndex++;
    }

    /* combo decay */
    if (G.comboT > 0) {
      G.comboT -= dt;
      if (G.comboT <= 0) { G.combo = 0; G.mult = 1; }
    }

    /* boost */
    if (G.boost > 0) {
      G.boost -= dt;
      if (G.boost <= 0) { G.boost = 0; pop("BOOST OVER", G.W / 2, G.H * 0.3, "#8fa6c8", 13); }
    }

    /* steering */
    var prevX = G.px;
    var rate = G.laneW * 4.6 * vehicle().steer * dt * (1 + 0.07 * upgRank("tyres"));
    var d = G.ptx - G.px;
    if (Math.abs(d) <= rate) G.px = G.ptx;
    else G.px += sign(d) * rate;
    G.px = clamp(G.px, G.roadX + G.pw * 0.52, G.roadX + G.roadW - G.pw * 0.52);
    var vx = (G.px - prevX) / Math.max(dt, 0.0001);
    G.tilt = lerp(G.tilt, clamp(vx / (G.laneW * 7), -1, 1) * 0.30, Math.min(1, dt * 14));

    /* exhaust trail */
    if (rnd() < dt * 55) {
      G.trail.push({ x: G.px + rand(-G.pw * 0.22, G.pw * 0.22), y: G.py + G.ph * 0.42, life: 0.45, max: 0.45, r: rand(2, 5) });
    }
    for (var i = G.trail.length - 1; i >= 0; i--) {
      var tr = G.trail[i];
      tr.life -= dt;
      tr.y += spd * 0.35 * dt;
      if (tr.life <= 0) G.trail.splice(i, 1);
    }

    /* spawn */
    G.spawnT -= dt;
    if (G.spawnT <= 0) {
      spawnWave();
      var minGap = (G.laneW * 1.05) / spd + 0.16;
      var prog = clamp(G.t / 90, 0, 1);
      G.spawnT = Math.max(0.44, minGap * lerp(1.85, 1.10, prog) * rand(0.85, 1.2));
    }
    if (G.boost <= 0) {
      G.canT -= dt;
      if (G.canT <= 0) { spawnCan(); G.canT = rand(9, 15); }
    }

    /* traffic */
    for (var j = G.cars.length - 1; j >= 0; j--) {
      var c = G.cars[j];
      c.y += (spd - spd * c.spd) * dt;
      c.wob += dt * 3;

      if (G.invuln > 0) continue;
      var dx = Math.abs(c.x - G.px);
      var overlapX = dx < (c.w + G.pw) / 2 * vehicle().hit;
      var overlapY = Math.abs(c.y - G.py) < (c.h + G.ph) / 2 * vehicle().hit;
      if (overlapX && overlapY) { crash(c); return; }

      if (!c.passed && c.y + c.h * 0.5 > G.py) {
        c.passed = true;
        if (dx < (c.w + G.pw) / 2 + G.laneW * 0.35) nearMiss(c);
      }
      if (c.y > G.H + c.h * 2) G.cars.splice(j, 1);
    }

    /* pickups */
    for (var k = G.cans.length - 1; k >= 0; k--) {
      var can = G.cans[k];
      can.t += dt;
      can.y += (spd - spd * 0.15) * dt;
      if (Math.abs(can.x - G.px) < (can.r + G.pw * 0.5) && Math.abs(can.y - G.py) < (can.r + G.ph * 0.5)) {
        can.dead = true;
        G.boost = 3.4;
        G.score += 40;
        G.flash = 0.22; G.flashCol = "120,255,200";
        pop("NITRO +40", can.x, can.y, "#a6ff4d", 16);
        Snd.pickup(); Snd.boost();
        burst(can.x, can.y, 14, "170,255,120", 260);
      }
      if (can.dead || can.y > G.H + 60) G.cans.splice(k, 1);
    }

    stepParticles(dt);

    G.shake *= 0.88;
    G.flash = Math.max(0, G.flash - dt * 3.4);
    Snd.enginePower(clamp(spd / (baseSpeed() * 2.2), 0, 1) + (G.boost > 0 ? 0.2 : 0));
    syncHud();
  }

  function stepParticles(dt) {
    for (var i = G.parts.length - 1; i >= 0; i--) {
      var p = G.parts[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.vx *= 0.985;
      if (p.life <= 0) G.parts.splice(i, 1);
    }
    for (var q = G.pops.length - 1; q >= 0; q--) {
      var o = G.pops[q];
      o.life -= dt;
      o.y -= dt * 46;
      if (o.life <= 0) G.pops.splice(q, 1);
    }
  }

  /* ------------------------------------------------------------------ HUD */
  var hudCache = { score: -1, best: -1, mult: -1, coins: -1, boostKey: "" };
  function chip(text, cls) {
    var d = document.createElement("span");
    d.className = "bchip" + (cls ? " " + cls : "");
    d.textContent = text;
    return d;
  }
  function updateTimerHud() {
    var wrap = document.getElementById("timerwrap");
    var el = document.getElementById("timer");
    if (!wrap || !el) return;
    var mc = modeById(G.gm);
    if (!mc.time || G.mode === "home" || G.mode === "dead") { wrap.classList.remove("on"); return; }
    wrap.classList.add("on");
    var left = Math.max(0, Math.ceil(G.timeLeft));
    el.textContent = left;
    el.style.color = left <= 10 ? "#ff6b6b" : "";
  }

  function syncHud() {
    var s = Math.floor(G.score);
    if (s !== hudCache.score) { hudCache.score = s; elScore.textContent = s; }
    var b = Math.floor(G.best);
    if (b !== hudCache.best) { hudCache.best = b; elBest.textContent = "BEST " + b; }
    if (elBar) elBar.style.width = (G.best > 0 ? clamp(G.score / G.best, 0, 1) * 100 : 0).toFixed(1) + "%";
    var m = G.mult;
    if (m !== hudCache.mult) {
      hudCache.mult = m;
      elMult.textContent = "x" + (m % 1 === 0 ? m.toFixed(0) : m.toFixed(1));
      elMult.classList.add("big");
      setTimeout(function () { elMult.classList.remove("big"); }, 130);
      if (m >= 4) elMult.style.background = "#ffd24a";
      else if (m >= 2.5) elMult.style.background = "#ff8ac0";
      else elMult.style.background = "#31e6ff";
    }
    elFill.style.width = (clamp(G.comboT / 2.7, 0, 1) * 100).toFixed(1) + "%";
    if (elBoostRow) {
      var key = (G.shield > 0 ? "S" : "") + (G.slowT > 0 ? "L" : "") + (G.coinBoostT > 0 ? "C" : "") + (G.coinMul > 1 ? "D" : "");
      if (key !== hudCache.boostKey) {
        hudCache.boostKey = key;
        elBoostRow.innerHTML = "";
        if (G.shield > 0) elBoostRow.appendChild(chip("SHIELD", ""));
        if (G.slowT > 0) elBoostRow.appendChild(chip("SLOW-MO", "slow"));
        if (G.coinBoostT > 0) elBoostRow.appendChild(chip("2X COINS", "coin2"));
      }
    }
    var cr = Math.floor(G.coinsRun);
    if (cr !== hudCache.coins) { hudCache.coins = cr; if (elCoins) elCoins.textContent = "+" + cr + (G.coinBoostT > 0 ? " 2X" : ""); }
  }

  var hintTimer = null;
  function showHint(text, ms) {
    elHint.textContent = text;
    elHint.classList.add("on");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { elHint.classList.remove("on"); }, ms);
  }
  function hideHint() { clearTimeout(hintTimer); elHint.classList.remove("on"); }

  function rankFor(score) {
    var r = RANKS[0][1];
    for (var i = 0; i < RANKS.length; i++) if (score >= RANKS[i][0]) r = RANKS[i][1];
    return r;
  }
  function nextGoal(score) {
    var goals = [];
    for (var i = 0; i < RANKS.length; i++) if (RANKS[i][0] > score) goals.push(RANKS[i][0]);
    goals.sort(function (a, b) { return a - b; });
    return goals.length ? goals[0] : null;
  }

  function applyVehicle() {
    var v = vehicle();
    G.pw = G.laneW * v.wf;
    G.ph = G.pw * (v.type === "bike" ? 1.55 : 1.95);
    var lo = G.roadX + G.pw * 0.52, hi = G.roadX + G.roadW - G.pw * 0.52;
    G.ptx = clamp(G.ptx || laneCenter(1), lo, hi);
    G.px = clamp(G.px || laneCenter(1), lo, hi);
  }

  function isPhone() {
    if (TEST && QS.get("forcephone") === "1") return true;
    var dt = null;
    try {
      var sd = window.CrazyGames && window.CrazyGames.SDK;
      if (sd && sd.systemInfo && sd.systemInfo.device) dt = sd.systemInfo.device.type;
    } catch (e) {}
    if (dt === "mobile" || dt === "tablet") return true;
    if (dt === "desktop") return false;
    var t = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
    var mn = Math.min(screen.width || 9999, screen.height || 9999);
    return t && mn <= 620;
  }

  function orientNeeded() {
    var garageOpen = elGaragePanel && elGaragePanel.classList.contains("show");
    if (garageOpen) return "landscape";
    if (G.mode === "race" || G.mode === "lobby") return "landscape";
    if (G.mode === "play" || G.mode === "crash" || G.mode === "dead") return "portrait";
    return "landscape";
  }

  function checkOrient() {
    var el = document.getElementById("rot");
    if (!el) return;
    if (!isPhone()) {
      el.classList.remove("show");
      if (G.mode === "play" && G.orientPaused) { G.paused = false; G.orientPaused = false; }
      return;
    }
    /* Never block on orientation: a phone with rotation lock on would be stuck
       on a blank screen. The layout adapts instead; a small hint is shown. */
    el.classList.remove("show");
    if (G.mode === "play" && G.orientPaused) { G.paused = false; G.orientPaused = false; }
    var land2 = window.innerWidth > window.innerHeight;
    /* the game is played in portrait as much as landscape, so it never asks anyone to turn the phone */
    var hint = document.getElementById("orghint");
    if (hint) hint.classList.remove("show");
    document.body.classList.toggle("portrait", !land2);
  }

  function drawHomePreview() {
    var cvs = document.getElementById("hprev");
    if (!cvs) return;
    var c = cvs.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = cvs.clientWidth || 150, H = cvs.clientHeight || 86;
    cvs.width = Math.max(1, Math.round(W * dpr));
    cvs.height = Math.max(1, Math.round(H * dpr));
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    var v = vehicle();
    var ratio = v.type === "bike" ? 1.55 : 1.95;
    var hh = H * 0.70, ww = hh / ratio;
    var col = vehCol(v);
    var ch = currentChar();
    c.save();
    c.translate(W * 0.70, H * 0.54);
    var old = ctx;
    ctx = c;
    try {
      if (v.type === "bike") drawBike(ww, hh, v, col);
      else drawCarBody(0, 0, ww, hh, col.a, col.b, { player: true });
      drawChar(ww, hh, ch, v.type);
    } catch (e) {} finally { ctx = old; }
    c.restore();
    drawBust(c, W * 0.21, H * 0.42, H * 0.20, ch);
  }

  /* body shape follows the garage ladder: starter hatch, middle coupe, top supercar */
  function bodyFor(v) {
    if (!v || v.type !== "car") return "hatch";
    var p = v.price || 0;
    return p >= 3000 ? "supercar" : (p >= 1500 ? "coupe" : "hatch");
  }

  function drawGaragePreview() {
    var cvs = document.getElementById("gpreview");
    var info = document.getElementById("ginfo");
    if (!cvs) return;
    var v = vehicle();
    if (use3d) { window.__gpOff = window.__gpOff || document.createElement("canvas"); }
    var c = use3d ? window.__gpOff.getContext("2d") : cvs.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = cvs.clientWidth || 150, H = cvs.clientHeight || 118;
    if (use3d) { window.__gpOff.width = Math.max(1, Math.round(W * dpr)); window.__gpOff.height = Math.max(1, Math.round(H * dpr)); }
    else { cvs.width = Math.max(1, Math.round(W * dpr)); cvs.height = Math.max(1, Math.round(H * dpr)); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    var ratio = v.type === "bike" ? 1.55 : 1.95;
    var hh = Math.min(H * 0.86, W * 0.62 * ratio);
    var ww = hh / ratio;
    var col = vehCol(v);
    c.save();
    c.translate(W / 2, H / 2);
    var old = ctx;
    ctx = c;
    try {
      if (v.type === "bike") drawBike(ww, hh, v, col);
      else drawCarBody(0, 0, ww, hh, col.a, col.b, { player: true });
      drawChar(ww, hh, currentChar(), v.type);
    } catch (e) {} finally { ctx = old; }
    c.restore();
    if (info) {
      var spd = Math.round(v.speed * 100), hnd = Math.round(v.steer * 100);
      info.innerHTML = '<div class="giname">' + v.name + '</div>' +
        '<div class="gitype">' + (v.type === "bike" ? "BIKE" : "CAR") + ' \u00b7 ' + (v.type === "bike" ? "FRAGILE" : "TOUGH") + '</div>' +
        '<div class="gstat"><span>SPEED ' + spd + '</span><div class="gbar"><i style="width:' + Math.min(100, (spd - 80) * 3) + '%"></i></div></div>' +
        '<div class="gstat"><span>HANDLING ' + hnd + '</span><div class="gbar"><i style="width:' + Math.min(100, (hnd - 80) * 3) + '%"></i></div></div>';
    }
  }

  function buildColorPalette() {
    var box = document.getElementById("gcpal");
    if (!box) return;
    box.innerHTML = "";
    var v = vehicle();
    var cur = (SAVE.colors && SAVE.colors[v.id]) || v.a;
    PALETTE.forEach(function (hex) {
      var b = document.createElement("button");
      b.className = "gsw" + (String(hex).toLowerCase() === String(cur).toLowerCase() ? " on" : "");
      b.style.background = hex;
      b.title = hex;
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        if (!SAVE.colors) SAVE.colors = {};
        SAVE.colors[vehicle().id] = hex;
        SAVE.save();
        applyVehicle();
        buildGarage();
      });
      box.appendChild(b);
    });
  }

  var gTab = "veh";
  var gSel = { kind: "veh", id: null };

  function selItem() {
    if (gSel.kind === "acc") {
      var a = accById(gSel.id);
      return { kind: "acc", item: a, owned: a ? ownsAcc(a.id) : false, active: !!a && SAVE.acc === a.id };
    }
    if (gSel.kind === "char") {
      var ch = charById(gSel.id) || currentChar();
      return { kind: "char", item: ch, owned: SAVE.chars.indexOf(ch.id) >= 0, active: SAVE.char === ch.id };
    }
    var v = vehById(gSel.id) || vehicle();
    return { kind: "veh", item: v, owned: SAVE.owned.indexOf(v.id) >= 0, active: SAVE.veh === v.id };
  }

  function setGarageTab(t) {
    gTab = t;
    var panes = { veh: "panev", char: "panec", acc: "panea" };
    for (var k in panes) { var p = document.getElementById(panes[k]); if (p) p.style.display = (k === t) ? "" : "none"; }
    var btns = { veh: "gtabv", char: "gtabc", acc: "gtaba", upg: "gtabu" };
    for (var b in btns) { var e = document.getElementById(btns[b]); if (e) e.className = (b === t) ? "on" : ""; }
    var up = document.getElementById("upanel");
    if (up) up.className = (t === "upg") ? "on" : "";
    var gp = document.getElementById("garagePanel");
    if (gp) gp.className = (gp.classList.contains("show") ? "show" : "") + (t === "upg" ? " upg" : "");
    var ub = document.getElementById("uback");
    if (ub) ub.onclick = function (e) { e.stopPropagation(); setGarageTab("veh"); buildLists(); drawGaragePreview(); };
    var gv = document.getElementById("gview");
    if (gv) gv.style.display = (t === "upg") ? "none" : "";
    var gs = document.getElementById("gscroll");
    if (gs) gs.style.display = (t === "upg") ? "none" : "";
    if (t === "upg") buildUpPanel();
    var gc = document.getElementById("gcolors");
    if (gc) gc.style.display = (t === "veh") ? "" : "none";
    if (t === "char") gSel = { kind: "char", id: SAVE.char };
    else if (t === "acc") gSel = { kind: "acc", id: SAVE.acc || (ACCS[0] ? ACCS[0].id : null) };
    else gSel = { kind: "veh", id: SAVE.veh };
  }

  function pick(kind, id) {
    gSel = { kind: kind, id: id };
    buildLists();
    drawGaragePreview();
    Snd.pickup();
  }

  function buildLists() { renderVeh(); renderChars(); renderAccs(); buildBoosters(); }

  /* cars are earned with XP, not bought: the level opens the car, the garage just selects it */
  function vehUnlocked(v) { return levelInfo().lvl >= (v.lvl || 1); }
  function buyVehicle(v) {
    if (!vehUnlocked(v)) return;
    if (SAVE.owned.indexOf(v.id) < 0) SAVE.owned.push(v.id);
    SAVE.veh = v.id; SAVE.save();
    applyVehicle(); buildGarage(); Snd.pickup();
  }
  function buyChar(ch) {
    var rar = RARITY[ch.rar] || RARITY.common;
    if (SAVE.coins < ch.price || SAVE.chars.indexOf(ch.id) >= 0) return;
    SAVE.coins -= ch.price; SAVE.chars.push(ch.id); SAVE.char = ch.id; SAVE.save();
    buildGarage(); Snd.pickup();
    pop("UNLOCKED", G.W / 2, G.H * 0.4, rar.col, 20);
  }
  function buyAcc(a) {
    if (SAVE.coins < a.price || ownsAcc(a.id)) return;
    SAVE.coins -= a.price; SAVE.accs.push(a.id); SAVE.acc = a.id; SAVE.save();
    buildGarage(); Snd.pickup();
    pop("UNLOCKED", G.W / 2, G.H * 0.4, "#ffd24a", 20);
  }

  function drawGaragePreview() {
    var cvs = document.getElementById("gpreview");
    var info = document.getElementById("ginfo");
    var act = document.getElementById("gact");
    if (!cvs) return;
    var use3d = false;
    if (window.RACE3D && RACE3D.showroom) {
      var si = selItem();
      var sv = (si.kind === "veh" && si.item) ? si.item : vehicle();
      var scol = vehCol(sv);
      RACE3D.showroom(cvs, {
        color: parseInt(String(scol.a).replace("#", ""), 16) || 0x4deaff,
        body: bodyFor(sv)
      });
      use3d = true;
    }
    var sel = selItem();
    /* when the 3D showroom owns this canvas a 2D context is unavailable - skip the flat overlay */
    if (!use3d) {
    var sel = selItem();
    var c = cvs.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = cvs.clientWidth || 150, H = cvs.clientHeight || 118;
    cvs.width = Math.max(1, Math.round(W * dpr)); cvs.height = Math.max(1, Math.round(H * dpr));
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    var old = ctx;
    ctx = c;
    try {
      if (sel.kind === "veh") {
        var v = sel.item;
        var ratio = v.type === "bike" ? 1.55 : 1.95;
        var hh = Math.min(H * 0.82, W * 0.60 * ratio), ww = hh / ratio;
        var col = vehCol(v);
        c.save(); c.translate(W / 2, H * 0.52);
        if (v.type === "bike") drawBike(ww, hh, v, col);
        else drawCarBody(0, 0, ww, hh, col.a, col.b, { player: true });
        drawChar(ww, hh, currentChar(), v.type);
        c.restore();
      } else {
        var pch = sel.kind === "char" ? sel.item : currentChar();
        var ao = sel.kind === "acc" ? sel.item : wornAcc();
        var R = Math.min(H * 0.24, W * 0.17);
        c.save(); c.translate(W / 2, H * 0.36);
        drawBust(c, 0, 0, R, pch, ao);
        c.restore();
      }
    } catch (e) {} finally { ctx = old; }
    }

    if (info) {
      if (sel.kind === "veh") {
        var vv = sel.item;
        var spd = Math.round(vv.speed * 100), hnd = Math.round(vv.steer * 100);
        info.innerHTML = '<div class="giname">' + vv.name + '</div>' +
          '<div class="gitype">' + (vv.type === "bike" ? "BIKE" : "CAR") + ' \u00b7 ' + (vv.type === "bike" ? "FRAGILE" : "TOUGH") + '</div>' +
          '<div class="gstat"><span>SPEED ' + spd + '</span><div class="gbar"><i style="width:' + Math.min(100, (spd - 80) * 3) + '%"></i></div></div>' +
          '<div class="gstat"><span>HANDLING ' + hnd + '</span><div class="gbar"><i style="width:' + Math.min(100, (hnd - 80) * 3) + '%"></i></div></div>';
      } else if (sel.kind === "char") {
        var cc = sel.item, rr = RARITY[cc.rar] || RARITY.common;
        var wa = wornAcc();
        info.innerHTML = '<div class="giname">' + cc.name + '</div>' +
          '<div class="gitype" style="color:' + rr.col + '">' + rr.label + ' \u00b7 ' + (cc.price ? cc.price + " COINS" : "FREE") + '</div>' +
          '<div class="gstat"><span>ACCESSORY</span><div class="gitype" style="margin:0;color:#cfe0ff">' + (wa ? wa.name.toUpperCase() : "NONE - SHOP TAB") + '</div></div>';
      } else {
        var aa = sel.item;
        if (aa) {
          info.innerHTML = '<div class="giname">' + aa.name + '</div>' +
            '<div class="gitype">' + aa.slot + ' \u00b7 ' + (aa.price ? aa.price + " COINS" : "FREE") + '</div>' +
            '<div class="gstat"><span>SHOWN ON</span><div class="gitype" style="margin:0;color:#cfe0ff">' + currentChar().name.toUpperCase() + '</div></div>';
        } else info.innerHTML = '<div class="giname">PICK ONE</div>';
      }
    }

    if (act) {
      var label = "OWNED", dis = false, cls = "", fn = null;
      if (sel.kind === "veh") {
        var v2 = sel.item;
        if (sel.active) { label = "IN USE"; dis = true; cls = "worn"; }
        else if (sel.owned) { label = "SELECT"; cls = "own"; fn = function () { SAVE.veh = v2.id; SAVE.save(); applyVehicle(); buildGarage(); Snd.pickup(); }; }
        else if (!vehUnlocked(v2)) { label = "EARN AT LEVEL " + v2.lvl; dis = true; }
        else { label = "SELECT"; cls = "own"; fn = function () { buyVehicle(v2); }; }
      } else if (sel.kind === "char") {
        var c2 = sel.item;
        if (sel.active) { label = "WEARING"; dis = true; cls = "worn"; }
        else if (sel.owned) { label = "WEAR"; cls = "own"; fn = function () { SAVE.char = c2.id; SAVE.save(); buildGarage(); Snd.pickup(); }; }
        else { label = "BUY " + c2.price + " COINS"; dis = SAVE.coins < c2.price; fn = function () { buyChar(c2); }; }
      } else {
        var a2 = sel.item;
        if (!a2) { label = "OWNED"; dis = true; }
        else if (sel.active) { label = "WEARING"; dis = true; cls = "worn"; fn = function () { SAVE.acc = ""; SAVE.save(); buildGarage(); Snd.pickup(); }; }
        else if (sel.owned) { label = "WEAR"; cls = "own"; fn = function () { SAVE.acc = a2.id; SAVE.save(); buildGarage(); Snd.pickup(); }; }
        else { label = "BUY " + a2.price + " COINS"; dis = SAVE.coins < a2.price; fn = function () { buyAcc(a2); }; }
      }
      act.textContent = label;
      act.disabled = dis;
      act.className = cls;
      act.onclick = function (e) { e.stopPropagation(); if (fn) fn(); };
    }
  }

  /* --------------------------------------------------- performance upgrades
     Five modules, five ranks each, priced in coins. Every rank changes the
     driving for real: top speed, acceleration, steering, grip off the track
     and how many hits the car can take. */
  var UPG = [
    { id: "engine", n: "ENGINE", d: "+ TOP SPEED", max: 5, base: 600 },
    { id: "turbo", n: "TURBO", d: "+ ACCELERATION", max: 5, base: 700 },
    { id: "tyres", n: "TYRES", d: "+ HANDLING", max: 5, base: 550 },
    { id: "susp", n: "SUSPENSION", d: "+ GRIP OFF TRACK", max: 5, base: 500 },
    { id: "body", n: "BODY", d: "+ ARMOUR", max: 5, base: 800 }
  ];
  var upSel = 0;
  /* each rank of a module opens at a level, so the car grows with the player */
  /* nothing is gated: coins are the only thing an upgrade asks for */
  function upLvReq(rank) { return 0; }
  function upgRank(id) { return (SAVE.upg && SAVE.upg[id]) || 0; }
  function upgPrice(u) {
    var r = upgRank(u.id);
    if (r >= u.max) return 0;
    return Math.round((u.base * (1 + r * 0.85)) / 10) * 10;
  }
  function upgStats(extraId) {
    var r = { engine: upgRank("engine"), turbo: upgRank("turbo"), tyres: upgRank("tyres"), susp: upgRank("susp"), body: upgRank("body") };
    if (extraId && r[extraId] !== undefined && r[extraId] < 5) r[extraId] += 1;
    return {
      speed: Math.min(100, 52 + r.engine * 9),
      accel: Math.min(100, 50 + r.turbo * 10),
      handling: Math.min(100, 46 + r.tyres * 8 + r.susp * 4),
      armor: Math.min(100, 40 + r.body * 12)
    };
  }
  function buildUpPanel() {
    var list = document.getElementById("uplist");
    if (!list) return;
    list.innerHTML = "";
    for (var i = 0; i < UPG.length; i++) {
      (function (u, idx) {
        var rank = upgRank(u.id), price = upgPrice(u), segs = "";
        for (var k = 0; k < u.max; k++) segs += '<i class="' + (k < rank ? "on" : (k === rank && idx === upSel ? "cur" : "")) + '"></i>';
        var b = document.createElement("button");
        b.className = "uprow2" + (idx === upSel ? " sel" : "");
        var need = upLvReq(rank + 1), lvOk = levelInfo().lvl >= need;
        b.innerHTML = '<div><div class="un">' + u.n + '</div><div class="ur">RANK ' + rank + '/' + u.max + ' \u00b7 ' + u.d + '</div><div class="upsegs">' + segs + '</div></div>' +
          '<div class="up' + (rank >= u.max ? " max" : (lvOk ? "" : " lk")) + '">' + (rank >= u.max ? "MAX" : (lvOk ? price + " C" : "LVL " + need)) + '</div>';
        b.onclick = function (e) { e.stopPropagation(); upSel = idx; buildUpPanel(); Snd.pickup(); };
        list.appendChild(b);
      })(UPG[i], i);
    }
    var u0 = UPG[upSel];
    var now = upgStats(), next = upgStats(u0.id);
    var keys = [["speed", "SPEED"], ["accel", "ACCEL"], ["handling", "HANDLING"], ["armor", "ARMOUR"]];
    var box = document.getElementById("upstats");
    if (box) {
      var out = "";
      for (var k2 = 0; k2 < keys.length; k2++) {
        var kk = keys[k2][0], d = next[kk] - now[kk];
        out += '<div class="ustat"><b>' + keys[k2][1] + '</b><span class="uv">' + now[kk] + ' / 100</span>' +
          (d > 0 ? '<span class="ud">+' + d + '</span>' : '') +
          '<div class="ubar"><i style="width:' + now[kk] + '%"></i></div></div>';
      }
      box.innerHTML = out;
    }
    var co = document.getElementById("upcoins"); if (co) co.textContent = SAVE.coins;
    var lv = document.getElementById("uplvl"); if (lv) lv.textContent = "LVL " + levelInfo().lvl;
    var ins = document.getElementById("uinstall");
    if (ins) {
      var maxed = upgRank(u0.id) >= u0.max, price2 = upgPrice(u0);
      var need2 = upLvReq(upgRank(u0.id) + 1), lvOk2 = levelInfo().lvl >= need2;
      ins.textContent = maxed ? "MAXED OUT" : (lvOk2 ? ("INSTALL " + u0.n + " \u00b7 " + price2 + " COINS") : ("REACH LEVEL " + need2));
      ins.disabled = maxed || !lvOk2 || SAVE.coins < price2;
      ins.onclick = function (e) { e.stopPropagation(); installUpgrade(); };
    }
    drawUpPreview();
  }
  function installUpgrade() {
    var u = UPG[upSel], price = upgPrice(u);
    if (upgRank(u.id) >= u.max || SAVE.coins < price) return;
    if (levelInfo().lvl < upLvReq(upgRank(u.id) + 1)) return;
    SAVE.coins -= price;
    SAVE.upg = SAVE.upg || {};
    SAVE.upg[u.id] = upgRank(u.id) + 1;
    SAVE.save();
    Snd.pickup();
    if (elGcoins) elGcoins.textContent = SAVE.coins;
    buildUpPanel();
  }
  function drawUpPreview() {
    var cvs = document.getElementById("upprev");
    if (!cvs) return;
    var c = cvs.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = cvs.clientWidth || 240, H = cvs.clientHeight || 200;
    cvs.width = Math.max(1, Math.round(W * dpr)); cvs.height = Math.max(1, Math.round(H * dpr));
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    var old = ctx; ctx = c;
    try {
      var v = vehicle();
      var ratio = v.type === "bike" ? 1.55 : 1.95;
      var hh = Math.min(H * 0.62, W * 0.46 * ratio), ww = hh / ratio;
      var cxp = W / 2, cyp = H * 0.62, rad = Math.max(ww, hh) * 0.60;
      var rg = c.createRadialGradient(cxp, cyp, 4, cxp, cyp, rad * 1.15);
      rg.addColorStop(0, "rgba(120,230,255,0.26)");
      rg.addColorStop(1, "rgba(120,230,255,0)");
      c.fillStyle = rg;
      c.beginPath(); c.ellipse(cxp, cyp, rad * 1.15, rad * 0.44, 0, 0, 6.283); c.fill();
      c.strokeStyle = "rgba(140,235,255,0.55)"; c.lineWidth = 2;
      c.beginPath(); c.ellipse(cxp, cyp, rad * 0.92, rad * 0.34, 0, 0, 6.283); c.stroke();
      c.strokeStyle = "rgba(140,235,255,0.22)"; c.lineWidth = 6;
      c.beginPath(); c.ellipse(cxp, cyp, rad * 0.70, rad * 0.26, 0, 0, 6.283); c.stroke();
      c.save();
      c.translate(cxp, cyp - hh * 0.12);
      var col = vehCol(v);
      if (v.type === "bike") drawBike(ww, hh, v, col);
      else drawCarBody(0, 0, ww, hh, col.a, col.b, { player: true });
      drawChar(ww, hh, currentChar(), v.type);
      c.restore();
    } catch (e) {} finally { ctx = old; }
  }

  function buildGarage() {
    elGcoins.textContent = SAVE.coins;
    setGarageTab(gTab);
    buildColorPalette();
    buildLists();
    drawGaragePreview();
  }

  function renderVeh() {
    elGlist.innerHTML = "";
    VEHICLES.forEach(function (v) {
      var owned = SAVE.owned.indexOf(v.id) >= 0 || vehUnlocked(v);
      var active = SAVE.veh === v.id;
      var picked = gSel.kind === "veh" && gSel.id === v.id;
      var row = document.createElement("div");
      row.className = "vrow" + (active ? " active" : "") + (owned ? "" : " locked") + (picked ? " sel" : "");
      row.addEventListener("click", function (e) { e.stopPropagation(); pick("veh", v.id); });

      var sw = document.createElement("div");
      sw.className = "vsw";
      if (v.type === "bike") sw.style.width = "15px";
      var vcc = vehCol(v);
      sw.style.background = "linear-gradient(160deg," + vcc.a + "," + vcc.b + ")";
      row.appendChild(sw);

      var meta = document.createElement("div");
      meta.className = "vmeta";
      var nm = document.createElement("div");
      nm.className = "vname";
      nm.textContent = v.name;
      var tp = document.createElement("span");
      tp.className = "vtype";
      tp.textContent = v.type === "bike" ? "BIKE" : "CAR";
      nm.appendChild(tp);
      meta.appendChild(nm);
      var st = document.createElement("div");
      st.className = "vstats";
      st.innerHTML = "<span>SPD " + Math.round(v.speed * 100) + "</span><span>HND " + Math.round(v.steer * 100) + "</span><span>" + (v.type === "bike" ? "FRAGILE" : "TOUGH") + "</span>" + (levelInfo().lvl < v.lvl ? "<span>LVL " + v.lvl + "</span>" : "");
      meta.appendChild(st);
      row.appendChild(meta);

      var btn = document.createElement("button");
      btn.className = "vbtn";
      if (active) { btn.textContent = "IN USE"; btn.disabled = true; }
      else if (owned) {
        btn.textContent = "SELECT";
        btn.addEventListener("click", function (e) { e.stopPropagation(); SAVE.veh = v.id; SAVE.save(); applyVehicle(); buildGarage(); Snd.pickup(); });
      } else if (!vehUnlocked(v)) { btn.textContent = "LEVEL " + v.lvl; btn.disabled = true; btn.title = "Earn it at level " + v.lvl; }
      else { btn.textContent = "SELECT"; btn.addEventListener("click", function (e) { e.stopPropagation(); buyVehicle(v); }); }
      row.appendChild(btn);
      elGlist.appendChild(row);
    });
  }

  function renderChars() {
    var list = document.getElementById("clist");
    if (!list) return;
    list.innerHTML = "";
    var sorted = CHARS.slice().sort(function (a, b) { return a.price - b.price; });
    sorted.forEach(function (ch) {
      var owned = SAVE.chars.indexOf(ch.id) >= 0;
      var active = SAVE.char === ch.id;
      var rar = RARITY[ch.rar] || RARITY.common;
      var picked = gSel.kind === "char" && gSel.id === ch.id;
      var row = document.createElement("div");
      row.className = "crow" + (active ? " on" : "") + (picked ? " sel" : "");
      row.addEventListener("click", function (e) { e.stopPropagation(); pick("char", ch.id); });

      var av = document.createElement("canvas");
      av.className = "cav";
      av.width = 68; av.height = 68;
      var avc = av.getContext("2d");
      avc.scale(2, 2);
      drawBust(avc, 17, 13, 7.5, ch, wornAcc());
      row.appendChild(av);

      var main = document.createElement("div");
      main.className = "cmain";
      var nm = document.createElement("div");
      nm.className = "cname";
      nm.textContent = ch.name;
      var rr = document.createElement("div");
      rr.className = "crar";
      rr.style.color = rar.col;
      rr.textContent = rar.label + (ch.price ? "  \u00b7  " + ch.price + " COINS" : "  \u00b7  FREE");
      main.appendChild(nm); main.appendChild(rr);
      row.appendChild(main);

      var btn = document.createElement("button");
      if (active) { btn.textContent = "WORN"; btn.className = "eq"; btn.disabled = true; }
      else if (owned) {
        btn.textContent = "WEAR"; btn.className = "own";
        btn.addEventListener("click", function (e) { e.stopPropagation(); SAVE.char = ch.id; SAVE.save(); buildGarage(); Snd.pickup(); });
      } else { btn.textContent = "VIEW"; btn.addEventListener("click", function (e) { e.stopPropagation(); pick("char", ch.id); }); }
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  function renderAccs() {
    var list = document.getElementById("alist");
    if (!list) return;
    list.innerHTML = "";
    var sorted = ACCS.slice().sort(function (a, b) { return a.price - b.price; });
    sorted.forEach(function (a) {
      var owned = ownsAcc(a.id);
      var active = SAVE.acc === a.id;
      var picked = gSel.kind === "acc" && gSel.id === a.id;
      var row = document.createElement("div");
      row.className = "crow" + (active ? " on" : "") + (picked ? " sel" : "");
      row.addEventListener("click", function (e) { e.stopPropagation(); pick("acc", a.id); });

      var av = document.createElement("canvas");
      av.className = "cav";
      av.width = 68; av.height = 68;
      var avc = av.getContext("2d");
      avc.scale(2, 2);
      drawBust(avc, 17, 13, 7.5, currentChar(), a);
      row.appendChild(av);

      var main = document.createElement("div");
      main.className = "cmain";
      var nm = document.createElement("div");
      nm.className = "cname";
      nm.textContent = a.name;
      var rr = document.createElement("div");
      rr.className = "crar";
      rr.style.color = "#8fa6c8";
      rr.textContent = a.slot + "  \u00b7  " + (a.price ? a.price + " COINS" : "FREE");
      main.appendChild(nm); main.appendChild(rr);
      row.appendChild(main);

      var btn = document.createElement("button");
      if (active) { btn.textContent = "ON"; btn.className = "eq"; btn.disabled = true; }
      else if (owned) {
        btn.textContent = "WEAR"; btn.className = "own";
        btn.addEventListener("click", function (e) { e.stopPropagation(); SAVE.acc = a.id; SAVE.save(); buildGarage(); Snd.pickup(); });
      } else { btn.textContent = "VIEW"; btn.addEventListener("click", function (e) { e.stopPropagation(); pick("acc", a.id); }); }
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  function buildBoosters() {
    if (!elBlist) return;
    elBlist.innerHTML = "";
    BOOSTERS.forEach(function (b) {
      var owned = hasBoost(b.id);
      var row = document.createElement("div");
      row.className = "vrow" + (owned ? " active" : " locked");
      var meta = document.createElement("div");
      meta.className = "vmeta";
      var nm = document.createElement("div");
      nm.className = "vname";
      nm.textContent = b.name;
      meta.appendChild(nm);
      var st = document.createElement("div");
      st.className = "vstats";
      st.textContent = b.blurb;
      meta.appendChild(st);
      row.appendChild(meta);
      var btn = document.createElement("button");
      btn.className = "vbtn";
      if (owned) { btn.textContent = "OWNED"; btn.disabled = true; }
      else {
        btn.textContent = b.price + " COINS";
        if (SAVE.coins < b.price) btn.disabled = true;
        btn.addEventListener("click", function () {
          if (SAVE.coins < b.price) return;
          SAVE.coins -= b.price;
          SAVE.boost.push(b.id);
          SAVE.save();
          buildGarage();
          Snd.pickup();
          pop("UPGRADE UNLOCKED", G.W / 2, G.H * 0.4, "#a6ff4d", 20);
        });
      }
      row.appendChild(btn);
      elBlist.appendChild(row);
    });
  }

  function setBlocked(on, label) {
    if (on) {
      if (elBlockText) elBlockText.textContent = label || "LOADING";
      elBlocker.classList.add("show");
    } else {
      elBlocker.classList.remove("show");
    }
  }

  var noteTimer = null;
  function flashNote(text) {
    if (!elAdnote) return;
    elAdnote.textContent = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { refreshAdUi(); }, 2600);
  }

  function refreshAdUi() {
    var adsOk = Ads.ready();
    var coinsLeft = Math.max(0, AD_PER_DAY - SAVE.adUsed);
    var canRevive = G.revivesLeft > 0 && G.mode === "dead";
    var showReviveAd = adsOk && canRevive;
    var showReviveCoins = canRevive && SAVE.coins >= REVIVE_COST;

    if (elAdCoins) {
      elAdCoins.style.display = (adsOk && coinsLeft > 0) ? "" : "none";
      elAdCoins.textContent = "WATCH AD  +" + AD_COINS + "  (" + coinsLeft + " left)";
    }
    if (elReviveAd) elReviveAd.style.display = showReviveAd ? "" : "none";
    if (elReviveCoins) elReviveCoins.style.display = showReviveCoins ? "" : "none";
    if (elRetry) elRetry.classList.toggle("solo", !showReviveAd && !showReviveCoins);
    if (elReviveNote) {
      elReviveNote.textContent = (showReviveAd || showReviveCoins)
        ? ("REVIVES LEFT THIS RUN: " + G.revivesLeft + " / 2")
        : "";
    }
    if (elAdnote) {
      if (!adsOk && Ads.note) elAdnote.textContent = Ads.note;
      else if (!adsOk && CG.onCrazyGames()) elAdnote.textContent = "";
      else elAdnote.textContent = "";
    }
  }

  function watchCoinAd() {
    if (!Ads.ready() || SAVE.adUsed >= AD_PER_DAY) return;
    setBlocked(true, "AD");
    CG.requestAd("rewarded", function (res) {
      setBlocked(false);
      if (res.status === "finished") {
        SAVE.adUsed++;
        SAVE.coins += AD_COINS;
        SAVE.save();
        Snd.pickup();
        flashNote("+" + AD_COINS + " COINS ADDED");
        refreshAdUi();
      } else {
        Ads.onError(res.code);
        if (res.status === "error" && res.code !== "adsDisabled" && res.code !== "adblock") flashNote("NO AD AVAILABLE, TRY AGAIN");
        if (res.status === "timeout") flashNote("NO AD AVAILABLE, TRY AGAIN");
      }
    });
  }

  function reviveAd() {
    if (!Ads.ready() || G.revivesLeft <= 0) return;
    setBlocked(true, "AD");
    CG.requestAd("rewarded", function (res) {
      setBlocked(false);
      if (res.status === "finished") {
        G.revivesLeft--;
        reviveNow();
      } else {
        Ads.onError(res.code);
        flashNote("NO AD AVAILABLE, TRY AGAIN");
      }
    });
  }

  function reviveWithCoins() {
    if (G.revivesLeft <= 0 || SAVE.coins < REVIVE_COST) return;
    SAVE.coins -= REVIVE_COST;
    SAVE.save();
    G.revivesLeft--;
    Snd.pickup();
    reviveNow();
  }

  function showOver(s, prevV) {
    var isBest = s >= SAVE.best && s > 0;
    elFscore.textContent = s;
    var vid = vehicle().id;
    elFbest.textContent = "BEST " + Math.floor(SAVE.best) + "  \u00b7  " + vehicle().name.toUpperCase() + " " + Math.floor(SAVE.bestBy[vid] || 0) + (modeById(G.gm).id !== "endless" ? "  \u00b7  " + modeById(G.gm).name : "");
    elNew.classList.toggle("on", isBest);
    var li = levelInfo();
    var mco = modeById(G.gm);
    var wt = document.getElementById("wrecked");
    if (wt) wt.textContent = (G.finishReason === "time") ? "TIME UP" : "WRECKED";
    elRank.textContent = (mco.id !== "endless" ? mco.name + "  \u00b7  " : "") + rankFor(s);
    if (elLvlLine) elLvlLine.textContent = "LEVEL " + li.lvl + (li.hi ? "  \u00b7  " + (li.hi - li.xp) + " XP TO NEXT" : "");
    if (elLvlBar) elLvlBar.style.width = (li.frac * 100).toFixed(1) + "%";
    if (elLvlUp) {
      if (G.levelUp) {
        elLvlUp.textContent = "LEVEL UP!  LVL " + G.levelUp.lvl + "  \u00b7  +" + G.levelUp.coins + " COINS";
        elLvlUp.classList.add("on");
      } else elLvlUp.classList.remove("on");
    }
    var nu = nextUnlock();
    var g = nextGoal(s);
    if (nu) {
      if (li.lvl < nu.lvl) {
        elNext.textContent = "NEXT: " + nu.name.toUpperCase() + "  \u00b7  LVL " + nu.lvl + "  \u00b7  " + nu.price + " COINS  \u00b7  " + (LEVELS[nu.lvl - 1] - li.xp) + " XP TO GO";
      } else {
        var need = Math.max(0, nu.price - SAVE.coins);
        elNext.textContent = "NEXT: " + nu.name.toUpperCase() + "  \u00b7  LVL " + nu.lvl + " OK  \u00b7  " + (need > 0 ? "NEED " + need + " MORE COINS" : "READY IN GARAGE");
      }
    } else {
      elNext.textContent = g ? (g - s) + " MORE TO " + (g >= 1000 ? (g / 1000) + "K" : g) : "ALL VEHICLES UNLOCKED";
    }
    elCoinsEarned.textContent = "+" + G.coinsRun + " COINS  \u00b7  " + SAVE.coins + " TOTAL";
    G.reviveOffered = (G.revivesLeft > 0);
    refreshAdUi();
    elOver.classList.add("show");
    if (isBest && s > 0) { Snd.best(); CG.happytime(); }
    else Snd.over();
  }

  /* ------------------------------------------------------------- race mode
     A highway run, on the model of the arcade racers on Poki: one straight
     multi-lane road, traffic coming at you, coins on the tarmac. The run ends
     on a crash and the card reports the distance and the coins collected. */
  var RACE = {
    on: false, phase: "off", cd: 3.0, t: 0,
    racers: [], me: 0, results: null,
    room: "", isHost: false, maxPlayers: 8, lobbyT: 0, net: null, trackId: 0,
    steer: 0, keys: {}, gas: false, brake: false, ctrlOn: false, stick: 0,
    road: null, traffic: [], coinsArr: [], spawnT: 0.8, coinT: 1.4,
    dist: 0, coinsGot: 0, target: 2000, invuln: 0, score: false
  };

  function raceCarSpeed(veh) {
    var p = clamp((veh.price || 0) / 9000, 0, 1);
    return 0.92 + 0.30 * p;
  }

  /* measured in screen pixels: x runs across the tarmac with 0 on the centre
     line, forward is -y, so the camera only slides the world under the car */
  function roadGeom() {
    var W = G.W, H = G.H;
    var rw = W > H ? Math.min(W * 0.92, H * 1.72, 1400) : Math.min(W * 0.70, H * 1.05, 560);
    var lanes = rw > 900 ? 5 : (rw > 620 ? 5 : (rw > 330 ? 4 : 3));
    return { w: rw, lanes: lanes, laneW: rw / lanes };
  }
  function laneX(i) { var r = RACE.road || roadGeom(); return -r.w / 2 + r.laneW * (i + 0.5); }

  var BOT_NAMES = ["BLAZE", "NOVA", "RUST", "VIPER", "KITE", "ONYX", "ZED", "PIXEL", "MOTH", "TORQUE"];
  var BOT_COLS = [["#ff6aa8", "#7c1140"], ["#ffcf5e", "#7d5200"], ["#8cff78", "#2f6b12"], ["#b48cff", "#3a1c6b"], ["#ff7a45", "#8d2a1c"], ["#7fe8ff", "#0a6d8a"], ["#eaf2ff", "#5a6a8a"]];

  function raceRacerMe() {
    var v = vehicle(), col = vehCol(v);
    return {
      id: "me", name: "YOU", me: true, bot: false,
      x: 0, y: 0, a: -Math.PI / 2, speed: 0, dist: 0, place: 1, fin: 0, lane: 1,
      colA: col.a, colB: col.b, veh: v.id, bike: v.type === "bike",
      maxS: raceCarSpeed(v), vname: v.name
    };
  }
  function raceRacerBot(i) {
    var pool = VEHICLES.slice().sort(function (a, b) { return a.price - b.price; });
    var v = pool[Math.min(pool.length - 1, 1 + (i % (pool.length - 1)))];
    var c = BOT_COLS[i % BOT_COLS.length];
    return {
      id: "b" + i, name: BOT_NAMES[i % BOT_NAMES.length], bot: true,
      x: 0, y: 0, a: -Math.PI / 2, speed: 0, dist: 0, place: 1, fin: 0, lane: i % 3,
      colA: c[0], colB: c[1], veh: v.id, bike: v.type === "bike",
      maxS: raceCarSpeed(vehicle()) * (1.00 + rnd() * 0.08), vname: v.name
    };
  }
  function raceRacerGuest(g, i) {
    var pool = VEHICLES.slice().sort(function (a, b) { return a.price - b.price; });
    var v = pool[Math.min(pool.length - 1, 2 + (i % (pool.length - 1)))];
    var c = BOT_COLS[(i + 3) % BOT_COLS.length];
    return {
      id: g.id, netId: g.id, name: g.name || ("RACER " + (i + 1)), bot: false, remote: true,
      x: 0, y: 0, a: -Math.PI / 2, speed: 0, dist: 0, place: 1, fin: 0, lane: i % 3,
      colA: c[0], colB: c[1], veh: v.id, bike: v.type === "bike",
      maxS: raceCarSpeed(v), vname: v.name
    };
  }
  /* the room shares whichever race is on screen: the neon circuit or the highway */
  function netList() { return (G.mode === "rcrace") ? RC.racers : RACE.racers; }
  function netLive() { return (G.mode === "rcrace") ? RC.on : RACE.on; }

  function netRoster() {
    var out = [];
    var list = netList();
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.bot) continue;   /* the guest fills its own empty seats */
      out.push({ id: r.netId || r.id, n: r.me ? "HOST" : r.name, v: r.veh, vn: r.vname, a: r.colA, b: r.colB, bike: r.bike, ms: r.maxS, me: !!r.me });
    }
    return out;
  }

  /* no track chips any more: the highway is the same road every time */
  function buildTrackChips() {
    var box = document.getElementById("ltracks");
    if (box) { box.innerHTML = ""; box.style.display = "none"; }
  }

  function startGrid(list) {
    RACE.road = roadGeom();
    RACE.racers = list;
    RACE.traffic = []; RACE.coinsArr = [];
    RACE.spawnT = 0.9; RACE.coinT = 1.5;
    RACE.dist = 0; RACE.coinsGot = 0; RACE.t = 0; RACE.invuln = 0;
    /* the road is already busy when the lights go out, not empty for the first few seconds */
    for (var si = 0; si < RACE.road.lanes; si++) {
      var sy = -(G.H * (0.30 + 0.42 * si)) - rand(0, G.H * 0.12);
      var sw = RACE.road.laneW * 0.26;
      var sc = BOT_COLS[randi(0, BOT_COLS.length - 1)];
      RACE.traffic.push({
        x: laneX(si), y: sy, w: sw, h: sw * 1.95, onc: false,
        v: baseSpeed() * (0.34 + rnd() * 0.24), col: sc,
        lane: si, tx: laneX(si), wt: rand(0.8, 2.6), weave: rnd() < 0.55
      });
    }
    for (var i = 0; i < RACE.racers.length; i++) {
      var r = RACE.racers[i];
      r.lane = i === 0 ? Math.floor(RACE.road.lanes / 2) : (i % RACE.road.lanes);
      r.x = laneX(r.lane);
      r.y = i === 0 ? 0 : 80 + i * 96;
      r.speed = i === 0 ? 0 : baseSpeed() * 0.55;
      r.dist = 0; r.place = i + 1; r.fin = 0;
    }
  }

  function openRaceUi() {
    try { if (window.RACE3D && RACE3D.stop) RACE3D.stop(); } catch (e) {}
    G.mode = "race";
    if (elHome) elHome.classList.remove("show");
    if (elLobby) elLobby.classList.remove("show");
    if (elOver) elOver.classList.remove("show");
    if (elRaceRes) elRaceRes.classList.remove("show");
    var tb = document.getElementById("topbar");
    if (tb) tb.style.visibility = "hidden";
    var rh = document.getElementById("racehud");
    if (rh) rh.classList.add("on");
    raceControls(true);
    checkOrient();
    Snd.startEngine();
    CG.gameplayStart();
  }

  function startRace(seats) {
    var list = [raceRacerMe()];
    var guests = (NET.role === "host") ? NET.guests.slice(0, 7) : [];
    for (var g = 0; g < guests.length; g++) list.push(raceRacerGuest(guests[g], g));
    var n = Math.max(0, Math.min(7 - guests.length, (seats === undefined ? 7 : seats)));
    for (var i = 0; i < n; i++) list.push(raceRacerBot(i));
    startGrid(list);
    if (NET.role === "host" && guests.length) netPub(TOPIC + NET.code + "/down", { t: "roster", r: netRoster(), tk: 0 });
    RACE.me = 0;
    RACE.on = true; RACE.phase = "count"; RACE.cd = 3.0; RACE.results = null;
    RACE.steer = 0;
    openRaceUi();
  }

  /* the default run: the highway with nobody else on it, distance is the score */
  function startScore() {
    RACE.score = true;
    var plc = document.getElementById("rpos");
    if (plc) plc.style.display = "";
    startRace(0);
    if (plc) plc.style.display = "none";
    RACE.target = 1e9;
    var nc = document.getElementById("rcoins");
    if (nc) nc.style.display = "";
    var pc = document.getElementById("rpos");
    if (pc) pc.style.display = "none";
  }

  function startRaceFromRoster(roster, myId) {
    var list = [], meIdx = 0;
    for (var i = 0; i < roster.length; i++) {
      var e = roster[i];
      var r = {
        id: e.id, netId: e.id, name: String(e.n || "RACER"), bot: false, remote: true,
        x: 0, y: 0, a: -Math.PI / 2, speed: 0, dist: 0, place: 1, fin: 0, lane: i % 3,
        colA: e.a, colB: e.b, bike: !!e.bike, maxS: e.ms || 1, vname: e.vn || "RACER"
      };
      if (e.id === myId) { r.me = true; r.remote = false; r.name = "YOU"; meIdx = i; }
      list.push(r);
    }
    startGrid(list);
    RACE.me = meIdx;
    RACE.on = true; RACE.phase = "count"; RACE.cd = 3.0; RACE.results = null;
    RACE.steer = 0;
    openRaceUi();
  }

  function spawnTraffic() {
    var r = RACE.road, me = RACE.racers[RACE.me];
    var lane = Math.floor(rnd() * r.lanes);
    var w = r.laneW * 0.26, h = w * 1.95;
    var cols = BOT_COLS[Math.floor(rnd() * BOT_COLS.length)];
    /* most traffic runs the same way and gets overtaken; some comes at you */
    var onc = rnd() < 0.34;
    RACE.traffic.push({
      x: laneX(lane), y: me.y - G.H * 1.5, w: w, h: h, onc: onc,
      v: baseSpeed() * (onc ? (0.10 + rnd() * 0.14) : (0.34 + rnd() * 0.24)), col: cols,
      lane: lane, tx: laneX(lane), wt: rand(0.8, 2.6), weave: rnd() < 0.55
    });
  }
  function spawnCoins() {
    var r = RACE.road, me = RACE.racers[RACE.me];
    var lane = Math.floor(rnd() * r.lanes);
    RACE.coinsArr.push({ x: laneX(lane), y: me.y - G.H * 1.4, r: r.laneW * 0.17, t: rnd() * 6 });
  }

  function updateRace(dt) {
    if (!RACE.on) return;
    if (RACE.phase === "count") {
      if (NET.role !== "guest") RACE.cd -= dt;
      var el = document.getElementById("rcount");
      if (el) {
        el.classList.add("on");
        var n = Math.ceil(RACE.cd);
        el.textContent = RACE.cd > 0.35 ? String(Math.max(1, n)) : "GO";
      }
      if (RACE.cd <= 0) {
        RACE.phase = "go";
        var el2 = document.getElementById("rcount");
        if (el2) setTimeout(function () { el2.classList.remove("on"); }, 420);
      }
      drawRaceHud();
      return;
    }
    if (RACE.phase !== "go") return;
    RACE.t += dt;

    var r = RACE.road;
    var me = RACE.racers[RACE.me];
    var steerIn = clamp(RACE.steer || (RACE.keys.left ? -1 : 0) + (RACE.keys.right ? 1 : 0), -1, 1);

    if (!me.fin) {
      /* the road gets quicker the further the run goes */
      var ramp = 1 + Math.min(0.55, RACE.dist / 2600);
      var maxS = baseSpeed() * me.maxS * (1 + 0.045 * upgRank("engine")) * ramp;
      /* the speed climbs on its own: there is no brake to hold it back */
      var thr = 1;
      var rate = 2.0 * (1 + 0.10 * upgRank("turbo"));
      me.speed += (maxS * thr - me.speed) * Math.min(1, dt * rate);
      var lat = r.laneW * 3.2 * (1 + 0.07 * upgRank("tyres")) * clamp(me.speed / maxS, 0.35, 1);
      me.x += steerIn * lat * dt;
      var lim = r.w * 0.5 + r.laneW * 0.30;
      if (Math.abs(me.x) > lim) { me.x = clamp(me.x, -lim, lim); me.speed *= 0.99; }
      me.y -= me.speed * dt;
      me.dist = Math.max(0, -me.y) / 12;
      RACE.dist = me.dist;
      if (!RACE.score && me.dist >= RACE.target) { me.fin = RACE.t; finishRace(); return; }
    } else {
      me.speed *= 0.99;
    }

    if (RACE.invuln > 0) RACE.invuln -= dt;
    var cw = RACE.road.laneW * 0.24, ch = cw * 1.9;

    /* traffic: oncoming cars, so the closing speed is the two speeds added */
    RACE.spawnT -= dt;
    if (RACE.spawnT <= 0 && !me.fin) {
      spawnTraffic();
      RACE.spawnT = Math.max(0.34, 0.95 - Math.min(0.5, RACE.dist / 2200)) * (0.75 + rnd() * 0.5);
    }
    for (var i = RACE.traffic.length - 1; i >= 0; i--) {
      var t2 = RACE.traffic[i];
      t2.y += (t2.onc ? 1 : -1) * t2.v * dt;
      /* some of them change lanes, so the road has to be read, not memorised */
      if (t2.weave) {
        t2.wt -= dt;
        if (t2.wt <= 0) {
          t2.wt = rand(1.4, 3.2);
          if (Math.abs(t2.y - me.y) > G.H * 0.34) {
            var nl = t2.lane + (rnd() < 0.5 ? -1 : 1);
            if (nl >= 0 && nl < r.lanes) { t2.lane = nl; t2.tx = laneX(nl); }
          }
        }
        t2.x += (t2.tx - t2.x) * Math.min(1, dt * 2.4);
      }
      if (t2.y > me.y + G.H * 0.55) { RACE.traffic.splice(i, 1); continue; }
      if (!me.fin && RACE.score && RACE.invuln <= 0 &&
          Math.abs(t2.x - me.x) < (cw + t2.w) * 0.44 && Math.abs(t2.y - me.y) < (ch + t2.h) * 0.44) {
        me.fin = RACE.t; me.speed = 0;
        finishRace();
        return;
      }
      if (!me.fin && RACE.invuln <= 0 &&
          Math.abs(t2.x - me.x) < (cw + t2.w) * 0.44 && Math.abs(t2.y - me.y) < (ch + t2.h) * 0.44) {
        /* a hit costs distance, not the race: respawn just behind the car that hit */
        me.y = t2.y + (ch + t2.h) * 0.55 + 26;
        me.x = clamp(t2.x + (me.x - t2.x) * 0.35, -r.w * 0.5 + cw, r.w * 0.5 - cw);
        me.speed = Math.max(baseSpeed() * 0.30, me.speed * 0.42);
        me.dist = Math.max(0, -me.y) / 12;
        RACE.dist = me.dist;
        RACE.invuln = 1.4;
        Snd.over();
      }
    }

    /* coins on the tarmac */
    RACE.coinT -= dt;
    if (RACE.coinT <= 0 && !me.fin) { spawnCoins(); RACE.coinT = 0.9 + rnd() * 1.1; }
    for (var c = RACE.coinsArr.length - 1; c >= 0; c--) {
      var co = RACE.coinsArr[c];
      if (co.y > me.y + G.H * 0.45) { RACE.coinsArr.splice(c, 1); continue; }
      if (!me.fin && Math.abs(co.x - me.x) < r.laneW * 0.42 && Math.abs(co.y - me.y) < ch * 0.55) {
        RACE.coinsArr.splice(c, 1);
        RACE.coinsGot++;
        Snd.pickup();
      }
    }

    /* rivals: they drive the same road, so the card can rank the field */
    for (var j = 0; j < RACE.racers.length; j++) {
      var q = RACE.racers[j];
      if (q.me) continue;
      if (NET.role === "guest") {
        if (q.tx !== undefined) {
          var k2 = Math.min(1, dt * 9);
          q.x += (q.tx - q.x) * k2;
          q.y += (q.ty - q.y) * k2;
          q.dist = Math.max(0, -q.y) / 12;
        }
        continue;
      }
      if (q.fin) { q.dist = Math.max(q.dist, RACE.target); continue; }
      q.speed += (baseSpeed() * q.maxS - q.speed) * Math.min(1, dt * 1.2);
      q.y -= q.speed * dt;
      if (-q.y / 12 >= RACE.target) { q.fin = RACE.t; q.dist = RACE.target; continue; }
      if (q.y < me.y - G.H * 1.25) {
        q.y = me.y + G.H * 0.45;
        q.lane = Math.floor(rnd() * r.lanes);
        q.x = laneX(q.lane);
      }
      q.dist = Math.max(0, -q.y) / 12;
    }

    var order = RACE.racers.slice().sort(function (a, b) { return b.dist - a.dist; });
    for (var k = 0; k < order.length; k++) order[k].place = k + 1;

    if (NET.role === "host") netPushState();
    else if (NET.role === "guest") netPushMe();
    drawRaceHud();
  }

  function drawRaceHud() {
    var me = RACE.racers[RACE.me];
    if (!me) return;
    var dEl = document.getElementById("rlap");
    var cEl = document.getElementById("rpos");
    var spdEl = document.getElementById("rspeed");
    var tmEl = document.getElementById("rtime");
    var coEl = document.getElementById("rcoins");
    if (dEl) dEl.textContent = (RACE.score ? Math.floor(RACE.dist) : Math.max(0, Math.ceil(RACE.target - RACE.dist))) + " M";
    if (cEl) cEl.textContent = me.place + "/" + RACE.racers.length;
    if (coEl) coEl.textContent = RACE.coinsGot + " C";
    if (spdEl) spdEl.textContent = Math.round(me.speed / 6) + " KM/H";
    if (tmEl) {
      tmEl.style.display = RACE.score ? "none" : "";
      var s = Math.floor(RACE.t);
      tmEl.textContent = Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
    }
  }

  function finishRace() {
    RACE.phase = "done";
    var me = RACE.racers[RACE.me];
    var order = RACE.racers.slice().sort(function (a, b) {
      if (a.fin && b.fin) return a.fin - b.fin;
      if (a.fin) return -1;
      if (b.fin) return 1;
      return b.dist - a.dist;
    });
    var place = 1;
    for (var i = 0; i < order.length; i++) if (order[i].me) place = i + 1;
    var dist = Math.floor(me.dist);
    var coins = RACE.coinsGot * 5 + (RACE.score ? Math.floor(dist / 20) : [120, 90, 70, 55, 45, 35, 30, 25][Math.min(7, place - 1)]);
    SAVE.coins += coins;
    SAVE.runs = (SAVE.runs || 0) + 1;
    SAVE.xp = (SAVE.xp || 0) + 40 + Math.floor(dist / 8);
    SAVE.save();
    RACE.results = { place: place, coins: coins, dist: dist, got: RACE.coinsGot, order: order };
    showRaceResults();
    Snd.stopEngine();
    CG.gameplayStop();
    if (place === 1) { Snd.best(); CG.happytime(); } else Snd.over();
  }

  function showRaceResults() {
    var box = document.getElementById("rreslist");
    var head = document.getElementById("rreshead");
    var cEl = document.getElementById("rrescoins");
    if (head) head.textContent = RACE.score ? ("CRASHED \u00b7 " + RACE.results.dist + " M") : (RACE.results.place === 1 ? "YOU WIN" : "FINISHED " + ordinal(RACE.results.place));
    if (cEl) cEl.textContent = "+" + RACE.results.coins + " COINS  \u00b7  " + RACE.results.dist + " M  \u00b7  " + SAVE.coins + " TOTAL";
    if (box) {
      box.innerHTML = "";
      box.style.display = RACE.score ? "none" : "";
      for (var i = 0; i < RACE.results.order.length; i++) {
        var r = RACE.results.order[i];
        var row = document.createElement("div");
        row.className = "rrow" + (r.me ? " me" : "");
        row.innerHTML = '<b>' + (i + 1) + '</b><span>' + r.name + '</span><i>' + Math.floor(r.dist) + ' M</i>';
        box.appendChild(row);
      }
    }
    window.__lastRes = "dodge";
    var rnx = document.getElementById("rnext"); if (rnx) rnx.style.display = "none";
    if (elRaceRes) elRaceRes.classList.add("show");
    raceControls(false);
    var rh = document.getElementById("racehud");
    if (rh) rh.classList.remove("on");
  }

  function ordinal(n) {
    return n + (n === 1 ? "ST" : n === 2 ? "ND" : n === 3 ? "RD" : "TH");
  }

  function drawTree(x, y, s, dark) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = "rgba(0,0,0,0.26)";
    ctx.beginPath(); ctx.ellipse(0, 16, 17, 6, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = dark ? "#1d5b34" : "#2b7a45";
    ctx.beginPath(); ctx.arc(0, -10, 18, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(-10, 2, 13, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(11, 1, 12, 0, 6.283); ctx.fill();
    ctx.fillStyle = dark ? "#2f7d4a" : "#3f9a5b";
    ctx.beginPath(); ctx.arc(-4, -16, 10, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  function drawRace() {
    var r = RACE.road;
    if (!r) return;
    var me = RACE.racers[RACE.me];
    var camY = me ? me.y : 0;
    /* the road stays put and the car moves across it: the whole width is on
       screen, so nothing is ever hidden behind the camera */
    var ox = G.W / 2, oy = G.H * 0.72 - camY;

    /* grass either side of the tarmac */
    var gg = ctx.createLinearGradient(0, 0, 0, G.H);
    gg.addColorStop(0, "#1d5b34");
    gg.addColorStop(1, "#123d22");
    ctx.fillStyle = gg;
    ctx.fillRect(0, 0, G.W, G.H);

    ctx.save();
    ctx.translate(ox, oy);

    /* mown stripes on the verges, so the ground reads as speed */
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    var step = 150;
    var y0 = Math.floor((camY - G.H * 1.3) / step) * step;
    for (var y = y0; y < camY + G.H * 0.9; y += step) ctx.fillRect(-G.W * 1.5, y, G.W * 3, step / 2);

    /* asphalt */
    ctx.fillStyle = "#26314a";
    ctx.fillRect(-r.w / 2, camY - G.H * 1.5, r.w, G.H * 2.4);

    /* solid yellow edge lines */
    ctx.fillStyle = "#ffd24a";
    ctx.fillRect(-r.w / 2 - 5, camY - G.H * 1.5, 6, G.H * 2.4);
    ctx.fillRect(r.w / 2 - 1, camY - G.H * 1.5, 6, G.H * 2.4);

    /* white lane dashes */
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    var dash = 46, period = 92;
    var dy0 = Math.floor((camY - G.H * 1.3) / period) * period;
    for (var li = 1; li < r.lanes; li++) {
      var lx = -r.w / 2 + r.laneW * li - 2;
      for (var yy = dy0; yy < camY + G.H * 0.9; yy += period) ctx.fillRect(lx, yy, 4, dash);
    }

    /* trees and bushes down both verges */
    var tstep = 230;
    var ty0 = Math.floor((camY - G.H * 1.4) / tstep) * tstep;
    for (var ty = ty0; ty < camY + G.H * 1.0; ty += tstep) {
      var h1 = Math.abs(Math.sin(ty * 0.013));
      var h2 = Math.abs(Math.sin(ty * 0.017 + 2.1));
      drawTree(-r.w / 2 - 48 - h1 * 70, ty, 0.9 + h1 * 0.5, true);
      drawTree(r.w / 2 + 48 + h2 * 70, ty + tstep * 0.5, 0.85 + h2 * 0.55, false);
      drawTree(-r.w / 2 - 130 - h2 * 90, ty + tstep * 0.62, 0.7 + h2 * 0.4, false);
      drawTree(r.w / 2 + 130 + h1 * 90, ty - tstep * 0.28, 0.7 + h1 * 0.45, true);
    }

    /* coins */
    for (var c = 0; c < RACE.coinsArr.length; c++) {
      var co = RACE.coinsArr[c];
      var wob = 1 + Math.sin((RACE.t + co.t) * 6) * 0.08;
      ctx.save();
      ctx.translate(co.x, co.y);
      ctx.scale(wob, wob);
      ctx.fillStyle = "#ffd24a";
      ctx.beginPath(); ctx.arc(0, 0, co.r, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#b98a12";
      ctx.beginPath(); ctx.arc(0, 0, co.r * 0.62, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#ffe89a";
      ctx.beginPath(); ctx.arc(-co.r * 0.18, -co.r * 0.22, co.r * 0.28, 0, 6.283); ctx.fill();
      ctx.restore();
    }

    /* oncoming traffic, drawn nose toward the player */
    for (var i = 0; i < RACE.traffic.length; i++) {
      var t2 = RACE.traffic[i];
      ctx.save();
      ctx.translate(t2.x, t2.y);
      if (t2.onc) ctx.rotate(Math.PI);
      drawCarBody(0, 0, t2.w, t2.h, t2.col[0], t2.col[1], {});
      ctx.restore();
    }

    /* rivals */
    for (var j = 0; j < RACE.racers.length; j++) {
      var q = RACE.racers[j];
      if (q.me) continue;
      var qw = Math.min(G.W, G.H) * 0.055, qh = qw * 1.9;
      ctx.save();
      ctx.translate(q.x, q.y);
      if (q.bike) { qw *= 0.78; qh = qw * 2.0; drawBike(qw, qh, vehById(q.veh) || vehicle(), { a: q.colA, b: q.colB }); }
      else drawCarBody(0, 0, qw, qh, q.colA, q.colB, {});
      ctx.restore();
    }

    /* the player's car, low and centre, tilting into the steer */
    if (me) {
      var cw = Math.min(G.W, G.H) * 0.055, ch2 = cw * 1.9;
      ctx.save();
      ctx.translate(me.x, me.y);
      ctx.rotate(clamp(RACE.steer || 0, -1, 1) * 0.10);
      if (RACE.invuln > 0) ctx.globalAlpha = 0.45 + 0.35 * Math.sin(RACE.t * 26);
      if (me.bike) { cw *= 0.78; ch2 = cw * 2.0; drawBike(cw, ch2, vehicle(), { a: me.colA, b: me.colB }); }
      else drawCarBody(0, 0, cw, ch2, me.colA, me.colB, { player: true });
      drawChar(cw, ch2, currentChar(), "car");
      ctx.restore();
    }
    ctx.restore();

    /* speed streaks: motion lines that only show when the car is really moving */
    if (me) {
      var sp = clamp(me.speed / (baseSpeed() * 1.45), 0, 1);
      if (sp > 0.30) {
        ctx.save();
        ctx.globalAlpha = clamp((sp - 0.30) * 0.55, 0, 0.30);
        ctx.strokeStyle = "#bfeaff";
        ctx.lineWidth = 2;
        var sox = G.W / 2, soy = G.H * 0.72, rr = Math.min(G.W, G.H);
        for (var si = 0; si < 16; si++) {
          var ang = -Math.PI / 2 + ((si / 15) * 2 - 1) * 1.15;
          if (Math.abs(ang + Math.PI / 2) < 0.45) continue;
          var r0 = rr * (0.40 + ((si * 29) % 12) / 60);
          var r1 = r0 + rr * (0.05 + ((si * 17) % 9) / 60);
          ctx.beginPath();
          ctx.moveTo(sox + Math.cos(ang) * r0, soy + Math.sin(ang) * r0);
          ctx.lineTo(sox + Math.cos(ang) * r1, soy + Math.sin(ang) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  /* --------------------------------------------------------- racing mode
     A neon city circuit, built on the structure of the arcade racers on Poki:
     the road curves on its own and the player only steers across four lanes,
     six cars on the grid with the player at the back, boost pads, nitro,
     shields and obstacles on the road. Cash is paid by finishing position. */
  var RC = {
    on: false, phase: "off", cd: 3.0, t: 0, laps: 2,
    racers: [], me: 0, results: null, track: null, seed: 0,
    level: 1, boss: false, obs: [], pads: [], orbs: [], cans: [],
    boostT: 0, nitro: 0, shield: 0, steer: 0, keys: {}, gas: false, brake: false,
    invuln: 0, hitFlash: 0, note: ""
  };

  /* ===== RACING: one highway, projected with a real vanishing point ===== */
  function rcSeedFor(lv) { return lv * 1.7 + 0.4; }

  var RCC = { near: 6.5, horizon: 0.40, spread: 0.086, camSide: 0.55, far: 340 };

  function rcBuildTrack() { RC.track = { lanes: 4, laneW: 3.7, halfW: 7.4, edge: 1.1 }; }
  function rcRaceDist(level) { return 2200 + (level || 1) * 180; }
  function rcTopSpeed() { return 46 * vehicle().speed * (1 + 0.055 * upgRank("engine")); }
  function rcLaneOff(i) { var t = RC.track; return -t.halfW + t.laneW * (i + 0.5); }
  function rcProj(z, off) {
    var k = RCC.near / Math.max(0.6, z);
    var hz = G.H * (G.W > G.H ? RCC.horizon : 0.30);
    return { x: G.W / 2 + (off - RC.camOff) * (G.W * RCC.spread) * k, y: hz + (G.H - hz) * k, k: k };
  }
  function rcUnit() { return G.W * RCC.spread; }

  function rcRacerMe() {
    var v = vehicle(), col = vehCol(v);
    return { id: "me", netId: myNetId || "me", name: "YOU", me: true, bot: false, remote: false,
      d: 0, off: rcLaneOff(1), speed: 0, prog: 0, place: 6, fin: 0,
      colA: col.a, colB: col.b, veh: v.id, bike: v.type === "bike", maxS: 1, vname: v.name };
  }
  function rcRacerBot(i) {
    var pool = VEHICLES.slice().sort(function (a, b) { return a.price - b.price; });
    var v = pool[Math.min(pool.length - 1, 1 + (i % (pool.length - 1)))];
    var c = BOT_COLS[i % BOT_COLS.length];
    return { id: "b" + i, name: BOT_NAMES[i % BOT_NAMES.length], bot: true, remote: false,
      d: 0, off: rcLaneOff(i % 4), speed: 0, prog: 0, place: 1, fin: 0,
      colA: c[0], colB: c[1], veh: v.id, bike: v.type === "bike",
      maxS: raceCarSpeed(v) * (0.90 + rnd() * 0.10), vname: v.name, drift: rnd() * 6, wob: rnd() * 6 };
  }

  function rcBuildLevel(level) {
    var i, t = RC.track;
    RC.level = level;
    RC.boss = (level % 6 === 0);
    RC.seed = rcSeedFor(level);
    RC.raceDist = rcRaceDist(level);
    RC.obs = []; RC.pads = []; RC.orbs = []; RC.cans = [];
    var span = RC.raceDist - 320;
    var nObs = Math.round(10 + level * 1.6) * (RC.boss ? 1.35 : 1);
    var kinds = ["hammer", "roller", "crate", "barrel"];
    for (i = 0; i < nObs; i++) {
      RC.obs.push({ d: 320 + (i / nObs) * span + rnd() * 45, off: (rnd() * 2 - 1) * (t.halfW - 1.3),
        kind: kinds[i % kinds.length], ph: rnd() * 6.28 });
    }
    var nPads = 4 + Math.floor(level / 2);
    for (i = 0; i < nPads; i++) RC.pads.push({ d: 260 + (i / nPads) * span, off: (rnd() * 2 - 1) * (t.halfW - 1.6), on: 1 });
    for (i = 0; i < 4; i++) RC.orbs.push({ d: 420 + i * (span / 4), off: rcLaneOff(i % 4), got: 0 });
    for (i = 0; i < 4; i++) RC.cans.push({ d: 520 + i * (span / 4), off: rcLaneOff((i + 2) % 4), got: 0 });
  }

  function rcGrid(list) {
    RC.racers = list;
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var slot = r.me ? list.length : i;   /* the player starts one row behind the last rival */
      r.d = -(slot * 7);
      r.off = rcLaneOff(slot % 4);
      r.speed = 0; r.prog = 0; r.fin = 0;
    }
  }

  function startRaceLevel(level, seats) {
    RC.phase = "count"; RC.cd = 3.0; RC.t = 0; RC.results = null;
    RC.boostT = 0; RC.nitro = 0; RC.shield = 0; RC.invuln = 0; RC.hitFlash = 0; RC.steer = 0;
    RC.keys = {}; RC.gas = false; RC.brake = false;
    if (!RC.track) rcBuildTrack();
    rcBuildLevel(level || SAVE.rlvl || 1);
    RC.startAt = 0;
    var list = [rcRacerMe()];
    var guests = (NET.role === "host") ? NET.guests.slice(0, 7) : [];
    for (var g = 0; g < guests.length; g++) {
      var v = VEHICLES[Math.min(VEHICLES.length - 1, 2 + g)];
      var c = BOT_COLS[(g + 3) % BOT_COLS.length];
      list.push({ id: guests[g].id, netId: guests[g].id, name: guests[g].name || ("RACER " + (g + 1)),
        bot: false, remote: true, d: 0, off: rcLaneOff(g % 4), speed: 0, prog: 0, place: 1, fin: 0,
        colA: c[0], colB: c[1], veh: v.id, bike: v.type === "bike", maxS: raceCarSpeed(v), vname: v.name });
    }
    var want = Math.max(0, Math.min(5 - guests.length, (seats === undefined ? 5 : seats)));
    for (var i = 0; i < want; i++) list.push(rcRacerBot(i));
    rcBegin(list, 0);
  }

  function startRaceLevelRoster(roster, myId, startAt) {
    RC.phase = "count"; RC.cd = 3.0; RC.t = 0; RC.results = null;
    RC.boostT = 0; RC.nitro = 0; RC.shield = 0; RC.invuln = 0; RC.hitFlash = 0; RC.steer = 0;
    RC.keys = {};
    if (!RC.track) rcBuildTrack();
    rcBuildLevel(SAVE.rlvl || 1);
    var list = [], meIdx = 0;
    for (var i = 0; i < roster.length && list.length < 6; i++) {
      var e = roster[i];
      if (!e || !e.id) continue;
      var v = vehById(e.v) || VEHICLES[0];
      var isMe = (e.id === myId);
      list.push({ id: e.id, netId: e.id, name: isMe ? "YOU" : String(e.n || ("RACER " + (i + 1))),
        me: isMe, bot: false, remote: !isMe,
        d: 0, off: rcLaneOff(list.length % 4), speed: 0, prog: 0, place: 1, fin: 0,
        colA: e.a || v.a, colB: e.b || v.b, veh: v.id, bike: !!e.bike,
        maxS: e.ms || raceCarSpeed(v), vname: e.vn || v.name });
      if (isMe) meIdx = list.length - 1;
    }
    while (list.length < 6) list.push(rcRacerBot(list.length));
    RC.startAt = startAt || 0;
    rcBegin(list, meIdx);
  }

  function rcBegin(list, meIdx) {
    rcGrid(list);
    RC.me = meIdx;
    RC.on = true;
    RC.camOff = list[meIdx] ? list[meIdx].off * RCC.camSide : 0;
    G.mode = "rcrace";
    if (elHome) elHome.classList.remove("show");
    if (elLobby) elLobby.classList.remove("show");
    if (elOver) elOver.classList.remove("show");
    if (elRaceRes) elRaceRes.classList.remove("show");
    var tb = document.getElementById("topbar");
    if (tb) tb.style.visibility = "hidden";
    var rh = document.getElementById("racehud");
    if (rh) rh.classList.add("on");
    var nc = document.getElementById("rcoins");
    if (nc) nc.style.display = "none";
    var pc2 = document.getElementById("rpos");
    if (pc2) pc2.style.display = "";
    raceControls(true);
    var nb = document.getElementById("rnitro");
    if (nb) { nb.style.display = "block"; nb.classList.remove("act"); }
    checkOrient();
    Snd.startEngine();
    CG.gameplayStart();
  }

  function rcNitroFire() {
    if (!RC.on || RC.phase !== "go" || RC.nitro <= 0 || RC.boostT > 0) return;
    RC.nitro--;
    RC.boostT = 1.5;
    Snd.pickup();
  }

  function rcHit() {
    var me = RC.racers[RC.me];
    if (!me || RC.invuln > 0) return;
    if (RC.shield > 0) { RC.shield = 0; RC.invuln = 0.9; Snd.pickup(); return; }
    me.speed *= 0.42;
    RC.invuln = 1.2;
    RC.hitFlash = 0.5;
    Snd.over();
  }

  /* the rival in front of you is a wall: you are put back behind it, not through it */
  function rcBumpCars(dt) {
    var me = RC.racers[RC.me];
    if (!me || RC.invuln > 0 || me.fin) return;
    for (var i = 0; i < RC.racers.length; i++) {
      var r = RC.racers[i];
      if (r === me || r.fin) continue;
      var gap = r.d - me.d;
      if (gap > -2.6 && gap < 3.4 && Math.abs(r.off - me.off) < 1.9) {
        me.d = r.d - 3.6;
        me.speed = Math.min(me.speed, r.speed * 0.82);
        RC.invuln = 0.7; RC.hitFlash = 0.35;
        Snd.over();
        return;
      }
    }
  }

  function rcUpdate(dt) {
    if (!RC.on) return;
    var t = RC.track;
    if (RC.phase === "count") {
      if (RC.startAt) RC.cd = Math.max(0, (RC.startAt - Date.now()) / 1000);
      else if (NET.role !== "guest") RC.cd -= dt;
      var el = document.getElementById("rcount");
      if (el) {
        el.classList.add("on");
        el.textContent = RC.cd > 0.35 ? String(Math.max(1, Math.ceil(RC.cd))) : "GO";
      }
      if (RC.cd <= 0) {
        RC.phase = "go";
        if (el) setTimeout(function () { el.classList.remove("on"); }, 420);
      }
      rcHud();
      return;
    }
    if (RC.phase !== "go") return;
    RC.t += dt;
    if (RC.boostT > 0) RC.boostT -= dt;
    if (RC.invuln > 0) RC.invuln -= dt;
    if (RC.hitFlash > 0) RC.hitFlash -= dt;

    var me = RC.racers[RC.me];
    var i, o, r;
    var top = rcTopSpeed();
    var steerIn = clamp(RC.steer || ((RC.keys.left ? -1 : 0) + (RC.keys.right ? 1 : 0)), -1, 1);

    if (!me.fin) {
      var edge = t.halfW - 0.9;
      var lat = (11 + 1.6 * upgRank("tyres")) * (1 + 0.05 * upgRank("susp"));
      me.off = clamp(me.off + steerIn * lat * dt, -t.halfW - t.edge, t.halfW + t.edge);
      var offRoad = Math.abs(me.off) > edge;
      var target = top * (RC.boostT > 0 ? 1.30 : 1) * (offRoad ? 0.62 : 1);
      var rate = 0.55 + 0.07 * upgRank("turbo");
      me.speed += (target - me.speed) * Math.min(1, dt * rate);
      if (offRoad) me.speed *= (1 - 0.35 * dt);
      me.d += me.speed * dt;
      if (me.d >= RC.raceDist) { rcFinish(); return; }
    } else {
      me.speed *= 0.995;
      me.d += me.speed * dt;
    }

    /* boost pads, canisters, shields */
    for (i = 0; i < RC.pads.length; i++) {
      o = RC.pads[i];
      if (Math.abs(o.d - me.d) < 3.5 && Math.abs(o.off - me.off) < 2.0 && !me.fin) RC.boostT = Math.max(RC.boostT, 1.2);
    }
    for (i = 0; i < RC.cans.length; i++) {
      o = RC.cans[i];
      if (!o.got && Math.abs(o.d - me.d) < 3.5 && Math.abs(o.off - me.off) < 2.0 && !me.fin) { o.got = 1; RC.nitro = Math.min(2, RC.nitro + 1); Snd.pickup(); }
    }
    for (i = 0; i < RC.orbs.length; i++) {
      o = RC.orbs[i];
      if (!o.got && Math.abs(o.d - me.d) < 3.5 && Math.abs(o.off - me.off) < 2.0 && !me.fin) { o.got = 1; RC.shield = 1; Snd.pickup(); }
    }
    for (i = 0; i < RC.obs.length; i++) {
      o = RC.obs[i];
      if (!me.fin && Math.abs(o.d - me.d) < 3.2 && Math.abs(o.off - me.off) < 2.1) { rcHit(); break; }
    }
    rcBumpCars(dt);

    /* rivals: they drive the same road, hold a lane and step around what is in it */
    for (i = 0; i < RC.racers.length; i++) {
      r = RC.racers[i];
      if (r.me) continue;
      if (r.remote && r.td !== undefined) {
        var k2 = Math.min(1, dt * 9);
        if (!isFinite(r.d)) { r.d = r.td; }
        if (!isFinite(r.off)) { r.off = r.toff; }
        r.d += (r.td - r.d) * k2;
        r.off += ((r.toff === undefined ? r.off : r.toff) - r.off) * k2;
        r.fin = r.tfin || 0;
        continue;
      }
      if (!isFinite(r.off)) r.off = 0;
      var rtop = top * (r.maxS || 1) * (RC.boss ? 1.06 : 1) * (0.985 + 0.03 * Math.sin(RC.t * 0.5 + (r.wob || 0)));
      r.speed += (rtop - r.speed) * Math.min(1, dt * 0.5);
      /* look ahead for an obstacle in this lane and step aside early */
      var avoid = 0;
      for (var j = 0; j < RC.obs.length; j++) {
        var ob = RC.obs[j];
        var dz = ob.d - r.d;
        if (dz > 4 && dz < 46 && Math.abs(ob.off - r.off) < 2.4) { avoid = (ob.off > r.off ? -1 : 1); break; }
      }
      var wobble = Math.sin(RC.t * 0.6 + (r.drift || 0)) * 1.1;
      var want2 = clamp(r.off + (avoid * 9 + wobble) * dt, -t.halfW + 0.9, t.halfW - 0.9);
      r.off += (want2 - r.off) * Math.min(1, dt * 2.2);
      r.d += r.speed * dt;
      if (r.d >= RC.raceDist && !r.fin) r.fin = RC.t;
    }

    /* places by distance run */
    var order = RC.racers.slice().sort(function (a, b) {
      if (a.fin && b.fin) return a.fin - b.fin;
      if (a.fin) return -1;
      if (b.fin) return 1;
      return b.d - a.d;
    });
    for (i = 0; i < order.length; i++) order[i].place = i + 1;
    for (i = 0; i < RC.racers.length; i++) {
      var q = RC.racers[i];
      q.prog = clamp(q.d / RC.raceDist, 0, 1);
    }
    RC.camOff = me.off * RCC.camSide;
    if (NET.role === "host") netPushState();
    else if (NET.role === "guest") netPushMe();
    rcHud();
  }


  /* ===== the three.js race: started from the RACING tile, ended on the same result card ===== */
  var R3 = { on: false, level: 1, hooked: false };
  function race3dHud(d) {
    if (d.absorbed) { Snd.pickup(); }
    if (d.hit) { Snd.over(); return; }
    if (d.pick) { Snd.pickup(); return; }
    if (d.coin) { Snd.pickup(); return; }
    if (d.coins !== undefined && d.coins !== R3.lastCoins) {
      R3.lastCoins = d.coins;
      var rc = document.getElementById("rcoins");
      if (rc) { rc.style.display = ""; rc.textContent = "\u25CF " + d.coins; }
    }
    var a = document.getElementById("rlap"), b = document.getElementById("rpos"), c = document.getElementById("rspeed");
    if (a) a.textContent = "P" + d.rank + "/" + d.total;
    if (b) b.textContent = Math.round(d.speed) + " KM/H";
    if (c) c.textContent = (d.nitro ? "NITRO" : "NO NITRO") + (d.shield ? " \u00b7 SHIELD" : "");
    var ex = document.getElementById("rextra");
    if (ex) {
      var bits = [];
      if (d.shieldOnce) bits.push("SHIELD");
      if (d.slow) bits.push("SLOW-MO");
      if ((d.coinMul || 1) > 1) bits.push("2X COINS");
      ex.textContent = bits.join("  \u00b7  ");
      ex.style.display = bits.length ? "" : "none";
    }
    var bar = document.getElementById("glbar");
    if (bar) {
      bar.classList.add("on");
      var f = bar.firstElementChild; if (f) f.style.width = (d.prog * 100).toFixed(1) + "%";
      var num = document.getElementById("glnum");
      if (num) num.textContent = Math.round((d.prog || 0) * 100) + "%" +
        (d.len ? "  \u00b7  " + Math.round(d.dist) + " / " + Math.round(d.len) + " M" : "");
    }
  }
  function race3dFinish(place) {
    R3.on = false;
    var tc2 = document.getElementById("tctrl"); if (tc2) tc2.classList.remove("on");
    if (window.RACE3D) RACE3D.freeze();   /* the last frame of the city stays behind the result card */
    var bar = document.getElementById("glbar"); if (bar) bar.classList.remove("on");
    var nb = document.getElementById("rnitro"); if (nb) nb.style.display = "none";
    var ban2 = document.getElementById("rstagebanner"); if (ban2) ban2.className = "";
    var ex2 = document.getElementById("rextra"); if (ex2) ex2.style.display = "none";
    var cash = [400, 300, 240, 190, 150, 120, 100, 80][Math.min(7, place - 1)];
    var picked = (window.RACE3D && RACE3D.state && RACE3D.state.coins) || 0;
    cash += picked * 10;
    var boss = (R3.level % 3 === 0);
    var stageNo = ((R3.level - 1) % 3) + 1;
    var advanced = place <= 3;
    if (boss) cash = Math.round(cash * 1.6);
    SAVE.coins += cash;
    SAVE.xp = (SAVE.xp || 0) + 70 + Math.max(0, 6 - place) * 30 + (R3.level || 1) * 20;
    SAVE.runs = (SAVE.runs || 0) + 1;
    if (advanced && R3.level >= (SAVE.rlvl || 1)) SAVE.rlvl = R3.level + 1;
    SAVE.save();
    var head = document.getElementById("rreshead"), cl = document.getElementById("rrescoins"), box = document.getElementById("rreslist");
    if (head) head.textContent = (place === 1 ? (boss ? "BOSS BEATEN" : "YOU WIN") : "FINISHED " + ordinal(place)) + (boss && place !== 1 ? " \u00b7 BOSS WINS" : "");
    if (cl) cl.textContent = "+" + cash + " COINS" + (picked ? " (incl. " + picked + " on track)" : "") + "  \u00b7  " +
      (advanced ? "STAGE " + stageNo + " DONE" : "TOP 3 TO ADVANCE  \u00b7  STAGE " + stageNo + " NOT CLEARED") + "  \u00b7  " + SAVE.coins + " TOTAL";
    if (box) {
      box.innerHTML = "";
      var rows = [];
      for (var i = 0; i < 5; i++) rows.push((i + 1 === place) ? (CGUSER.name || "YOU") : "RIVAL " + (i + 1));
      for (var j = 0; j < rows.length; j++) {
        var row = document.createElement("div");
        row.className = "rrow" + (j + 1 === place ? " me" : "");
        row.innerHTML = '<b>' + (j + 1) + '</b><span>' + rows[j] + '</span><i>' + (j + 1 === place ? vehicle().name.toUpperCase() : "RIVAL") + '</i>';
        box.appendChild(row);
      }
    }
    window.__lastRes = "race";
    R3.lastCash = cash;
    var adb = document.getElementById("rnext2");
    if (adb) {
      var okAds = (typeof Ads !== "undefined") && Ads.ready();
      adb.style.display = okAds ? "" : "none";
      adb.onclick = function (e) {
        e.stopPropagation();
        adb.disabled = true;
        CG.requestAd("rewarded", function (res) {
          adb.disabled = false;
          if (!res || !res.ok) {
            var code = (res && res.code) || "other";
            if (typeof Ads !== "undefined" && Ads.onError) Ads.onError(code);
            if (code === "adsDisabled" || code === "adblock" || code === "disabled") {
              adb.style.display = "none";
            }
            if (cl) cl.textContent = (typeof Ads !== "undefined" && Ads.note) ? Ads.note : "The ad could not be shown. Coins are still yours from the race.";
            return;
          }
          SAVE.coins += R3.lastCash; SAVE.save();
          if (cl) cl.textContent = "+" + (R3.lastCash * 2) + " COINS (2x)  \u00b7  " + SAVE.coins + " TOTAL";
          adb.style.display = "none";
        });
      };
    }
    var rnx = document.getElementById("rnext"); if (rnx) rnx.style.display = "";
    if (elRaceRes) elRaceRes.classList.add("show");
    raceControls(false);
    Snd.stopEngine();
    CG.gameplayStop();
    if (place === 1) { Snd.best(); if (boss || stageNo === 1) CG.happytime(); } else Snd.over();
  }
  function startRace3D(level) {
    if (!window.RACE3D) { startRaceLevel(level || SAVE.rlvl || 1, 5); return; }
    R3.level = level || SAVE.rlvl || 1;
    var stage = ((R3.level - 1) % 3) + 1;
    var v = vehicle();
    var maxSpeed = 46 * (v.speed || 1) * (1 + 0.055 * upgRank("engine"));
    var col = vehCol(v);
    var colHex = parseInt(String(col.a).replace("#", ""), 16) || 0x4deaff;
    RC.on = false; RC.phase = "off";
    G.mode = "rcrace3d";
    if (elHome) elHome.classList.remove("show");
    if (elLobby) elLobby.classList.remove("show");
    if (elOver) elOver.classList.remove("show");
    if (elRaceRes) elRaceRes.classList.remove("show");
    var tb = document.getElementById("topbar"); if (tb) tb.style.visibility = "hidden";
    var rh = document.getElementById("racehud"); if (rh) rh.classList.add("on");
    var nc = document.getElementById("rcoins"); if (nc) { nc.style.display = ""; nc.textContent = "\u25CF 0"; }
    R3.lastCoins = -1;
    var pc2 = document.getElementById("rpos"); if (pc2) pc2.style.display = "";
    var rt = document.getElementById("rtime"); if (rt) rt.style.display = "none";
    var nb = document.getElementById("rnitro"); if (nb) { nb.style.display = "block"; nb.classList.remove("act"); }
    R3.on = true;
    /* first seconds teach the touch scheme: there are no buttons any more, so say how it works once */
    (function teachDrag() {
      var h = document.getElementById("hint");
      if (!h) return;
      var touchy = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
      h.textContent = touchy ? "DRAG TO STEER  \u00b7  FLICK UP FOR NITRO"
        : "ARROW KEYS TO DRIVE  \u00b7  SPACE FOR NITRO";
      h.classList.add("on");
      clearTimeout(teachDrag.t);
      teachDrag.t = setTimeout(function () { h.classList.remove("on"); }, 4200);
    })();
    if (!R3.hooked) {
      R3.hooked = true;
      window.addEventListener("keydown", function (e) { if (!R3.on) return; if (e.key === " " || e.code === "Space") { RACE3D.nitro(); return; } RACE3D.key(e.key, true); });
      window.addEventListener("keyup", function (e) { if (R3.on) RACE3D.key(e.key, false); });
      var tL = document.getElementById("tleft"), tR = document.getElementById("tright");
      var tG = document.getElementById("tgas"), tN = document.getElementById("tnitro2");
      var hold = { l: false, r: false, g: false };
      function pushTouch() { RACE3D.touch((hold.r ? 1 : 0) - (hold.l ? 1 : 0), hold.g); }
      function bindHold(el, key) {
        if (!el) return;
        el.addEventListener("pointerdown", function (e) { e.preventDefault(); hold[key] = true; pushTouch(); });
        var off = function () { hold[key] = false; pushTouch(); };
        el.addEventListener("pointerup", off);
        el.addEventListener("pointercancel", off);
        el.addEventListener("pointerleave", off);
      }
      bindHold(tL, "l"); bindHold(tR, "r"); bindHold(tG, "g");
      if (tN) tN.addEventListener("pointerdown", function (e) { e.preventDefault(); if (R3.on) RACE3D.nitro(); });
      var gl = document.getElementById("gl");
      if (gl) {
        /* touch scheme: drag sideways to steer, keep the thumb down to accelerate,
           lift to coast, and flick up for nitro so it can never fire by accident */
        var dragX = null, dragY = null, dragging = false, nitroFlicked = false;
        gl.addEventListener("pointerdown", function (e) {
          if (!R3.on) return;
          dragging = true; dragX = e.clientX; dragY = e.clientY; nitroFlicked = false;
          RACE3D.touch(0, true);
        });
        gl.addEventListener("pointermove", function (e) {
          if (!R3.on || !dragging) return;
          RACE3D.touch(Math.max(-1, Math.min(1, (e.clientX - dragX) / 70)), true);
          if (!nitroFlicked && (dragY - e.clientY) > 56) { nitroFlicked = true; RACE3D.nitro(); }
        });
        var up = function () { dragging = false; if (R3.on) RACE3D.touch(0, false); };
        gl.addEventListener("pointerup", up);
        gl.addEventListener("pointercancel", up);
        gl.addEventListener("pointerleave", up);
      }
      window.addEventListener("resize", function () { if (window.RACE3D) RACE3D.resize(); });
    }
    raceControls(true);
    Snd.startEngine();
    CG.gameplayStart();
    var bossRace = (stage === 3);
    var stg = document.getElementById("rstage");
    if (stg) { stg.textContent = bossRace ? "BOSS \u00b7 VOLT" : "STAGE " + stage + " / 3"; stg.className = "rpill" + (bossRace ? " boss" : ""); stg.style.display = ""; }
    var ban = document.getElementById("rstagebanner");
    if (ban) {
      /* the banner reads its length from the track itself, so it can never disagree with the HUD */
      var tlen = (window.RACE3D && RACE3D.state && RACE3D.state.len) ? RACE3D.state.len : [1200, 2000, 3000][Math.min(2, stage - 1)];
      ban.textContent = (bossRace ? "BOSS \u00b7 VOLT \u00b7 " : "STAGE " + stage + " \u00b7 " + (stage === 1 ? "NEON MILE" : "CROSSTOWN") + " \u00b7 ") + (tlen / 1000).toFixed(1) + " KM";
      ban.className = "on" + (bossRace ? " boss" : "");
      clearTimeout(R3.bannerT);
      R3.bannerT = setTimeout(function () { ban.className = bossRace ? "boss" : ""; }, 2400);
    }
    RACE3D.start({ stage: stage, maxSpeed: maxSpeed, slow: hasBoost("slowmo"), shield: hasBoost("shield"), dbl: hasBoost("dblcoin"), color: colHex, body: bodyFor(v),
      tune: { steer: 1 + 0.07 * upgRank("tyres"), accel: 1 + 0.10 * upgRank("turbo"), grip: 1 + 0.05 * upgRank("susp"), armor: upgRank("body") },
      onHud: race3dHud, onFinish: race3dFinish });
  }

  function rcHud() {
    var me = RC.racers[RC.me];
    if (!me) return;
    var a = document.getElementById("rlap"), b = document.getElementById("rpos");
    var c = document.getElementById("rspeed");
    if (a) a.textContent = "P" + me.place + "/" + RC.racers.length;
    if (b) b.textContent = Math.round(me.speed * 3.6) + " KM/H";
    if (c) c.textContent = (RC.nitro > 0 ? "NITRO " + RC.nitro : "NO NITRO") + (RC.shield ? " \u00b7 SHIELD" : "");
    var tEl = document.getElementById("rtime");
    if (tEl) {
      tEl.style.display = "";
      var secs = Math.floor(RC.t);
      tEl.textContent = Math.floor(secs / 60) + ":" + ("0" + (secs % 60)).slice(-2);
    }
  }

  function rcFinish() {
    RC.phase = "done";
    var me = RC.racers[RC.me];
    me.fin = RC.t;
    var order = RC.racers.slice().sort(function (a, b) {
      if (a.fin && b.fin) return a.fin - b.fin;
      if (a.fin) return -1;
      if (b.fin) return 1;
      return b.d - a.d;
    });
    var place = 1;
    for (var i = 0; i < order.length; i++) if (order[i].me) place = i + 1;
    var cash = [400, 300, 240, 190, 150, 120, 100, 80][Math.min(7, place - 1)];
    if (RC.boss) cash = Math.round(cash * 1.6);
    SAVE.coins += cash;
    SAVE.xp = (SAVE.xp || 0) + 70 + Math.max(0, 6 - place) * 30 + (RC.level || 1) * 20;
    SAVE.runs = (SAVE.runs || 0) + 1;
    if (RC.level >= (SAVE.rlvl || 1)) SAVE.rlvl = RC.level + 1;
    SAVE.save();
    RC.results = { place: place, cash: cash, order: order, level: RC.level, boss: RC.boss };
    var box = document.getElementById("rreslist");
    var head = document.getElementById("rreshead");
    var cl = document.getElementById("rrescoins");
    if (head) head.textContent = (place === 1 ? "YOU WIN" : "FINISHED " + ordinal(place)) + (RC.boss ? " \u00b7 BOSS" : "");
    if (cl) cl.textContent = "+" + cash + " COINS  \u00b7  LEVEL " + RC.level + " DONE  \u00b7  " + SAVE.coins + " TOTAL";
    if (box) {
      box.innerHTML = "";
      for (var j = 0; j < order.length; j++) {
        var r = order[j];
        var row = document.createElement("div");
        row.className = "rrow" + (r.me ? " me" : "");
        row.innerHTML = '<b>' + (j + 1) + '</b><span>' + r.name + '</span><i>' + String(r.vname).toUpperCase() + '</i>';
        box.appendChild(row);
      }
    }
    window.__lastRes = "race";
    var rnx2 = document.getElementById("rnext"); if (rnx2) rnx2.style.display = "";
    if (elRaceRes) elRaceRes.classList.add("show");
    var nb = document.getElementById("rnitro");
    if (nb) nb.style.display = "none";
    raceControls(false);
    var rh = document.getElementById("racehud");
    if (rh) rh.classList.remove("on");
    Snd.stopEngine();
    CG.gameplayStop();
    if (place === 1) { Snd.best(); CG.happytime(); } else Snd.over();
  }

  function rcDrawObstacle(o, x, y, s) {
    var w = Math.max(6, s * 1.9);
    ctx.save();
    ctx.translate(x, y);
    if (o.kind === "roller") {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath(); ctx.ellipse(0, w * 0.42, w * 0.62, w * 0.20, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#3d4657";
      ctx.beginPath(); ctx.arc(0, 0, w * 0.52, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#c9d4e6";
      for (var i = 0; i < 8; i++) {
        var a = i / 8 * 6.283 + o.ph;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * w * 0.46, Math.sin(a) * w * 0.46);
        ctx.lineTo(Math.cos(a + 0.34) * w * 0.46, Math.sin(a + 0.34) * w * 0.46);
        ctx.lineTo(Math.cos(a + 0.17) * w * 0.92, Math.sin(a + 0.17) * w * 0.92);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = "#ff4d5e";
      ctx.beginPath(); ctx.arc(0, 0, w * 0.22, 0, 6.283); ctx.fill();
    } else if (o.kind === "hammer") {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath(); ctx.ellipse(0, w * 0.42, w * 0.5, w * 0.16, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#6b7488";
      ctx.fillRect(-w * 0.09, -w * 0.1, w * 0.18, w * 0.55);
      ctx.save();
      ctx.rotate(Math.sin(RC.t * 2.2 + o.ph) * 0.5);
      ctx.fillStyle = "#c8324a";
      ctx.fillRect(-w * 0.5, -w * 0.62, w, w * 0.5);
      ctx.fillStyle = "#ff8a9a";
      ctx.fillRect(-w * 0.5, -w * 0.62, w, w * 0.12);
      ctx.restore();
    } else if (o.kind === "crate") {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath(); ctx.ellipse(0, w * 0.44, w * 0.55, w * 0.18, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#8a5a2b";
      ctx.fillRect(-w * 0.5, -w * 0.5, w, w);
      ctx.strokeStyle = "#c98b45";
      ctx.lineWidth = Math.max(2, w * 0.10);
      ctx.strokeRect(-w * 0.5, -w * 0.5, w, w);
      ctx.beginPath(); ctx.moveTo(-w * 0.5, -w * 0.5); ctx.lineTo(w * 0.5, w * 0.5);
      ctx.moveTo(w * 0.5, -w * 0.5); ctx.lineTo(-w * 0.5, w * 0.5); ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath(); ctx.ellipse(0, w * 0.44, w * 0.5, w * 0.16, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#e08a2a";
      ctx.beginPath(); ctx.ellipse(0, 0, w * 0.44, w * 0.5, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#2b2118";
      ctx.fillRect(-w * 0.44, -w * 0.14, w * 0.88, w * 0.12);
    }
    ctx.restore();
  }

  function rcDraw() {
    if (!RC.track) return;
    var me = RC.racers[RC.me];
    if (!me) return;
    var t = RC.track;
    var hz = G.H * (G.W > G.H ? RCC.horizon : 0.30);
    var unit = rcUnit();
    var i, k, o, r, p, s;

    var sky = ctx.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, "#04060d");
    sky.addColorStop(0.65, "#0a1122");
    sky.addColorStop(1, "#16213d");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, G.W, hz + 2);

    /* the city on the horizon */
    var seed = RC.seed || 1;
    for (i = 0; i < 46; i++) {
      var bx = ((i * 97 + Math.floor(seed * 13)) % 100) / 100 * G.W;
      var bh = (12 + ((i * 37) % 11) * 4) * (G.H / 700);
      var bw = (10 + ((i * 17) % 9) * 4) * (G.W / 1400);
      ctx.fillStyle = "rgba(14,22,42,0.95)";
      ctx.fillRect(bx, hz - bh, bw, bh);
      ctx.fillStyle = i % 3 === 0 ? "rgba(90,220,255,0.55)" : "rgba(255,120,200,0.35)";
      for (k = 0; k < 4; k++) if ((i + k) % 3 !== 0) ctx.fillRect(bx + bw * 0.2, hz - bh + 4 + k * (bh / 5), bw * 0.6, 2);
    }

    /* the road, strip by strip from the horizon to the bumper */
    var N = 64, zf, zn, pf, pn, wf, wn, wd, band;
    for (i = 0; i < N; i++) {
      zf = RCC.far * Math.pow(RCC.near / RCC.far, i / N);
      zn = RCC.far * Math.pow(RCC.near / RCC.far, (i + 1) / N);
      pf = rcProj(zf, 0); pn = rcProj(zn, 0);
      wf = rcProj(zf, t.halfW).x - pf.x; wn = rcProj(zn, t.halfW).x - pn.x;
      wd = me.d + (zf + zn) / 2;
      band = Math.floor(wd / 7) % 2;
      ctx.fillStyle = band ? "#0a1712" : "#0c1c16";
      ctx.fillRect(0, pf.y, G.W, Math.max(1, pn.y - pf.y + 1));
      ctx.beginPath();
      ctx.moveTo(pf.x - wf, pf.y); ctx.lineTo(pf.x + wf, pf.y);
      ctx.lineTo(pn.x + wn, pn.y); ctx.lineTo(pn.x - wn, pn.y);
      ctx.closePath();
      ctx.fillStyle = band ? "#1b2234" : "#1f2740";
      ctx.fill();
      /* rumble strips */
      var rw1 = Math.max(1, wf * 0.05), rw2 = Math.max(1, wn * 0.05);
      ctx.fillStyle = band ? "#eaf2ff" : "#c8324a";
      ctx.beginPath(); ctx.moveTo(pf.x - wf, pf.y); ctx.lineTo(pf.x - wf + rw1, pf.y);
      ctx.lineTo(pn.x - wn + rw2, pn.y); ctx.lineTo(pn.x - wn, pn.y); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(pf.x + wf, pf.y); ctx.lineTo(pf.x + wf - rw1, pf.y);
      ctx.lineTo(pn.x + wn - rw2, pn.y); ctx.lineTo(pn.x + wn, pn.y); ctx.closePath(); ctx.fill();
      /* lane dashes */
      if (band) {
        ctx.fillStyle = "rgba(232,242,255,0.8)";
        for (k = 1; k < t.lanes; k++) {
          var lo = -t.halfW + t.laneW * k;
          ctx.beginPath();
          ctx.moveTo(rcProj(zf, lo - 0.13).x, pf.y);
          ctx.lineTo(rcProj(zf, lo + 0.13).x, pf.y);
          ctx.lineTo(rcProj(zn, lo + 0.13).x, pn.y);
          ctx.lineTo(rcProj(zn, lo - 0.13).x, pn.y);
          ctx.closePath(); ctx.fill();
        }
      }
    }

    /* roadside poles, one every 45 m, both sides */
    var poleGap = 45;
    var pd0 = Math.ceil((me.d + RCC.near) / poleGap) * poleGap;
    for (i = 0; i < 7; i++) {
      var pd = pd0 + i * poleGap;
      var pz = pd - me.d;
      if (pz < RCC.near * 0.9 || pz > RCC.far) continue;
      for (k = -1; k <= 1; k += 2) {
        var gp = rcProj(pz, k * (t.halfW + 2.4));
        var ph = 7.5 * unit * gp.k;
        ctx.strokeStyle = "rgba(120,150,190,0.75)";
        ctx.lineWidth = Math.max(1, 0.16 * unit * gp.k);
        ctx.beginPath(); ctx.moveTo(gp.x, gp.y); ctx.lineTo(gp.x, gp.y - ph); ctx.stroke();
        ctx.fillStyle = "rgba(255,220,150,0.85)";
        ctx.beginPath(); ctx.ellipse(gp.x, gp.y - ph, Math.max(1.5, 0.5 * unit * gp.k), Math.max(1, 0.28 * unit * gp.k), 0, 0, 6.283); ctx.fill();
      }
    }

    /* everything on the road, painted far to near */
    var items = [];
    for (i = 0; i < RC.racers.length; i++) {
      r = RC.racers[i];
      if (r.me) continue;
      var zr = r.d - me.d + RCC.near;
      if (zr > 1.0 && zr < RCC.far) items.push({ z: zr, kind: "car", r: r });
    }
    for (i = 0; i < RC.obs.length; i++) {
      o = RC.obs[i];
      var zo = o.d - me.d + RCC.near;
      if (zo > 1.0 && zo < RCC.far) items.push({ z: zo, kind: "obs", o: o });
    }
    for (i = 0; i < RC.pads.length; i++) {
      o = RC.pads[i];
      var zp = o.d - me.d + RCC.near;
      if (zp > 1.0 && zp < RCC.far) items.push({ z: zp, kind: "pad", o: o });
    }
    for (i = 0; i < RC.cans.length; i++) {
      o = RC.cans[i];
      if (o.got) continue;
      var zc = o.d - me.d + RCC.near;
      if (zc > 1.0 && zc < RCC.far) items.push({ z: zc, kind: "can", o: o });
    }
    for (i = 0; i < RC.orbs.length; i++) {
      o = RC.orbs[i];
      if (o.got) continue;
      var zb = o.d - me.d + RCC.near;
      if (zb > 1.0 && zb < RCC.far) items.push({ z: zb, kind: "orb", o: o });
    }
    items.sort(function (a, b) { return b.z - a.z; });

    for (i = 0; i < items.length; i++) {
      var it = items[i];
      p = rcProj(it.z, it.o ? it.o.off : it.r.off);
      s = unit * p.k;
      if (it.kind === "car") {
        r = it.r;
        var cw = Math.max(6, 2.05 * s), chh = cw * 1.30;
        ctx.save();
        ctx.translate(p.x, p.y - chh * 0.42);
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath(); ctx.ellipse(0, chh * 0.36, cw * 0.62, cw * 0.20, 0, 0, 6.283); ctx.fill();
        if (r.bike) drawBike(cw * 0.82, chh, vehById(r.veh) || vehicle(), { a: r.colA, b: r.colB });
        else drawCarBody(0, 0, cw, chh, r.colA, r.colB, { player: false });
        ctx.restore();
      } else if (it.kind === "obs") {
        rcDrawObstacle(it.o, p.x, p.y - Math.max(2, 0.5 * s), s * 0.95);
      } else if (it.kind === "pad") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = "rgba(60,255,140,0.85)";
        var pw = Math.max(4, 1.7 * s);
        for (k = 0; k < 3; k++) {
          var yy = -k * pw * 0.55;
          ctx.beginPath();
          ctx.moveTo(-pw, yy); ctx.lineTo(0, yy - pw * 0.6); ctx.lineTo(pw, yy);
          ctx.lineTo(pw, yy + pw * 0.28); ctx.lineTo(0, yy - pw * 0.32); ctx.lineTo(-pw, yy + pw * 0.28);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      } else if (it.kind === "can") {
        var cwid = Math.max(3, 0.7 * s);
        ctx.fillStyle = "#ffd24a";
        ctx.fillRect(p.x - cwid * 0.5, p.y - cwid * 1.7, cwid, cwid * 1.7);
        ctx.fillStyle = "#7a5a00";
        ctx.fillRect(p.x - cwid * 0.2, p.y - cwid * 1.5, cwid * 0.4, cwid * 1.1);
      } else {
        var ow = Math.max(3, 0.8 * s);
        ctx.fillStyle = "rgba(90,200,255,0.92)";
        ctx.beginPath(); ctx.arc(p.x, p.y - ow * 1.2, ow, 0, 6.283); ctx.fill();
        ctx.fillStyle = "rgba(235,250,255,0.9)";
        ctx.beginPath(); ctx.arc(p.x - ow * 0.3, p.y - ow * 1.5, ow * 0.42, 0, 6.283); ctx.fill();
      }
    }

    /* the player's car, low and close in front of the camera */
    var pl = rcProj(RCC.near * 0.82, me.off);
    var pcw = Math.min(G.W * 0.14, 2.3 * unit), pch = pcw * 1.30;
    ctx.save();
    ctx.translate(G.W / 2 + (pl.x - G.W / 2) * 0.55, G.H - pch * 0.62);
    ctx.rotate(clamp((me.off - RC.camOff) * 0.012 + RC.steer * 0.05, -0.12, 0.12));
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath(); ctx.ellipse(0, pch * 0.42, pcw * 0.62, pcw * 0.20, 0, 0, 6.283); ctx.fill();
    if (me.bike) drawBike(pcw * 0.82, pch, vehById(me.veh) || vehicle(), { a: me.colA, b: me.colB });
    else drawCarBody(0, 0, pcw, pch, me.colA, me.colB, { player: true });
    if (RC.invuln > 0) {
      ctx.globalAlpha = 0.18 + 0.42 * Math.abs(Math.sin(RC.t * 15));
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.ellipse(0, 0, pcw * 0.55, pch * 0.52, 0, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (RC.shield > 0) {
      ctx.strokeStyle = "rgba(90,200,255,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, pcw * 0.78, pch * 0.70, 0, 0, 6.283); ctx.stroke();
    }
    if (RC.boostT > 0) {
      ctx.fillStyle = "rgba(120,255,190,0.7)";
      for (k = -1; k <= 1; k += 2) {
        ctx.beginPath();
        ctx.moveTo(k * pcw * 0.22, pch * 0.42);
        ctx.lineTo(k * pcw * 0.34, pch * 0.42);
        ctx.lineTo(k * pcw * 0.28, pch * (0.42 + 0.5 + rnd() * 0.3));
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();

    /* speed lines out of the vanishing point */
    var sp = clamp(me.speed / Math.max(1, rcTopSpeed()), 0, 1.4);
    if (sp > 0.45) {
      ctx.save();
      ctx.globalAlpha = clamp((sp - 0.45) * 0.35, 0, 0.32);
      ctx.strokeStyle = "#bfeaff";
      ctx.lineWidth = 2;
      for (i = 0; i < 26; i++) {
        var ang = (i / 26) * 6.283 + (RC.t * 0.6);
        var r0 = G.H * 0.16, r1 = G.H * (0.34 + 0.22 * rnd());
        ctx.beginPath();
        ctx.moveTo(G.W / 2 + Math.cos(ang) * r0, hz + Math.sin(ang) * r0 * 0.6);
        ctx.lineTo(G.W / 2 + Math.cos(ang) * r1, hz + Math.sin(ang) * r1 * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* the race bar, under the pills */
    var bx0 = G.W * 0.10, bx1 = G.W * 0.90, by = Math.max(30, hz * 0.30);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(bx0, by, bx1 - bx0, 6);
    ctx.fillStyle = "rgba(80,230,255,0.95)";
    ctx.fillRect(bx0, by, (bx1 - bx0) * clamp(me.prog, 0, 1), 6);
    ctx.fillStyle = "#eaf2ff";
    ctx.beginPath(); ctx.arc(bx0 + (bx1 - bx0) * clamp(me.prog, 0, 1), by + 3, 6, 0, 6.283); ctx.fill();

    if (RC.hitFlash > 0) {
      ctx.fillStyle = "rgba(255,60,80," + (0.32 * RC.hitFlash) + ")";
      ctx.fillRect(0, 0, G.W, G.H);
    }
  }

  var NET = { client: null, role: "", code: "", ready: false, guests: [], sendT: 0, onMsg: null, players: 1, topics: [] };
  var TOPIC = "wowrace/v1/";
  var myNetId = "";

  function netRand() { return Math.random().toString(36).slice(2, 9); }

  function mqttLoad(cb) { cb(false); return; }

  function netClose() {
    try { if (NET.client) NET.client.end(true); } catch (e) {}
    NET.client = null; NET.ready = false; NET.role = ""; NET.code = "";
    NET.guests = []; NET.onMsg = null; NET.players = 1; NET.topics = [];
  }

  function netConnect(cb) { cb(false); return; }

  function netSub(topic) {
    if (NET.topics.indexOf(topic) < 0) NET.topics.push(topic);
    try { NET.client.subscribe(topic, { qos: 0 }); } catch (e) {}
  }
  function netPub(topic, obj) { return; }

  function netDispatch(topic, payload) {
    var d = null;
    try { d = JSON.parse(payload); } catch (e) { return; }
    if (!d || !d.t) return;
    if (d.from === myNetId) return;
    if (NET.onMsg) NET.onMsg(topic, d);
  }

  /* ---- host ---- */
  function netHost(code, cb) { cb("offline"); return; }

  function netHostMsg(topic, d) { return; }

  /* ---- guest ---- */
  function netJoin(code, cb) { cb("offline"); return; }

  function netGuestRecv(d) {
    if (!d || !d.t) return;
    if (d.t === "st") {
      var lr = (G.mode === "rcrace") ? RC : RACE;
      if (lr.phase === "count" && d.phase === "go") lr.phase = "go";
      if (d.phase === "count" && typeof d.cd === "number") lr.cd = d.cd;
      if (typeof d.t2 === "number") lr.t = Math.max(lr.t, d.t2);
      var arr = d.r || [];
      var lst3 = netList();
      var circuit2 = (G.mode === "rcrace");
      for (var i = 0; i < arr.length; i++) {
        var s2 = arr[i];
        for (var j = 0; j < lst3.length; j++) {
          var r = lst3[j];
          if (r.netId === s2.id) {
            if (circuit2) {
              r.td = s2.d; r.toff = s2.off; r.tfin = s2.fin || 0;
              if (!isFinite(r.d)) { r.d = s2.d; }
              if (!isFinite(r.off)) { r.off = s2.off; }
            } else {
              r.tx = s2.x; r.ty = s2.y; r.ta = s2.a;
              r.lap = s2.lap; r.prog = s2.prog; r.fin = s2.fin;
              r.tlap = s2.lap; r.tprog = s2.prog;
              if (r.x === 0 && r.y === 0) { r.x = s2.x; r.y = s2.y; }
            }
          }
        }
      }
    }
  }

  function netPushState() {
    if (NET.role !== "host" || !netLive() || !NET.ready) return;
    var now = performance.now();
    if (now - NET.sendT < 100) return;
    NET.sendT = now;
    var out = [];
    var lst = netList();
    var circuit = (G.mode === "rcrace");
    for (var i = 0; i < lst.length; i++) {
      var r = lst[i];
      if (circuit) {
        out.push({ id: r.netId || r.id, d: r.d, off: r.off, s: r.speed, fin: r.fin || 0 });
      } else if (r.netId && r.tx !== undefined) {
        out.push({ id: r.netId, x: r.tx, y: r.ty, a: r.ta, lap: r.lap, prog: r.prog, fin: r.fin });
      } else {
        out.push({ id: r.id, x: r.x, y: r.y, a: r.a, lap: r.lap, prog: r.prog, fin: r.fin });
      }
    }
    var lp = (G.mode === "rcrace") ? RC : RACE;
    netPub(TOPIC + NET.code + "/down", { t: "st", phase: lp.phase, cd: lp.cd, t2: lp.t, r: out });
  }

  function netPushMe() {
    if (NET.role !== "guest" || !netLive() || !NET.ready) return;
    var now = performance.now();
    if (now - NET.sendT < 125) return;
    NET.sendT = now;
    var lst2 = netList();
    var me = lst2[G.mode === "rcrace" ? RC.me : RACE.me];
    if (!me) return;
    if (G.mode === "rcrace") netPub(TOPIC + NET.code + "/up", { t: "me", d: me.d, off: me.off, s: me.speed, fin: me.fin || 0 });
    else netPub(TOPIC + NET.code + "/up", { t: "me", x: me.x, y: me.y, a: me.a, lap: me.lap, prog: me.prog, fin: me.fin });
  }

  /* ---- quick join: whoever says hi in the same 2.6s window races together,
     lowest id hosts ---- */
  function netQuick(cb) {
    netConnect(function (ok) {
      if (!ok) { cb({ err: "offline" }); return; }
      var myLv = levelInfo().lvl;
      var seen = {};
      seen[myNetId] = myLv;
      var decided = false;
      /* rooms match by level: a low-level player races low-level players */
      function near(id) { return Math.abs((seen[id] || 1) - myLv) <= 2; }
      NET.onMsg = function (t, d) {
        if (t.indexOf("/quick") < 0) return;
        if (d.t === "hi" && d.from) seen[d.from] = d.lv || 1;
        if (d.t === "host" && d.code && !decided && Math.abs((d.lv || 1) - myLv) <= 2) {
          decided = true;
          cb({ role: "guest", code: d.code });
        }
      };
      netSub(TOPIC + "quick");
      setTimeout(function () { netPub(TOPIC + "quick", { t: "hi", lv: myLv }); }, 120);
      setTimeout(function () {
        if (decided) return;
        var ids = Object.keys(seen).filter(near).sort();
        if (ids[0] === myNetId) {
          decided = true;
          var code = "Q" + Math.random().toString(36).slice(2, 5).toUpperCase();
          cb({ role: "host", code: code, players: ids.length });
          setTimeout(function () { netPub(TOPIC + "quick", { t: "host", code: code, lv: myLv }); }, 400);
        } else {
          setTimeout(function () {
            if (decided) return;
            decided = true;
            cb({ err: "nohost" });
          }, 3000);
        }
      }, 2600);
    });
  }

  function renderSeatsLobby() {
    var guests = NET.guests.length;
    var filled = 1 + guests;
    var box = document.getElementById("lseats");
    var room = document.getElementById("lroom");
    if (room) room.textContent = (NET.code || RACE.room) ? "ROOM " + (NET.code || RACE.room) : "";
    if (!box) return;
    box.innerHTML = "";
    for (var i = 0; i < RACE.maxPlayers; i++) {
      var s = document.createElement("div");
      s.className = "seat" + (i === 0 ? " me" : "") + (i < filled ? " filled" : "");
      s.textContent = i === 0 ? "YOU" : (i < filled ? (NET.guests[i - 1] ? NET.guests[i - 1].name : "RACER") : "OPEN");
      box.appendChild(s);
    }
  }

  /* ------------------------------------------------------------ race lobby */
  var elLobby = document.getElementById("lobby");
  var elRaceRes = document.getElementById("raceres");

  function openLobby() { return; }
  function closeLobby() { return; }
  function renderSeats(filled) {
    var box = document.getElementById("lseats");
    var room = document.getElementById("lroom");
    if (room) room.textContent = RACE.room ? "ROOM " + RACE.room : "";
    if (!box) return;
    box.innerHTML = "";
    for (var i = 0; i < RACE.maxPlayers; i++) {
      var s = document.createElement("div");
      s.className = "seat" + (i === 0 ? " me" : "") + (i < filled ? " filled" : "");
      s.textContent = i === 0 ? "YOU" : (i < filled ? "BOT " + i : "OPEN");
      box.appendChild(s);
    }
  }
  function lobbyNote(t) {
    var note = document.getElementById("lnote");
    if (note) note.textContent = t;
  }
  function lobbyStart(ms, seats) {
    setTimeout(function () {
      if (G.mode !== "lobby") return;
      /* tell the room before the lights go out, or a joined player waits forever */
      var startAt = Date.now() + 3400;
      if (NET.role === "host" && NET.code) {
        var sendRoster = function () {
          netPub(TOPIC + NET.code + "/down", { t: "roster", r: netRoster(), tk: RACE.trackId || 0, st: startAt });
        };
        sendRoster();
        setTimeout(sendRoster, 500);
        setTimeout(sendRoster, 1400);
      }
      startRaceLevel(SAVE.rlvl || 1, seats);
      if (NET.role === "host" && NET.code) RC.startAt = startAt;
    }, ms);
  }
  function quickJoin() { return; }
  function createRoom() { return; }
  function joinRoom() { return; }
  function roomCode() {
    var A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "";
    for (var i = 0; i < 4; i++) s += A.charAt(Math.floor(rnd() * A.length));
    return s;
  }

  /* ----------------------------------------------------------------- render */
  var scrollPx = 0;

  function drawScenery() {
    if (G.roadX < 40) return;
    /* dark city ground either side, with slow bands of shadow */
    ctx.fillStyle = "#0b0a14";
    ctx.fillRect(0, 0, G.roadX, G.H);
    ctx.fillRect(G.roadX + G.roadW, 0, G.W - G.roadX - G.roadW, G.H);
    var band2 = 110, boff2 = scrollPx % (band2 * 2);
    ctx.fillStyle = "rgba(255,255,255,0.025)";
    for (var by2 = -band2 * 2 + boff2; by2 < G.H + band2 * 2; by2 += band2 * 2) {
      ctx.fillRect(0, by2, G.roadX, band2);
      ctx.fillRect(G.roadX + G.roadW, by2, G.W - G.roadX - G.roadW, band2);
    }
    /* kerb strip at the road edge */
    ctx.fillStyle = "#171a26";
    ctx.fillRect(G.roadX - 10, 0, 10, G.H);
    ctx.fillRect(G.roadX + G.roadW, 0, 10, G.H);

    /* the same dark towers with lit windows that line the 3D road */
    var gap = 150, off = scrollPx % gap, base = Math.floor(scrollPx / gap);
    var rows = Math.ceil(G.H / gap) + 2;
    for (var i = -1; i < rows; i++) {
      var idx = base + i, y = i * gap - off;
      for (var side = 0; side < 2; side++) {
        var seed = Math.abs((idx * 71 + side * 233) % 991);
        var vergeW = G.roadX - 12;
        if (vergeW < 26) continue;
        var bw = Math.min(vergeW * (0.72 + (seed % 37) / 70), 118);
        var bh = gap * (0.72 + ((seed >> 3) % 23) / 30);
        var bx = side === 0 ? (G.roadX - 16 - bw) : (G.roadX + G.roadW + 16);
        var byy = y + gap * 0.35 - bh;
        ctx.fillStyle = (seed % 3 === 0) ? "#1c0e28" : "#150a1d";
        ctx.fillRect(bx, byy, bw, bh);
        ctx.fillStyle = "rgba(120,60,110,0.5)";
        ctx.fillRect(bx, byy, bw, 2);
        var cols = Math.max(2, Math.floor(bw / 20)), rws = Math.max(3, Math.floor(bh / 26));
        for (var cxi = 0; cxi < cols; cxi++) {
          for (var ryi = 0; ryi < rws; ryi++) {
            var wseed = Math.abs((seed + cxi * 37 + ryi * 91) % 100);
            if (wseed > 26) continue;
            ctx.fillStyle = (wseed % 5 === 0) ? "rgba(140,215,240,0.38)" : ((wseed % 3 === 0) ? "rgba(175,160,235,0.30)" : "rgba(230,205,150,0.34)");
            ctx.fillRect(bx + 6 + cxi * (bw - 12) / cols, byy + 8 + ryi * (bh - 12) / rws,
              Math.max(2, bw / cols * 0.34), Math.max(2, bh / rws * 0.28));
          }
        }
      }
    }
    /* soften the far edges so the road stays the focus */
    var sg1 = ctx.createLinearGradient(0, 0, G.roadX, 0);
    sg1.addColorStop(0, "rgba(4,8,14,0.35)");
    sg1.addColorStop(1, "rgba(4,8,14,0)");
    ctx.fillStyle = sg1;
    ctx.fillRect(0, 0, G.roadX, G.H);
    var sg2 = ctx.createLinearGradient(G.W, 0, G.roadX + G.roadW, 0);
    sg2.addColorStop(0, "rgba(4,8,14,0.35)");
    sg2.addColorStop(1, "rgba(4,8,14,0)");
    ctx.fillStyle = sg2;
    ctx.fillRect(G.roadX + G.roadW, 0, G.W - G.roadX - G.roadW, G.H);
  }

  function applyTheme() {
    var t = themeById(SAVE.theme);
    var rt = document.documentElement.style;
    rt.setProperty("--cyan", t.acc);
    rt.setProperty("--lime", t.acc2);
    rt.setProperty("--mag", t.mag);
    rt.setProperty("--cyan-rgb", hexRgb(t.acc));
    rt.setProperty("--cyan-l", mixHex(t.acc, "#ffffff", 0.42));
    rt.setProperty("--cyan-d", mixHex(t.acc, "#04121a", 0.26));
    rt.setProperty("--lime-rgb", hexRgb(t.acc2));
    rt.setProperty("--bg", t.bg1);
    rt.setProperty("--bg2", t.bg2);
    if (G.H > 0) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, G.H);
      bgGrad.addColorStop(0, t.bg1);
      bgGrad.addColorStop(0.55, t.bg2);
      bgGrad.addColorStop(1, shade(t.bg1, 0.7));
    }
    buildThemePalette();
  }

  function buildThemePalette() {
    var pal = document.getElementById("hthpal");
    if (!pal) return;
    if (pal.childNodes.length !== THEMES.length) {
      pal.innerHTML = "";
      for (var i = 0; i < THEMES.length; i++) {
        (function (t) {
          var d = document.createElement("i");
          d.style.background = t.sw;
          d.title = t.name;
          d.addEventListener("click", function (e) {
            e.stopPropagation();
            SAVE.theme = t.id; SAVE.save(); applyTheme(); Snd.pickup();
          });
          pal.appendChild(d);
        })(THEMES[i]);
      }
    }
    for (var j = 0; j < pal.childNodes.length; j++) {
      pal.childNodes[j].className = (THEMES[j] && THEMES[j].id === SAVE.theme) ? "on" : "";
    }
  }

  function drawRoad() {
    /* the same night sky as the 3D race: violet top, magenta horizon */
    var sky2 = ctx.createLinearGradient(0, 0, 0, G.H);
    sky2.addColorStop(0, "#0f1424");
    sky2.addColorStop(0.42, "#202a44");
    sky2.addColorStop(0.72, "#171e31");
    sky2.addColorStop(1, "#080a11");
    ctx.fillStyle = sky2;
    ctx.fillRect(0, 0, G.W, G.H);
    drawScenery();

    /* asphalt */
    var TH = themeById(SAVE.theme);
    var g = ctx.createLinearGradient(G.roadX, 0, G.roadX + G.roadW, 0);
    g.addColorStop(0, "#141a29");
    g.addColorStop(0.5, "#1c2437");
    g.addColorStop(1, "#141a29");
    ctx.fillStyle = g;
    ctx.fillRect(G.roadX, 0, G.roadW, G.H);

    /* neon-edged borders: cyan on the left, magenta on the right, with a soft spill onto the shoulder */
    ctx.fillStyle = "rgba(120,200,230,0.10)";
    ctx.fillRect(G.roadX - 9, 0, 9, G.H);
    ctx.fillStyle = "rgba(170,150,235,0.10)";
    ctx.fillRect(G.roadX + G.roadW, 0, 9, G.H);
    ctx.fillStyle = "rgba(140,215,240,0.70)";
    ctx.fillRect(G.roadX, 0, 3, G.H);
    ctx.fillStyle = "rgba(175,160,235,0.70)";
    ctx.fillRect(G.roadX + G.roadW - 3, 0, 3, G.H);

    /* lane dashes */
    var dash = 40, gapd = 46, period = dash + gapd, off = scrollPx % period;
    ctx.fillStyle = "rgba(242,248,255,0.62)";
    for (var li = 1; li < 3; li++) {
      var lx = G.roadX + G.laneW * li - 2;
      for (var yy = -period + off; yy < G.H + period; yy += period) {
        ctx.fillRect(lx, yy, 5, dash);
      }
    }

    /* horizon haze: the race sky bleeds over the rooftops and the far road */
    var haze = ctx.createLinearGradient(0, 0, 0, G.H * 0.46);
    haze.addColorStop(0, "rgba(58,54,104,0.55)");
    haze.addColorStop(0.55, "rgba(48,44,88,0.22)");
    haze.addColorStop(1, "rgba(82,18,49,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, G.W, G.H * 0.46);

    /* speed streaks at the edges when fast */
    var spd = curSpeed() / (baseSpeed() * 2.2);
    if (spd > 0.35) {
      ctx.globalAlpha = clamp((spd - 0.35) * 0.6, 0, 0.35);
      ctx.strokeStyle = "#9fe8ff";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var s2 = 0; s2 < 14; s2++) {
        var sx = G.roadX + (s2 < 7 ? rand(2, G.roadW * 0.16) : G.roadW - rand(2, G.roadW * 0.16));
        var sy = (scrollPx * 2.1 + s2 * 97) % G.H;
        ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + 60);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function roundRect(x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawCarBody(cx, cy, w, h, a, b, opts) {
    opts = opts || {};
    var x = cx - w / 2, y = cy - h / 2, r = w * 0.26;
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    roundRect(x + 2, y + 5, w, h, r); ctx.fill();

    var bg = ctx.createLinearGradient(x, 0, x + w, 0);
    bg.addColorStop(0, b);
    bg.addColorStop(0.34, a);
    bg.addColorStop(0.62, a);
    bg.addColorStop(1, b);
    ctx.fillStyle = bg;
    roundRect(x, y, w, h, r); ctx.fill();

    /* top edge highlight */
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundRect(x + w * 0.10, y + 1.5, w * 0.80, h * 0.012 + 2, 2); ctx.fill();

    /* hood + trunk shading */
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    roundRect(x + w * 0.12, y + h * 0.02, w * 0.76, h * 0.14, r * 0.5); ctx.fill();
    roundRect(x + w * 0.12, y + h * 0.84, w * 0.76, h * 0.14, r * 0.5); ctx.fill();

    /* windshield */
    ctx.fillStyle = "rgba(12,22,38,0.82)";
    ctx.beginPath();
    ctx.moveTo(x + w * 0.16, y + h * 0.30);
    ctx.lineTo(x + w * 0.84, y + h * 0.30);
    ctx.lineTo(x + w * 0.78, y + h * 0.40);
    ctx.lineTo(x + w * 0.22, y + h * 0.40);
    ctx.closePath(); ctx.fill();

    /* roof */
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    roundRect(x + w * 0.17, y + h * 0.40, w * 0.66, h * 0.18, r * 0.45); ctx.fill();

    /* rear window */
    ctx.fillStyle = "rgba(12,22,38,0.72)";
    ctx.beginPath();
    ctx.moveTo(x + w * 0.22, y + h * 0.58);
    ctx.lineTo(x + w * 0.78, y + h * 0.58);
    ctx.lineTo(x + w * 0.82, y + h * 0.68);
    ctx.lineTo(x + w * 0.18, y + h * 0.68);
    ctx.closePath(); ctx.fill();

    if (opts.player) {
      ctx.fillStyle = "rgba(220,250,255,0.95)";
      roundRect(x + w * 0.10, y + h * 0.03, w * 0.22, 5, 2.5); ctx.fill();
      roundRect(x + w * 0.68, y + h * 0.03, w * 0.22, 5, 2.5); ctx.fill();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glowSprite, x + w * 0.10 - 10, y + h * 0.03 - 10, 34, 34);
      ctx.drawImage(glowSprite, x + w * 0.68 - 10, y + h * 0.03 - 10, 34, 34);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    } else {
      ctx.fillStyle = "rgba(255,66,54,0.95)";
      roundRect(x + w * 0.10, y + h - 7, w * 0.24, 4.5, 2); ctx.fill();
      roundRect(x + w * 0.66, y + h - 7, w * 0.24, 4.5, 2); ctx.fill();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.42;
      ctx.drawImage(glowSprite, x + w * 0.10 - 9, y + h - 22, 32, 32);
      ctx.drawImage(glowSprite, x + w * 0.66 - 9, y + h - 22, 32, 32);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
  }

  function drawTrafficCar(c) {
    drawCarBody(c.x, c.y, c.w, c.h, c.col[0], c.col[1], { player: false });
  }

  function drawBike(w, h, v, col) {
    v = { a: (col && col.a) || v.a, b: (col && col.b) || v.b };
    ctx.fillStyle = "rgba(8,12,20,0.95)";
    roundRect(-w * 0.17, -h * 0.46, w * 0.34, h * 0.17, w * 0.15); ctx.fill();
    roundRect(-w * 0.17, h * 0.29, w * 0.34, h * 0.17, w * 0.15); ctx.fill();
    var bg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    bg.addColorStop(0, v.b); bg.addColorStop(0.45, v.a); bg.addColorStop(1, v.b);
    ctx.fillStyle = bg;
    roundRect(-w * 0.30, -h * 0.34, w * 0.60, h * 0.66, w * 0.22); ctx.fill();
    ctx.fillStyle = "rgba(14,24,38,0.94)";
    ctx.beginPath(); ctx.arc(0, -h * 0.04, w * 0.23, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.20)";
    ctx.beginPath(); ctx.arc(0, -h * 0.04, w * 0.10, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(225,245,255,0.9)";
    roundRect(-w * 0.44, -h * 0.25, w * 0.88, 3, 1.5); ctx.fill();
    ctx.fillStyle = "rgba(210,245,255,0.95)";
    roundRect(-w * 0.11, -h * 0.44, w * 0.22, 4, 2); ctx.fill();
  }

  function drawBust(c, cx, cy, R, ch, ao) {
    if (!ch) return;
    var a0 = (ao === undefined) ? wornAcc() : ao;
    var sk = ch.skin, hair = ch.hair, acc = a0 ? a0.acc : "none", ac = a0 ? a0.col : "#eaf2ff";
    /* shoulders */
    c.fillStyle = ch.suit;
    c.beginPath();
    c.moveTo(cx - R * 1.75, cy + R * 2.6);
    c.quadraticCurveTo(cx - R * 1.55, cy + R * 1.15, cx, cy + R * 1.02);
    c.quadraticCurveTo(cx + R * 1.55, cy + R * 1.15, cx + R * 1.75, cy + R * 2.6);
    c.closePath(); c.fill();
    /* collar stripe */
    c.fillStyle = ch.accent;
    c.fillRect(cx - R * 0.16, cy + R * 1.06, R * 0.32, R * 0.72);
    /* neck */
    c.fillStyle = shade(sk, 0.86);
    c.fillRect(cx - R * 0.30, cy + R * 0.66, R * 0.60, R * 0.52);
    /* head */
    c.beginPath(); c.ellipse(cx, cy, R * 0.86, R, 0, 0, 6.283); c.fillStyle = sk; c.fill();
    /* ears */
    c.beginPath(); c.arc(cx - R * 0.84, cy + R * 0.06, R * 0.16, 0, 6.283); c.fill();
    c.beginPath(); c.arc(cx + R * 0.84, cy + R * 0.06, R * 0.16, 0, 6.283); c.fill();
    /* hair */
    c.fillStyle = hair;
    c.beginPath();
    c.moveTo(cx - R * 0.87, cy - R * 0.02);
    c.quadraticCurveTo(cx - R * 0.92, cy - R * 1.12, cx, cy - R * 1.08);
    c.quadraticCurveTo(cx + R * 0.92, cy - R * 1.12, cx + R * 0.87, cy - R * 0.02);
    c.quadraticCurveTo(cx + R * 0.52, cy - R * 0.52, cx, cy - R * 0.54);
    c.quadraticCurveTo(cx - R * 0.52, cy - R * 0.52, cx - R * 0.87, cy - R * 0.02);
    c.closePath(); c.fill();
    /* eyes */
    var ey = cy - R * 0.10;
    c.fillStyle = "#f8fbff";
    c.beginPath(); c.ellipse(cx - R * 0.33, ey, R * 0.18, R * 0.15, 0, 0, 6.283); c.fill();
    c.beginPath(); c.ellipse(cx + R * 0.33, ey, R * 0.18, R * 0.15, 0, 0, 6.283); c.fill();
    c.fillStyle = "#0e1620";
    c.beginPath(); c.arc(cx - R * 0.33, ey + R * 0.01, R * 0.08, 0, 6.283); c.fill();
    c.beginPath(); c.arc(cx + R * 0.33, ey + R * 0.01, R * 0.08, 0, 6.283); c.fill();
    /* brows */
    c.strokeStyle = hair; c.lineWidth = Math.max(1, R * 0.07); c.lineCap = "round";
    c.beginPath(); c.moveTo(cx - R * 0.49, ey - R * 0.26); c.lineTo(cx - R * 0.17, ey - R * 0.31); c.stroke();
    c.beginPath(); c.moveTo(cx + R * 0.17, ey - R * 0.31); c.lineTo(cx + R * 0.49, ey - R * 0.26); c.stroke();
    /* mouth */
    c.strokeStyle = "rgba(96,44,44,0.8)"; c.lineWidth = Math.max(1, R * 0.08);
    c.beginPath(); c.arc(cx, cy + R * 0.34, R * 0.26, 0.28, Math.PI - 0.28); c.stroke();
    /* accessories */
    if (acc === "cap") {
      c.fillStyle = ac;
      c.beginPath(); c.arc(cx, cy - R * 0.26, R * 0.92, Math.PI * 1.02, Math.PI * 1.98); c.fill();
      c.fillRect(cx - R * 1.12, cy - R * 0.34, R * 2.24, R * 0.20);
    } else if (acc === "beanie") {
      c.fillStyle = ac;
      c.beginPath(); c.arc(cx, cy - R * 0.16, R * 0.95, Math.PI * 1.03, Math.PI * 1.97); c.fill();
      c.fillRect(cx - R * 0.95, cy - R * 0.30, R * 1.90, R * 0.26);
    } else if (acc === "helmet") {
      c.fillStyle = ac;
      c.beginPath(); c.arc(cx, cy - R * 0.04, R * 0.98, Math.PI * 0.98, Math.PI * 2.02); c.fill();
      c.fillRect(cx - R * 0.98, cy - R * 0.16, R * 1.96, R * 0.30);
      c.fillStyle = "rgba(10,18,30,0.72)";
      c.fillRect(cx - R * 0.62, cy - R * 0.14, R * 1.24, R * 0.34);
    } else if (acc === "phones") {
      c.strokeStyle = ac; c.lineWidth = Math.max(2, R * 0.16);
      c.beginPath(); c.arc(cx, cy - R * 0.02, R * 0.94, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
      c.fillStyle = ac;
      c.fillRect(cx - R * 1.06, cy - R * 0.16, R * 0.34, R * 0.56);
      c.fillRect(cx + R * 0.72, cy - R * 0.16, R * 0.34, R * 0.56);
    } else if (acc === "shades") {
      c.fillStyle = ac;
      c.beginPath(); c.roundRect ? 0 : 0;
      c.fillRect(cx - R * 0.70, ey - R * 0.16, R * 0.62, R * 0.30);
      c.fillRect(cx + R * 0.08, ey - R * 0.16, R * 0.62, R * 0.30);
      c.fillRect(cx - R * 0.10, ey - R * 0.08, R * 0.20, R * 0.10);
    } else if (acc === "mask") {
      c.fillStyle = ac;
      c.beginPath();
      c.moveTo(cx - R * 0.70, cy + R * 0.18);
      c.lineTo(cx + R * 0.70, cy + R * 0.18);
      c.lineTo(cx + R * 0.52, cy + R * 0.82);
      c.lineTo(cx - R * 0.52, cy + R * 0.82);
      c.closePath(); c.fill();
    } else if (acc === "visor") {
      c.fillStyle = "rgba(20,30,44,0.9)";
      c.fillRect(cx - R * 0.80, ey - R * 0.24, R * 1.60, R * 0.46);
      c.fillStyle = ac;
      c.fillRect(cx - R * 0.66, ey - R * 0.12, R * 1.32, R * 0.16);
    } else if (acc === "crown") {
      c.fillStyle = ac;
      c.beginPath();
      var bx = cx - R * 0.62, bw = R * 1.24, by = cy - R * 0.86;
      c.moveTo(bx, by + R * 0.34);
      c.lineTo(bx + bw * 0.10, by);
      c.lineTo(bx + bw * 0.30, by + R * 0.26);
      c.lineTo(bx + bw * 0.50, by - R * 0.06);
      c.lineTo(bx + bw * 0.70, by + R * 0.26);
      c.lineTo(bx + bw * 0.90, by);
      c.lineTo(bx + bw, by + R * 0.34);
      c.closePath(); c.fill();
    } else if (acc === "band") {
      c.fillStyle = ac;
      c.fillRect(cx - R * 0.88, cy - R * 0.62, R * 1.76, R * 0.24);
    } else if (acc === "horns") {
      c.fillStyle = ac;
      for (var hs = -1; hs <= 1; hs += 2) {
        c.beginPath();
        c.moveTo(cx + hs * R * 0.60, cy - R * 0.70);
        c.quadraticCurveTo(cx + hs * R * 1.26, cy - R * 1.30, cx + hs * R * 0.78, cy - R * 1.62);
        c.quadraticCurveTo(cx + hs * R * 0.96, cy - R * 1.10, cx + hs * R * 0.36, cy - R * 0.74);
        c.closePath(); c.fill();
      }
    } else if (acc === "halo") {
      c.strokeStyle = ac; c.lineWidth = Math.max(2, R * 0.14);
      c.beginPath(); c.ellipse(cx, cy - R * 1.34, R * 0.72, R * 0.26, 0, 0, 6.283); c.stroke();
    }
  }

  function drawAccTop(ch, r, cy, ao) {
    var a0 = (ao === undefined) ? wornAcc() : ao;
    var acc = a0 ? a0.acc : "none", ac = a0 ? a0.col : "#eaf2ff";
    if (acc === "helmet" || acc === "beanie") {
      ctx.beginPath(); ctx.arc(0, cy, r * 1.02, 0, 6.283); ctx.fillStyle = ac; ctx.fill();
      ctx.fillStyle = "rgba(10,18,30,0.55)";
      ctx.beginPath(); ctx.ellipse(0, cy - r * 0.55, r * 0.62, r * 0.34, 0, 0, 6.283); ctx.fill();
    } else if (acc === "cap") {
      ctx.fillStyle = ac;
      ctx.beginPath(); ctx.arc(0, cy, r * 0.99, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      ctx.fillRect(-r * 1.05, cy - r * 0.86, r * 2.1, r * 0.26);
    } else if (acc === "phones") {
      ctx.fillStyle = ac;
      ctx.fillRect(-r * 1.12, cy - r * 0.22, r * 0.34, r * 0.46);
      ctx.fillRect(r * 0.78, cy - r * 0.22, r * 0.34, r * 0.46);
    } else if (acc === "shades" || acc === "visor") {
      ctx.fillStyle = ac;
      ctx.fillRect(-r * 0.72, cy - r * 0.80, r * 1.44, r * 0.28);
    } else if (acc === "crown") {
      ctx.fillStyle = ac;
      for (var i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * r * 0.62 - r * 0.16, cy - r * 0.55);
        ctx.lineTo(i * r * 0.62, cy - r * 1.25);
        ctx.lineTo(i * r * 0.62 + r * 0.16, cy - r * 0.55);
        ctx.closePath(); ctx.fill();
      }
    } else if (acc === "band") {
      ctx.fillStyle = ac;
      ctx.fillRect(-r * 0.92, cy - r * 0.62, r * 1.84, r * 0.22);
    } else if (acc === "horns") {
      ctx.fillStyle = ac;
      for (var hj = -1; hj <= 1; hj += 2) {
        ctx.beginPath();
        ctx.moveTo(hj * r * 0.62, cy - r * 0.60);
        ctx.lineTo(hj * r * 0.94, cy - r * 1.55);
        ctx.lineTo(hj * r * 0.38, cy - r * 0.72);
        ctx.closePath(); ctx.fill();
      }
    } else if (acc === "halo") {
      ctx.strokeStyle = ac; ctx.lineWidth = Math.max(1.5, r * 0.16);
      ctx.beginPath(); ctx.ellipse(0, cy - r * 1.32, r * 0.66, r * 0.24, 0, 0, 6.283); ctx.stroke();
    }
  }

  function drawChar(w, h, ch, type) {
    if (!ch) return;
    if (type === "bike") {
      var rb = w * 0.27, cyb = -h * 0.17;
      ctx.fillStyle = ch.suit;
      roundRect(-rb * 1.15, cyb + rb * 0.25, rb * 2.3, rb * 1.5, rb * 0.5); ctx.fill();
      ctx.fillStyle = ch.accent;
      ctx.fillRect(-rb * 0.24, cyb + rb * 0.5, rb * 0.48, rb * 0.95);
      ctx.beginPath(); ctx.arc(0, cyb, rb, 0, 6.283); ctx.fillStyle = ch.hair; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, cyb - rb * 0.52, rb * 0.52, rb * 0.40, 0, 0, 6.283);
      ctx.fillStyle = ch.skin; ctx.fill();
      drawAccTop(ch, rb, cyb, wornAcc());
      return;
    }
    /* car: the driver sits in the cabin, seen from above-behind, clipped to the body */
    ctx.save();
    roundRect(-w / 2, -h / 2, w, h, w * 0.26); ctx.clip();
    var r = w * 0.205, cy = -h * 0.055;
    /* arms forward to the wheel */
    ctx.fillStyle = ch.suit;
    roundRect(-r * 1.30, cy - r * 1.05, r * 0.52, r * 1.55, r * 0.26); ctx.fill();
    roundRect(r * 0.78, cy - r * 1.05, r * 0.52, r * 1.55, r * 0.26); ctx.fill();
    /* shoulders */
    roundRect(-r * 1.32, cy + r * 0.50, r * 2.64, r * 1.70, r * 0.62); ctx.fill();
    /* head from above: hair with a sheen, no face */
    ctx.beginPath(); ctx.arc(0, cy, r, 0, 6.283); ctx.fillStyle = ch.hair; ctx.fill();
    ctx.beginPath(); ctx.arc(0, cy - r * 0.10, r * 0.62, Math.PI * 1.08, Math.PI * 1.92);
    ctx.fillStyle = "rgba(255,255,255,0.20)"; ctx.fill();
    drawAccTop(ch, r, cy, wornAcc());
    ctx.beginPath(); ctx.arc(0, cy, r * 0.94, 0, 6.283);
    ctx.strokeStyle = "rgba(0,0,0,0.22)"; ctx.lineWidth = Math.max(1, r * 0.12); ctx.stroke();
    ctx.restore();
  }

  function drawPlayer() {
    var w = G.pw, h = G.ph;
    var sk = vehicle();
    ctx.save();
    ctx.translate(G.px, G.py);
    ctx.rotate(G.tilt * 0.5);

    /* the cyan pool the 3D race puts under every car */
    var pool = ctx.createRadialGradient(0, h * 0.08, 2, 0, h * 0.08, w * 0.95);
    pool.addColorStop(0, "rgba(90,230,255,0.30)");
    pool.addColorStop(0.55, "rgba(60,200,255,0.13)");
    pool.addColorStop(1, "rgba(40,160,255,0)");
    ctx.fillStyle = pool;
    ctx.beginPath(); ctx.ellipse(0, h * 0.08, w * 0.95, h * 0.62, 0, 0, 6.283); ctx.fill();

    ctx.globalCompositeOperation = "lighter";
    var lg = ctx.createLinearGradient(0, -h * 0.42, 0, -h * 1.5);
    lg.addColorStop(0, "rgba(190,240,255,0.17)");
    lg.addColorStop(1, "rgba(190,240,255,0)");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h * 0.42);
    ctx.lineTo(-w * 0.86, -h * 1.5);
    ctx.lineTo(w * 0.86, -h * 1.5);
    ctx.lineTo(w * 0.34, -h * 0.42);
    ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    if (G.invuln > 0) ctx.globalAlpha = 0.55 + 0.35 * Math.abs(Math.sin(performance.now() / 70));
    if (sk.type === "bike") drawBike(w, h, sk, vehCol(sk));
    else { var vc = vehCol(sk); drawCarBody(0, 0, w, h, vc.a, vc.b, { player: true }); }
    drawChar(w, h, currentChar(), sk.type);
    ctx.globalAlpha = 1;

    if (G.shield > 0) {
      var rr = Math.max(w, h) * 0.62;
      ctx.strokeStyle = "rgba(120,240,255,0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#78f0ff";
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (G.boost > 0) {
      ctx.globalCompositeOperation = "lighter";
      var f = Math.abs(Math.sin(performance.now() / 40)) * 0.5 + 0.6;
      var fg = ctx.createLinearGradient(0, h * 0.4, 0, h * (0.4 + f));
      fg.addColorStop(0, "rgba(180,255,220,0.9)");
      fg.addColorStop(1, "rgba(60,180,255,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-w * 0.26, h * 0.44);
      ctx.lineTo(0, h * (0.44 + f));
      ctx.lineTo(w * 0.26, h * 0.44);
      ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }

  function drawParticles() {
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < G.parts.length; i++) {
      var p = G.parts[i];
      var a = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = "rgba(" + p.col + "," + a.toFixed(3) + ")";
      var r = p.r * (0.4 + a * 0.8);
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    for (var t = 0; t < G.trail.length; t++) {
      var tr = G.trail[t];
      var ta = clamp(tr.life / tr.max, 0, 1) * 0.22;
      ctx.fillStyle = "rgba(150,190,230," + ta.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r * (1.6 - ta), 0, 6.283);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function drawCans() {
    for (var i = 0; i < G.cans.length; i++) {
      var c = G.cans[i];
      var pulse = 1 + Math.sin(c.t * 7) * 0.10;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.55;
      ctx.drawImage(glowSprite, -c.r * 3, -c.r * 3, c.r * 6, c.r * 6);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#a6ff4d";
      roundRect(-c.r * pulse, -c.r * 1.5 * pulse, c.r * 2 * pulse, c.r * 3 * pulse, c.r * 0.5);
      ctx.fill();
      ctx.fillStyle = "rgba(10,30,10,0.85)";
      ctx.fillRect(-c.r * 0.22, -c.r * 0.85, c.r * 0.44, c.r * 1.7);
      ctx.restore();
    }
  }

  function drawPops() {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var i = 0; i < G.pops.length; i++) {
      var o = G.pops[i];
      var a = clamp(o.life / o.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = "800 " + o.size + "px system-ui,-apple-system,Segoe UI,Roboto,sans-serif";
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillText(o.text, o.x + 1, o.y + 2);
      ctx.fillStyle = o.col;
      ctx.fillText(o.text, o.x, o.y);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    if (G.mode === "race") { drawRace(); return; }
    if (G.mode === "rcrace") {
      rcDraw();
      var hy = Math.round(Math.min(76, G.H * 0.16));
      var hg = ctx.createLinearGradient(0, 0, 0, hy);
      hg.addColorStop(0, "rgba(5,7,15,0.96)");
      hg.addColorStop(0.65, "rgba(5,7,15,0.72)");
      hg.addColorStop(1, "rgba(5,7,15,0)");
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, G.W, hy);
      return;
    }
    var sx = 0, sy = 0;
    if (G.shake > 0.2) { sx = rand(-G.shake, G.shake); sy = rand(-G.shake, G.shake); }
    ctx.save();
    ctx.translate(sx, sy);

    drawRoad();
    drawCans();
    for (var i = 0; i < G.cars.length; i++) drawTrafficCar(G.cars[i]);
    if (G.mode !== "dead" && G.mode !== "home") drawPlayer();
    drawParticles();
    var tf = ctx.createLinearGradient(0, 0, 0, G.H * 0.20);
    tf.addColorStop(0, "rgba(5,7,13,0.95)");
    tf.addColorStop(1, "rgba(5,7,13,0)");
    ctx.fillStyle = tf;
    ctx.fillRect(0, 0, G.W, G.H * 0.20);
    drawPops();

    ctx.restore();

    /* vignette */
    if (!PERF.low) {
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, G.W, G.H);
    }

    /* slow-mo tint */
    if (G.slowT > 0) {
      ctx.fillStyle = "rgba(90,150,255,0.10)";
      ctx.fillRect(0, 0, G.W, G.H);
    }

    /* combo tint */
    if (G.mult > 1.5) {
      var a2 = clamp((G.mult - 1.5) * 0.035, 0, 0.16);
      ctx.fillStyle = "rgba(255,60,120," + a2.toFixed(3) + ")";
      ctx.fillRect(0, 0, G.W, G.H);
    }

    /* flash */
    if (G.flash > 0.001) {
      ctx.fillStyle = "rgba(" + G.flashCol + "," + clamp(G.flash, 0, 0.8).toFixed(3) + ")";
      ctx.fillRect(0, 0, G.W, G.H);
    }
  }

  /* ------------------------------------------------------------------ input */
  var ptr = { down: false, id: null, x: 0, y: 0, moved: 0 };

  function steerTo(x) {
    G.ptx = clamp(x, G.roadX + G.pw * 0.52, G.roadX + G.roadW - G.pw * 0.52);
  }
  function steerLane(dir) {
    var idx = Math.round((G.ptx - G.roadX) / G.laneW - 0.5);
    var next = clamp(idx + dir, 0, 2);
    G.ptx = laneCenter(next);
    G.taps++;
    if (G.taps === 2) hideHint();
  }

  /* ---------------------------------------------------- phone race controls */
  var elRctrl = document.getElementById("rctrl");
  var elStick = document.getElementById("rstick");
  var elKnob = document.getElementById("rknob");
  var elGas = document.getElementById("rgas");
  var elBrake = document.getElementById("rbrake");
  var stickPtr = null;

  function raceControls(on) {
    RACE.ctrlOn = !!on;
    /* touch is drag and tap only: the pad layer never shows */
    if (elRctrl) elRctrl.classList.remove("on");
    var m = document.getElementById("mute");
    if (m) m.style.display = on ? "none" : "";
    RACE.gas = false; RACE.brake = false; RACE.stick = 0;
    if (!on) RACE.steer = 0;
    if (elKnob) elKnob.style.transform = "translate(0px,0px)";
    if (elGas) elGas.classList.remove("act");
    if (elBrake) elBrake.classList.remove("act");
  }
  function stickMove(e) {
    var r = elStick.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var max = r.width * 0.33;
    var dx = e.clientX - cx, dy = e.clientY - cy;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > max) { dx *= max / d; dy *= max / d; }
    if (elKnob) elKnob.style.transform = "translate(" + dx + "px," + dy + "px)";
    var s2 = dx / max;
    if (Math.abs(s2) < 0.12) s2 = 0;
    RACE.stick = Math.max(-1, Math.min(1, s2));
    RACE.steer = RACE.stick;
  }
  function stickEnd(e) {
    if (stickPtr !== null && e && e.pointerId !== stickPtr) return;
    stickPtr = null; RACE.stick = 0; RACE.steer = 0;
    if (elKnob) elKnob.style.transform = "translate(0px,0px)";
  }
  if (elStick) {
    elStick.addEventListener("pointerdown", function (e) {
      e.preventDefault(); e.stopPropagation();
      stickPtr = e.pointerId;
      try { elStick.setPointerCapture(e.pointerId); } catch (x) {}
      stickMove(e);
    }, { passive: false });
    elStick.addEventListener("pointermove", function (e) {
      if (stickPtr !== e.pointerId) return;
      e.preventDefault(); stickMove(e);
    }, { passive: false });
    elStick.addEventListener("pointerup", stickEnd);
    elStick.addEventListener("pointercancel", stickEnd);
    elStick.addEventListener("lostpointercapture", stickEnd);
  }
  if (true) { setTimeout(function () { bindNitro(); bindDrag(); }, 0); }
  /* drag anywhere to steer, tap to fire nitro: no stick, no pads */
  var dragPtr = null, dragX0 = 0, dragT0 = 0, dragMoved = 0;
  function bindDrag() {
    cv.addEventListener("pointerdown", function (e) {
      if (G.mode !== "race" && G.mode !== "rcrace") return;
      dragPtr = e.pointerId; dragX0 = e.clientX; dragT0 = Date.now(); dragMoved = 0;
      try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    }, { passive: true });
    cv.addEventListener("pointermove", function (e) {
      if (dragPtr !== e.pointerId) return;
      var dx = e.clientX - dragX0;
      dragMoved = Math.max(dragMoved, Math.abs(dx));
      var st = clamp(dx / Math.max(60, G.W * 0.16), -1, 1);
      if (G.mode === "rcrace") RC.steer = st;
      else { RACE.steer = st; RACE.stick = st; }
    }, { passive: true });
    function end(e) {
      if (dragPtr !== e.pointerId) return;
      dragPtr = null;
      if (dragMoved < 12 && Date.now() - dragT0 < 320 && G.mode === "rcrace") rcNitroFire();
      if (G.mode === "rcrace") RC.steer = 0;
      else { RACE.steer = 0; RACE.stick = 0; }
    }
    cv.addEventListener("pointerup", end);
    cv.addEventListener("pointercancel", end);
    cv.addEventListener("lostpointercapture", end);
  }

  function bindNitro() {
    var nb = document.getElementById("rnitro");
    if (!nb) return;
    nb.addEventListener("pointerdown", function (e) {
      e.preventDefault(); e.stopPropagation();
      nb.classList.add("act");
      rcNitroFire();
    }, { passive: false });
    function up() { nb.classList.remove("act"); }
    nb.addEventListener("pointerup", up);
    nb.addEventListener("pointercancel", up);
    nb.addEventListener("pointerleave", up);
  }

  function holdPad(el, key) {
    if (!el) return;
    el.addEventListener("pointerdown", function (e) {
      e.preventDefault(); e.stopPropagation();
      RACE[key] = true; el.classList.add("act");
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
    }, { passive: false });
    function up() { RACE[key] = false; el.classList.remove("act"); }
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("lostpointercapture", up);
  }
  holdPad(elGas, "gas");
  holdPad(elBrake, "brake");

  /* the arrow keys drive the same pads, so the buttons press down as he uses the keyboard */
  function padKeys() {
    if (elGas) elGas.classList.toggle("act", !!RACE.keys.up);
    if (elBrake) elBrake.classList.toggle("act", !!RACE.keys.down);
    if (elKnob && elStick) {
      var kx = (RACE.keys.right ? 1 : 0) - (RACE.keys.left ? 1 : 0);
      var maxK = elStick.getBoundingClientRect().width * 0.33;
      elKnob.style.transform = "translate(" + (kx * maxK) + "px,0px)";
    }
  }

  function onDown(x, y) {
    Snd.unlock();
    if (G.mode === "race") {
      return;
    }
    if (G.mode === "home" || G.mode === "lobby") return;
    if (G.paused) { G.paused = false; hideHint(); CG.gameplayStart(); Snd.startEngine(); return; }
    if (G.mode === "dead") return;
    if (G.mode === "crash") return;
    ptr.down = true; ptr.x = x; ptr.y = y; ptr.moved = 0;
    if (!G.armed) { G.armed = true; hideHint(); }
    if (Math.abs(x - G.px) > G.laneW * 0.42) steerTo(x);
  }
  function onMove(x, y) {
    if (G.mode === "race") return;
    if (!ptr.down) return;
    ptr.moved = Math.max(ptr.moved, Math.abs(x - ptr.x));
    if (ptr.moved > 10 && G.mode === "play") steerTo(x);
  }
  function onUp() { ptr.down = false; if (G.mode !== "race") RACE.steer = 0; }

  cv.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    if (cv.setPointerCapture) { try { cv.setPointerCapture(e.pointerId); } catch (x) {} }
    onDown(e.clientX, e.clientY);
  }, { passive: false });
  cv.addEventListener("pointermove", function (e) {
    if (!ptr.down) return;
    e.preventDefault();
    onMove(e.clientX, e.clientY);
  }, { passive: false });
  window.addEventListener("pointerup", function () { onUp(); }, { passive: true });
  window.addEventListener("pointercancel", function () { onUp(); }, { passive: true });

  window.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A" || k === "q" || k === "Q") {
      e.preventDefault();
      if (G.mode === "race") { RACE.keys.left = true; padKeys(); }
      else if (G.mode === "play") { if (!G.armed) { G.armed = true; hideHint(); } steerLane(-1); }
    } else if (k === "ArrowRight" || k === "d" || k === "D") {
      e.preventDefault();
      if (G.mode === "race") { RACE.keys.right = true; padKeys(); }
      else if (G.mode === "play") { if (!G.armed) { G.armed = true; hideHint(); } steerLane(1); }
    } else if (k === "ArrowUp" || k === "w" || k === "W") {
      e.preventDefault();
      if (G.mode === "race") { RACE.keys.up = true; padKeys(); }
    } else if (k === "ArrowDown" || k === "s" || k === "S") {
      e.preventDefault();
      if (G.mode === "race") { RACE.keys.down = true; padKeys(); }
    } else if (k === " " || k === "Enter") {
      e.preventDefault();
      if (G.mode === "dead") retry();
      else if (G.paused) { G.paused = false; hideHint(); CG.gameplayStart(); }
    }
  }, { passive: false });

  window.addEventListener("keyup", function (e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A" || k === "q" || k === "Q") RACE.keys.left = false;
    if (k === "ArrowRight" || k === "d" || k === "D") RACE.keys.right = false;
    if (k === "ArrowUp" || k === "w" || k === "W") RACE.keys.up = false;
    if (k === "ArrowDown" || k === "s" || k === "S") RACE.keys.down = false;
    padKeys();
  });
  window.addEventListener("blur", function () {
    RACE.keys.left = RACE.keys.right = RACE.keys.up = RACE.keys.down = false;
    padKeys();
  });
  window.addEventListener("wheel", function (e) { e.preventDefault(); }, { passive: false });

  elRetry.addEventListener("click", function (e) { e.stopPropagation(); retry(); });
  if (elReviveAd) elReviveAd.addEventListener("click", function (e) { e.stopPropagation(); reviveAd(); });
  if (elReviveCoins) elReviveCoins.addEventListener("click", function (e) { e.stopPropagation(); reviveWithCoins(); });
  if (elAdCoins) elAdCoins.addEventListener("click", function (e) { e.stopPropagation(); watchCoinAd(); });
  var elRa = $("ragain"), elRh = $("rhome");
  if (elRa) elRa.addEventListener("click", function (e) {
    e.stopPropagation();
    if (elRaceRes) elRaceRes.classList.remove("show");
    if (window.__lastRes === "dodge") { startRun("dodge"); return; }
    startRace3D(R3.level || SAVE.rlvl || 1);
  });
  var elRn = $("rnext");
  if (elRn) elRn.addEventListener("click", function (e) { e.stopPropagation(); if (elRaceRes) elRaceRes.classList.remove("show"); startRace3D(SAVE.rlvl || 1); });
  if (elRh) elRh.addEventListener("click", function (e) { e.stopPropagation(); if (elRaceRes) elRaceRes.classList.remove("show"); showHome(); });
  var elHomeBtn = $("homebtn");
  if (elHomeBtn) elHomeBtn.addEventListener("click", function (e) { e.stopPropagation(); showHome(); });
  /* the 3D race is the game: the big button starts it, the top-down dodger stays on its own tile */
  if (elPlay) elPlay.addEventListener("click", function (e) {
    e.stopPropagation();
    if (window.RACE3D) startRace3D(SAVE.rlvl || 1); else startRun("dodge");
  });
  if (elHomeGarage) elHomeGarage.addEventListener("click", function (e) { e.stopPropagation(); buildGarage(); if (elHome) elHome.classList.remove("show"); elGaragePanel.classList.add("show"); });
  if (elHomeHow) elHomeHow.addEventListener("click", function (e) {
    e.stopPropagation();
    if (elHnext) elHnext.textContent = "DRAG LEFT OR RIGHT TO STEER \u00b7 ON A LAPTOP USE ARROWS OR A/D";
    if (elHcar) elHcar.textContent = "SPEED BUILDS ON ITS OWN \u00b7 GRAZE CARS FOR A COMBO \u00b7 TAP TO FIRE NITRO IN RACING";
  });
  if (elHome) elHome.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
  if (elGarageBtn) elGarageBtn.addEventListener("click", function (e) { e.stopPropagation(); buildGarage(); if (elHome) elHome.classList.remove("show"); elGaragePanel.classList.add("show"); });
  if (elGclose) elGclose.addEventListener("click", function (e) { e.stopPropagation(); if (window.RACE3D && RACE3D.showroomStop) RACE3D.showroomStop(); elGaragePanel.classList.remove("show"); if (G.mode === "home" && elHome) elHome.classList.add("show"); });
  var gtabv = $("gtabv"), gtabc = $("gtabc"), gtabs2 = $("gtaba"), gtabu = $("gtabu");
  if (gtabv) gtabv.addEventListener("click", function (e) { e.stopPropagation(); setGarageTab("veh"); buildLists(); drawGaragePreview(); });
  if (gtabc) gtabc.addEventListener("click", function (e) { e.stopPropagation(); setGarageTab("char"); buildLists(); drawGaragePreview(); });
  if (gtabs2) gtabs2.addEventListener("click", function (e) { e.stopPropagation(); setGarageTab("acc"); buildLists(); drawGaragePreview(); });
  if (gtabu) gtabu.addEventListener("click", function (e) { e.stopPropagation(); setGarageTab("upg"); });
  if (elGaragePanel) elGaragePanel.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
  if (elRotate) elRotate.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
  elRetry.addEventListener("pointerdown", function (e) { e.stopPropagation(); });

  elMute.addEventListener("pointerdown", function (e) {
    e.stopPropagation();
    Snd.unlock();
    var next = !Snd.isMuted();
    Snd.setUserMuted(next);
    elMute.innerHTML = next ? "&#128263;" : "&#128266;";
  });

  function retry() {
    if (G.mode !== "dead") return;
    hideHint();
    elOver.classList.remove("show");
    var canMidgame = G.adDue >= 3 && Ads.ready() && !G.reviveOffered;
    if (canMidgame) {
      G.adDue = 0;
      setBlocked(true, "LOADING");
      CG.requestAd("midgame", function (res) {
        setBlocked(false);
        if (res.status === "error") Ads.onError(res.code);
        startRun(G.gm);
      });
    } else {
      if (G.adDue >= 3) G.adDue = 0;
      startRun(G.gm);
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (G.mode === "play") {
        G.paused = true;
        CG.gameplayStop();
        Snd.stopEngine();
        showHint("TAP TO RESUME", 60000);
      }
    }
  });
  window.addEventListener("blur", function () {
    if (G.mode === "play") { G.paused = true; CG.gameplayStop(); Snd.stopEngine(); }
  });
  window.addEventListener("resize", function () { resize(); checkOrient(); if (G.mode === "home") drawHomePreview(); });
  window.addEventListener("orientationchange", function () { setTimeout(function () { resize(); checkOrient(); drawHomePreview(); }, 120); });
  window.addEventListener("orientationchange", function () { setTimeout(resize, 120); });

  document.addEventListener("touchend", function () {
    Snd.unlock();
  }, { passive: true });

  /* ------------------------------------------------------------------- loop */
  var lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    if (G.slowmo > 0) { G.slowmo -= dt; dt *= 0.45; }
    if (!G.paused && !G.rotPaused) {
      scrollPx += (G.mode === "home" ? 120 : curSpeed()) * dt * (G.mode === "dead" ? 0 : 1);
      update(dt);
    }
    if (G.paused && G.mode === "play") {
      /* keep drawing the frozen scene */
    }
    render();
    /* watch the real frame rate and drop to the light renderer if the phone struggles */
    if (PERF.auto) {
      PERF.frames++;
      if (!PERF.t0) PERF.t0 = ts;
      if (ts - PERF.t0 > 2500) {
        var fps = PERF.frames * 1000 / (ts - PERF.t0);
        if (fps < 42 && !PERF.low) { PERF.low = true; resize(); }
        PERF.frames = 0; PERF.t0 = ts;
      }
    }
  }

  function botStep() {
    if (G.mode !== "play") return;
    var spd = curSpeed();
    var curLane = Math.round((G.px - G.roadX) / G.laneW - 0.5);
    var bestLane = curLane, bestScore = -1e9;
    for (var l = 0; l < 3; l++) {
      var cx = laneCenter(l), tta = 3.0;
      for (var i = 0; i < G.cars.length; i++) {
        var c = G.cars[i];
        if (Math.abs(c.x - cx) < (c.w + G.pw) / 2 + 12) {
          if (Math.abs(c.y - G.py) < (c.h + G.ph) / 2 + 26) { tta = 0; break; }
          if (c.y > G.py) continue;
          var rel = Math.max(60, spd - spd * c.spd);
          var t = (G.py - c.y - c.h * 0.5) / rel;
          if (t < tta) tta = t;
        }
      }
      if (!window.__tta || window.__ttaFrame !== Math.round(G.t * 60)) { window.__tta = [null, null, null]; window.__ttaFrame = Math.round(G.t * 60); }
      window.__tta[l] = +tta.toFixed(2);
      var sc = Math.min(tta, 3) * 100 - Math.abs(l - curLane) * 45;
      if (l === curLane) sc += 6;
      if (Math.abs(l - curLane) === 2) {
        var mid = (l + curLane) / 2, midFree = true;
        for (var q = 0; q < G.cars.length; q++) {
          var mc = G.cars[q];
          if (Math.abs(mc.x - laneCenter(mid)) < (mc.w + G.pw) / 2 + 12 && Math.abs(mc.y - G.py) < (mc.h + G.ph) / 2 + 90) midFree = false;
        }
        if (!midFree) sc -= 400;
      }
      if (sc > bestScore) { bestScore = sc; bestLane = l; }
    }
    G.ptx = laneCenter(bestLane);
    if (TEST) window.__bot = { cur: curLane, best: bestLane, tta: window.__tta, cars: G.cars.map(function (c) { return c.lane + ":" + Math.round(c.y); }) };
  }

  /* ------------------------------------------------------------------- boot */
  function boot() {
    resize();
    SAVE.load();
    if (TEST && QS.get("theme")) { SAVE.theme = QS.get("theme"); }
    if (TEST && QS.get("char")) { SAVE.char = QS.get("char"); if (SAVE.chars.indexOf(QS.get("char")) < 0) SAVE.chars.push(QS.get("char")); }
    applyTheme();
    if (TEST && QS.get("veh") && vehById(QS.get("veh"))) { SAVE.veh = QS.get("veh"); SAVE.owned.push(SAVE.veh); }
    G.best = SAVE.best;
    hudCache.best = -1;
    syncHud();
    if (TEST) { window.__rc = RC; window.__race = RACE; window.__net = NET; }
    if (TEST && QS.get("coins")) SAVE.coins = parseInt(QS.get("coins"), 10) || 0;
    if (TEST && QS.get("xp")) SAVE.xp = parseInt(QS.get("xp"), 10) || 0;
    try { buildGarage(); } catch (e) {}
    if (TEST && SIM > 0) startRun(); else showHome();
    if (TEST && QS.get("auto") === "play") setTimeout(function () { if (elPlay) elPlay.click(); }, 60);
    if (TEST && QS.get("mode")) setTimeout(function () {
      var mq = QS.get("mode");
      if (QS.get("track")) RACE.trackId = parseInt(QS.get("track"), 10) || 0;
      if (mq === "race3d") { startRace3D(parseInt(QS.get("rclvl") || String(SAVE.rlvl || 1), 10)); return; }
      if (mq === "race") { startRaceLevel(parseInt(QS.get("rclvl") || String(SAVE.rlvl || 1), 10), parseInt(QS.get("seats") || "5", 10)); return; }
      if (mq === "score") {
        startScore();
        var ffs = parseInt(QS.get("ff") || "0", 10);
        for (var fs = 0; fs < ffs && G.mode === "race"; fs++) updateRace(1 / 60);
        var wf = 0, mid = 0;
        for (var q2 = 0; q2 < RACE.traffic.length; q2++) {
          var tt = RACE.traffic[q2];
          if (tt.weave) wf++;
          if (tt.weave && Math.abs(tt.x - tt.tx) > 3) mid++;
        }
        document.title = "cars=" + RACE.traffic.length + " weave=" + wf + " mid=" + mid +
          " dist=" + Math.round(RACE.dist) + " phase=" + RACE.phase;
        return;
      }
      startRun(mq); G.armed = true;
      if (QS.get("tl")) G.timeLeft = parseFloat(QS.get("tl"));
      var ff = parseInt(QS.get("ff") || "0", 10);
      for (var fi = 0; fi < ff && G.mode === "play"; fi++) update(1 / 60);
    }, 80);
    if (TEST && QS.get("lobby")) setTimeout(function () {
      openLobby();
      var lb = String(QS.get("lobby"));
      if (lb === "create") createRoom();
      else if (lb === "quick") quickJoin();
      else if (lb.indexOf("join:") === 0) {
        var inp = document.getElementById("lcode");
        if (inp) inp.value = lb.slice(5).toUpperCase();
        joinRoom();
      }
    }, 140);
    if (TEST && QS.get("res")) setTimeout(function () { startRace(7); RACE.phase = "go"; finishRace(); }, 140);
    if (TEST && QS.get("ffrc")) setTimeout(function () {
      var n3 = parseInt(QS.get("ffrc"), 10) || 0;
      for (var gi2 = 0; gi2 < n3 && G.mode === "rcrace"; gi2++) rcUpdate(1 / 60);
    }, 420);
    if (TEST && QS.get("ffrace")) setTimeout(function () {
      var n2 = parseInt(QS.get("ffrace"), 10) || 0;
      for (var gi = 0; gi < n2 && G.mode === "race"; gi++) updateRace(1 / 60);
    }, 400);
    if (TEST && QS.get("auto") === "garage") setTimeout(function () { if (elHomeGarage) elHomeGarage.click(); }, 60);
    if (TEST && QS.get("gtab")) setTimeout(function () { setGarageTab(QS.get("gtab")); buildLists(); drawGaragePreview(); }, 120);
    if (TEST && QS.get("buy")) setTimeout(function () { var pb = String(QS.get("buy")).split(":"); pick(pb[0], pb[1]); setTimeout(function () { var ab = document.getElementById("gact"); if (ab && !ab.disabled) ab.click(); }, 80); }, 200);
    if (TEST && QS.get("sel")) setTimeout(function () { var pp = String(QS.get("sel")).split(":"); pick(pp[0], pp[1]); }, 180);
    if (SIM > 0) {
      G.hintShown = true;
      G.armed = true;
      G.minSeen = 1e9;
      for (var i = 0; i < SIM * 60 && G.mode === "play"; i++) {
        botStep();
        scrollPx += curSpeed() / 60;
        for (var ci = 0; ci < G.cars.length; ci++) {
          var cc = G.cars[ci];
          if (!cc._seen && cc.y + cc.h > 0) {
            cc._seen = true;
            if (G.py - cc.y < G.minSeen) G.minSeen = G.py - cc.y;
          }
        }
        update(1 / 60);
      }
      document.title = (window.__bot ? JSON.stringify(window.__bot) + " " : "") + (window.__crash ? JSON.stringify(window.__crash) + " " : "") + "t=" + G.t.toFixed(2) + " mode=" + G.mode + " cars=" + G.cars.length + " px=" + Math.round(G.px) + " safe=" + G.safeLane + " score=" + Math.floor(G.score) + " minSeen=" + Math.round(G.minSeen) + " py=" + Math.round(G.py);
      if (SCENE === "dead") { G.score = 1842; G.best = 2400; G.adDue = 3; die(); }
      if (SCENE === "garage") {
        SAVE.coins = 1600;
        SAVE.boost = ["shield"];
        SAVE.owned = ["hatch", "courier"];
        SAVE.veh = "courier";
        applyVehicle();
        buildGarage();
        if (elHome) elHome.classList.remove("show");
        elGaragePanel.classList.add("show");
      }
      if (SCENE === "ms") {
        G.score = 499; G.coinsRun = 0; G.coinBoostT = 0; G.msIndex = 0;
        G.armed = true;
        for (var k = 0; k < 120; k++) update(1 / 60);
        document.title = "ms score=" + Math.floor(G.score) + " coins=" + G.coinsRun.toFixed(1) + " boost=" + G.coinBoostT.toFixed(1) + " msIndex=" + G.msIndex;
      }
      if (SCENE === "adtest") {
        G.mode = "dead";
        var before = SAVE.coins;
        watchCoinAd();
        document.title = "adtest coins " + before + "->" + SAVE.coins + " used=" + SAVE.adUsed + " note=" + (elAdnote ? elAdnote.textContent : "");
      }
      if (SCENE === "revive") {
        G.score = 640; G.dist = 24000; G.nearMisses = 9; SAVE.coins = 400; G.adDue = 0;
        G.revivesLeft = 2; G.mode = "crash"; die();
      }
      if (SCENE === "crash") { crash(G.cars[0] || { x: G.px, y: G.py, w: G.pw, h: G.ph }); }
    }
    CG.loadingStart();
    CG.loadingStop();
    requestAnimationFrame(frame);
  }

  /* CrazyGames username and avatar: shown in the garage and on the result card, guest path stays clean */
  var CGUSER = { name: "", avatar: "" };
  function sdkUser() {
    try {
      var sdk = window.CrazyGames && window.CrazyGames.SDK;
      if (!sdk || !sdk.user || !sdk.user.getUser) return;
      Promise.resolve(sdk.user.getUser()).then(function (u) {
        if (!u || !u.username) return;
        CGUSER.name = u.username;
        CGUSER.avatar = u.profilePictureUrl || u.avatar || "";
        var chip = document.getElementById("cguser");
        if (!chip) return;
        chip.innerHTML = "";
        if (CGUSER.avatar) { var im = document.createElement("img"); im.src = CGUSER.avatar; im.alt = ""; chip.appendChild(im); }
        var sp = document.createElement("span"); sp.textContent = CGUSER.name; chip.appendChild(sp);
        chip.style.display = "";
      }).catch(function () {});
    } catch (e) {}
  }

  window.__twOnSdk = function () {
    sdkUser();
    SAVE.load();
    applyTheme();
    if (TEST && QS.get("veh") && vehById(QS.get("veh"))) { SAVE.veh = QS.get("veh"); SAVE.owned.push(SAVE.veh); }
    G.best = SAVE.best;
    hudCache.best = -1;
    syncHud();
    buildGarage();
    Ads.probe();
    refreshAdUi();
  };

  if (TEST && QS.get("ads") === "fake") window.__fakeAds = true;
  if (TEST) { var gpz = document.getElementById("garagePanel"); if (gpz) gpz.style.animation = "none"; }

  if (TEST) {
    window.TW = {
      G: G, SAVE: SAVE, VEHICLES: VEHICLES, Ads: Ads, startRun: startRun, retry: retry, resize: resize,
      steerLane: steerLane, steerTo: steerTo, spawnWave: spawnWave, nearMiss: nearMiss, crash: crash,
      die: die, watchCoinAd: watchCoinAd, reviveAd: reviveAd, reviveWithCoins: reviveWithCoins,
      buildGarage: buildGarage, applyVehicle: applyVehicle, refreshAdUi: refreshAdUi
    };
    window.TW.RACE = RACE; window.TW.updateRace = updateRace;
    window.TW.RC = RC; window.TW.updateRC = rcUpdate; window.TW.startRaceLevel = startRaceLevel; window.TW.rcNitro = rcNitroFire;
  }

  PERF.low = detectLowEnd();
  /* the SDK tag is async: keep trying until it lands, so a slow CDN never leaves ads and progress save off */
  (function bootSdk(tries) {
    if (CG.boot()) return;
    if ((tries || 0) > 50) return;
    setTimeout(function () { bootSdk((tries || 0) + 1); }, 200);
  })(0);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

