"""
Fetch the makers' photos named in sources.json and cut them into the layers the app's photo view
uses. Run from the repository's root:

    python3 -m venv .venv && .venv/bin/pip install -r tools/photos/requirements.txt
    .venv/bin/python tools/photos/build.py

It needs the makers' sites to be reachable. Photos are kept in .cache/photos and the cut layers go
to apps/web/public/real: both are ignored by git, because the photos are the makers' property.
A sheet of each bike on each wheelset is written to .cache/photos/sheets, to be looked at before
anything is shown to anyone.
"""
import hashlib
import json
import os
import subprocess
import sys
import time

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import layers as L  # noqa: E402

CACHE = os.path.join(ROOT, '.cache', 'photos')
OUT = os.path.join(ROOT, 'apps', 'web', 'public', 'real')
SHEETS = os.path.join(CACHE, 'sheets')
BIKE_WIDTH = 2400   # pixels across a bike's layer in the app
WHEEL_SIZE = 1100   # pixels across a wheel's
CARD_SIZE = 480     # and across the smaller one it stands in the row of wheels as


def fetch(url):
    """A maker's file, from the cache or the maker's site. One request every few seconds: these are shops, not servers for us."""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, hashlib.sha256(url.encode()).hexdigest()[:20])
    if not os.path.exists(path) or os.path.getsize(path) < 1000:
        time.sleep(4)
        done = subprocess.run(['curl', '-sS', '-L', '-m', '120', '-o', path, '-w', '%{http_code}', url], capture_output=True, text=True)
        if done.stdout.strip() != '200' or os.path.getsize(path) < 1000:
            raise SystemExit('could not fetch %s: %s %s' % (url, done.stdout, done.stderr.strip()))
    return path


def shrink(bgra, scale):
    """Smaller, without a fringe: colour is weighed by how solid each pixel is."""
    f = bgra.astype(np.float32)
    a = f[:, :, 3:4] / 255
    pre = np.dstack([f[:, :, :3] * a, f[:, :, 3:4]])
    size = (int(round(bgra.shape[1] * scale)), int(round(bgra.shape[0] * scale)))
    small = cv2.resize(pre, size, interpolation=cv2.INTER_AREA)
    a2 = np.maximum(small[:, :, 3:4] / 255, 1e-4)
    return np.dstack([np.clip(small[:, :, :3] / a2, 0, 255), small[:, :, 3:4]]).round().astype(np.uint8)


def over(canvas, layer):
    a = layer[:, :, 3:4].astype(np.float32) / 255
    return canvas * (1 - a) + layer[:, :, :3].astype(np.float32) * a


def place(wheel, meta, bike_wheel, squash, shape, depth_mm=None, turn=0.0):
    """A wheel's picture laid where a bike's wheel is: turned, sized, flattened as the photo is, and moved."""
    s = L.wheel_scale(bike_wheel, meta, depth_mm)
    t = np.deg2rad(turn)
    c, sn = np.cos(t) * s, np.sin(t) * s
    M = np.array([[c, sn, 0.0], [-sn * squash, c * squash, 0.0]])
    M[:, 2] = np.array([bike_wheel['cx'], bike_wheel['cy']]) - M[:, :2] @ np.array([meta['cx'], meta['cy']])
    return cv2.warpAffine(wheel, M, (shape[1], shape[0]), flags=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)


def main():
    src = json.load(open(os.path.join(HERE, 'sources.json')))
    only = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(SHEETS, exist_ok=True)
    manifest = {'readOn': src['readOn'], 'bikes': {}, 'wheels': {}}
    if only and os.path.exists(os.path.join(OUT, 'manifest.json')):
        manifest = json.load(open(os.path.join(OUT, 'manifest.json')))  # named bikes only: keep the rest
    bikes, wheels = {}, {}

    for w in src['wheels']:
        if only and w['id'] not in only:
            continue
        entry = {'maker': w['maker'], 'page': w['page']}
        for side in ('rear', 'front'):
            url = w.get(side) or w['both']
            cut, meta = L.cut_wheel(fetch(url), w.get('hints'))
            scale = WHEEL_SIZE / meta['size']
            small = shrink(cut, scale)
            name = 'wheel-%s-%s.webp' % (w['id'], side if w.get(side) else 'both')
            cv2.imwrite(os.path.join(OUT, name), small, [cv2.IMWRITE_WEBP_QUALITY, 90])
            entry[side] = {
                'image': name, 'size': small.shape[0],
                'cx': round(meta['cx'] * scale, 2), 'cy': round(meta['cy'] * scale, 2),
                'rimOut': round(meta['rimOut'] * scale, 2), 'rimIn': round(meta['rimIn'] * scale, 2),
                'depthAsShotMm': round(meta['depthAsShotMm'], 1),
            }
            wheels.setdefault(w['id'], {})[side] = (small, entry[side])
            print('wheel %-22s %-5s rim as shot %.1f mm deep' % (w['id'], side, meta['depthAsShotMm'])
                  + (', its brake disc taken off behind %d spokes' % meta['discOff'] if meta['discOff'] else ''))
        card = 'card-%s.webp' % w['id']
        rear = wheels[w['id']]['rear'][0]
        cv2.imwrite(os.path.join(OUT, card), shrink(rear, CARD_SIZE / rear.shape[0]), [cv2.IMWRITE_WEBP_QUALITY, 86])
        entry['card'] = card
        manifest['wheels'][w['id']] = entry

    for b in src['bikes']:
        if only and b['id'] not in only:
            continue
        hints = {'stockTyreMm': b['stockTyreMm'], 'wheelbasesMm': list(b['sizes'].values())}
        if b.get('size'):
            hints['wheelbaseMm'] = b['sizes'][b['size']]
        hints.update(b.get('hints', {}))
        cut, stock, skin, meta = L.cut_bike(fetch(b['image']), hints)
        scale = BIKE_WIDTH / meta['width']
        small = shrink(cut, scale)
        name = 'bike-%s.webp' % b['id']
        cv2.imwrite(os.path.join(OUT, name), small, [cv2.IMWRITE_WEBP_QUALITY, 90])
        stock_name = 'bike-%s-stock.webp' % b['id']
        cv2.imwrite(os.path.join(OUT, stock_name), shrink(stock, scale), [cv2.IMWRITE_WEBP_QUALITY, 90])
        skin_name = 'bike-%s-skin.webp' % b['id']
        cv2.imwrite(os.path.join(OUT, skin_name), shrink(skin, scale), [cv2.IMWRITE_WEBP_QUALITY, 92])
        size = next((k for k, v in b['sizes'].items() if v == meta['chartWheelbaseMm']), None)
        entry = {
            'maker': b['maker'], 'shows': b['shows'], 'page': b['page'], 'image': name, 'stock': stock_name, 'skin': skin_name,
            'width': small.shape[1], 'height': small.shape[0], 'squash': round(meta['squash'], 5),
            'pxPerMm': round(meta['pxPerMm'] * scale, 5), 'wheelbaseMm': round(meta['wheelbaseMm'], 1),
            'size': size, 'sizeNote': b.get('sizeNote'), 'scaleFrom': meta['wheels'][0]['edgeHow'], 'wheels': {},
        }
        for side, w in zip(('rear', 'front'), meta['wheels']):
            entry['wheels'][side] = {
                'cx': round(w['cx'] * scale, 2), 'cy': round(w['cy'] * scale, 2),
                'rimIn': round(w['rimIn'] * scale, 2), 'rimEdge': round(w['rimEdge'] * scale, 2),
                'cutMost': round(w['cutMost'] * scale, 2), 'tyre': round(w['tyre']['r'] * scale, 2),
                'depthMm': round(w['rimDepthMm'], 1), 'tyreHeightMm': round(w['tyreHeightMm'], 1),
            }
        manifest['bikes'][b['id']] = entry
        bikes[b['id']] = (small, entry)
        print('bike  %-22s size %s, wheelbase %.1f mm, rims %.1f / %.1f mm deep, tyres %.1f mm above the rim; scale %s' % (
            b['id'], size, meta['wheelbaseMm'], meta['wheels'][0]['rimDepthMm'], meta['wheels'][1]['rimDepthMm'], meta['wheels'][0]['tyreHeightMm'], meta['wheels'][0]['edgeHow']))

    json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)

    # Every bike on every wheelset, to be looked at.
    for bike_id, (bike, entry) in bikes.items():
        tiles = []
        for wheel_id, sides in [(None, None)] + list(wheels.items()):
            canvas = np.zeros(bike.shape[:2] + (3,), np.float32)
            canvas[:] = (232, 236, 236)
            if sides:
                for side in ('rear', 'front'):
                    img, meta = sides[side]
                    canvas = over(canvas, place(img, meta, entry['wheels'][side], entry['squash'], bike.shape))
                canvas = over(canvas, bike)
                label = wheel_id
            else:
                canvas = over(canvas, bike)
                label = 'wheels lifted out'
            tile = cv2.resize(canvas.round().astype(np.uint8), (1200, int(1200 * bike.shape[0] / bike.shape[1])), interpolation=cv2.INTER_AREA)
            cv2.putText(tile, '%s / %s' % (bike_id, label), (24, 40), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (40, 40, 40), 2, cv2.LINE_AA)
            tiles.append(tile)
            if sides:
                cv2.imwrite(os.path.join(SHEETS, '%s--%s.jpg' % (bike_id, wheel_id)), tile, [cv2.IMWRITE_JPEG_QUALITY, 90])
        cv2.imwrite(os.path.join(SHEETS, '%s.jpg' % bike_id), np.vstack(tiles), [cv2.IMWRITE_JPEG_QUALITY, 86])
    print('wrote', os.path.join(OUT, 'manifest.json'), 'and sheets to', SHEETS)


if __name__ == '__main__':
    main()
