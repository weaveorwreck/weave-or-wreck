
/* ===== RACE3D: three.js neon cyber-city highway. Everything procedural, no asset files. ===== */
(function () {
  var T = window.THREE;
  var R = { on: false, renderer: null, scene: null, cam: null, clock: null, raf: 0,
            cy: 3.5, cz: 7.4, cl: 1.1, cfz: -10, port: false };
  var S = {
    stage: 1, len: 1400, dist: 0, speed: 0, off: 0, t: 0, done: false, rank: 1,
    maxSpeed: 52, accel: 14, boostT: 0, nitroT: 0, shieldT: 0, hitT: 0, shake: 0,
    cars: [], hazards: [], pads: [], picks: [], coinData: [], coinMesh: null, coins: 0, me: null, onHud: null, onFinish: null,
    keys: {}, touchSteer: 0, touchGas: false
  };
  var HALF = 8.6, LANES = 4;
  var HORIZON = 0x4a2a18;
  /* every stage gets its own sky, fog and rail colour, so the three stages read as three places */
  /* SUNSET RUN: one desert highway at three times of day - golden hour, magenta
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
  ];
  function look() { return STAGE_LOOK[Math.min(2, (S.stage || 1) - 1)]; }
  function laneX(i) { return -HALF + (2 * HALF / LANES) * (i + 0.5); }
  /* ---- road curvature ----
     The world bends ahead of the player, measured from the player's own position,
     so curveX(0) = 0 and the collision maths never leaves road space. */
  var CV1 = 6.0, CL1 = 260, CV2 = 2.4, CL2 = 96;
  function curveX(ahead) {
    if (!(ahead > 0)) return 0;
    var a = Math.min(ahead, 430);
    return CV1 * (1 - Math.cos(a / CL1)) + CV2 * (1 - Math.cos(a / CL2));
  }
  function curveYaw(ahead) {
    if (!(ahead > 0)) return 0;
    var a = Math.min(ahead, 430);
    return Math.atan(CV1 / CL1 * Math.sin(a / CL1) + CV2 / CL2 * Math.sin(a / CL2));
  }
  function rng(seed) { return function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }

  /* ---------- procedural textures (canvas only, no files) ---------- */
  function gradTex(stops, w, h) {
    var c = document.createElement("canvas"); c.width = w || 4; c.height = h || 128;
    var x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, c.height);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    var t = new T.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  function sideFadeTex(color, w, h) {
    var c = document.createElement("canvas"); c.width = w || 64; c.height = h || 8;
    var x = c.getContext("2d"), g = x.createLinearGradient(0, 0, c.width, 0);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, color); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    var t = new T.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  function windowTex(glow, seed) {
    var c = document.createElement("canvas"); c.width = 32; c.height = 64;
    var x = c.getContext("2d"), r = rng(seed || 7717);
    x.fillStyle = "#080a14"; x.fillRect(0, 0, 32, 64);
    for (var gy = 2; gy < 62; gy += 4) {
      for (var gx = 2; gx < 30; gx += 4) {
        if (r() < 0.38) continue;
        x.globalAlpha = 0.25 + r() * 0.75; x.fillStyle = glow;
        x.fillRect(gx, gy, 2, 2);
      }
    }
    x.globalAlpha = 1;
    var t = new T.CanvasTexture(c);
    t.magFilter = T.NearestFilter; t.minFilter = T.LinearMipMapLinearFilter;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true;
    return t;
  }
  function radialTex(rgb) {
    var c = document.createElement("canvas"); c.width = 64; c.height = 64;
    var x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, "rgba(" + rgb + ",0.95)");
    g.addColorStop(0.45, "rgba(" + rgb + ",0.42)");
    g.addColorStop(1, "rgba(" + rgb + ",0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var t = new T.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  function hexRgb(h) { return [(h >> 16) & 255, (h >> 8) & 255, h & 255].join(","); }
  /* one soft ring, drawn flat under the player: reads as a marker, never breaks up */
  function ringTex(rgb) {
    var c = document.createElement("canvas"); c.width = 128; c.height = 128;
    var x = c.getContext("2d");
    var g = x.createRadialGradient(64, 64, 30, 64, 64, 62);
    g.addColorStop(0, "rgba(" + rgb + ",0)");
    g.addColorStop(0.62, "rgba(" + rgb + ",0.10)");
    g.addColorStop(0.80, "rgba(" + rgb + ",0.95)");
    g.addColorStop(0.92, "rgba(" + rgb + ",0.25)");
    g.addColorStop(1, "rgba(" + rgb + ",0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    var t = new T.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  function chevronTex() {
    var c = document.createElement("canvas"); c.width = 64; c.height = 64;
    var x = c.getContext("2d");
    x.clearRect(0, 0, 64, 64);
    x.strokeStyle = "#7dffb0"; x.lineWidth = 7; x.lineCap = "round";
    [10, 34].forEach(function (y) {
      x.beginPath(); x.moveTo(10, y + 16); x.lineTo(32, y); x.lineTo(54, y + 16); x.stroke();
    });
    var t = new T.CanvasTexture(c); t.needsUpdate = true; return t;
  }

  /* ---------- geometry helpers ---------- */
  function taper(w, h, d, k) {
    var g = new T.BoxGeometry(w, h, d), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setX(i, p.getX(i) * k);
    p.needsUpdate = true; g.computeVertexNormals(); return g;
  }

  /* bodies follow CAR_DESIGN.md: a side profile extruded across the width, then narrowed at the roof */
  var BODIES = {
    hatch: {
      len: 4.1, wid: 1.95, wr: 0.37, track: 1.96, wb: 2.62, roofY: 0.95, roofK: 0.80, endK: 0.94,
      wingW: 2.00, wingD: 0.42, wingY: 1.16,
      profile: [[-2.05,0.30],[-2.05,0.56],[-1.82,0.66],[-0.78,0.80],[-0.28,1.16],[0.62,1.20],[1.38,1.02],[1.96,0.92],[2.05,0.42],[2.05,0.30]]
    },
    coupe: {
      len: 4.6, wid: 2.00, wr: 0.36, track: 2.02, wb: 2.72, roofY: 0.88, roofK: 0.78, endK: 0.92,
      wingW: 2.10, wingD: 0.50, wingY: 1.02,
      profile: [[-2.30,0.28],[-2.30,0.52],[-2.02,0.60],[-0.95,0.72],[-0.35,1.05],[0.55,1.10],[1.50,0.94],[2.18,0.86],[2.30,0.38],[2.30,0.28]]
    },
    boss: {
      len: 4.6, wid: 2.00, wr: 0.36, track: 2.02, wb: 2.72, roofY: 0.88, roofK: 0.78, endK: 0.92,
      wingW: 2.10, wingD: 0.50, wingY: 1.02, tailH: 0.22, rim: 0xff3fb0,
      profile: [[-2.30,0.28],[-2.30,0.52],[-2.02,0.60],[-0.95,0.72],[-0.35,1.05],[0.55,1.10],[1.50,0.94],[2.18,0.86],[2.30,0.38],[2.30,0.28]]
    },
    supercar: {
      len: 4.6, wid: 2.00, wr: 0.34, track: 2.02, wb: 2.72, roofY: 0.80, roofK: 0.76, endK: 0.90,
      wingW: 2.10, wingD: 0.54, wingY: 0.94, tailH: 0.22,
      profile: [[-2.30,0.24],[-2.30,0.46],[-2.02,0.52],[-0.95,0.66],[-0.35,0.96],[0.55,1.00],[1.50,0.86],[2.18,0.80],[2.30,0.34],[2.30,0.24]]
    }
  };

  function bodyGeo(b) {
    var sh = new T.Shape(), i;
    sh.moveTo(b.profile[0][0], b.profile[0][1]);
    for (i = 1; i < b.profile.length; i++) sh.lineTo(b.profile[i][0], b.profile[i][1]);
    sh.closePath();
    var geo = new T.ExtrudeGeometry(sh, { depth: b.wid, bevelEnabled: true, bevelSize: 0.05,
      bevelThickness: 0.05, bevelSegments: 1, curveSegments: 3 });
    var p = geo.attributes.position;
    for (i = 0; i < p.count; i++) {
      var cz = p.getX(i), cy = p.getY(i), cx = p.getZ(i) - b.wid / 2;
      if (cy > b.roofY) cx *= b.roofK;
      if (Math.abs(cz) > b.len * 0.40) cx *= b.endK;
      p.setXYZ(i, cx, cy, cz);
    }
    p.needsUpdate = true; geo.computeVertexNormals();
    return geo;
  }

  function makeCarProcedural(color, dark, scale, bodyName) {
    var b = BODIES[bodyName] || BODIES.hatch;
    var g = new T.Group();
    var paint = new T.MeshLambertMaterial({ color: color });
    var darkM = new T.MeshLambertMaterial({ color: dark });
    var body = new T.Mesh(bodyGeo(b), paint); g.add(body);
    var skirt = new T.Mesh(new T.BoxGeometry(b.wid * 0.94, 0.16, b.len * 0.62), darkM);
    skirt.position.set(0, 0.26, 0.02); g.add(skirt);
    var splitter = new T.Mesh(new T.BoxGeometry(b.wid * 0.92, 0.09, 0.52), darkM);
    splitter.position.set(0, 0.22, -(b.len / 2) + 0.12); g.add(splitter);
    var diffuser = new T.Mesh(new T.BoxGeometry(b.wid * 0.84, 0.14, 0.34), darkM);
    diffuser.position.set(0, 0.24, (b.len / 2) - 0.14); g.add(diffuser);
    var wing = new T.Mesh(new T.BoxGeometry(b.wingW, 0.08, b.wingD), darkM);
    wing.position.set(0, b.wingY, (b.len / 2) - 0.28); g.add(wing);
    [-b.wingW * 0.34, b.wingW * 0.34].forEach(function (x) {
      var st = new T.Mesh(new T.BoxGeometry(0.08, 0.22, 0.1), darkM);
      st.position.set(x, b.wingY - 0.12, (b.len / 2) - 0.28); g.add(st);
    });
    var glassM = new T.MeshLambertMaterial({ color: 0x0d2230, transparent: true, opacity: 0.92 });
    var ws = new T.Mesh(new T.PlaneGeometry(b.wid * 0.62, 0.62), glassM);
    ws.position.set(0, b.roofY + 0.03, -b.len * 0.12); ws.rotation.x = -0.72; g.add(ws);
    var rg = new T.Mesh(new T.PlaneGeometry(b.wid * 0.58, 0.52), glassM);
    rg.position.set(0, b.roofY - 0.02, b.len * 0.26); rg.rotation.x = 0.95; g.add(rg);
    [-1, 1].forEach(function (sgn) {
      var sg = new T.Mesh(new T.PlaneGeometry(b.len * 0.30, 0.30), glassM);
      sg.position.set(sgn * b.wid * 0.395, b.roofY - 0.10, b.len * 0.04);
      sg.rotation.y = sgn * Math.PI / 2; g.add(sg);
    });
    var wg = new T.CylinderGeometry(b.wr, b.wr, 0.30, 12), wm = new T.MeshLambertMaterial({ color: 0x0d1016 });
    var rimM = new T.MeshBasicMaterial({ color: b.rim || 0x2bd8ff });
    var tx = b.track / 2, tz = b.wb / 2;
    [[-tx, -tz], [tx, -tz], [-tx, tz], [tx, tz]].forEach(function (pt) {
      var w = new T.Mesh(wg, wm); w.rotation.z = Math.PI / 2; w.position.set(pt[0], b.wr, pt[1]); g.add(w);
      var r2 = new T.Mesh(new T.CylinderGeometry(b.wr * 0.5, b.wr * 0.5, 0.32, 10), rimM);
      r2.rotation.z = Math.PI / 2; r2.position.set(pt[0], b.wr, pt[1]); g.add(r2);
      var arch = new T.Mesh(new T.BoxGeometry(0.12, 0.34, b.wr * 2.5), darkM);
      arch.position.set(pt[0] + (pt[0] < 0 ? -0.06 : 0.06), b.wr + 0.14, pt[1]); g.add(arch);
    });
    var glow = new T.Mesh(new T.PlaneGeometry(b.wid * 1.9, b.len * 1.5),
      new T.MeshBasicMaterial({ map: radialTex(hexRgb(color)), transparent: true, opacity: 0.55,
        blending: T.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.025; g.add(glow); g.userData.glow = glow;
    var lampM = new T.MeshBasicMaterial({ color: 0xf2feff });
    [-1, 1].forEach(function (sgn) {
      var l = new T.Mesh(new T.BoxGeometry(b.wid * 0.22, 0.11, 0.08), lampM);
      l.position.set(sgn * b.wid * 0.29, 0.60, -(b.len / 2) + 0.02); g.add(l);
      var mg = new T.Mesh(new T.BoxGeometry(0.16, 0.08, 0.2), darkM);
      mg.position.set(sgn * b.wid * 0.52, 0.86, -b.len * 0.10); g.add(mg);
    });
    var tailM = new T.MeshBasicMaterial({ color: 0xff2d5e });
    var tail = new T.Mesh(new T.BoxGeometry(b.wid * 0.80, b.tailH || 0.10, 0.07), tailM);
    tail.position.set(0, 0.74, (b.len / 2) - 0.02); g.add(tail);
    if (scale && scale !== 1) g.scale.setScalar(scale);
    return g;
  }


  /* ---------- car family: Sculta GLBs baked into the page as base64 ----------
     One swap point: makeCar(). Hatch, coupe and boss come from the imported
     models; bikes and any import failure fall back to makeCarProcedural(). */
  var CARS = {}, CARS_ASKED = false;
  function b64buf(b64) {
    var s = atob(b64), n = s.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i);
    return u.buffer;
  }
  function loadCarModels() {
    if (CARS_ASKED) return;
    CARS_ASKED = true;
    if (!window.__GLB || !window.GLTFLoader) return;
    var L = new window.GLTFLoader();
    Object.keys(window.__GLB).forEach(function (k) {
      try {
        L.parse(b64buf(window.__GLB[k]), "", function (gl) {
          CARS[k] = gl.scene;
          SH.key = "";                      /* rebuild the showroom with the real model */
          if (window.__carDebug) console.log("car imported", k);
        }, function (err) {
          if (window.__carDebug) console.warn("car import failed", k, err && err.message);
        });
      } catch (e) {
        if (window.__carDebug) console.warn("car import threw", k, e && e.message);
      }
    });
  }

  /* the three game models, and the length each one measures along Z before fitting */
  var MODEL = { hatch: "hatch", coupe: "coupe", supercar: "supercar", boss: "supercar" };
  var MODEL_LEN = { hatch: 4.69, coupe: 4.59, supercar: 4.60 };

  function makeCar(color, dark, scale, bodyName) {
    var name = BODIES[bodyName] ? bodyName : "hatch";
    var mk = MODEL[name] || "hatch";
    var src = CARS[mk];
    if (!src) { loadCarModels(); return makeCarProcedural(color, dark, scale, name); }
    var g = new T.Group();
    var m = src.clone(true);
    /* fit the model to the box it replaces, so the physics box never moves;
       the extra factor dequantizes the 16-bit positions baked into the model */
    var qs = (window.__GLBQ && window.__GLBQ[mk]) || 1;
    m.scale.setScalar((BODIES[name].len / MODEL_LEN[mk]) * qs);
    var wheels = [];
    m.traverse(function (n) {
      if (n.isMesh && n.material && n.material.name === "body") {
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
      }
      /* the detailed model's rear is mostly carbon and trim; carry a darkened body colour
         into it so the back of the car still reads as the car at chase distance */
      if (n.isMesh && n.material && n.material.name === "carbon") {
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
      }
      if (/^wheel_(fl|fr|rl|rr)$/.test(n.name)) {
        n.userData.bx = n.rotation.x; n.userData.by = n.rotation.y; n.userData.bz = n.rotation.z;
        wheels.push(n);
      }
    });
    g.add(m);
    g.userData.wheels = wheels;
    g.userData.glb = true;
    var glow = new T.Mesh(new T.PlaneGeometry(5.4, 6.6),
      new T.MeshBasicMaterial({ map: radialTex(hexRgb(color)), transparent: true, opacity: 0.5,
        blending: T.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.025; g.add(glow); g.userData.glow = glow;
    if (scale && scale !== 1) g.scale.setScalar(1 + (scale - 1) * 0.35);
    return g;
  }

  function applyWheels(car, spin, steer) {
    var w = car && car.userData.wheels;
    if (!w) return;
    for (var i = 0; i < w.length; i++) {
      var n = w[i];
      n.rotation.x = n.userData.bx + spin;
      n.rotation.y = n.userData.by + (/_f[lr]$/.test(n.name) ? -steer * 0.32 : 0);
    }
  }

  /* soft additive disc on the road so a prop reads from a distance without turning into a pastel slab */
  function roadGlow(color, rad, op) {
    var m = new T.Mesh(new T.CircleGeometry(rad, 20),
      new T.MeshBasicMaterial({ color: color, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.045; return m;
  }

  function makeHazard(kind) {
    var g = new T.Group();
    if (kind === "barrier") {
      var LKb = look();
      var colA = LKb.left, colB = LKb.right;
      var foot = new T.Mesh(new T.BoxGeometry(3.4, 0.12, 0.5), new T.MeshLambertMaterial({ color: 0x141a2a }));
      foot.position.y = 0.06; g.add(foot);
      [-1, 1].forEach(function (sg) {
        var postb = new T.Mesh(new T.BoxGeometry(0.16, 1.5, 0.16), new T.MeshLambertMaterial({ color: 0x1b2233 }));
        postb.position.set(sg * 1.62, 0.75, 0); g.add(postb);
        var cap = new T.Mesh(new T.BoxGeometry(0.22, 0.22, 0.22), new T.MeshBasicMaterial({ color: colB }));
        cap.position.set(sg * 1.62, 1.56, 0); g.add(cap);
      });
      var beam = new T.Mesh(new T.BoxGeometry(3.24, 0.12, 0.12), new T.MeshBasicMaterial({ color: colA }));
      beam.position.y = 1.34; g.add(beam);
      var beam2 = new T.Mesh(new T.BoxGeometry(3.24, 0.08, 0.08), new T.MeshBasicMaterial({ color: 0xffffff }));
      beam2.position.y = 1.34; beam2.scale.set(0.995, 0.5, 0.5); g.add(beam2);
      var field = new T.Mesh(new T.PlaneGeometry(3.2, 1.22),
        new T.MeshBasicMaterial({ color: colA, transparent: true, opacity: 0.16,
          blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      field.position.set(0, 0.72, 0); g.add(field);
      var field2 = field.clone();
      field2.material = field.material.clone();
      field2.material.color = new T.Color(colB);
      field2.material.opacity = 0.10;
      field2.position.z = 0.05; g.add(field2);
      g.userData.beam = field; g.userData.beam2 = field2;
    } else if (kind === "hammer") {
      /* a base plate and lit stripe keep the machine on the road instead of floating at the horizon */
      var hbase = new T.Mesh(new T.BoxGeometry(2.1, 0.22, 1.6), new T.MeshLambertMaterial({ color: 0x2b344a }));
      hbase.position.y = 0.11; g.add(hbase);
      var hstripe = new T.Mesh(new T.BoxGeometry(2.12, 0.1, 1.62), new T.MeshBasicMaterial({ color: 0xffd24a }));
      hstripe.position.y = 0.25; g.add(hstripe);
      var post = new T.Mesh(new T.BoxGeometry(0.46, 2.4, 0.46), new T.MeshLambertMaterial({ color: 0x8b96b0 }));
      post.position.y = 1.2; g.add(post);
      var pband = new T.Mesh(new T.BoxGeometry(0.54, 0.2, 0.54), new T.MeshBasicMaterial({ color: 0xff5a6e }));
      pband.position.y = 1.95; g.add(pband);
      var arm = new T.Group(); arm.position.y = 2.34;
      var shaft = new T.Mesh(new T.BoxGeometry(1.7, 0.24, 0.24), new T.MeshLambertMaterial({ color: 0xa9b6cf }));
      shaft.position.x = 0.85; arm.add(shaft);
      var head = new T.Mesh(new T.BoxGeometry(0.72, 0.8, 0.8), new T.MeshLambertMaterial({ color: 0xe03a52 }));
      head.position.x = 1.75; arm.add(head);
      var band = new T.Mesh(new T.BoxGeometry(0.78, 0.16, 0.86), new T.MeshBasicMaterial({ color: 0xffd24a }));
      band.position.x = 1.75; arm.add(band);
      g.add(arm); g.userData.arm = arm;
    } else if (kind === "turbine") {
      /* dark body, neon tips, sized so it never fills the lens as you pass */
      var LKt = look();
      var tfoot = new T.Mesh(new T.BoxGeometry(1.5, 0.16, 0.8), new T.MeshLambertMaterial({ color: 0x141a2a }));
      tfoot.position.y = 0.08; g.add(tfoot);
      var tstrip = new T.Mesh(new T.BoxGeometry(1.52, 0.06, 0.82), new T.MeshBasicMaterial({ color: LKt.right }));
      tstrip.position.y = 0.18; g.add(tstrip);
      g.add(roadGlow(LKt.left, 1.9, 0.26));
      var tpost = new T.Mesh(new T.BoxGeometry(0.2, 1.15, 0.2), new T.MeshLambertMaterial({ color: 0x1b2233 }));
      tpost.position.y = 0.66; g.add(tpost);
      var hub = new T.Mesh(new T.CylinderGeometry(0.26, 0.26, 0.42, 10), new T.MeshLambertMaterial({ color: 0x1b2233 }));
      hub.rotation.x = Math.PI / 2; hub.position.y = 1.3; g.add(hub);
      var spin = new T.Group(); spin.position.y = 1.3;
      for (var b = 0; b < 4; b++) {
        var hold = new T.Group(); hold.rotation.z = b * Math.PI / 2;
        var blade = new T.Mesh(new T.BoxGeometry(1.5, 0.26, 0.1), new T.MeshLambertMaterial({ color: 0x232c40 }));
        blade.position.x = 0.85; hold.add(blade);
        var tip = new T.Mesh(new T.BoxGeometry(0.44, 0.3, 0.12), new T.MeshBasicMaterial({ color: LKt.left }));
        tip.position.x = 1.6; hold.add(tip);
        spin.add(hold);
      }
      g.add(spin); g.userData.spin = spin;
      [-1, 1].forEach(function (sg) {
        var tp = new T.Mesh(new T.BoxGeometry(0.08, 1.72, 0.08), new T.MeshLambertMaterial({ color: 0x1b2233 }));
        tp.position.set(sg * 0.95, 0.86, 0); g.add(tp);
        var tc = new T.Mesh(new T.BoxGeometry(0.12, 0.12, 0.12), new T.MeshBasicMaterial({ color: LKt.right }));
        tc.position.set(sg * 0.95, 1.76, 0); g.add(tc);
      });
      var tbar = new T.Mesh(new T.BoxGeometry(1.98, 0.09, 0.09), new T.MeshBasicMaterial({ color: LKt.left }));
      tbar.position.y = 1.72; g.add(tbar);
    } else {
      var LKs = look();
      var base = new T.Mesh(new T.BoxGeometry(2.5, 0.18, 1.2), new T.MeshLambertMaterial({ color: 0x141a2a }));
      base.position.y = 0.09; g.add(base);
      g.add(roadGlow(LKs.right, 1.9, 0.26));
      var srim = new T.Mesh(new T.BoxGeometry(2.52, 0.06, 1.22), new T.MeshBasicMaterial({ color: LKs.right }));
      srim.position.y = 0.2; g.add(srim);
      var sp = new T.Group();
      for (var s = 0; s < 5; s++) {
        var cone = new T.Mesh(new T.ConeGeometry(0.19, 1.1, 6), new T.MeshLambertMaterial({ color: 0x2a3448 }));
        cone.position.set(-0.96 + s * 0.48, 0.62, 0); sp.add(cone);
        var ctip = new T.Mesh(new T.ConeGeometry(0.1, 0.34, 6), new T.MeshBasicMaterial({ color: LKs.left }));
        ctip.position.set(-0.96 + s * 0.48, 1.3, 0); sp.add(ctip);
      }
      g.add(sp); g.userData.spikes = sp;
      [-1, 1].forEach(function (sg) {
        var xp = new T.Mesh(new T.BoxGeometry(0.08, 1.5, 0.08), new T.MeshLambertMaterial({ color: 0x1b2233 }));
        xp.position.set(sg * 1.18, 0.75, 0); g.add(xp);
      });
      var xbar = new T.Mesh(new T.BoxGeometry(2.44, 0.09, 0.09), new T.MeshBasicMaterial({ color: LKs.left }));
      xbar.position.y = 1.5; g.add(xbar);
    }
    return g;
  }

  function disposeTree(o) {
    o.traverse(function (n) {
      if (n.geometry && n.geometry.dispose) n.geometry.dispose();
      if (n.material) {
        var ms = Array.isArray(n.material) ? n.material : [n.material];
        ms.forEach(function (mm) { if (mm.map && mm.map.dispose) mm.map.dispose(); if (mm.dispose) mm.dispose(); });
      }
    });
  }

  function buildWorld() {
    var sc = R.scene, i, r = rng(99173);
    while (sc.children.length) { var c = sc.children.pop(); disposeTree(c); }
    var LK = look();
    sc.fog = new T.Fog(LK.fog, 60, 300);

    /* sky: vertical gradient dome, horizon colour matches the fog */
    var sky = new T.Mesh(new T.SphereGeometry(600, 20, 14),
      new T.MeshBasicMaterial({ map: gradTex(LK.sky),
        side: T.BackSide, depthWrite: false, fog: false }));
    sc.add(sky);
    var ground = new T.Mesh(new T.PlaneGeometry(2400, 2400), new T.MeshBasicMaterial({ color: LK.ground }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -1.6; sc.add(ground);

    /* the track: long straights joined by two wide circular sweepers, laid out once per stage */
    TRK.build(S.stage, S.len);
    var TR = TRK.info();
    var flat = function (geo, mat) { var ms = new T.Mesh(geo, mat); sc.add(ms); return ms; };
    flat(TRK.ribbon(HALF, 0, 40), new T.MeshLambertMaterial({ color: LK.road }));

    /* glowing side rails: solid bar plus an additive halo strip alongside */
    var halo = sideFadeTex(LK.haloL, 64, 8);
    var haloB = sideFadeTex(LK.haloR, 64, 8);
    [-1, 1].forEach(function (sgn) {
      var colr = sgn < 0 ? LK.left : LK.right;
      flat(TRK.ribbon(0.17, 0.13, 40, sgn * (HALF + 0.17)), new T.MeshBasicMaterial({ color: colr }));
      flat(TRK.ribbon(1.3, 0.03, 40, sgn * (HALF + 0.2)),
        new T.MeshBasicMaterial({ map: sgn < 0 ? halo : haloB, transparent: true, opacity: 0.55,
          blending: T.AdditiveBlending, depthWrite: false }));
    });

    /* centre sheen so the tarmac is not a flat dark band */
    flat(TRK.ribbon(HALF * 1.1, 0.02, 40),
      new T.MeshBasicMaterial({ map: sideFadeTex("rgba(150,210,255,0.5)", 64, 8), transparent: true,
        opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }));

    /* lane dashes, brighter so speed reads */
    var dashMat = new T.MeshBasicMaterial({ color: LK.dash, transparent: true, opacity: 0.85 });
    var dashGeo = new T.PlaneGeometry(0.18, 3.4);
    var dashCap = Math.min(2400, Math.ceil(TR.total / 9) * (LANES - 1) + 12);
    var dashes = new T.InstancedMesh(dashGeo, dashMat, dashCap);
    sc.add(dashes); S.dashes = dashes;
    var m = new T.Matrix4(), mFlat = new T.Matrix4().makeRotationX(-Math.PI / 2), dN = 0;
    for (var kk = 1; kk < LANES; kk++) {
      var lxk = -HALF + (2 * HALF / LANES) * kk;
      for (var pd = 6; pd < TR.total; pd += 9) {
        if (dN >= dashCap) break;
        var dw = TRK.at(pd), dxx = dw.x + Math.cos(dw.th) * lxk, dzz = dw.z + Math.sin(dw.th) * lxk;
        m.makeRotationY(-dw.th).multiply(mFlat); m.setPosition(dxx, 0.014, dzz);
        dashes.setMatrixAt(dN++, m);
      }
    }
    dashes.count = dN;

    /* cyber-city: three window-lit building sets, varied heights, roof edge lights */
    var sets = [
      { glow: "#ffd9a0", count: 70 },
      { glow: "#ffb877", count: 60 },
      { glow: "#ffe9c4", count: 50 }
    ];
    var roofCols = [0xff9a4a, 0xff6f4a, 0xffcf8a];
    sets.forEach(function (st, si) {
      var mat = new T.MeshBasicMaterial({ map: windowTex(st.glow, 7717 + si * 991) });
      var im = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, st.count);
      var roofs = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1),
        new T.MeshBasicMaterial({ color: roofCols[si] }), st.count);
      var spires = new T.InstancedMesh(new T.ConeGeometry(0.5, 1, 4),
        new T.MeshBasicMaterial({ color: roofCols[si] }), st.count);
      var col = new T.Color(), roofN = 0, spireN = 0;
      function clearOfRoad(px, pz, rad) {
        var q, dx, dz2, pp = TR.pts;
        for (q = 0; q < pp.length; q += 8) {
          dx = pp[q].x - px; dz2 = pp[q].z - pz;
          if (dx * dx + dz2 * dz2 < rad * rad) return false;
        }
        return true;
      }
      for (i = 0; i < st.count; i++) {
        var side = (i + si) % 2 ? 1 : -1;
        var w = 7 + r() * 12, h = 16 + Math.pow(r(), 1.6) * 120, d = 7 + r() * 12;
        var bd = -TR.lead + 40 + r() * (S.len + 320), boff = side * (HALF + 14 + r() * 14);
        var bw = TRK.world(bd, boff), tries = 0, need = Math.hypot(w, d) * 0.55 + HALF + 5;
        while (!clearOfRoad(bw.x, bw.z, need) && tries++ < 10) {
          bd = -TR.lead + 40 + r() * (S.len + 320); boff = side * (HALF + 14 + r() * 14);
          bw = TRK.world(bd, boff);
        }
        /* no room left in the city grid: push it out to the skyline instead of onto the road */
        if (tries >= 10) { boff = side * (110 + r() * 90); bw = TRK.world(bd, boff); }
        m.makeRotationY(-bw.th).scale(new T.Vector3(w, h, d)); m.setPosition(bw.x, h / 2, bw.z); im.setMatrixAt(i, m);
        col.setHex(si === 0 ? 0x8a6a4c : si === 1 ? 0x7a5a44 : 0x9a7a58);
        col.multiplyScalar(0.55 + r() * 0.6);
        im.setColorAt(i, col);
        if (r() < 0.55) { m.makeRotationY(-bw.th).scale(new T.Vector3(w * 1.04, 0.55, d * 1.04)); m.setPosition(bw.x, h, bw.z); roofs.setMatrixAt(roofN++, m); }
        if (h > 80 && r() < 0.7) { m.makeRotationY(-bw.th).scale(new T.Vector3(3.4, 9 + r() * 14, 3.4)); m.setPosition(bw.x, h + 5, bw.z); spires.setMatrixAt(spireN++, m); }
      }
      roofs.count = roofN; spires.count = spireN;
      sc.add(im); sc.add(roofs); sc.add(spires);
    });

    var streakGeo = new T.PlaneGeometry(7.0, 0.045);
    var streakMat = new T.MeshBasicMaterial({ color: 0xffe0b8, transparent: true, opacity: 0.55,
      blending: T.AdditiveBlending, depthWrite: false });
    var streaks = new T.InstancedMesh(streakGeo, streakMat, 70);
    var sm = new T.Matrix4();
    for (i = 0; i < 70; i++) {
      var ss = i % 2 ? 1 : -1;
      var sd = -TR.lead + 30 + r() * (S.len + 320);
      var sw = TRK.world(sd, ss * (HALF + 0.5 + r() * 2.6)), sy = 0.25 + r() * 1.7;
      sm.makeRotationY(-sw.th + Math.PI / 2); sm.setPosition(sw.x, sy, sw.z);
      streaks.setMatrixAt(i, sm);
    }
    sc.add(streaks);

    sc.add(new T.HemisphereLight(0xffcf9a, 0x2a1608, 0.95));
    var dl = new T.DirectionalLight(0xffb070, 0.95); dl.position.set(-20, 13, 8); sc.add(dl);

    S.hazards = []; S.pads = []; S.picks = []; S.coinData = []; S.coinMesh = null;
    var dens = [1, 1.45, 1.9][Math.min(2, S.stage - 1)];
    var count = Math.round(16 * dens);
    for (i = 0; i < count; i++) {
      var kind = ["barrier", "turbine", "spikes"][i % 3];
      var g = makeHazard(kind);
      var off = laneX(Math.floor(r() * LANES));
      g.position.set(off, 0, -(260 + (i / count) * (S.len - 340) + r() * 40));
      g.userData.off = off; g.userData.kind = kind; g.userData.rd = -g.position.z;
      sc.add(g); S.hazards.push(g);
    }

    /* green chevron boost strips */
    var chTex = chevronTex();
    var np = Math.round(7 * dens);
    for (i = 0; i < np; i++) {
      /* a pad you drive over: dark deck with a lit rim, chevrons on top */
      var pad = new T.Group();
      var pdeck = new T.Mesh(new T.BoxGeometry(3.3, 0.16, 6.9), new T.MeshLambertMaterial({ color: 0x141a2a }));
      pdeck.position.y = 0.08; pad.add(pdeck);
      [-1, 1].forEach(function (sg) {
        var prim = new T.Mesh(new T.BoxGeometry(0.1, 0.08, 6.9), new T.MeshBasicMaterial({ color: 0x8dffb8 }));
        prim.position.set(sg * 1.62, 0.18, 0); pad.add(prim);
      });
      var pface = new T.Mesh(new T.PlaneGeometry(3.0, 6.5),
        new T.MeshBasicMaterial({ map: chTex, color: 0x8dffb8, transparent: true, opacity: 1,
          blending: T.AdditiveBlending, depthWrite: false }));
      pface.rotation.x = -Math.PI / 2; pface.position.y = 0.19; pad.add(pface);
      pad.position.set(laneX(Math.floor(r() * LANES)), 0, -(180 + (i / np) * (S.len - 260)));
      pad.userData.off = pad.position.x; pad.userData.rd = -pad.position.z;
      sc.add(pad); S.pads.push(pad);
    }

    /* gold coins: one instanced mesh, one geometry, one material, no per-frame spin */
    var coinGeo = new T.CylinderGeometry(0.42, 0.42, 0.08, 12); coinGeo.rotateX(Math.PI / 2);
    var coinMesh = new T.InstancedMesh(coinGeo, new T.MeshBasicMaterial({ color: 0xffd24a }), 26);
    S.coinMesh = coinMesh; S.coinData = [];
    var cm = new T.Matrix4();
    for (i = 0; i < 26; i++) {
      var cx = laneX(Math.floor(r() * LANES)), cz = -(70 + (i / 26) * (S.len - 160) + r() * 26);
      cm.identity(); cm.setPosition(cx, 1.0, cz); coinMesh.setMatrixAt(i, cm);
      S.coinData.push({ x: cx, z: cz, rd: -cz, got: false, i: i });
    }
    sc.add(coinMesh);

    for (i = 0; i < 4; i++) {
      var kindP = i % 2 ? "nitro" : "shield";
      var pk = new T.Mesh(kindP === "nitro" ? new T.OctahedronGeometry(0.62, 0) : new T.SphereGeometry(0.62, 10, 8),
        new T.MeshBasicMaterial({ color: kindP === "nitro" ? 0x5fdcff : 0x9dff6a }));
      pk.position.set(laneX(Math.floor(r() * LANES)), 1.05, -(260 + (i / 4) * (S.len - 360)));
      pk.userData.kind = kindP; pk.userData.off = pk.position.x; pk.userData.got = false; pk.userData.rd = -pk.position.z;
      sc.add(pk); S.picks.push(pk);
      var pgl = roadGlow(kindP === "nitro" ? 0x5fdcff : 0x9dff6a, 1.05, 0.16);
      pgl.position.set(pk.position.x, 0.05, pk.position.z);
      sc.add(pgl); pk.userData.glow = pgl;
    }

    /* ---- the finish: a big chequered line across the road with a lit gantry over it ---- */
    (function buildFinish() {
      var fp = TRK.world(S.len, 0);
      var grp = new T.Group();
      grp.position.set(fp.x, 0, fp.z); grp.rotation.y = -fp.th;
      sc.add(grp);
      var cc = document.createElement("canvas"); cc.width = 128; cc.height = 32;
      var cx2 = cc.getContext("2d");
      for (var yy = 0; yy < 4; yy++) for (var xx = 0; xx < 16; xx++) {
        cx2.fillStyle = ((xx + yy) % 2) ? "#f2f8ff" : "#101826";
        cx2.fillRect(xx * 8, yy * 8, 8, 8);
      }
      var ctex = new T.CanvasTexture(cc); ctex.needsUpdate = true;
      var strip = new T.Mesh(new T.PlaneGeometry(HALF * 2, 6.4), new T.MeshBasicMaterial({ map: ctex }));
      strip.rotation.x = -Math.PI / 2; strip.position.set(0, 0.03, 0); grp.add(strip);
      var postMat = new T.MeshLambertMaterial({ color: 0x2a3448 });
      var litMat = new T.MeshBasicMaterial({ color: LK.left });
      [-1, 1].forEach(function (sg) {
        var post = new T.Mesh(new T.BoxGeometry(0.9, 8.4, 0.9), postMat);
        post.position.set(sg * (HALF + 1.6), 4.2, 0); grp.add(post);
        var cap = new T.Mesh(new T.BoxGeometry(1.3, 0.35, 1.3), litMat);
        cap.position.set(sg * (HALF + 1.6), 8.55, 0); grp.add(cap);
      });
      var beam = new T.Mesh(new T.BoxGeometry(HALF * 2 + 4.1, 0.9, 0.9), postMat);
      beam.position.set(0, 7.9, 0); grp.add(beam);
      var bc = document.createElement("canvas"); bc.width = 1024; bc.height = 256;
      var bx = bc.getContext("2d");
      var bg = bx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, "#123049"); bg.addColorStop(1, "#0a1626");
      bx.fillStyle = bg; bx.fillRect(0, 0, 1024, 256);
      bx.strokeStyle = "rgba(120,235,255,0.85)"; bx.lineWidth = 10; bx.strokeRect(5, 5, 1014, 246);
      bx.fillStyle = "#eaf6ff"; bx.textAlign = "center"; bx.textBaseline = "middle";
      bx.font = "900 132px system-ui, Arial, sans-serif";
      bx.fillText("FINISH", 512, 132);
      var btex = new T.CanvasTexture(bc); btex.needsUpdate = true;
      var banner = new T.Mesh(new T.PlaneGeometry(HALF * 2 + 3.4, 2.7), new T.MeshBasicMaterial({ map: btex, transparent: true }));
      banner.position.set(0, 6.25, 0.52); grp.add(banner);
      var bback = new T.Mesh(new T.PlaneGeometry(HALF * 2 + 3.4, 2.7), new T.MeshBasicMaterial({ map: btex, transparent: true }));
      bback.position.set(0, 6.25, -0.52); bback.rotation.y = Math.PI; grp.add(bback);
      var lit2 = new T.Mesh(new T.BoxGeometry(HALF * 2 + 3.0, 0.18, 0.18), new T.MeshBasicMaterial({ color: LK.right }));
      lit2.position.set(0, 7.34, 0.55); grp.add(lit2);
    })();
  }

  function start(opts) {
    opts = opts || {};
    S.menu = !!opts.menu;
    S.stage = opts.stage || 1;
    /* track length ramps with the stage: short opener, longer middle, longest on the boss stage */
    S.len = [1200, 2000, 3000][Math.min(2, S.stage - 1)];
    S.dist = 0; S.speed = 0; S.off = laneX(1); S.t = 0; S.done = false;
    S.boostT = 0; S.nitroT = 0; S.shieldT = 0; S.hitT = 0; S.shake = 0; S.nitroCharges = 0; S.coins = 0; S.started = false;
    S.maxSpeed = opts.maxSpeed || 52;
    S.tune = opts.tune || { steer: 1, accel: 1, grip: 1, armor: 0 };
    S.slowT = opts.slow ? 6 : 0;            /* slow-mo start: the world runs at 70% for the first 6 s */
    S.shieldOnce = opts.shield ? 1 : 0;     /* a bought shield absorbs exactly one crash */
    S.coinMul = opts.dbl ? 2 : 1;
    S.boss = (S.stage === 3);
    S.onHud = opts.onHud || null;
    S.onFinish = opts.onFinish || null;
    var canvas = document.getElementById("gl");
    if (!canvas) return false;
    if (!R.renderer) {
      R.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: "high-performance" });
      R.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      R.scene = new T.Scene();
      R.scene.fog = new T.Fog(HORIZON, 60, 300);
      R.cam = new T.PerspectiveCamera(62, 1, 0.1, 900);
      /* a generated sky environment: without one, metal paint and clearcoat render almost black.
         Two bright bands stand in for the neon so reflections have something to catch. */
      (function envMap() {
        var ec2 = document.createElement("canvas"); ec2.width = 128; ec2.height = 64;
        var g2 = ec2.getContext("2d");
        var lg = g2.createLinearGradient(0, 0, 0, 64);
        lg.addColorStop(0, "#9dc0ea"); lg.addColorStop(0.42, "#44567a");
        lg.addColorStop(0.56, "#232b40"); lg.addColorStop(1, "#0a0c14");
        g2.fillStyle = lg; g2.fillRect(0, 0, 128, 64);
        g2.fillStyle = "rgba(130,240,255,0.9)"; g2.fillRect(8, 18, 44, 5);
        g2.fillStyle = "rgba(255,130,220,0.8)"; g2.fillRect(70, 22, 40, 5);
        g2.fillStyle = "rgba(255,225,150,0.55)"; g2.fillRect(30, 30, 70, 3);
        var et = new T.CanvasTexture(ec2);
        et.mapping = T.EquirectangularReflectionMapping;
        try {
          var pg = new T.PMREMGenerator(R.renderer);
          R.scene.environment = pg.fromEquirectangular(et).texture;
          pg.dispose();
        } catch (e) { R.scene.environment = et; }
        et.dispose();
      })();
      R.clock = new T.Clock();
    }
    buildWorld();
    var colors = [0x4deaff, 0xff3fb0, 0x8cff78, 0xffcf5e, 0xff6aa8, 0xb48cff];
    S.me = makeCar(opts.color || colors[0], 0x0a2a38, 1, opts.body || "hatch");
    S.me.position.set(S.off, 0, 0);
    /* the player must never be confused with a rival: bright underglow plus a fixed marker ring */
    if (S.me.userData.glow) {
      S.me.userData.glow.material.opacity = 1;
      S.me.userData.glow.scale.set(1.6, 1.75, 1);
    }
    var meRing = new T.Mesh(new T.PlaneGeometry(4.4, 4.4),
      new T.MeshBasicMaterial({ map: ringTex("#ffe0b0"), transparent: true, opacity: 0.75,
        blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    meRing.rotation.x = -Math.PI / 2; meRing.position.y = 0.04; meRing.renderOrder = 4;
    S.me.add(meRing);
    if (S.shieldOnce) {
      var bub = new T.Mesh(new T.SphereGeometry(1.4, 18, 12),
        new T.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.09,
          blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      bub.position.y = 0.62; bub.scale.set(1.0, 0.58, 1.45);
      S.me.add(bub); S.shieldBub = bub;
    } else S.shieldBub = null;
    R.scene.add(S.me);
    S.cars = [];
    var rivals = (S.stage === 3) ? 1 : 4;
    for (var i = 0; i < rivals; i++) {
      var mesh = makeCar(S.stage === 3 ? 0x8c5cff : colors[(i + 1) % colors.length], 0x0e0e16, S.stage === 3 ? 1.55 : 1, S.stage === 3 ? "boss" : "coupe");
      if (mesh.userData.glow) mesh.userData.glow.material.opacity = 0.22;
      mesh.position.set(laneX(i % LANES), 0, -7 - i * 6);
      R.scene.add(mesh);
      S.cars.push({ mesh: mesh, speed: 0, lane: i % LANES, rd: 7 + i * 6,
        max: S.maxSpeed * (S.stage === 3 ? 0.98 : (S.stage === 2 ? (0.82 + 0.043 * i) : (0.70 + 0.055 * i))) });
    }
    R.on = true;
    canvas.style.display = "block";
    resize();
    R.clock.start();
    if (!R.raf) R.raf = requestAnimationFrame(loop);
    return true;
  }

  function freeze() {
    R.on = false;
    if (R.raf) { cancelAnimationFrame(R.raf); R.raf = 0; }
  }
  /* home screen: the race world sits at the start line behind the menu panel */
  function menuBackdrop(opts) {
    opts = opts || {};
    start({ stage: opts.stage || 1, maxSpeed: 40, color: opts.color, body: opts.body, menu: true });
  }

  function stop() {
    freeze();
    var canvas = document.getElementById("gl");
    if (canvas) canvas.style.display = "none";
  }

  function resize() {
    if (!R.renderer) return;
    var canvas = R.renderer.domElement;
    var w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    if (!w || !h) return;
    R.renderer.setSize(w, h, false);
    R.cam.aspect = w / h;
    R.port = (w / h) < 1;
    if (R.port) { R.cam.fov = 84; R.cy = 9.6; R.cz = 13.2; R.cl = 2.5; R.cfz = -17; }
    else { R.cam.fov = 62; R.cy = 2.72; R.cz = 7.15; R.cl = 0.98; R.cfz = -13; }
    R.cam.updateProjectionMatrix();
  }

  var fpsAcc = 0, fpsN = 0;
  function loop() {
    R.raf = requestAnimationFrame(loop);
    if (!R.on) return;
    var raw = R.clock.getDelta();
    var dt = Math.min(0.05, raw);
    if (raw > 0) { fpsAcc += 1 / raw; fpsN++; if (fpsN >= 30) { window.__fps = Math.round(fpsAcc / fpsN); fpsAcc = 0; fpsN = 0; } }
    update(dt);
    R.renderer.render(R.scene, R.cam);
  }

  /* put every object where the track says it is: road space (distance, offset) -> world */
  var bendM = null;
  function syncWorld() {
    if (!bendM) bendM = new T.Matrix4();
    var i, w, o, p;
    w = TRK.world(S.dist, S.off);
    S.me.position.x = w.x; S.me.position.z = w.z;
    S.me.rotation.y = -w.th - (S.steerVis || 0) * 0.05;
    function put(obj, d, off, extra) {
      p = TRK.world(d, off);
      obj.position.x = p.x; obj.position.z = p.z;
      obj.rotation.y = -p.th + (extra || 0);
    }
    for (i = 0; i < (S.hazards || []).length; i++) { o = S.hazards[i]; put(o, o.userData.rd, o.userData.off); }
    for (i = 0; i < (S.pads || []).length; i++) { o = S.pads[i]; put(o, o.userData.rd, o.userData.off); }
    for (i = 0; i < (S.picks || []).length; i++) {
      o = S.picks[i]; if (o.userData.got) continue;
      put(o, o.userData.rd, o.userData.off, o.userData.spinY || 0);
      if (o.userData.glow) { put(o.userData.glow, o.userData.rd, o.userData.off); o.userData.glow.position.y = 0.05; }
    }
    for (i = 0; i < (S.cars || []).length; i++) {
      o = S.cars[i];
      put(o.mesh, o.rd, o.mesh.userData.roadOff != null ? o.mesh.userData.roadOff : laneX(o.lane));
    }
    if (S.coinData && S.coinMesh) {
      for (i = 0; i < S.coinData.length; i++) {
        var cd = S.coinData[i];
        if (cd.got) continue;
        p = TRK.world(cd.rd, cd.x);
        bendM.makeRotationY(-p.th); bendM.setPosition(p.x, 1.0, p.z);
        S.coinMesh.setMatrixAt(cd.i, bendM);
      }
      S.coinMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function update(dt) {
    if (S.slowT > 0) { S.slowT -= dt; dt *= 0.70; }
    S.t += dt;
    var i, h, dz;
    var gas = S.keys.up || S.keys.w || S.touchGas;
    if (gas && !S.started) S.started = true;   /* the field holds until the player moves, so the grid is there to see */
    var target = gas ? S.maxSpeed * (S.boostT > 0 ? 1.9 : 1) * (S.nitroT > 0 ? 1.55 : 1) : 0;
    if (S.hitT > 0) target *= 0.4;
    S.speed += (target - S.speed) * Math.min(1, dt * (S.speed < target ? 0.6 * (S.tune.accel || 1) : 1.8));
    if (S.boostT > 0) S.boostT -= dt;
    if (S.nitroT > 0) S.nitroT -= dt;
    if (S.shieldT > 0) S.shieldT -= dt;
    if (S.hitT > 0) S.hitT -= dt;
    if (S.shake > 0) S.shake -= dt * 2;

    var steerIn = ((S.keys.left || S.keys.a) ? -1 : 0) + ((S.keys.right || S.keys.d) ? 1 : 0) + S.touchSteer;
    steerIn = Math.max(-1, Math.min(1, steerIn));
    S.off = Math.max(-HALF + 1, Math.min(HALF - 1, S.off + steerIn * 12 * (S.tune.steer || 1) * dt));
    if (!S.done) S.dist += S.speed * dt;
    S.steerVis = steerIn;
    S.me.rotation.z = -steerIn * 0.10;
    S.wheelSpin = ((S.wheelSpin || 0) + S.speed * dt * 2.1) % (Math.PI * 2);
    applyWheels(S.me, S.wheelSpin, steerIn);
    for (i = 0; i < S.cars.length; i++) applyWheels(S.cars[i].mesh, S.wheelSpin, 0);
    if (S.shieldBub && S.shieldBub.visible) {
      var pl = 1 + Math.sin(S.t * 6) * 0.04;
      S.shieldBub.scale.set(1.0 * pl, 0.58 * pl, 1.45 * pl);
      S.shieldBub.material.opacity = 0.07 + 0.035 * Math.sin(S.t * 6);
    }

    for (i = 0; i < S.hazards.length; i++) {
      h = S.hazards[i];
      if (h.userData.arm) h.userData.arm.rotation.z = Math.sin(S.t * 2.0 + i) * 0.9;
      if (h.userData.beam) {
        h.userData.beam.material.opacity = 0.13 + 0.07 * Math.sin(S.t * 3.2 + i);
        h.userData.beam2.material.opacity = 0.07 + 0.05 * Math.sin(S.t * 3.2 + i + 1.6);
      }
      if (h.userData.spin) h.userData.spin.rotation.z += dt * 3.4;
      if (h.userData.spikes) h.userData.spikes.position.y = Math.max(0, Math.sin(S.t * 1.7 + i * 0.7)) * 0.85;
      dz = S.dist - h.userData.rd;
      if (Math.abs(dz) < 3.0 && Math.abs(h.userData.off - S.off) < 1.9 && S.hitT <= 0 && !S.done) {
        if (S.shieldOnce > 0) { S.shieldOnce = 0; S.hitT = 0.45; S.shake = 0.7; if (S.shieldBub) S.shieldBub.visible = false; if (S.onHud) S.onHud({ absorbed: true }); }
        else if (S.shieldT > 0) { S.shieldT = 0; S.hitT = 0.5; if (S.onHud) S.onHud({ absorbed: true }); }
        else { S.hitT = 0.9; S.shake = 1; S.speed *= Math.min(0.78, 0.45 + 0.03 * (S.tune.armor || 0)); if (S.onHud) S.onHud({ hit: true }); }
      }
    }
    for (i = 0; i < S.pads.length; i++) {
      var pd = S.pads[i];
      dz = S.dist - pd.userData.rd;
      if (Math.abs(dz) < 3.5 && Math.abs(pd.userData.off - S.off) < 1.9) S.boostT = Math.max(S.boostT, 1.3);
    }
    if (S.coinData && S.coinMesh) {
      var hidden = false;
      for (i = 0; i < S.coinData.length; i++) {
        var cd = S.coinData[i];
        if (cd.got) continue;
        dz = S.dist - cd.rd;
        if (Math.abs(dz) < 3.0 && Math.abs(cd.x - S.off) < 2.0) {
          cd.got = true; S.coins += (S.coinMul || 1); hidden = true;
          var zm = new T.Matrix4(); zm.makeScale(0, 0, 0);
          S.coinMesh.setMatrixAt(cd.i, zm);
          if (S.onHud) S.onHud({ coin: true });
        }
      }
      if (hidden) S.coinMesh.instanceMatrix.needsUpdate = true;
    }
    for (i = 0; i < S.picks.length; i++) {
      var pk = S.picks[i];
      if (pk.userData.got) continue;
      pk.userData.spinY = (pk.userData.spinY || 0) + dt * 2.2;
      dz = S.dist - pk.userData.rd;
      if (Math.abs(dz) < 3.0 && Math.abs(pk.userData.off - S.off) < 2.0) {
        pk.userData.got = true; pk.visible = false;
        if (pk.userData.glow) pk.userData.glow.visible = false;
        if (pk.userData.kind === "nitro") S.nitroCharges = (S.nitroCharges || 0) + 1; else S.shieldT = 8.0;
        if (S.onHud) S.onHud({ pick: pk.userData.kind });
      }
    }

    syncWorld();

    /* rivals: hold a lane, dodge what is in it, take a pad when it is close */
    var ahead = 0;
    for (i = 0; i < S.cars.length; i++) {
      var c = S.cars[i];
      var want = S.started ? c.max * (0.97 + 0.03 * Math.sin(S.t * 0.7 + i)) : 0;
      var dodge = 0;
      for (var j = 0; j < S.hazards.length; j++) {
        var hz2 = S.hazards[j];
        var gap = c.rd - hz2.userData.rd;
        if (gap < 0 && gap > -34 && Math.abs(hz2.userData.off - laneX(c.lane)) < 2.2) {
          dodge = (hz2.userData.off > laneX(c.lane)) ? -1 : 1;
          break;
        }
      }
      /* the player must never be inside a rival: when one is alongside, it yields to a free lane */
      var pdz = S.dist - c.rd;
      if (Math.abs(pdz) < 7.0 && Math.abs(laneX(c.lane) - S.off) < 2.1) {
        var away = (laneX(c.lane) >= S.off) ? 1 : -1;
        var alt = c.lane + away, alt2 = c.lane - away;
        if (alt >= 0 && alt < LANES && Math.abs(laneX(alt) - S.off) > 2.3) c.lane = alt;
        else if (alt2 >= 0 && alt2 < LANES) c.lane = alt2;
      }
      if (dodge) c.lane = Math.max(0, Math.min(LANES - 1, c.lane + dodge));
      for (var q = 0; q < S.pads.length; q++) {
        var pg = c.rd - S.pads[q].userData.rd;
        if (pg < 0 && pg > -26 && Math.abs(S.pads[q].userData.off - laneX(c.lane)) < 2.0) want *= 1.5;
      }
      c.speed += (want - c.speed) * Math.min(1, dt * 0.6);
      var camGap = c.rd - S.dist + R.cz;   /* a car that close would fill the lens */
      c.mesh.visible = camGap > (c.mesh.visible ? 6.5 : 9.0);
      c.rd += c.speed * dt;
      var tx = laneX(c.lane);
      c.mesh.userData.roadOff = (c.mesh.userData.roadOff == null ? tx : c.mesh.userData.roadOff + (tx - c.mesh.userData.roadOff) * Math.min(1, dt * 1.6));
      if (c.rd > S.dist) ahead++;
    }
    S.rank = 1 + ahead;

    /* chase camera: sits behind the car along its own heading, so a hairpin sweeps past
       instead of throwing the car out of frame. The heading lags a touch to soften the swing. */
    var back = R.cz + (R.heroX ? 0 : S.speed * 0.035);
    var carP = TRK.world(S.dist, S.off);
    S.camTh = (S.camTh == null) ? carP.th : S.camTh + (((carP.th - S.camTh + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5.5);
    var cfx = Math.sin(S.camTh), cfz2 = -Math.cos(S.camTh);
    R.cam.position.x = carP.x - cfx * back + (R.heroX || 0);
    R.cam.position.z = carP.z - cfz2 * back;
    R.cam.position.y = R.cy + (S.shake > 0 ? Math.sin(S.t * 40) * 0.18 * S.shake : 0);
    var aheadL = -R.cfz;
    R.cam.lookAt(carP.x + cfx * aheadL + S.off * (R.port ? 0.78 : 0.35), R.cl, carP.z + cfz2 * aheadL);
    var baseFov = R.port ? 84 : 62;
    var wantFov = baseFov + Math.min(9, S.speed * 0.16);
    if (Math.abs(R.cam.fov - wantFov) > 0.25) { R.cam.fov = wantFov; R.cam.updateProjectionMatrix(); }

    if (S.onHud) S.onHud({
      speed: S.speed * 3.6, rank: S.rank, total: S.cars.length + 1, dist: S.dist, len: S.len,
      prog: Math.min(1, S.dist / S.len), nitro: (S.nitroCharges || 0) > 0 || S.nitroT > 0,
      charges: S.nitroCharges || 0, shield: S.shieldT > 0, coins: S.coins,
      shieldOnce: S.shieldOnce > 0, slow: S.slowT > 0, coinMul: S.coinMul || 1,
      stage: S.stage, boss: S.boss
    });
    if (!S.done && S.dist >= S.len) {
      S.done = true;
      var place = S.rank;
      setTimeout(function () { if (S.onFinish) S.onFinish(place); }, 350);
    }
  }


  /* ---------- garage showroom: its own canvas, its own renderer ---------- */
  var SH = { renderer: null, scene: null, cam: null, raf: 0, car: null, t: 0, key: "" };
  function showroom(canvas, opts) {
    opts = opts || {};
    if (!canvas) return;
    var w = canvas.clientWidth || 320, h = canvas.clientHeight || 118;
    if (!SH.renderer) {
      SH.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
      SH.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      SH.scene = new T.Scene();
      SH.cam = new T.PerspectiveCamera(32, w / h, 0.1, 80);
      var disc = new T.Mesh(new T.CylinderGeometry(2.45, 2.6, 0.2, 44), new T.MeshLambertMaterial({ color: 0x0c1320 }));
      disc.position.y = -0.1; SH.scene.add(disc);
      var rimA = new T.Mesh(new T.TorusGeometry(2.46, 0.045, 6, 56), new T.MeshBasicMaterial({ color: 0x2bd8ff }));
      rimA.rotation.x = Math.PI / 2; rimA.position.y = 0.01; SH.scene.add(rimA);
      var rimB = new T.Mesh(new T.TorusGeometry(1.75, 0.028, 6, 44), new T.MeshBasicMaterial({ color: 0xff3fb0 }));
      rimB.rotation.x = Math.PI / 2; rimB.position.y = 0.012; SH.scene.add(rimB);
      SH.scene.add(new T.HemisphereLight(0xcfeaff, 0x1c0d2e, 1.15));
      var k1 = new T.DirectionalLight(0xffffff, 1.6); k1.position.set(3.2, 6, 4.2); SH.scene.add(k1);
      var k2 = new T.DirectionalLight(0x2bd8ff, 0.85); k2.position.set(-5, 2.4, -3.2); SH.scene.add(k2);
      var k3 = new T.DirectionalLight(0xff3fb0, 0.75); k3.position.set(0.5, 1.6, -6); SH.scene.add(k3);
      SH.turntable = new T.Group(); SH.scene.add(SH.turntable);
    }
    SH.renderer.setSize(w, h, false);
    SH.cam.aspect = w / h;
    var asp = w / h, dd = asp > 2.4 ? 1.12 : asp > 1.6 ? 1.06 : 1.0;
    SH.cam.position.set(3.45 * dd, 1.72 * dd, -3.85 * dd);
    SH.cam.lookAt(0, 0.50, 0.08);
    SH.cam.updateProjectionMatrix();
    var key = (opts.body || "hatch") + ":" + (opts.color || 0);
    if (key !== SH.key) {
      SH.key = key;
      if (SH.car) { SH.turntable.remove(SH.car); disposeTree(SH.car); }
      SH.car = makeCar(opts.color || 0x4deaff, 0x0a2a38, 1, opts.body || "hatch");
      SH.car.position.set(0, 0.02, 0);
      SH.turntable.add(SH.car);
    }
    if (!SH.raf) {
      var step = function () {
        SH.raf = requestAnimationFrame(step);
        SH.t += 0.006;
        SH.turntable.rotation.y = Math.sin(SH.t) * 0.6;
        SH.renderer.render(SH.scene, SH.cam);
      };
      step();
    }
  }
  function showroomStop() { if (SH.raf) { cancelAnimationFrame(SH.raf); SH.raf = 0; } }

  if (typeof window !== 'undefined') { try { loadCarModels(); } catch (e) {} }

  window.RACE3D = {
    start: start, stop: stop, freeze: freeze, resize: resize, showroom: showroom, showroomStop: showroomStop, menuBackdrop: menuBackdrop,
    state: S,
    key: function (code, down) {
      var k = String(code).toLowerCase();
      S.keys[k] = down;
      if (k === "arrowup") S.keys.up = down;
      if (k === "arrowdown") S.keys.down = down;
      if (k === "arrowleft") S.keys.left = down;
      if (k === "arrowright") S.keys.right = down;
    },
    touch: function (steer, gas) { S.touchSteer = steer; S.touchGas = gas; },
    _scene: function () { return R.scene; },
    _cam: function () { return R.cam; },
    nitro: function () { if ((S.nitroCharges || 0) > 0 && S.nitroT <= 0) { S.nitroCharges--; S.nitroT = 2.0; } },
    dbg: function () {
      return {
        cars: Object.keys(CARS),
        asked: CARS_ASKED,
        glb: !!(S.me && S.me.userData.glb),
        wheels: (S.me && S.me.userData.wheels) ? S.me.userData.wheels.length : 0,
        calls: R.renderer ? R.renderer.info.render.calls : 0,
        tris: R.renderer ? R.renderer.info.render.triangles : 0,
        fps: window.__fps || 0,
        stage: S.stage, speed: S.speed
      };
    },
    heroCam: function (o) {
      o = o || {};
      R.cy = o.y != null ? o.y : 0.98;
      R.cz = o.z != null ? o.z : 4.15;
      R.cl = o.cl != null ? o.cl : 0.62;
      R.cfz = o.cfz != null ? o.cfz : -1.6;
      R.heroX = o.x != null ? o.x : 0.85;
    },
    camReset: function () { R.cy = 3.5; R.cz = 7.4; R.cl = 1.1; R.cfz = -10; R.heroX = 0; },
    step: function (n, dt) { for (var i = 0; i < (n || 1); i++) update(dt || 1 / 60); if (R.renderer) R.renderer.render(R.scene, R.cam); }
  };
})();

