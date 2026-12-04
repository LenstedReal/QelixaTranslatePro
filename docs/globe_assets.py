"""Assets for the live, rotating globe of the opening screen (IntroSplash).

Outputs (in qelixa-mobile/assets/splash/):
  globe-land.png   continents texture, two seamless periods wide, rows pre-warped for an orthographic sphere
                   (row y <-> latitude asin(y/R)), columns: 1 rad of longitude = R px at the centre meridian.
  globe-shade.png  static lighting of the sphere (night side, limb darkening, glossy rim, faint blue atmosphere),
                   1.12 x the globe diameter, globe centred.
and assets/splash-icon.png (native Android/iOS splash): the opening's first frame = the emblem with the globe
split into two hemispheres, exactly as IntroSplash draws it at t=0.

Geometry shared with src/screens/IntroSplash.tsx / src/components/splash/SpinningGlobe.tsx (keep in sync):
  RT = 256 (texture globe radius, px), P = round(2*pi*RT), texture width 2P, height 2RT
  view centre longitude at spin 0: L0 = -28 deg; axis tilt 23.5 deg; hemisphere gap at t=0: GAP_R = 0.16 (in R)
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'qelixa-mobile')
OUT = os.path.join(APP, 'assets', 'splash')
os.makedirs(OUT, exist_ok=True)

RT = 256
P = round(2 * math.pi * RT)  # 1608
L0 = -28.0
TILT = 23.5
GAP_R = 0.16
LAND_RGB = (160, 167, 178)

# ---------------------------------------------------------------- land mask (equirectangular, lon -180..180)
EQW, EQH = 4096, 2048


def P_(pts):
    return [((lon + 180) / 360 * EQW, (90 - lat) / 180 * EQH) for lon, lat in pts]


LAND = {
    'north_america': [(-168, 65), (-162, 70), (-156, 71), (-140, 70), (-128, 70), (-115, 68), (-100, 68), (-95, 72), (-85, 70), (-80, 63),
                      (-78, 58), (-82, 52), (-78, 52), (-70, 60), (-64, 60), (-60, 55), (-56, 52), (-60, 47), (-66, 44), (-70, 42), (-74, 40),
                      (-76, 35), (-80, 32), (-81, 27), (-80, 25), (-82, 26), (-84, 30), (-90, 29), (-94, 29), (-97, 26), (-97, 22), (-94, 18),
                      (-90, 21), (-87, 21), (-88, 16), (-84, 15), (-83, 10), (-79, 9), (-78, 8), (-81, 8), (-86, 12), (-92, 15), (-96, 16),
                      (-105, 20), (-106, 23), (-110, 24), (-112, 29), (-115, 32), (-117, 33), (-120, 35), (-122, 37), (-124, 40), (-124, 46),
                      (-124, 49), (-128, 51), (-133, 55), (-138, 59), (-146, 61), (-152, 59), (-158, 57), (-163, 55), (-160, 59), (-164, 60), (-166, 62)],
    'greenland': [(-73, 78), (-60, 82), (-40, 83), (-25, 82), (-20, 77), (-22, 70), (-30, 68), (-40, 65), (-43, 60), (-48, 61), (-52, 65),
                  (-55, 70), (-60, 75), (-70, 77)],
    'canada_islands': [(-120, 72), (-100, 73), (-85, 74), (-80, 77), (-70, 80), (-90, 82), (-110, 78), (-125, 75)],
    'baffin': [(-80, 64), (-65, 62), (-62, 67), (-70, 72), (-80, 73), (-88, 70)],
    'south_america': [(-80, 9), (-75, 11), (-71, 12), (-64, 10), (-60, 8), (-52, 5), (-50, 0), (-45, -2), (-38, -4), (-35, -7), (-35, -10),
                      (-39, -15), (-40, -22), (-45, -24), (-48, -28), (-53, -34), (-58, -38), (-62, -39), (-65, -42), (-67, -46), (-68, -50),
                      (-69, -53), (-72, -54), (-74, -52), (-75, -47), (-74, -42), (-73, -36), (-71, -30), (-71, -24), (-70, -18), (-76, -14),
                      (-78, -9), (-81, -5), (-80, -2), (-80, 1), (-78, 4), (-77, 7)],
    'africa': [(-17, 21), (-16, 15), (-17, 12), (-15, 10), (-12, 7), (-8, 4), (-3, 5), (3, 6), (8, 4), (9, 2), (9, -1), (12, -5), (13, -9),
               (12, -14), (12, -18), (14, -22), (15, -27), (17, -30), (18, -34), (20, -35), (25, -34), (28, -33), (31, -29), (33, -26),
               (35, -22), (35, -18), (40, -15), (40, -10), (39, -6), (41, -2), (44, 2), (48, 5), (51, 11), (44, 11), (43, 13), (39, 16),
               (37, 20), (36, 24), (34, 28), (32, 31), (30, 31), (25, 32), (20, 31), (15, 32), (11, 34), (10, 37), (5, 37), (0, 36),
               (-5, 36), (-6, 35), (-10, 31), (-13, 28), (-15, 24)],
    'eurasia': [(-9, 43), (-1, 46), (-4, 48), (2, 51), (5, 53), (8, 54), (9, 57), (5, 58), (5, 62), (10, 64), (14, 68), (20, 70), (28, 71),
                (33, 70), (40, 67), (44, 68), (50, 69), (60, 69), (68, 73), (72, 72), (80, 73), (88, 75), (100, 78), (112, 77), (120, 73),
                (130, 72), (140, 72), (150, 71), (160, 70), (170, 70), (180, 69), (180, 65), (172, 62), (164, 60), (160, 55), (156, 51),
                (155, 57), (150, 59), (142, 59), (137, 55), (141, 52), (140, 48), (135, 43), (131, 42), (129, 35), (127, 37), (126, 38),
                (125, 40), (121, 40), (118, 38), (122, 37), (120, 32), (122, 30), (120, 26), (116, 23), (110, 21), (108, 21), (109, 15),
                (106, 9), (103, 10), (100, 13), (99, 8), (101, 3), (103, 1), (100, 9), (98, 15), (94, 17), (92, 22), (88, 22), (85, 20),
                (80, 16), (80, 10), (77, 8), (74, 12), (73, 17), (70, 21), (67, 25), (62, 25), (57, 26), (56, 24), (59, 22), (57, 18),
                (52, 16), (45, 13), (43, 15), (40, 20), (37, 25), (35, 28), (34, 31), (35, 33), (36, 36), (30, 36), (27, 37), (26, 40),
                (23, 40), (23, 37), (21, 38), (19, 42), (16, 41), (18, 40), (16, 38), (15, 40), (12, 44), (9, 44), (6, 43), (3, 43),
                (0, 40), (-2, 37), (-6, 36), (-9, 37)],
    'great_britain': [(-5, 50), (-3, 51), (1, 51), (2, 53), (0, 54), (-2, 56), (-2, 58), (-5, 58), (-6, 56), (-4, 54), (-3, 53), (-5, 52)],
    'ireland': [(-10, 52), (-6, 52), (-6, 55), (-8, 55), (-10, 54)],
    'iceland': [(-24, 64), (-18, 63), (-14, 65), (-16, 66), (-22, 66)],
    'japan': [(130, 31), (135, 34), (140, 35), (142, 39), (142, 43), (145, 44), (141, 45), (140, 41), (137, 37), (132, 35), (130, 33)],
    'australia': [(114, -22), (114, -26), (115, -34), (118, -35), (124, -34), (129, -32), (134, -32), (138, -35), (140, -38), (144, -38),
                  (148, -38), (150, -36), (153, -32), (153, -27), (151, -23), (146, -19), (145, -15), (142, -11), (141, -16), (138, -17),
                  (136, -12), (132, -12), (129, -15), (126, -14), (122, -17), (120, -19)],
    'new_zealand': [(172, -35), (175, -37), (178, -38), (176, -41), (174, -41), (172, -44), (170, -46), (167, -46), (170, -43), (173, -40)],
    'sumatra': [(95, 5), (98, 4), (104, -2), (106, -6), (102, -4), (97, 1)],
    'java': [(106, -6), (114, -7), (114, -8.5), (106, -7.5)],
    'borneo': [(109, 2), (114, 5), (119, 6), (118, 1), (116, -4), (111, -3)],
    'sulawesi': [(120, 1), (125, 1), (122, -5), (120, -5)],
    'new_guinea': [(131, -1), (138, -2), (146, -6), (150, -10), (143, -9), (138, -8), (133, -4)],
    'philippines': [(120, 18), (122, 18), (126, 8), (124, 6), (121, 10)],
    'madagascar': [(44, -25), (47, -25), (50, -16), (49, -12), (44, -17)],
    'svalbard': [(11, 79), (18, 80), (27, 80), (22, 77), (15, 77)],
    'novaya_zemlya': [(52, 71), (56, 74), (62, 77), (68, 77), (58, 73), (55, 70)],
    'antarctica': [(-180, -78), (-150, -76), (-120, -73), (-90, -72), (-70, -68), (-60, -64), (-58, -66), (-40, -78), (0, -70), (30, -69),
                   (60, -67), (90, -66), (120, -66), (150, -68), (170, -72), (180, -78), (180, -90), (-180, -90)],
}
WATER = {
    'hudson_bay': [(-95, 58), (-88, 56), (-80, 54), (-78, 58), (-78, 62), (-84, 64), (-90, 63), (-94, 61)],
    'caspian': [(47, 37), (54, 37), (53, 41), (52, 45), (48, 47), (47, 43)],
    'black_sea': [(28, 42), (41, 41), (39, 45), (33, 46), (29, 45)],
    'persian_gulf': [(48, 30), (56, 26), (52, 24), (50, 27)],
    'baltic': [(10, 54), (20, 54), (24, 58), (30, 60), (22, 65), (17, 61), (12, 56)],
}

eq = Image.new('L', (EQW, EQH), 0)
d = ImageDraw.Draw(eq)
for pts in LAND.values():
    d.polygon(P_(pts), fill=255)
for pts in WATER.values():
    d.polygon(P_(pts), fill=0)
eq = eq.filter(ImageFilter.GaussianBlur(6))
EQ = np.asarray(eq, dtype=np.float32) / 255.0


def sample_eq(lon, lat):
    """Bilinear sample of the land mask; lon/lat arrays in degrees."""
    x = (np.mod(lon + 180.0, 360.0)) / 360.0 * EQW - 0.5
    y = (90.0 - lat) / 180.0 * EQH - 0.5
    x0 = np.floor(x).astype(int)
    y0 = np.clip(np.floor(y).astype(int), 0, EQH - 2)
    fx = x - x0
    fy = np.clip(y - y0, 0, 1)
    x0m = np.mod(x0, EQW)
    x1m = np.mod(x0 + 1, EQW)
    a = EQ[y0, x0m] * (1 - fx) + EQ[y0, x1m] * fx
    b = EQ[y0 + 1, x0m] * (1 - fx) + EQ[y0 + 1, x1m] * fx
    return a * (1 - fy) + b * fy


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- texture: 2 periods wide, orthographic rows
TW, TH = 2 * P, 2 * RT
u = np.arange(TW, dtype=np.float32) + 0.5
v = np.arange(TH, dtype=np.float32) + 0.5
lon_u = L0 + (u - 1.5 * P) / P * 360.0
lat_v = np.degrees(np.arcsin(np.clip((RT - v) / RT, -1, 1)))
LON, LAT = np.meshgrid(lon_u, lat_v)
land = sample_eq(LON, LAT)
land = np.clip((land - 0.35) / 0.3, 0, 1)  # crisp but antialiased coastline after blur
polar = 1.0 - 0.55 * smooth(62, 86, np.abs(LAT))
alpha = land * polar
# Opaque: the ocean is baked in, so overlapping strips in the app can never show a seam.
OCEAN = (13, 17, 23)
a3 = (alpha * (225 / 255.0))[..., None]
tex = np.array(OCEAN, dtype=np.float32) * (1 - a3) + np.array(LAND_RGB, dtype=np.float32) * a3
Image.fromarray(np.round(tex).astype(np.uint8), 'RGB').save(os.path.join(OUT, 'globe-land.png'), optimize=True)

# ---------------------------------------------------------------- static lighting overlay
SCALE_SHADE = 1.12
SS = int(round(2 * RT * SCALE_SHADE))  # 573
if SS % 2 == 0:
    SS += 1
c = (SS - 1) / 2
yy, xx = np.mgrid[0:SS, 0:SS].astype(np.float32)
X = (xx - c) / RT  # unit = globe radius, y down
Y = (yy - c) / RT
R2 = np.sqrt(X * X + Y * Y)
inside = R2 <= 1.0
# light from the upper right, like the artwork: night side lower-left, glossy rim upper-right
lx, ly = 0.06, -0.92
lz = math.sqrt(max(0.0, 1 - lx * lx - ly * ly))
Z = np.sqrt(np.clip(1 - R2 * R2, 0, 1))
ndl = np.clip(X * lx + Y * ly + Z * lz, -1, 1)
night = 1 - smooth(-0.15, 0.80, ndl)  # 0 lit .. 1 dark
limb = np.clip(R2, 0, 1) ** 5
dark = 1 - (1 - 0.94 * night) * (1 - 0.5 * limb)
gloss_ang = np.degrees(np.arctan2(-Y, X))  # 0 = right, 90 = up
rim_band = smooth(0.86, 0.995, R2) * (1 - smooth(0.995, 1.0, R2))
gloss = rim_band * smooth(-15, 25, gloss_ang) * (1 - smooth(70, 120, gloss_ang)) * 0.55
spec = np.exp(-(((X - 0.38) ** 2) / 0.05 + ((Y + 0.52) ** 2) / 0.02)) * 0.10
light = np.clip(gloss + spec, 0, 1)
def over(dst, rgb, a):
    """Premultiplied 'over': dst is (H,W,4) premultiplied float, rgb 0..255, a 0..1 array."""
    a = np.clip(a, 0, 1)[..., None]
    src = np.concatenate([np.array(rgb, dtype=np.float32) * a, a], -1)
    return src + dst * (1 - a)


pm = np.zeros((SS, SS, 4), dtype=np.float32)
pm = over(pm, (2, 3, 6), np.where(inside, dark, 0))
pm = over(pm, (236, 242, 250), np.where(inside, light, 0))
edge = np.exp(-((R2 - 1.0) * RT / 1.1) ** 2)
rim_strength = 0.25 + 0.55 * smooth(-40, 60, gloss_ang) * (1 - smooth(110, 200, gloss_ang))
atm = np.exp(-np.clip(R2 - 1.0, 0, None) * RT / 5.5) * (R2 > 1.0) * 0.16
pm = over(pm, (120, 170, 235), atm)
pm = over(pm, (205, 212, 222), edge * rim_strength * 0.65)
alpha_o = pm[..., 3]
rgb_o = np.where(alpha_o[..., None] > 1e-5, pm[..., :3] / np.maximum(alpha_o[..., None], 1e-5), 0)
shade = Image.fromarray(np.dstack([np.clip(rgb_o, 0, 255), np.clip(alpha_o * 255, 0, 255)]).round().astype(np.uint8), 'RGBA')
shade.save(os.path.join(OUT, 'globe-shade.png'), optimize=True)

print('texture', TW, TH, os.path.getsize(os.path.join(OUT, 'globe-land.png')) // 1024, 'KB;', 'shade', SS, os.path.getsize(os.path.join(OUT, 'globe-shade.png')) // 1024, 'KB')


# ---------------------------------------------------------------- render one globe frame (what the app draws at spin=0)
def render_globe(rpx, spin=0.0, tilt=TILT):
    """Globe of radius rpx (px) as RGBA, emulating SpinningGlobe: x = R sin(lambda) per column, rows = y, then tilt."""
    texa = np.asarray(Image.open(os.path.join(OUT, 'globe-land.png')).convert('RGB'), dtype=np.float32)
    size = int(math.ceil(2 * rpx * SCALE_SHADE)) | 1
    cc = (size - 1) / 2
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    # undo the tilt (content is rotated by -tilt on screen => sample at +tilt)
    t = math.radians(tilt)
    dx, dy = (xx - cc), (yy - cc)
    xr = dx * math.cos(t) - dy * math.sin(t)
    yr = dx * math.sin(t) + dy * math.cos(t)
    xs, ys = xr / rpx, yr / rpx
    inside = (dx * dx + dy * dy) <= rpx * rpx
    lam = np.arcsin(np.clip(xs, -1, 1))
    uu = 1.5 * P + RT * lam - spin * P  # texture px
    vv = RT + ys * RT
    ui = np.clip(np.round(uu).astype(int), 0, TW - 1)
    vi = np.clip(np.round(vv).astype(int), 0, TH - 1)
    img = np.zeros((size, size, 4), dtype=np.float32)
    img[..., :3] = texa[vi, ui]
    img[..., 3] = inside.astype(np.float32)
    sh = Image.open(os.path.join(OUT, 'globe-shade.png')).convert('RGBA').resize((size, size), Image.LANCZOS)
    base = Image.fromarray(np.dstack([img[..., :3], img[..., 3] * 255]).round().astype(np.uint8), 'RGBA')
    base.alpha_composite(sh)
    return base


def bilinear(img, x, y):
    """img (H,W,C) float; x, y float arrays in px (pixel centres at i+0.5). Outside -> 0."""
    h, w = img.shape[:2]
    xf, yf = x - 0.5, y - 0.5
    x0, y0 = np.floor(xf).astype(int), np.floor(yf).astype(int)
    fx, fy = (xf - x0)[..., None], (yf - y0)[..., None]
    def at(xx, yy):
        ok = (xx >= 0) & (xx < w) & (yy >= 0) & (yy < h)
        v = img[np.clip(yy, 0, h - 1), np.clip(xx, 0, w - 1)]
        return v * ok[..., None]
    return (at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy)
            + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy)


def render_split(canvas, rpx, gap=GAP_R, spin=0.0, tilt=TILT, ss=2):
    """RGBA canvas x canvas: globe of radius rpx centred, as two hemispheres moved apart by gap*R along the tilted
    equator — exactly what SpinningGlobe draws with merge = 0."""
    texa = np.asarray(Image.open(os.path.join(OUT, 'globe-land.png')).convert('RGB'), dtype=np.float32) / 255.0
    shade_src = Image.open(os.path.join(OUT, 'globe-shade.png')).convert('RGBA')
    n = canvas * ss
    R = rpx * ss
    box = 2 * R * SCALE_SHADE
    sh = np.asarray(shade_src.resize((int(round(box)), int(round(box))), Image.LANCZOS), dtype=np.float32) / 255.0
    sh[..., :3] *= sh[..., 3:4]  # premultiply
    t = math.radians(tilt)
    ex, ey = math.cos(t), -math.sin(t)  # tilted x axis on screen (y down)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) + 0.5
    out = np.zeros((n, n, 4), dtype=np.float32)  # premultiplied
    for side in (-1, 1):
        cx = xx - n / 2 - side * (gap / 2) * R * ex
        cy = yy - n / 2 - side * (gap / 2) * R * ey
        xr = cx * math.cos(t) - cy * math.sin(t)
        yr = cx * math.sin(t) + cy * math.cos(t)
        mine = (xr < 0) if side < 0 else (xr >= 0)
        disc = mine & (xr * xr + yr * yr <= R * R)
        lam = np.arcsin(np.clip(xr / R, -1, 1))
        uu = 1.5 * P + RT * lam - spin * P
        vv = RT + yr / R * RT
        rgb = bilinear(texa, uu, vv)
        layer = np.zeros_like(out)
        layer[..., :3] = rgb * disc[..., None]
        layer[..., 3] = disc
        s_px = bilinear(sh, cx + box / 2, cy + box / 2) * mine[..., None]
        layer = s_px + layer * (1 - s_px[..., 3:4])
        out = layer + out * (1 - layer[..., 3:4])
    a = out[..., 3:4]
    rgb = np.where(a > 1e-6, out[..., :3] / np.maximum(a, 1e-6), 0) * 255
    img = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a * 255, 0, 255)]).round().astype(np.uint8), 'RGBA')
    return img.resize((canvas, canvas), Image.LANCZOS)


NATIVE_R_DP = 78  # keep in step with NATIVE_R in src/screens/IntroSplash.tsx
ICON_PX, ICON_DP = 768, 192  # assets/splash-icon.png is drawn 192 dp wide (app.json imageWidth)


if __name__ == '__main__':
    icon = render_split(ICON_PX, NATIVE_R_DP * ICON_PX / ICON_DP)
    icon.save(os.path.join(APP, 'assets', 'splash-icon.png'), optimize=True)
    bgi = Image.new('RGBA', icon.size, (5, 7, 10, 255))
    bgi.alpha_composite(icon)
    if os.path.isdir('/tmp/v'):
        bgi.convert('RGB').save('/tmp/v/splash_icon_preview.jpg', quality=90)
    print('splash-icon', icon.size, icon.getbbox())
    if os.path.isdir('/tmp/v'):  # preview sheets for a quick look (optional)
        g = render_globe(220)
        bg = Image.new('RGBA', g.size, (5, 7, 10, 255))
        bg.alpha_composite(g)
        bg.convert('RGB').save('/tmp/v/globe_frame0.jpg', quality=88)
        frames = [render_globe(150, spin=s) for s in (0.0, 0.04, 0.08, 0.12)]
        W = sum(f.width for f in frames) + 10 * 5
        sheet = Image.new('RGB', (W, frames[0].height + 20), (40, 40, 40))
        x = 10
        for f in frames:
            b = Image.new('RGBA', f.size, (5, 7, 10, 255))
            b.alpha_composite(f)
            sheet.paste(b.convert('RGB'), (x, 10))
            x += f.width + 10
        sheet.save('/tmp/v/globe_frames.jpg', quality=85)
    print('ok')
