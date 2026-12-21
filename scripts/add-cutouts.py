"""
Agrega fotos de producto a FUZZ como recortes con fondo transparente.

Uso:  python3 scripts/add-cutouts.py <carpeta-con-fotos>

Cada archivo tiene que llamarse como la clave del modelo (marca-modelo), por ejemplo:
  korg-volca-keys.png, fender-player-stratocaster-hss.jpg, squier-classic-vibe-60s-jazzmaster.webp
Quita el fondo blanco o gris claro rellenando desde los bordes, recorta al contenido,
guarda assets/instruments/<clave>.png y regenera el mapa de src/lib/cutouts.ts.
"""
import os, re, sys
from collections import deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'instruments')
TS = os.path.join(ROOT, 'src', 'lib', 'cutouts.ts')


def cut(path, tol=28):
    im = Image.open(path).convert('RGBA')
    im.thumbnail((1400, 1400))
    w, h = im.size
    px = im.load()
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    bg = tuple(sum(c[i] for c in corners) // 4 for i in range(3))
    near = lambda c: c[3] == 0 or all(abs(c[i] - bg[i]) <= tol for i in range(3))
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        if not near(px[x, y]):
            continue
        px[x, y] = (0, 0, 0, 0)
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    box = im.getbbox()
    return im.crop(box) if box else im


def main(src):
    os.makedirs(OUT, exist_ok=True)
    for f in sorted(os.listdir(src)):
        stem, ext = os.path.splitext(f)
        if ext.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
            continue
        key = re.sub(r'[^a-z0-9]+', '-', stem.lower()).strip('-')
        cut(os.path.join(src, f)).save(os.path.join(OUT, key + '.png'), optimize=True)
        print('ok', key)
    keys = sorted(os.path.splitext(f)[0] for f in os.listdir(OUT) if f.endswith('.png'))
    s = open(TS).read()
    entries = ''.join(f"  '{k}': require('../../assets/instruments/{k}.png'),\n" for k in keys)
    s = re.sub(r'export const CUTOUTS: Record<string, number> = \{[^}]*\};',
               'export const CUTOUTS: Record<string, number> = {\n' + entries + '};', s)
    open(TS, 'w').write(s)
    print(len(keys), 'recortes en la app')


if __name__ == '__main__':
    main(sys.argv[1])
