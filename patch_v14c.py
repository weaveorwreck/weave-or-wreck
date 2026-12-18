#!/usr/bin/env python3
"""Warm the player's marker ring so it reads as headlight, not a cyan puddle."""
import io
p = "src/race3d.js"
s = io.open(p, encoding="utf-8").read()
old = '''    var meRing = new T.Mesh(new T.PlaneGeometry(5.2, 5.2),
      new T.MeshBasicMaterial({ map: ringTex(hexRgb(opts.color || colors[0])), transparent: true, opacity: 1,'''
new = '''    var meRing = new T.Mesh(new T.PlaneGeometry(4.4, 4.4),
      new T.MeshBasicMaterial({ map: ringTex("#ffe0b0"), transparent: true, opacity: 0.75,'''
assert old in s
io.open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
print("ring warmed")
