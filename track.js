
/* ===== TRACK: a real path through the world - long straights joined by 2 wide 180-degree sweepers =====
   Everything in the game already works in road space (distance along the track + lateral offset),
   so the track is just the map from (distance, offset) to a world position and a heading.
   Convention: heading 0 points down -z (the direction the player drives), and heading grows
   towards +x, which is screen right. */
window.TRK = (function () {
  var DS = 0.5;                       /* sample spacing in metres */
  var TR = { pts: null, total: 0, lead: 0, len: 0, radii: null, straights: null, turns: 8 };

  function build(stage, len) {
    var R = [78, 92, 108][Math.min(2, stage - 1)];     /* wide sweeping hairpins, radius grows with the stage */
    var turns = 2;
    var arcTotal = turns * Math.PI * R;
    var L = Math.max(140, (len - arcTotal) / (turns + 1));  /* straight between turns: never back-to-back bends */
    var lead = 240, tail = 300;
    var pts = [], x = 0, z = 0, th = 0, p = 0, i;
    function push() { pts.push({ p: p, x: x, z: z, th: th }); }
    push();
    function straight(dist) {
      var n = Math.round(dist / DS);
      for (var k = 0; k < n; k++) { x += Math.sin(th) * DS; z -= Math.cos(th) * DS; p += DS; push(); }
    }
    function arc(radius, dir) {
      var sweep = Math.PI, n = Math.round((sweep * radius) / DS), dth = (dir * sweep) / n;
      for (var k = 0; k < n; k++) { th += dth * 0.5; x += Math.sin(th) * DS; z -= Math.cos(th) * DS; th += dth * 0.5; p += DS; push(); }
    }
    straight(lead);
    for (i = 0; i < turns; i++) {
      arc(R, i % 2 ? -1 : 1);
      straight(L);
    }
    straight(tail);
    TR.pts = pts; TR.total = p; TR.lead = lead; TR.len = lead + len;
    TR.radii = R; TR.straights = L;
    return TR;
  }

  function idx(p) { var i = p / DS; return i < 0 ? 0 : (i > TR.pts.length - 1 ? TR.pts.length - 1 : i); }
  function at(p) {
    var f = idx(p), i = Math.floor(f), t = f - i, a = TR.pts[i], b = TR.pts[i + 1] || a;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, th: a.th + (b.th - a.th) * t };
  }
  /* game distance -> path distance */
  function world(d, off) {
    var s = at(TR.lead + d);
    return { x: s.x + Math.cos(s.th) * (off || 0), z: s.z + Math.sin(s.th) * (off || 0), th: s.th };
  }
  /* a point a given distance before the player, used by the camera */
  function behind(d, off, back) { return world(d - back, off); }

  /* a flat ribbon that follows the path: the road, the rails, the glow and the sheen are all this */
  function ribbon(halfW, y, uRepeat, offset) {
    var n = TR.pts.length, i, s, off = offset || 0;
    var pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idxA = [];
    for (i = 0; i < n; i++) {
      s = TR.pts[i];
      var cx = Math.cos(s.th), sx = Math.sin(s.th);
      var bx = s.x + cx * off, bz = s.z + sx * off;
      pos[i * 6 + 0] = bx - cx * halfW; pos[i * 6 + 1] = y; pos[i * 6 + 2] = bz - sx * halfW;
      pos[i * 6 + 3] = bx + cx * halfW; pos[i * 6 + 4] = y; pos[i * 6 + 5] = bz + sx * halfW;
      var v = (s.p / (uRepeat || 40));
      uv[i * 4 + 0] = 0; uv[i * 4 + 1] = v; uv[i * 4 + 2] = 1; uv[i * 4 + 3] = v;
      if (i < n - 1) { var a = i * 2; idxA.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idxA);
    g.computeVertexNormals();
    return g;
  }
  return { build: build, at: at, world: world, behind: behind, ribbon: ribbon, info: function () { return TR; } };
})();

