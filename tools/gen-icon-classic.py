# Makes build/icon-classic.icns: the art inside Apple's rounded-square shape with the standard margin and soft shadow,
# for macOS versions before 26, which show an icon exactly as drawn (macOS 26 rounds the full-bleed icon.icns itself).
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
S = 1024; BODY = 824; SS = 4  # canvas, shape size, supersampling for smooth edges
art = Image.open('build/icon.png').convert('RGBA').resize((BODY, BODY), Image.LANCZOS)
# superellipse close to Apple's continuous-corner squircle
n = 5.0; N = BODY * SS
ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
u = np.abs((xs + 0.5) / N * 2 - 1); v = np.abs((ys + 0.5) / N * 2 - 1)
mask_big = ((u ** n + v ** n) <= 1).astype(np.uint8) * 255
mask = Image.fromarray(mask_big, 'L').resize((BODY, BODY), Image.LANCZOS)
body = Image.new('RGBA', (BODY, BODY)); body.paste(art, (0, 0), mask)
canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
off = (S - BODY) // 2
shadow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
sh = Image.new('L', (S, S), 0); sh.paste(mask, (off, off + 10))
shadow.putalpha(sh.point(lambda a: int(a * 0.32)).filter(ImageFilter.GaussianBlur(14)))
canvas = Image.alpha_composite(canvas, shadow)
canvas.alpha_composite(body, (off, off))
canvas.save('build/icon-classic.png')
canvas.save('build/icon-classic.icns', sizes=[(16, 16), (32, 32), (64, 64), (128, 128), (256, 256), (512, 512), (1024, 1024)])
print('ok')
