#!/usr/bin/env python3
"""The Milky Way behind the real sky: python3 tools/gen-sky.py milkyway_2020_4k.exr
NASA Deep Star Maps 2020 (public domain), https://svs.gsfc.nasa.gov/4851. Needs numpy, OpenEXR, Pillow.
Writes content/img/milkyway.jpg: celestial coordinates (J2000), RA 0h in the centre, RA growing to the left."""
import sys, os
import numpy as np, OpenEXR
from PIL import Image, ImageFilter
ch = OpenEXR.File(sys.argv[1]).channels()
a = np.asarray(ch['RGB'].pixels if 'RGB' in ch else np.dstack([ch[c].pixels for c in 'RGB']), dtype=np.float32)[..., :3]
W, H = 768, 384
f = a.shape[1] // W
a = a[:H * f, :W * f] if a.shape[1] % W == 0 else a
a = np.dstack([np.asarray(Image.fromarray(a[..., c]).resize((W, H), Image.BOX)) for c in range(3)])
floor = np.percentile(a, 30, axis=(0, 1))          # the even background glow is not part of the Milky Way
a = np.clip(a - floor, 0, None)
a = np.clip(a / np.percentile(a.sum(2) / 3, 99.7), 0, 1) ** 0.6
im = Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8))
out = os.path.join(os.path.dirname(__file__), '..', 'content', 'img', 'milkyway.jpg')
im.save(out, quality=84); print(os.path.getsize(out), 'bytes')
