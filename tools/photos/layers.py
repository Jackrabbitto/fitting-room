"""
Cut a maker's studio photo of a bike into layers, and a maker's photo of a wheel into a wheel
that can be dropped in behind the bike's frame.

  bike:  a cut-out photo (transparent background), drive side.
         -> the bike with its rims and spokes lifted out (frame, drivetrain, tyres stay)
         -> where its wheels are, in pixels
  wheel: a straight-on photo on a white background, no tyre.
         -> the wheel on a transparent background
         -> its centre and rim radii, in pixels

Everything is measured from the photos themselves: the wheel is its own ruler.

Two things about studio photos shape the method. The camera often looks down on the bike by a
few degrees, so wheels are a little flatter than round: that flattening ("squash") is measured
and undone before anything is fitted. And the camera stands only a couple of metres off, so the
near face of a rim is seen slightly from the side: the line where rim meets tyre is a circle of
its own, a few millimetres off the wheel's centre.
"""
import cv2
import numpy as np

RIM_EDGE_MM = 317.0  # where rim meets tyre: 311 mm bead seat plus about 6 mm of flange


# ---------------------------------------------------------------------------------------------
# Fitting

def fit_circle(px, py, start=None):
    """Least squares, thrown-out points and all: the worst are dropped, and it is fitted again."""
    keep = np.ones(len(px), bool) if start is None else start.copy()
    cx = cy = r = 0.0
    for _ in range(10):
        x, y = px[keep], py[keep]
        M = np.c_[2 * x, 2 * y, np.ones(len(x))]
        (cx, cy, c), *_ = np.linalg.lstsq(M, x * x + y * y, rcond=None)
        r = np.sqrt(c + cx * cx + cy * cy)
        d = np.abs(np.hypot(px - cx, py - cy) - r)
        keep = d < max(1.0, 2.5 * np.median(d[keep]))
    return float(cx), float(cy), float(r), int(keep.sum())


def fit_flat_circle(px, py):
    """An ellipse with level axes: its centre, half-width and half-height."""
    keep = np.ones(len(px), bool)
    for _ in range(10):
        x, y = px[keep], py[keep]
        (A, B, C, D), *_ = np.linalg.lstsq(np.c_[x * x, y * y, x, y], np.ones(len(x)), rcond=None)
        cx, cy = -C / (2 * A), -D / (2 * B)
        k = 1 + C * C / (4 * A) + D * D / (4 * B)
        a, b = np.sqrt(k / A), np.sqrt(k / B)
        t = np.arctan2((py - cy) / b, (px - cx) / a)
        res = np.abs(np.hypot(px - cx, py - cy) - np.hypot(a * np.cos(t), b * np.sin(t)))
        keep = res < max(1.0, 2.5 * np.median(res[keep]))
    return float(cx), float(cy), float(a), float(b), int(keep.sum()), float(np.median(res[keep]))


# ---------------------------------------------------------------------------------------------
# A photo seen through its squash. "True" coordinates are the photo's with the flattening undone:
# x as in the photo, y divided by the squash. Wheels are round there.

class Photo:
    def __init__(self, im, squash=1.0):
        self.im = im
        self.squash = squash
        self.H, self.W = im.shape[:2]

    def at(self, X, Y, what=None, nearest=False):
        """Sample the photo (or another picture of the same size) at true coordinates."""
        src = self.im if what is None else what
        return cv2.remap(src, X.astype(np.float32), (Y * self.squash).astype(np.float32),
                         cv2.INTER_NEAREST if nearest else cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

    def ray(self, cx, cy, t, rr, what):
        x = np.clip((cx + rr * np.sin(t)).round().astype(int), 0, self.W - 1)
        y = np.clip(((cy - rr * np.cos(t)) * self.squash).round().astype(int), 0, self.H - 1)
        return what[y, x]


def outline_points(photo, solid, cx, cy, R, outside_clear=30):
    """The first solid pixel on rays cast inward from outside a circle, where nothing stands outside it."""
    px, py = [], []
    for t in np.linspace(0, 2 * np.pi, 1440, endpoint=False):
        rr = np.arange(R * 1.2, R * 0.85, -0.5)
        run = photo.ray(cx, cy, t, rr, solid)
        if run[:outside_clear].any():
            continue
        hit = int(np.argmax(run))
        if run[hit]:
            px.append(cx + rr[hit] * np.sin(t)); py.append(cy - rr[hit] * np.cos(t))
    return np.array(px), np.array(py)


def rough_wheels(solid):
    """The two tyres of a cut-out bike, roughly, from the arcs nearest the ground. Rear first when the bike faces right."""
    H, W = solid.shape
    ys, xs = np.nonzero(solid)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    bottom = np.full(W, -1)
    for x in np.nonzero(solid.any(axis=0))[0]:
        bottom[x] = np.nonzero(solid[:, x])[0].max()
    out = []
    mid = (x0 + x1) // 2
    for lo, hi in ((x0, mid), (mid, x1)):
        c = np.arange(lo, hi)
        yb = bottom[lo:hi]
        ok = yb > y1 - 0.08 * (y1 - y0)
        cx, cy, R, _ = fit_circle(c[ok].astype(float), yb[ok].astype(float))
        out.append((cx, cy, R))
    return out


def measure_squash(im, solid, rough):
    """How much flatter than round the wheels are: the tyre outline that fits an ellipse best says."""
    flat = Photo(im, 1.0)
    best = None
    for cx, cy, R in rough:
        for _ in range(3):
            px, py = outline_points(flat, solid, cx, cy, R)
            ecx, ecy, a, b, n, miss = fit_flat_circle(px, py)
            cx, cy, R = ecx, ecy, (a + b) / 2
        share = n / max(1, len(px))
        if 0.94 < b / a < 1.03 and (best is None or share > best[1]):
            best = (b / a, share, miss)
    return best if best else (1.0, 0.0, 0.0)


def wave_basis(th, order):
    cols = [np.ones_like(th)]
    for k in range(1, order + 1):
        cols += [np.cos(k * th), np.sin(k * th)]
    return np.stack(cols, axis=-1)


def fit_wave(th, r, order=4):
    """
    A smooth closed curve, radius by angle, through the outermost of some points. The frame or a
    decal can only bring a point in, never out, so points well inside the curve are thrown out,
    again and again. Where a long stretch of the wheel gives no points (a black tyre on a black
    rim shows no line to find), the curve may not wave there: it falls back to a plain circle
    that need not share the wheel's centre.
    """
    def fit(order):
        B = wave_basis(th, order)
        ridge = np.diag([0.0] + [0.02 * k * k * len(th) / 100 for k in range(1, order + 1) for _ in (0, 1)])
        keep = r > np.percentile(r, 30)
        coef = None
        for _ in range(12):
            A = B[keep]
            coef = np.linalg.solve(A.T @ A + ridge, A.T @ r[keep])
            res = r - B @ coef
            spread = max(1.5, 2.5 * float(np.median(np.abs(res[keep]))))
            nxt = (res > -spread) & (res < 2 * spread)
            if (nxt == keep).all():
                break
            keep = nxt
        return coef, keep

    coef, keep = fit(order)
    # the widest stretch of the wheel with no point to go by
    seen = np.sort(th[keep])
    gaps = np.diff(np.concatenate([seen, seen[:1] + 2 * np.pi]))
    if order > 1 and (gaps.max() > np.deg2rad(40) or keep.sum() < 0.5 * len(th)):
        coef, keep = fit(1)
    return coef, int(keep.sum())


def edge_radius(ring, th):
    """How far out the rim meets the tyre, from the wheel's centre, along each direction."""
    wave = ring['edgeWave']
    r = wave_basis(np.asarray(th, dtype=np.float64), (len(wave) - 1) // 2) @ wave
    # never far from the rim's own edge, whatever the fit says where it had nothing to go by
    return np.clip(r, ring['rimEdge'] * 0.985, ring['rimEdge'] * 1.03)


def along(cx, cy, circle, th):
    """Distance from a point to a circle (cx, cy, r) along each direction th (clockwise from 12)."""
    ox, oy = cx - circle[0], cy - circle[1]
    ux, uy = np.sin(th), -np.cos(th)
    b = ox * ux + oy * uy
    return -b + np.sqrt(np.maximum(0, b * b - (ox * ox + oy * oy - circle[2] ** 2)))


def measure_wheel(photo, solid, rough, hints=None):
    """A wheel's three circles, in true coordinates: tyre outline, rim inner edge, and where rim meets tyre."""
    hints = hints or {}
    cx, cy, R = rough
    cy /= photo.squash
    alpha = photo.im[:, :, 3]

    # The tyre's outline.
    for _ in range(4):
        px, py = outline_points(photo, solid, cx, cy, R)
        d = np.hypot(px - cx, py - cy)
        near = np.abs(d - np.median(d)) < 0.02 * R
        cx, cy, R, n_tyre = fit_circle(px, py, near)
    tyre = (cx, cy, R)

    # The rim's inner edge: coming in from the rim, the first clear pixel. Spokes and the frame
    # are in the way at some angles; their points fall inside the circle and are thrown out.
    px, py = [], []
    for t in np.linspace(0, 2 * np.pi, 2880, endpoint=False):
        rr = np.arange(R * 0.9, R * 0.45, -0.5)
        run = photo.ray(cx, cy, t, rr, alpha) < 128
        hit = int(np.argmax(run))
        if run[hit] and hit > 4:
            px.append(cx + rr[hit] * np.sin(t)); py.append(cy - rr[hit] * np.cos(t))
    px, py = np.array(px), np.array(py)
    d = np.hypot(px - cx, py - cy)
    top = np.percentile(d, 80)
    rcx, rcy, r_in, n_in = fit_circle(px, py, np.abs(d - top) < 0.012 * R)

    # Where rim meets tyre: going outward from mid-rim along each ray, the first pixel that leaves
    # the rim's own colour and stays away from it.
    n_theta = 3600
    th = np.linspace(0, 2 * np.pi, n_theta, endpoint=False)
    rr = np.arange(0, int(R * 1.05), dtype=np.float64)
    P = photo.at(rcx + np.outer(rr, np.sin(th)), rcy - np.outer(rr, np.cos(th)))
    rgb = P[:, :, :3].astype(np.float32)
    lo, hi = int(r_in + 0.2 * (R - r_in)), int(r_in + 0.5 * (R - r_in))
    rim_colour = np.median(rgb[lo:hi].reshape(-1, 3), axis=0)
    dist = np.abs(rgb - rim_colour).max(axis=2)
    band = dist[int(r_in + 0.8 * (R - r_in)):int(R * 0.99)]
    unlike = float(np.median(band.max(axis=0)))  # how unlike the rim the tyre is, on the whole
    thr = hints.get('edgeAway', min(70.0, max(14.0, 0.4 * unlike)))
    away = dist > thr
    ex, ey, ez = [], [], []
    for j in range(0, n_theta, 2):
        col = away[hi:int(R * 1.02), j]
        c = np.convolve(col.astype(np.int32), np.ones(4, np.int32), 'valid')
        k = np.nonzero(c == 4)[0]
        if not len(k) or k[0] < 45:  # at once means a decal or the frame sits here
            continue
        strong = hi + int(k[0])
        # The tyre's bead shows as a thin strip of its own before the sidewall proper, wider where
        # the camera sees over the tyre. The sidewall's start is the line to cut along: all of
        # the rim lies inside it. The rim itself ends where the ray first leaves the colour the
        # rim has just here, and that is the radius the ruler goes by.
        here = np.median(rgb[strong - 40:strong - 15, j], axis=0)
        near = np.abs(rgb[strong - 14:strong, j] - here).max(axis=1) > 12
        r = strong
        for q in range(len(near) - 1):
            if near[q] and near[q + 1]:
                r = strong - 14 + q
                break
        ex.append(th[j]); ey.append(float(strong)); ez.append(float(r))
    eth, e_strong, e_rim = np.array(ex), np.array(ey), np.array(ez)
    found = None
    if unlike >= hints.get('plainBelow', 45.0) and len(eth) >= 0.5 * (n_theta / 2):
        wave, n_edge = fit_wave(eth, e_strong)
        order = (len(wave) - 1) // 2
        agree = np.abs(e_strong - wave_basis(eth, order) @ wave) < 3
        if agree.mean() > 0.7:
            # the line to cut along, and the rim's own edge by the rays that agree with it
            found = {'wave': wave, 'rimEdge': float(np.median(e_rim[agree])) - 0.5, 'rays': [int(agree.sum()), len(eth)]}
    return {'cx': rcx, 'cy': rcy, 'rimIn': r_in, 'tyre': tyre, 'edgeFound': found,
            'fitted': {'tyre': n_tyre, 'rimIn': [n_in, len(px)], 'unlike': round(unlike, 1), 'edgeRays': len(eth)}}


def settle_edges(rings, hints):
    """
    Where rim meets tyre on both wheels, and so the photo's scale. In order of trust:
    the maker's own wheelbase for the bike (its hubs are sure, so the chart sets the scale and
    the rim's edge follows at 317 mm); else the edge as found in the photo (a tan sidewall on a
    dark rim shows it plainly); else the tyre's outline less the height such a tyre stands.
    The line to cut along is the found one where it agrees, else a circle at the edge.
    """
    stock = hints.get('stockTyreMm', 28.0)
    height = hints.get('tyreHeightMm', 0.97 * stock - 6.0)
    by_outline = [r['tyre'][2] * RIM_EDGE_MM / (RIM_EDGE_MM + height) for r in rings]
    found = [r['edgeFound']['rimEdge'] if r['edgeFound'] else None for r in rings]
    rough = [f if f else o for f, o in zip(found, by_outline)]
    how = ['found in the photo' if f else 'from the tyre outline' for f in found]
    edges = rough
    chart = hints.get('wheelbasesMm')
    if 'wheelbaseMm' in hints:  # the size in the photo is known: no need to tell it from the chart
        chart = [hints['wheelbaseMm']]
    picked = None
    if chart:
        base_px = float(np.hypot(rings[1]['cx'] - rings[0]['cx'], rings[1]['cy'] - rings[0]['cy']))
        rough_mm = base_px / (np.mean(rough) / RIM_EDGE_MM)
        picked = min(chart, key=lambda mm: abs(mm - rough_mm))
        if abs(picked - rough_mm) / picked < 0.03:
            edge = RIM_EDGE_MM * base_px / picked
            edges = [edge, edge]
            how = ['from the chart wheelbase of %g mm (photo alone read %.0f)' % (picked, rough_mm)] * 2
        else:
            picked = None
    for r, edge, f, h in zip(rings, edges, found, how):
        r['rimEdge'] = float(edge)
        r['edgeHow'] = h
        wave = r['edgeFound']['wave'] if r['edgeFound'] else None
        if wave is not None and abs(f - edge) / edge < 0.012:
            r['edgeWave'] = wave
        else:
            r['edgeWave'] = np.array([edge + 1.0])
        th = np.linspace(0, 2 * np.pi, 720, endpoint=False)
        round_the_wheel = edge_radius(r, th)
        r['edgeMost'], r['edgeLeast'] = float(round_the_wheel.max()), float(round_the_wheel.min())
    return picked


def rectify(photo, what, ring, n_theta, beyond_px, nearest=False):
    """
    Unroll a wheel so that each of its parts is a straight band: rows run outward from the hub,
    first in pixels to the rim's inner edge, then across the rim (its inner edge to where it meets
    the tyre), then across the tyre, then a margin beyond.
    """
    cx, cy = ring['cx'], ring['cy']
    th = np.linspace(0, 2 * np.pi, n_theta, endpoint=False)
    r_in = ring['rimIn']
    r_j = edge_radius(ring, th)
    r_t = along(cx, cy, ring['tyre'], th)
    n_s = int(r_in)
    n_r = int(round(float(np.mean(r_j)) - r_in))
    n_t = int(round(float(np.mean(r_t - r_j))))
    radius = np.concatenate([
        np.repeat(np.arange(n_s, dtype=np.float64)[:, None] * (r_in / n_s), n_theta, axis=1),
        r_in + ((np.arange(n_r) + 0.5) / n_r)[:, None] * (r_j[None, :] - r_in),
        r_j[None, :] + ((np.arange(n_t) + 0.5) / n_t)[:, None] * (r_t - r_j)[None, :],
        r_t[None, :] + np.arange(1, beyond_px + 1)[:, None],
    ])
    S = photo.at(cx + radius * np.sin(th)[None, :], cy - radius * np.cos(th)[None, :], what, nearest)
    bands = {'rim': n_s, 'tyre': n_s + n_r, 'beyond': n_s + n_r + n_t, 'end': radius.shape[0]}
    return S, bands


def unrectify(photo, K, ring, bands, n_theta):
    """Roll a strip made by `rectify` back up into the photo's own pixels, within the wheel's box."""
    cx, cy = ring['cx'], ring['cy']
    k = photo.squash
    reach = ring['tyre'][2] * 1.12 + 20
    x0, x1 = max(0, int(cx - reach)), min(photo.W, int(cx + reach) + 1)
    y0, y1 = max(0, int((cy - reach) * k)), min(photo.H, int((cy + reach) * k) + 1)
    gx, gy = np.meshgrid(np.arange(x0, x1, dtype=np.float64), np.arange(y0, y1, dtype=np.float64))
    dx, dy = gx - cx, gy / k - cy
    r = np.hypot(dx, dy)
    th = np.arctan2(dx, -dy) % (2 * np.pi)
    r_in = ring['rimIn']
    r_j = edge_radius(ring, th)
    r_t = along(cx, cy, ring['tyre'], th)
    n_s, n_r, n_t = bands['rim'], bands['tyre'] - bands['rim'], bands['beyond'] - bands['tyre']
    row = np.where(
        r < r_in, r * (n_s / r_in),
        np.where(
            r < r_j, n_s + (r - r_in) / (r_j - r_in) * n_r - 0.5,
            np.where(r < r_t, n_s + n_r + (r - r_j) / (r_t - r_j) * n_t - 0.5, n_s + n_r + n_t + (r - r_t) - 1),
        ),
    )
    Kw = np.concatenate([K, K[:, :1]], axis=1)
    out = cv2.remap(Kw, (th / (2 * np.pi) * n_theta).astype(np.float32), row.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return out, row < bands['end'] - 2, (x0, y0, x1, y1)


# ---------------------------------------------------------------------------------------------
# The bike

def cut_bike(path, hints=None, debug=None):
    """
    A maker's cut-out photo of a bike, with its rims and spokes lifted out. Returns that picture,
    the rims and spokes that were lifted out (both BGRA, the photo's own size), and the photo's
    measurements in its own pixels.
    """
    hints = hints or {}
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    H, W = im.shape[:2]
    solid = (im[:, :, 3] >= 200).astype(np.uint8)
    rough = rough_wheels(solid)
    squash, share, miss = measure_squash(im, solid, rough)
    squash = hints.get('squash', squash)
    photo = Photo(im, squash)
    keep_all = np.ones((H, W), np.float32)
    skin_all = np.ones((H, W), np.float32)   # the same, with the tyres gone too: what a 3D bike wears
    report = []
    n_theta = 6000
    rings = [measure_wheel(photo, solid, rough[i], hints) for i in range(2)]
    chart_size = settle_edges(rings, hints)
    for i in range(2):
        ring = rings[i]
        cx, cy = ring['cx'], ring['cy']
        r_in, r_j, R = ring['rimIn'], ring['rimEdge'], ring['tyre'][2]
        scale = r_j / RIM_EDGE_MM  # pixels per millimetre

        # Inside the rim, anything thicker than a spoke stands in front of the wheel: stays, fork,
        # chain, cassette, rotor. Worked out in the photo's own pixels, where a spoke is as thin
        # at the hub as at the rim.
        reach = int(R * 1.2)
        box = (max(0, int(cx - reach)), max(0, int((cy - reach) * squash)), min(W, int(cx + reach)), min(H, int((cy + reach) * squash)))
        local = solid[box[1]:box[3], box[0]:box[2]]
        k = int(round(2.0 * scale))  # a bladed spoke shows up to 3.5 mm wide; a chain's waist is 5 mm
        thick = cv2.morphologyEx(local, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1, 2 * k + 1)))
        thick = cv2.dilate(thick, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) & local
        thick_full = np.zeros((H, W), np.uint8)
        thick_full[box[1]:box[3], box[0]:box[2]] = thick * 255

        S, bands = rectify(photo, None, ring, n_theta, int(0.1 * R))
        T, _ = rectify(photo, thick_full, ring, n_theta, int(0.1 * R))
        thick_s = T > 127
        a = S[:, :, 3].astype(np.float32) / 255
        rgb = S[:, :, :3].astype(np.float32)
        solid_s = a > 0.8
        b_rim, b_tyre, b_beyond = bands['rim'], bands['tyre'], bands['beyond']
        e = max(4, int(round(2.5 * scale)))

        # On the rim and on the tyre, anything that is not the colour that band has at that depth
        # into it. A ring drawn a pixel or two out of true must not count, so nearby rows are tried.
        # A studio lights one side of a wheel more than the other, so the colour a band has at one
        # depth is not one colour all the way round: it is fitted as a slow swell round the wheel,
        # and what stands in front, being unlike it, is left out of the fit.
        ref_img = np.repeat(np.median(rgb, axis=1)[:, None, :], n_theta, axis=1)
        th_s = np.linspace(0, 2 * np.pi, n_theta, endpoint=False)
        swell = np.stack([np.ones(n_theta), np.cos(th_s), np.sin(th_s), np.cos(2 * th_s), np.sin(2 * th_s)], axis=1).astype(np.float32)
        step = 6  # every sixth ray is plenty to find a slow swell
        A = swell[::step]
        for row in range(b_rim, b_beyond):
            y = rgb[row, ::step]
            ok = solid_s[row, ::step] & (np.abs(y - ref_img[row, ::step]).max(axis=1) < 40)
            coef = None
            for _ in range(3):
                if ok.sum() < 40:
                    break
                coef, *_ = np.linalg.lstsq(A[ok], y[ok], rcond=None)
                ok = solid_s[row, ::step] & (np.abs(y - A @ coef).max(axis=1) < 14)
            if coef is not None:
                ref_img[row] = swell @ coef
        dev = np.full(rgb.shape[:2], 1e9, np.float32)
        for dr in range(-3, 4):
            dev = np.minimum(dev, np.abs(rgb - np.roll(ref_img, dr, axis=0)).max(axis=2))
        odd = (dev > hints.get('tau', 26.0)) & solid_s
        # The rim's two edges are never drawn to the pixel: its bevel at the inner edge and the
        # tyre's bead at the outer are not things standing in front. What crosses an edge is also
        # there a little further into the rim, so the edges take their answer from there.
        # On the tyre, a thing standing in front covers the tyre from bead to tread at that angle.
        # Lettering on a sidewall does not, and must not join a rim decal to the frame.
        across = odd[b_tyre:b_beyond].mean(axis=0) > 0.7
        across = cv2.dilate(across.astype(np.uint8)[None, :], np.ones((1, 9), np.uint8))[0] > 0
        odd[b_tyre:b_beyond] &= across[None, :]
        odd[b_rim:b_rim + e] = odd[b_rim + e:b_rim + 2 * e]
        # the outer edge holds the tyre's bead strip, up to twice as wide
        e2 = 2 * e
        odd[b_tyre - e2:b_tyre] &= across[None, :] | odd[b_tyre - 2 * e2:b_tyre - e2]

        r_hub = int(60 * scale)  # the hub and what bolts to it: cassette, rotor, axle ends

        # A stay, a fork blade or a chain crosses the whole wheel: it is thick just inside the rim
        # and solid just beyond the tyre, at about the same angle. Between those two sightings it
        # must cross the rim, even where it is the rim's own colour (a black fork on a black rim).
        crossing = np.zeros(odd.shape, bool)
        inner = thick_s[b_rim - 2 * e:b_rim - e].mean(axis=0) > 0.6
        # (well beyond the tyre: the shadow a tyre casts on the floor is a thin thing, a frame is not)
        outer = solid_s[b_beyond + 3:b_beyond + 3 + 4 * e].mean(axis=0) > 0.85

        def runs(mask):
            m = np.concatenate([mask, mask[:1]]).astype(np.int8)
            starts = list(np.nonzero(np.diff(m) == 1)[0] + 1)
            ends = list(np.nonzero(np.diff(m) == -1)[0] + 1)
            if mask[0] and mask[-1] and starts and ends:  # a run that crosses 12 o'clock
                ends = ends[1:] + [ends[0] + len(mask)]
            elif mask[0]:
                starts = [0] + starts
            return list(zip(starts, ends[:len(starts)]))

        reach = int(n_theta * 20 / 360)  # a member leans at most this far between rim and tyre
        outer_runs = runs(outer)
        for a0, a1 in runs(inner):
            if (a1 - a0) / n_theta * 2 * np.pi * r_in < 4 * scale:
                continue  # thinner than 4 mm at the rim: not a member
            mid = (a0 + a1) / 2
            near = [(o0, o1) for o0, o1 in outer_runs if min(abs((o0 + o1) / 2 - mid), n_theta - abs((o0 + o1) / 2 - mid)) < reach + (o1 - o0) / 2]
            if not near:
                continue
            o0, o1 = min(near, key=lambda o: abs((o[0] + o[1]) / 2 - mid))
            # the member's own stretch of what is solid beyond the tyre: no wider than twice itself
            width = a1 - a0
            c = float(np.clip(mid, o0 + width / 2, o1 - width / 2)) if o1 - o0 > width else (o0 + o1) / 2
            b0, b1 = c - min(width, (o1 - o0) / 2 + 0.0) if o1 - o0 > width else o0, c + min(width, (o1 - o0) / 2) if o1 - o0 > width else o1
            for row in range(b_rim - e, b_beyond + 3):
                t = (row - (b_rim - e)) / max(1, b_beyond + 3 - (b_rim - e))
                c0, c1 = int(round(a0 + (b0 - a0) * t)), int(round(a1 + (b1 - a1) * t))
                cols = np.arange(c0, c1) % n_theta
                crossing[row, cols] = True

        def in_front(odd_now):
            """What is joined to something surely not wheel, given what looks unlike the wheel."""
            cand = np.zeros(odd_now.shape, np.uint8)
            cand[:r_hub] = solid_s[:r_hub]
            cand[r_hub:b_rim] = thick_s[r_hub:b_rim]
            # just inside the rim, the rim's own inner edge can stray into these rows: what is really
            # in front is also there a little nearer the hub
            cand[b_rim - e:b_rim] &= thick_s[b_rim - 2 * e:b_rim - e]
            cand[b_rim:b_beyond] = odd_now[b_rim:b_beyond] | crossing[b_rim:b_beyond]
            cand[b_beyond:] = solid_s[b_beyond:]  # beyond the tyre, whatever is solid is not wheel
            cand = cv2.morphologyEx(cand, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
            cand[b_rim:b_beyond] = cv2.morphologyEx(cand[b_rim:b_beyond], cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
            # Keep only what is joined to something that is surely not wheel: the hub and what bolts
            # to it, or anything beyond the tyre. A rim decal or a valve is joined to neither and
            # goes with the rim.
            wrap = np.concatenate([cand, cand[:, :8]], axis=1)  # let regions join across 12 o'clock
            n, labels = cv2.connectedComponents(wrap, connectivity=8)
            labels_main = labels[:, :n_theta]
            parent = list(range(n))

            def root(x):
                while parent[x] != x:
                    parent[x] = parent[parent[x]]
                    x = parent[x]
                return x

            over, under = labels[:, n_theta:], labels[:, :8]
            both = (over > 0) & (under > 0)
            for l1, l2 in set(zip(over[both].tolist(), under[both].tolist())):
                parent[root(l1)] = root(l2)
            seeded = set()
            for zone in (labels_main[:r_hub], labels_main[b_beyond + 4:]):
                for l in np.unique(zone):
                    if l:
                        seeded.add(root(int(l)))
            is_front = np.array([l != 0 and root(l) in seeded for l in range(n)])
            return is_front[labels_main], cand

        front, cand = in_front(odd)

        # A rim's graphics repeat round the rim. Where a decal half hidden by the frame has a twin
        # in the clear, the twin says what the rim looks like here: a pixel like its twin is rim,
        # however unlike the bare rim it is. (A shadow on a decal is still the decal.)
        folds = hints.get('folds', [2])
        if folds:
            blur = cv2.GaussianBlur(rgb, (0, 0), 1.5)
            wheel_here = solid_s & ~front
            dev2 = dev.copy()
            for fold in folds:
                for j in range(1, fold):
                    shift = int(round(n_theta * j / fold))
                    twin = np.roll(blur, shift, axis=1)
                    twin_ok = np.roll(wheel_here, shift, axis=1)
                    d = np.abs(blur - twin).max(axis=2)
                    # a few pixels of slack along the rim: graphics are not laid on to the pixel
                    for slip in (-6, -3, 3, 6):
                        d = np.minimum(d, np.abs(blur - np.roll(twin, slip, axis=1)).max(axis=2))
                    dev2 = np.where(twin_ok, np.minimum(dev2, d), dev2)
            odd2 = odd.copy()
            odd2[b_rim:b_tyre] = (dev2[b_rim:b_tyre] > hints.get('tauTwin', 18.0)) & solid_s[b_rim:b_tyre] & odd[b_rim:b_tyre]
            front, cand = in_front(odd2)

        # Slivers: a thread of the old rim's edge clinging to a stay. Nothing that truly stands in
        # front of a rim is that thin, save a spoke, and spokes go with the wheel.
        band = slice(b_rim - 2 * e, b_tyre)
        thin = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (e + 2, e + 2))
        front = front.copy()
        front[band] = cv2.morphologyEx(front[band].astype(np.uint8), cv2.MORPH_OPEN, thin).astype(bool)

        # fill small holes inside what is kept (a glint on a black stay)
        ff = np.pad(front.astype(np.uint8), 1)
        n2, lab2, stats, _ = cv2.connectedComponentsWithStats((1 - ff).astype(np.uint8), connectivity=4)
        small = np.array([stats[l, cv2.CC_STAT_AREA] < (8 * scale) ** 2 for l in range(n2)])
        small[lab2[0, 0]] = False
        ff[small[lab2]] = 1
        front = ff[1:-1, 1:-1].astype(bool)

        # What to keep of the photo: inside the line where rim meets tyre, only what stands in
        # front. The tyre, and everything beyond it, stays.
        keep = np.ones(S.shape[:2], np.float32)
        keep[:b_tyre] = front[:b_tyre]
        keep = cv2.GaussianBlur(keep, (3, 3), 0.6)
        k_xy, inside, (bx0, by0, bx1, by1) = unrectify(photo, keep, ring, bands, n_theta)
        region = keep_all[by0:by1, bx0:bx1]
        region[inside] = np.minimum(region[inside], k_xy[inside])
        # For a 3D bike the tyres go as well, and only what crosses them stays: fork, stays, chain.
        bare = np.ones(S.shape[:2], np.float32)
        bare[:b_beyond + 3] = front[:b_beyond + 3]
        bare = cv2.GaussianBlur(bare, (3, 3), 0.6)
        b_xy, inside, _ = unrectify(photo, bare, ring, bands, n_theta)
        region = skin_all[by0:by1, bx0:bx1]
        region[inside] = np.minimum(region[inside], b_xy[inside])

        report.append({
            # the wheel's centre and the rim's inner edge, in the photo's pixels (radii across the photo)
            'cx': cx, 'cy': cy * squash, 'rimIn': r_in,
            # where rim meets tyre: the middle radius (the ruler), and the least and most round the wheel
            'rimEdge': r_j, 'cutLeast': ring['edgeLeast'], 'cutMost': ring['edgeMost'],
            'tyre': {'cx': ring['tyre'][0], 'cy': ring['tyre'][1] * squash, 'r': R},
            'pxPerMm': scale,
            'rimDepthMm': (r_j - r_in) / scale,
            'tyreHeightMm': (R - r_j) / scale,
            'fitted': ring['fitted'], 'edgeHow': ring['edgeHow'],
        })
        if debug:
            view = np.dstack([front * 255, cand * 120, np.zeros_like(cand)]).astype(np.uint8)
            cv2.imwrite(debug + '-front%d.png' % i, cv2.resize(view, (1800, 400), interpolation=cv2.INTER_AREA))

    out = im.copy()
    out[:, :, 3] = (im[:, :, 3].astype(np.float32) * keep_all).round().astype(np.uint8)
    # what was lifted out: the bike's own rims and spokes, to put back when no other wheel is chosen
    stock = im.copy()
    stock[:, :, 3] = (im[:, :, 3].astype(np.float32) * (1 - keep_all)).round().astype(np.uint8)
    # the bike with neither wheels nor the shadow it casts on the floor
    skin = im.copy()
    skin[:, :, 3] = (im[:, :, 3].astype(np.float32) * skin_all).round().astype(np.uint8)
    floor = int(min(r['tyre']['cy'] + r['tyre']['r'] * squash for r in report) - 0.035 * report[0]['tyre']['r'])
    skin[floor:, :, 3] = 0
    base = np.hypot(report[1]['cx'] - report[0]['cx'], (report[1]['cy'] - report[0]['cy']) / squash)
    px_per_mm = (report[0]['pxPerMm'] + report[1]['pxPerMm']) / 2
    meta = {'width': W, 'height': H, 'squash': squash, 'squashFit': [share, miss], 'chartWheelbaseMm': chart_size, 'wheels': report,
            'wheelbasePx': float(base), 'wheelbaseMm': float(base / px_per_mm), 'pxPerMm': px_per_mm}
    return out, stock, skin, meta


# ---------------------------------------------------------------------------------------------
# A wheel on its own

def backdrop(bgr, colour):
    """
    The backdrop's colour behind every pixel. A white one is white all over. A grey one is not quite
    even: it is lit from one side, and a retoucher may have left the gaps between two spokes a shade
    off, too little to see on the maker's page and plain to see on another photo. So each plain
    patch is taken to be backdrop of its own shade, and a pixel near none takes after the nearest.
    """
    if colour.min() >= 250:
        return np.broadcast_to(colour, bgr.shape)
    grey = cv2.GaussianBlur(bgr.mean(axis=2), (3, 3), 0)
    near = np.abs(bgr - colour).max(axis=2) < 34
    even = cv2.morphologyEx(grey, cv2.MORPH_GRADIENT, np.ones((3, 3))) < 5
    plain = cv2.erode((near & even).astype(np.uint8), np.ones((3, 3)))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(plain, connectivity=4)
    big = stats[:, cv2.CC_STAT_AREA] > plain.size * 2e-4
    big[0] = False
    labels = np.where(big[labels], labels, 0).astype(np.int32)
    out = np.empty_like(bgr)
    out[:] = colour
    if not big.any():
        return out
    # every pixel's nearest patch
    _, nearest = cv2.distanceTransformWithLabels((labels == 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    of = np.zeros(nearest.max() + 1, np.int32)
    of[nearest[labels > 0]] = labels[labels > 0]
    owner = of[nearest]
    for k in np.flatnonzero(big):
        mine = owner == k
        y, x = np.nonzero(mine)
        y0, y1, x0, x1 = y.min(), y.max() + 1, x.min(), x.max() + 1
        there = (labels[y0:y1, x0:x1] == k).astype(np.float32)
        size = (0, 0)
        weight = cv2.GaussianBlur(there, size, 20)
        shade = cv2.GaussianBlur(bgr[y0:y1, x0:x1] * there[..., None], size, 20) / np.maximum(weight, 1e-4)[..., None]
        usual = np.median(bgr[y0:y1, x0:x1][there > 0], axis=0)
        shade = np.where(weight[..., None] > 1e-3, shade, usual)
        box = out[y0:y1, x0:x1]
        box[mine[y0:y1, x0:x1]] = shade[mine[y0:y1, x0:x1]]
    return out


def without_disc(alpha, cx, cy, R, r_in):
    """
    Some wheels are photographed with a brake disc on, behind the spokes. The disc in the rider's own
    photo stays where it is, so this one has to go, or there would be two. Each spoke is found where
    it runs clear of the disc and followed straight in: between the hub and the disc's edge, only the
    spokes stay. Returns the wheel's alpha without the disc, and how many spokes were followed (none
    where there is no disc).
    """
    mm = R / RIM_EDGE_MM
    solid = alpha.astype(np.float32)
    def at(x, y):
        return cv2.remap(solid, np.float32(x), np.float32(y), cv2.INTER_LINEAR)
    turn = np.linspace(0, 2 * np.pi, 3600, endpoint=False)[None, :]
    rings = np.arange(0, 110)[:, None] * mm
    cover = at(cx + rings * np.cos(turn), cy + rings * np.sin(turn)).mean(axis=1)
    # Spokes cover a small share of a ring, and a disc nearly all of one, out past the solid hub. The
    # smallest disc is 140 mm across, and its pads run on the outer third of that.
    hub = next(r for r in range(12, 100) if cover[r] < 0.85)
    disc = [r for r in range(max(hub + 4, 45), 90) if cover[r] > 0.9]
    if not disc:
        return alpha, 0
    edge = next(r for r in range(disc[-1], 110) if cover[r] < 1.3 * np.median(cover[92:]))
    lo, hi = (edge + 3) * mm, 0.8 * r_in

    # Every line that passes near the hub: its direction, and how far from the hub's middle it passes.
    # Judged on a softened picture, so that a line down the middle of a spoke scores best.
    soft = cv2.GaussianBlur(solid, (0, 0), 1.2 * mm)
    out = np.linspace(lo, hi, 60)
    aim = np.linspace(0, 2 * np.pi, 5400, endpoint=False)
    off = np.arange(-hub - 6, hub + 6.1, 0.5) * mm
    score = np.zeros((len(off), len(aim)), np.float32)
    for i, d in enumerate(off):
        x = cx + np.outer(out, np.cos(aim)) - d * np.sin(aim)[None, :]
        y = cy + np.outer(out, np.sin(aim)) + d * np.cos(aim)[None, :]
        v = cv2.remap(soft, np.float32(x), np.float32(y), cv2.INTER_LINEAR)
        score[i] = v.mean(axis=0) + v.min(axis=0)     # all of the line lies on the spoke, not most of it
    spokes = []
    side = np.linspace(-7, 7, 281) * mm
    left = score.copy()
    while len(spokes) < 40:
        i, j = np.unravel_index(int(np.argmax(left)), left.shape)
        if left[i, j] < 0.62 * score.max():
            break
        d, a = off[i], aim[j]
        # its middle and its breadth at each distance, and the straight line through the middles
        for _ in range(3):
            ux, uy = np.cos(a), np.sin(a)
            run = at(cx + out[:, None] * ux - (d + side)[None, :] * uy, cy + out[:, None] * uy + (d + side)[None, :] * ux) > 0.5
            mid, wide, where = [], [], []
            for k in range(len(out)):
                n = len(side) // 2
                if not run[k, n]:
                    continue
                p = q = n
                while p > 0 and run[k, p - 1]:
                    p -= 1
                while q < len(side) - 1 and run[k, q + 1]:
                    q += 1
                mid.append((side[p] + side[q]) / 2)
                wide.append(side[q] - side[p])
                where.append(out[k])
            mid, wide, where = np.array(mid), np.array(wide), np.array(where)
            if len(mid) < 12:
                break
            alone = wide < 1.3 * np.median(wide)      # not where another spoke crosses it
            slope, shift = np.polyfit(where[alone], mid[alone], 1)
            d, a = d + shift, a + np.arctan(slope)
        left[i, j] = 0
        if len(mid) < 12:
            continue
        spokes.append((d, a, float(np.median(wide))))
        near = lambda r: np.abs(off[:, None] + r * np.sin(((aim - a + np.pi) % (2 * np.pi)) - np.pi)[None, :] - d) < 2.6 * mm
        ahead = (np.cos(aim - a) > 0)[None, :]
        left[near(lo) & near(hi) & ahead] = 0

    yy, xx = np.mgrid[0:alpha.shape[0], 0:alpha.shape[1]].astype(np.float32)
    dist = np.hypot(xx - cx, yy - cy)
    kept = np.zeros_like(solid)
    for d, a, wide in spokes:
        along = (xx - cx) * np.cos(a) + (yy - cy) * np.sin(a)
        across = np.abs((yy - cy) * np.cos(a) - (xx - cx) * np.sin(a) - d)
        kept = np.maximum(kept, np.clip(wide / 2 + 0.5 - across, 0, 1) * (along > 0))
    # The spokes found must be all there are: next to nothing of the wheel lies clear of them.
    ring = (dist > lo) & (dist < hi)
    missed = float(np.clip(solid - cv2.dilate(kept, np.ones((3, 3), np.uint8)), 0, 1)[ring].sum() / solid[ring].sum())
    if missed > 0.04:
        raise SystemExit('a brake disc, but only %d spokes followed: %.0f%% of them missed' % (len(spokes), 100 * missed))
    kept = np.maximum(kept, np.clip(hub * mm + 0.5 - dist, 0, 1))
    return np.where(dist < (edge + 1) * mm, np.minimum(solid, kept), solid), len(spokes)


def cut_wheel(path, hints=None):
    """
    A wheel photographed square-on, on a plain background or already cut out: lift it off its
    background and measure the rim. Returns the wheel (BGRA, cropped square about its centre) and
    its measurements in that picture's pixels.
    """
    hints = hints or {}
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im.ndim == 2:
        im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGR)
    H, W = im.shape[:2]
    cut_out = im.shape[2] == 4 and im[:, :, 3].min() < 128
    if cut_out:
        bgr = im[:, :, :3].astype(np.float32)
        away = im[:, :, 3].astype(np.float32)          # already cut out: its own alpha says what is wheel
        solid = (away >= 128).astype(np.uint8)
        alpha = away / 255
        colour = bgr
    else:
        bgr = im[:, :, :3].astype(np.float32)
        c = max(8, min(H, W) // 40)
        corners = np.concatenate([bgr[:c, :c].reshape(-1, 3), bgr[:c, -c:].reshape(-1, 3), bgr[-c:, :c].reshape(-1, 3), bgr[-c:, -c:].reshape(-1, 3)])
        ground = backdrop(bgr, np.median(corners, axis=0))
        away = np.abs(bgr - ground).max(axis=2)         # how far from the backdrop
        solid = (away > 40).astype(np.uint8)
        solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
        alpha = np.clip((away - 6.0) / 28.0, 0, 1)
        colour = None
    # the wheel is the biggest thing in the picture; a shadow on the floor under it is not wheel
    n, labels, stats, _ = cv2.connectedComponentsWithStats(solid, connectivity=8)
    biggest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    x0, y0, w0, h0 = stats[biggest, :4]
    cx, cy = x0 + w0 / 2, y0 + min(w0, h0) / 2      # a floor shadow can only add below: go by the top and sides
    R = w0 / 2
    photo = Photo(np.dstack([bgr.astype(np.uint8), solid * 255]), 1.0)
    for _ in range(4):
        px, py = outline_points(photo, solid, cx, cy, R, outside_clear=10)
        up = py < cy + 0.6 * R                        # leave the bottom out, where a shadow may sit
        d = np.hypot(px - cx, py - cy)
        cx, cy, R, n_out = fit_circle(px[up], py[up], np.abs(d[up] - np.median(d[up])) < 0.02 * R)
    # The rim's inner edge: going inward, the radius where the ring stops being solid most of the
    # way round. Logos and glints may be as bright as the backdrop, so "solid" is judged leniently.
    n_theta = 3600
    th = np.linspace(0, 2 * np.pi, n_theta, endpoint=False)
    rr = np.arange(0, int(R * 1.02), dtype=np.float64)
    there = (away > (128 if cut_out else 12)).astype(np.uint8)
    cover = photo.at(cx + np.outer(rr, np.sin(th)), cy - np.outer(rr, np.cos(th)), there, True).mean(axis=1)
    r_in = None
    for r in range(int(R * 0.97), int(R * 0.5), -1):
        if cover[r] < 0.5 and cover[r - 3] < 0.5:
            r_in = float(r) + 1.0
            break
    if 'rimIn' in hints:
        r_in = hints['rimIn'] * R

    yy, xx = np.mgrid[0:H, 0:W]
    dist = np.hypot(xx - cx, yy - cy)
    alpha = alpha.copy()
    alpha[(dist > r_in + 1.5) & (dist < R - 1.5)] = 1.0   # the rim is solid whatever its colour
    alpha[dist > R + 1.5] = 0.0                           # and nothing outside it is wheel
    alpha, spokes = without_disc(alpha, cx, cy, R, r_in)
    if colour is None:
        # take the backdrop back out of half-covered pixels, so edges do not carry its fringe
        a3 = np.maximum(alpha, 1e-3)[..., None]
        colour = np.clip((bgr - ground * (1 - a3)) / a3, 0, 255)
    out = np.dstack([colour, alpha * 255]).round().astype(np.uint8)
    half = int(R + 6)
    ox, oy = int(round(cx)) - half, int(round(cy)) - half
    crop = np.zeros((2 * half, 2 * half, 4), np.uint8)
    sx0, sy0, sx1, sy1 = max(0, ox), max(0, oy), min(W, ox + 2 * half), min(H, oy + 2 * half)
    crop[sy0 - oy:sy1 - oy, sx0 - ox:sx1 - ox] = out[sy0:sy1, sx0:sx1]
    meta = {'size': 2 * half, 'cx': cx - ox, 'cy': cy - oy, 'rimOut': R, 'rimIn': r_in,
            'depthAsShotMm': (R - r_in) / R * RIM_EDGE_MM, 'fitted': int(n_out), 'discOff': spokes}
    return crop, meta


def wheel_scale(bike_wheel, wheel, depth_mm=None):
    """
    How big to draw a wheel photo on a bike photo. Its rim must reach under the tyre all the way
    round. Where the maker's rim depth is known, the rim's inner edge is put where that depth says,
    so the depth seen is the published one; a photo taken close makes a rim look a little deeper.
    """
    cover = (bike_wheel['cutMost'] + 2.0) / wheel['rimOut']  # the cut line never strays far from the rim's edge
    if depth_mm is None:
        return cover
    by_depth = bike_wheel['rimEdge'] * (RIM_EDGE_MM - depth_mm) / RIM_EDGE_MM / wheel['rimIn']
    return max(cover, by_depth)
