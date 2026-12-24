"""The velvet curtains of the title screen: blue velvet with golden bees, fringe, a twisted cord and tassels.
Everything is computed here, no photos: the cloth is a height map of folds lit from the opening, the gold is drawn as SVG on top.
python3 tools/art/curtains.py [folder] (needs numpy, rsvg-convert and ImageMagick); writes src/assets/tent/*.webp"""
import math, random, subprocess, sys
import numpy as np

OUT = sys.argv[1] if len(sys.argv) > 1 else 'src/assets/tent'
SS = 2  # drawn twice as big, then shrunk
GOLD = ['#5e3c0c', '#8a5d17', '#b07c22', '#cf9c38', '#e6bd5c', '#f7df93']


def noise(h, w, cells_y, cells_x, seed):
    """soft random waves from -1 to 1"""
    grid = np.random.default_rng(seed).uniform(-1, 1, (cells_y + 2, cells_x + 2))
    y, x = np.linspace(0, cells_y, h), np.linspace(0, cells_x, w)
    yi, xi = y.astype(int), x.astype(int)
    ease = lambda t: t * t * (3 - 2 * t)
    fy, fx = ease(y - yi)[:, None], ease(x - xi)[None, :]
    a, b = grid[np.ix_(yi, xi)], grid[np.ix_(yi, xi + 1)]
    c, d = grid[np.ix_(yi + 1, xi)], grid[np.ix_(yi + 1, xi + 1)]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def normals(h):
    hy, hx = np.gradient(h)
    n = np.sqrt(hx * hx + hy * hy + 1)
    return -hx / n, -hy / n, 1 / n


def ramp(t, stops):
    t = np.clip(t, 0, 1)
    at = [s[0] for s in stops]
    return np.stack([np.interp(t, at, [int(s[1][i:i + 2], 16) for s in stops]) for i in (1, 3, 5)], -1)


VELVET = [(0, '#030817'), (.16, '#081433'), (.36, '#12285f'), (.58, '#1f4192'), (.8, '#3a66c4'), (1, '#8fb2f2')]
THREAD = [(0, '#2a1903'), (.22, '#6b460f'), (.45, '#b27e22'), (.68, '#e0b14a'), (.86, '#f8dc86'), (1, '#fff6cf')]


def velvet(n, light, deep, seed):
    """how bright the pile is: it shines where the cloth turns away from the eye and dies in the hollows"""
    nx, ny, nz = n
    lx, ly, lz = np.array(light) / np.linalg.norm(light)
    lit = np.clip((nx * lx + ny * ly + nz * lz + .15) / 1.15, 0, 1)
    turned = (1 - nz) ** 1.6
    shine = turned * np.clip(lit * 1.5, 0, 1) * .55
    v = .06 + .5 * lit ** 1.5 * (.35 + .65 * deep) + shine * (.3 + .7 * deep)
    h, w = nz.shape
    grain = np.random.default_rng(seed).normal(0, 1, (h, w))
    grain = (grain + np.roll(grain, 1, 0) + np.roll(grain, 2, 0)) / 3
    return v * (1 + .07 * grain) + .035 * noise(h, w, 26, 12, seed + 1) * lit


def gold(n, light, deep):
    nx, ny, nz = n
    lx, ly, lz = np.array(light) / np.linalg.norm(light)
    lit = np.clip(nx * lx + ny * ly + nz * lz, 0, 1)
    return (.14 + .62 * lit ** 1.3 + .4 * lit ** 9) * (.35 + .65 * deep)


def bee(a, b):
    """Napoleon's bee, a and b run from -1 to 1 -> how much thread is here and its relief"""
    def oval(x, y, rx, ry, turn=0.):
        c, s = math.cos(turn), math.sin(turn)
        dx, dy = a - x, b - y
        return 1 - np.sqrt(((dx * c + dy * s) / rx) ** 2 + ((-dx * s + dy * c) / ry) ** 2)
    m = np.abs(a)
    body = oval(0, .28, .2, .52)
    head = np.maximum(oval(0, -.44, .17, .16), oval(0, -.2, .22, .17))
    wing = 1 - np.sqrt((((m - .46) * .88 - (b - .2) * .48) / .23) ** 2 + (((m - .46) * .48 + (b - .2) * .88) / .56) ** 2)
    feeler = np.where((b < -.5) & (b > -.86), .06 - np.abs(m - .08 - (-.5 - b) * .4), -1) * 6
    ridge = np.where(body > np.maximum(head, wing), .72 + .28 * np.sin(b * 34), np.where(wing > head, .78 + .22 * np.sin((m * .5 - b * .86) * 40), 1))
    shape = np.maximum.reduce([body, head, wing, feeler])
    return step(0, .12, shape), ridge * (.62 + .38 * step(0, .5, shape))


def bees(s, t, cell, size):
    """rows of bees, every other row shifted"""
    row = np.floor(t / cell)
    s = s + (row % 2) * cell * .5
    a = ((s / cell) % 1 - .5) * cell / size
    b = ((t / cell) % 1 - .5) * cell / size
    return bee(a, b)


def svg(w, h, body):
    text = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>'
    png = subprocess.run(['rsvg-convert', '--unlimited'], input=text.encode(), capture_output=True, check=True).stdout
    raw = subprocess.run(['magick', 'png:-', '-depth', '8', 'rgba:-'], input=png, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 4).astype(float)


def over(top, under):
    ta, ua = top[..., 3:] / 255, under[..., 3:] / 255
    a = ta + ua * (1 - ta)
    rgb = (top[..., :3] * ta + under[..., :3] * ua * (1 - ta)) / np.maximum(a, 1e-6)
    return np.concatenate([rgb, a * 255], -1)


def save(img, name, quality=82):
    h, w = img.shape[:2]
    subprocess.run(['magick', '-size', f'{w}x{h}', '-depth', '8', 'rgba:-', '-resize', f'{100 / SS}%', '-quality', str(quality), '-define', 'webp:alpha-quality=90', '-define', 'webp:method=6', f'{OUT}/{name}.webp'],
                   input=np.clip(img, 0, 255).astype(np.uint8).tobytes(), check=True)


def threads(points, normal, length, gap, seed, k):
    """fringe: threads that leave the edge along the normal and hang down"""
    rnd = random.Random(seed)
    out = []
    dist, last = 0, points[0]
    for i, p in enumerate(points):
        dist += math.dist(p, last)
        last = p
        if dist < gap:
            continue
        dist = 0
        nx, ny = normal(i)
        for layer in range(2):
            l = length * rnd.uniform(.9, 1.06)
            x, y = p[0] + rnd.uniform(-1, 1) * gap * .5, p[1]
            mx, my = x + nx * l * .34, y + ny * l * .34 + l * .1
            ex, ey = mx + nx * l * .1 + rnd.uniform(-.06, .06) * l, my + l * .62
            tone = rnd.choice(GOLD[0:3] if layer == 0 else GOLD[2:6])
            out.append((layer, f'<path d="M{x:.1f} {y:.1f}Q{mx:.1f} {my:.1f} {ex:.1f} {ey:.1f}" stroke="{tone}" stroke-width="{gap * (.95 if layer == 0 else .55):.2f}"/>'))
    return '<g fill="none" stroke-linecap="round">' + ''.join(s for _, s in sorted(out, key=lambda q: q[0])) + '</g>'


def cord(points, r):
    """a twisted cord along the points"""
    line = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in points)
    out = [f'<path d="{line}" fill="none" stroke="#2f1d05" stroke-width="{2 * r + 3}"/>', f'<path d="{line}" fill="none" stroke="#8a5d17" stroke-width="{2 * r}"/>']
    dist = 0
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        d = math.dist((x0, y0), (x1, y1))
        dist += d
        if dist < r * .82:
            continue
        dist = 0
        tx, ty = (x1 - x0) / d, (y1 - y0) / d
        P = lambda a, b: f'{x0 + tx * a * r - ty * b * r:.1f} {y0 + ty * a * r + tx * b * r:.1f}'
        out.append(f'<path d="M{P(-.75, .95)}C{P(-.1, .8)} {P(.1, -.8)} {P(.75, -.95)}" fill="none" stroke="#4a2f08" stroke-width="{r * .22:.1f}"/>')
        out.append(f'<path d="M{P(-.35, .8)}C{P(.2, .6)} {P(.4, -.5)} {P(1.05, -.8)}" fill="none" stroke="#d9a840" stroke-width="{r * .42:.1f}"/>')
        out.append(f'<path d="M{P(.05, .3)}C{P(.3, .1)} {P(.45, -.35)} {P(.75, -.6)}" fill="none" stroke="#fbe7a2" stroke-width="{r * .2:.1f}" stroke-linecap="round"/>')
    return ''.join(out)


def tassel(x, y, drop, r, seed):
    """a tassel on a cord: a woven head, a ring and a skirt of threads"""
    rnd = random.Random(seed)
    out = [cord([(x + math.sin(i / 14 * math.pi) * r * .16, y + drop * i / 14) for i in range(15)], r * .16)]
    top = y + drop
    # the head
    out.append(f'<ellipse cx="{x}" cy="{top + r * .78}" rx="{r * .74}" ry="{r * .84}" fill="url(#ball)" stroke="#3b2506" stroke-width="{r * .05}"/>')
    for i in range(-4, 5):
        bend = i / 4.4
        out.append(f'<path d="M{x} {top - r * .04}Q{x + bend * r * 1.42:.1f} {top + r * .78} {x} {top + r * 1.6}" fill="none" stroke="#5e3c0c" stroke-opacity=".6" stroke-width="{r * .045}"/>')
    neck = top + r * 1.6
    skirt = r * 3
    for layer in range(3):
        for i in range(46):
            q = (i + rnd.random()) / 46 * 2 - 1
            wide = 1 + layer * -.06
            x0, x1 = x + q * r * .56, x + q * r * 1.02 * wide + rnd.uniform(-.05, .05) * r
            bottom = neck + skirt * (1 - .05 * q * q) + rnd.uniform(-.09, .05) * r
            side = 1 - abs(q - .25) * .9
            tone = GOLD[max(0, min(5, int(layer + side * 3 + rnd.uniform(-.9, .9))))]
            out.append(f'<path d="M{x0:.1f} {neck:.1f}C{x0 + q * r * .3:.1f} {neck + r * .5:.1f} {x1:.1f} {neck + r * 1.2:.1f} {x1:.1f} {bottom:.1f}" fill="none" stroke="{tone}" stroke-width="{r * (.09 - layer * .016):.2f}"/>')
    for dy, h, rr in [(-.14, .26, .56), (.12, .2, .64)]:
        out.append(f'<rect x="{x - rr * r:.1f}" y="{neck + dy * r:.1f}" width="{2 * rr * r:.1f}" height="{h * r:.1f}" rx="{h * r / 2:.1f}" fill="url(#ring)" stroke="#3b2506" stroke-width="{r * .04}"/>')
    return ''.join(out)


DEFS = '''<defs><radialGradient id="ball" cx=".62" cy=".3" r=".8"><stop offset="0" stop-color="#fff0b8"/><stop offset=".3" stop-color="#e3b650"/><stop offset=".7" stop-color="#94641a"/><stop offset="1" stop-color="#3d2607"/></radialGradient>
<linearGradient id="ring"><stop offset="0" stop-color="#5e3c0c"/><stop offset=".6" stop-color="#fbe7a2"/><stop offset="1" stop-color="#8a5d17"/></linearGradient>
<filter id="soft" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="9"/></filter></defs>'''

TIE = .575


def drape(name, w, h, count, seed, k):
    """the left curtain, gathered by a cord; k is the size of the gold details"""
    w, h, k = w * SS, h * SS, k * SS
    full = w - 34 * k  # room for the fringe
    waist = max(.3, 62 * k / full)

    def edge(y):
        up = 1 - (1 - waist) * np.power(np.sin(np.clip(y / TIE, 0, 1) * math.pi / 2), 2.5)
        t = np.clip((y - TIE) / (1 - TIE), 0, 1)
        return np.where(y < TIE, up, waist + (.72 - waist) * (1 - (1 - t) ** 2.1)) * full

    Y, X = np.mgrid[0:h, 0:w].astype(float)
    y = Y / h
    E = edge(y)
    u = X / E
    near = np.exp(-((y - TIE) / .1) ** 2)
    # folds are not equal: they drift, merge and split on the way down
    p = count * (u + .035 * noise(h, w, 3, 4, seed) + .018 * noise(h, w, 7, 7, seed + 1)) + .35 * np.sin(y * 5 + u * 3)
    power = .72 + .28 * noise(h, w, 3, count, seed + 2)
    wave = lambda q: (np.abs(np.cos(math.pi * q)) ** 1.15)
    fold = E / count
    ridge = wave(p) * power
    small = wave(p * 2.0 + .3 + .6 * noise(h, w, 5, 5, seed + 3)) * (.16 + .3 * near)
    deep = np.clip(ridge + small * .6, 0, 1.15) / 1.15
    H = (ridge * .5 + small * .3) * fold * .95
    # soft dents where the cloth is pulled to the cord
    H += noise(h, w, 16, 7, seed + 4) * 5 * k * (.4 + near) + np.sqrt(np.clip(1 - (u * 2 - 1) ** 2 * .95, 0, 1)) * E * .1
    n = normals(H)
    light = (.62, -.42, .66)
    v = velvet(n, light, deep, seed + 5)

    # the pattern follows the cloth, so the bees hide in the folds
    slope = np.sqrt(1 + np.gradient(ridge * .5 * fold * .95, axis=1) ** 2)
    along = np.cumsum(np.where(u <= 1, slope, 0), 1)
    along = along / along[:, -1:] * full * 1.5
    thread, relief = bees(along - 10 * k, Y - 20 * k, 62 * k, 19 * k)
    g = gold(n, light, deep) * relief

    # darkness: under the valance, at the outer wall, around the cord
    rope = lambda x: (TIE - .022) * h + 30 * k * np.sin(np.clip(x / (waist * full), 0, 1) * math.pi * .56)
    under = Y - rope(X)
    dark = (.42 + .58 * step(0, .16, y)) * (.55 + .45 * step(0, .55, u)) * (1 - .62 * np.exp(-np.clip(under, 0, None) / (20 * k)) * (under > 0)) * (1 - .4 * np.exp(-np.clip(-under, 0, None) / (13 * k)) * (under <= 0)) * (1 - .22 * step(.75, 1, y))
    rgb = ramp(v * dark * 1.75, VELVET) * (1 - thread[..., None]) + ramp(g * (.25 + .75 * dark) * 1.7, THREAD) * thread[..., None]

    # a woven golden border along the edge
    d = (E - X) / np.sqrt(1 + (np.gradient(E[:, 0]) ** 2)[:, None])
    band = step(0, 1.5 * SS, d) * (1 - step(17 * k, 17 * k + 1.5 * SS, d))
    q = d / (17 * k)
    weave = .62 + .2 * np.cos((Y / (5.2 * k) + np.abs(q - .5) * 3.4) * 2 * math.pi) + .22 * np.exp(-((np.abs(q - .5) - .4) / .07) ** 2) - .3 * np.exp(-((np.abs(q - .5) - .28) / .04) ** 2)
    shade = np.exp(-np.clip(d - 17 * k, 0, None) / (7 * k)) * (d > 17 * k) * .45
    rgb = rgb * (1 - shade[..., None])
    rgb = rgb * (1 - band[..., None]) + ramp(gold(n, light, .5 + .5 * deep) * weave * 1.5 * (.35 + .65 * dark), THREAD) * band[..., None]
    alpha = step(0, 1.5 * SS, d) * 255
    img = np.concatenate([rgb, alpha[..., None]], -1)

    ys = np.arange(0, h, 1.)
    ex = edge(ys / h)
    dx = np.gradient(ex)
    pts = [(ex[i] - 2 * k, ys[i]) for i in range(h)]
    fringe = threads(pts, lambda i: (1 / math.hypot(1, dx[i]), -dx[i] / math.hypot(1, dx[i])), 25 * k, 1.9 * k, seed, k)
    img = over(img, svg(w, h, fringe))

    end = waist * full
    way = [(x, float(rope(np.array(x)))) for x in np.arange(-12 * k, end + 5 * k, 1.)]
    way2 = [(x, yy + 15 * k) for x, yy in way]
    hang = end * .66
    hy = float(rope(np.array(hang))) + 10 * k
    shadow = f'<g filter="url(#soft)" opacity=".6"><ellipse cx="{hang - 4 * k}" cy="{hy + 88 * k}" rx="{21 * k}" ry="{52 * k}" fill="#01040d"/></g>'
    top = DEFS + shadow + cord(way, 8 * k) + cord(way2, 8 * k) + tassel(hang - 11 * k, hy, 42 * k, 14 * k, seed + 8) + tassel(hang + 10 * k, hy, 22 * k, 16 * k, seed + 9)
    save(over(svg(w, h, top), img), name)


def valance(name, w, h):
    """one swag of the pelmet, repeats sideways; pleated tails with golden bells hide the joints"""
    w, h = w * SS, h * SS
    k = h / 120
    Y, X = np.mgrid[0:h, 0:w].astype(float)
    x = X / w
    arc = np.sin(np.pi * x)
    low = (.3 + .44 * arc ** .85) * h
    u = Y / low
    light = (.25, -.62, .74)
    p = 4 * u ** .8 + .5 * noise(h, w, 2, 3, 3) * arc
    wave = np.abs(np.cos(math.pi * p)) ** 1.1
    deep = np.clip(wave, 0, 1)
    H = wave * low / 5 * .62 + arc * h * .16 + noise(h, w, 5, 9, 4) * 1.4 * k * arc
    n = normals(H)
    v = velvet(n, light, deep, 21)
    d = low - Y
    rgb = ramp(v * (.75 + .25 * arc) * 1.4, VELVET)
    band = step(0, 1.5 * SS, d) * (1 - step(8 * k, 8 * k + 1.5 * SS, d))
    rgb = rgb * (1 - band[..., None]) + ramp(gold(n, light, 1) * (.95 + .3 * np.cos(X * 24 * 2 * math.pi / w * 2 + d / k)), THREAD) * band[..., None]
    img = np.concatenate([rgb, step(0, 1.5 * SS, d)[..., None] * 255], -1)
    lows = (.3 + .44 * np.sin(np.pi * np.arange(w) / w) ** .85) * h
    fringe = threads([(i, lows[i] - 2 * k) for i in range(w)], lambda i: (0, 1), 17 * k, 1.7 * k, 5, k)
    img = over(img, svg(w, h, fringe))

    # the tail over the joint, drawn around x = 0 and wrapped to both ends of the tile
    c = (X + w / 2) % w - w / 2
    half = (.052 + .05 * (Y / h) ** 1.2) * w
    q = c / half
    tail = (.8 - .1 * np.abs(q)) * h + np.cos(q * math.pi * 3) * 2.4 * k
    wave = np.abs(np.cos(math.pi * q * 1.5)) ** 1.1
    H = wave * half * .42
    n = normals(H)
    v = velvet(n, light, wave, 31)
    rgb = ramp(v * 1.4, VELVET)
    dd = np.minimum(tail - Y, (half - np.abs(c)))
    band = (tail - Y < 8 * k)[..., None]
    rgb = np.where(band, ramp(gold(n, light, .4 + .6 * wave) * 1.05, THREAD), rgb)
    a = step(0, 1.5 * SS, dd)
    cast = step(-9 * k, 2 * k, dd) * .5
    img[..., :3] *= (1 - cast * (1 - a))[..., None]
    img = over(np.concatenate([rgb, a[..., None] * 255], -1), img)
    marks = []
    for at in (0, w):
        pts = [(at + i, 0) for i in range(int(-.102 * w * .93), int(.102 * w * .93))]
        pts = [(px, float((.8 - .1 * min(1, abs((px - at) / (.095 * w)))) * h) - 2 * k) for px, _ in pts]
        marks.append(threads(pts, lambda i: (0, 1), 17 * k, 1.7 * k, 6, k))
    img = over(img, svg(w, h, ''.join(marks)))
    rose = ''.join(f'<g transform="translate({at} {19 * k})"><circle r="{12.5 * k}" fill="#01040d" opacity=".5" cy="{2.5 * k}"/>' + ''.join(f'<ellipse rx="{4 * k}" ry="{6 * k}" cy="{-6.4 * k}" transform="rotate({a})" fill="url(#ball)" stroke="#4a2f08" stroke-width="{.5 * k}"/>' for a in range(0, 360, 45)) + f'<circle r="{4.6 * k}" fill="url(#ball)" stroke="#4a2f08" stroke-width="{.6 * k}"/></g>' for at in (0, w))
    rail = cord([(i, 4.5 * k) for i in range(-20, w + 20)], 4 * k)
    save(over(svg(w, h, DEFS + rail + rose), img), name)


drape('drape', 620, 1560, 7, 4, 1.72)
drape('drape-narrow', 330, 1420, 5, 12, 1.62)
valance('valance', 400, 200)
