"""Флаги держав и малых стран 1756 года: простые рисунки, кружок 160×160. Нужен Pillow.
Запуск: python tools/art/flags1756.py"""
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).parents[2] / 'src/assets/flags'
N, SIDE = 640, 160  # рисуем вчетверо крупнее, потом уменьшаем
RED, WHITE, GOLD, BLUE, BLACK, GREEN, SKY = '#c1272d', '#f7f3e8', '#f2c230', '#22479b', '#23201c', '#2f7a44', '#6db3e0'


def rows(d, *colors):
    for i, c in enumerate(colors):
        d.rectangle([0, i * N // len(colors), N, (i + 1) * N // len(colors)], fill=c)


def cols(d, *colors):
    for i, c in enumerate(colors):
        d.rectangle([i * N // len(colors), 0, (i + 1) * N // len(colors), N], fill=c)


def cross(d, field, color, w=120, arms=N):
    d.rectangle([0, 0, N, N], fill=field)
    m = N // 2
    a = arms // 2
    d.rectangle([m - w // 2, m - a, m + w // 2, m + a], fill=color)
    d.rectangle([m - a, m - w // 2, m + a, m + w // 2], fill=color)


def quarters(d, a, b):
    m = N // 2
    for x, y, c in ((0, 0, a), (m, 0, b), (0, m, b), (m, m, a)):
        d.rectangle([x, y, x + m, y + m], fill=c)


def lily(d, x, y, s, color):
    """Геральдическая лилия: лепесток, два завитка и перехват."""
    d.polygon([(x, y - s), (x + s * .28, y - s * .3), (x + s * .12, y + s * .25), (x - s * .12, y + s * .25), (x - s * .28, y - s * .3)], fill=color)
    for k in (-1, 1):
        d.polygon([(x + k * s * .15, y + s * .2), (x + k * s * .4, y - s * .5), (x + k * s * .75, y - s * .45), (x + k * s * .8, y), (x + k * s * .58, y - s * .12), (x + k * s * .35, y + s * .2)], fill=color)
        d.polygon([(x + k * s * .02, y + s * .35), (x + k * s * .35, y + s * .8), (x + k * s * .1, y + s * .75)], fill=color)
    d.rectangle([x - s * .45, y + s * .18, x + s * .45, y + s * .36], fill=color)
    d.polygon([(x - s * .12, y + s * .3), (x + s * .12, y + s * .3), (x, y + s)], fill=color)


def crescent(d, field, color):
    d.rectangle([0, 0, N, N], fill=field)
    d.ellipse([170, 150, 470, 490], fill=color)
    d.ellipse([260, 170, 520, 470], fill=field)


def star(d, x, y, r, points, color):
    d.polygon([(x + (r if i % 2 == 0 else r * .45) * sin(i * pi / points), y - (r if i % 2 == 0 else r * .45) * cos(i * pi / points)) for i in range(points * 2)], fill=color)


def eagle(d, x, y, s, color):
    """Орёл с расправленными крыльями, грубо: издалека узнаётся силуэт."""
    d.ellipse([x - s * .13, y - s * .82, x + s * .13, y - s * .55], fill=color)
    d.polygon([(x - s * .1, y - s * .72), (x - s * .3, y - s * .66), (x - s * .1, y - s * .6)], fill=color)
    d.ellipse([x - s * .2, y - s * .62, x + s * .2, y + s * .4], fill=color)
    for k in (-1, 1):
        d.polygon([(x + k * s * .1, y - s * .45), (x + k * s * .55, y - s * .8), (x + k * s * .85, y - s * .55), (x + k * s * .8, y + s * .35), (x + k * s * .66, y + s * .1), (x + k * s * .58, y + s * .42), (x + k * s * .46, y + s * .12), (x + k * s * .36, y + s * .36), (x + k * s * .12, y + s * .05)], fill=color)
        d.polygon([(x + k * s * .08, y + s * .3), (x + k * s * .34, y + s * .62), (x + k * s * .12, y + s * .55)], fill=color)
    d.polygon([(x - s * .1, y + s * .3), (x + s * .1, y + s * .3), (x + s * .2, y + s * .85), (x, y + s * .75), (x - s * .2, y + s * .85)], fill=color)


def BOU(d):
    d.rectangle([0, 0, N, N], fill=WHITE)
    for x, y in ((200, 225), (440, 225), (320, 430)):
        lily(d, x, y, 118, '#d9a520')


def POL(d):
    d.rectangle([0, 0, N, N], fill=RED)
    eagle(d, 320, 320, 270, WHITE)
    d.polygon([(270, 95), (285, 60), (305, 85), (320, 50), (335, 85), (355, 60), (370, 95)], fill=GOLD)


def LOR(d):
    d.rectangle([0, 0, N, N], fill=GOLD)
    d.polygon([(0, 0), (150, 0), (N, 490), (N, N), (490, N), (0, 150)], fill=RED)
    for x in (190, 320, 450):
        eagle(d, x, x, 70, WHITE)


def VEN(d):
    d.rectangle([0, 0, N, N], fill='#a3202a')
    # крылатый лев Святого Марка: тело, грива, крыло, книга
    d.ellipse([190, 290, 470, 420], fill=GOLD)
    d.ellipse([130, 200, 280, 360], fill=GOLD)
    d.polygon([(270, 300), (330, 110), (500, 130), (440, 210), (470, 230), (400, 310)], fill=GOLD)
    for x in (215, 270, 385, 435):
        d.rectangle([x, 380, x + 32, 500], fill=GOLD)
    d.rectangle([105, 430, 205, 510], fill=WHITE)
    d.line([(460, 340), (540, 280), (530, 210)], fill=GOLD, width=24)


def KRI(d):
    d.rectangle([0, 0, N, N], fill=SKY)
    d.line([(180, 420), (180, 220), (460, 220), (460, 420)], fill=GOLD, width=50, joint='curve')
    d.line([(320, 220), (320, 380)], fill=GOLD, width=50)


def bavarian(d, a, b, step=110):
    d.rectangle([0, 0, N, N], fill=a)
    for i in range(-1, 8):
        for j in range(-1, 8):
            x, y = i * step * 1.2 + (j % 2) * step * .6, j * step * .8
            d.polygon([(x, y - step * .8), (x + step * .6, y), (x, y + step * .8), (x - step * .6, y)], fill=b if j % 2 else a)


def MLT(d):
    d.rectangle([0, 0, N, N], fill=RED)
    for k in range(4):
        c, s = round(cos(k * pi / 2)), round(sin(k * pi / 2))
        p = [(0, 0), (-110, -250), (0, -190), (110, -250)]
        d.polygon([(320 + x * c - y * s, 320 + x * s + y * c) for x, y in p], fill=WHITE)


def SWA(d):
    d.rectangle([0, 0, N, N], fill=GOLD)
    for y in (150, 285, 420):
        d.rounded_rectangle([110, y, 530, y + 70], 30, fill=BLACK)


def FRK(d):
    d.rectangle([0, 0, N, N], fill=WHITE)
    d.rectangle([0, 0, N, 260], fill=RED)
    for x in (60, 270, 480):
        d.polygon([(x - 10, 259), (x + 50, 390), (x + 110, 259)], fill=RED)


def GEO(d):
    d.rectangle([0, 0, N, N], fill='#7d1f33')
    star(d, 320, 320, 210, 8, WHITE)
    d.ellipse([250, 250, 390, 390], fill='#7d1f33')


def KAB(d):
    crescent(d, GREEN, WHITE)
    star(d, 430, 320, 60, 5, WHITE)


FLAGS = {
    'BOU': BOU, 'POL': POL, 'LOR': LOR, 'VEN': VEN, 'KRI': KRI, 'MLT': MLT, 'SWA': SWA, 'FRK': FRK, 'GEO': GEO, 'KAB': KAB,
    'KUR': lambda d: rows(d, RED, WHITE), 'HEL': lambda d: cross(d, RED, WHITE, 130, 430), 'UPR': lambda d: rows(d, '#d8662a', WHITE, BLUE),
    'DAG': lambda d: crescent(d, '#b8862f', WHITE), 'SLZ': lambda d: cols(d, GOLD, RED), 'ANS': lambda d: quarters(d, WHITE, BLACK),
    'PFA': lambda d: (bavarian(d, WHITE, BLUE), d.rectangle([0, 0, N, 210], fill=BLACK), d.rectangle([0, 190, N, 225], fill=GOLD)),
    'COL': lambda d: cross(d, WHITE, BLACK), 'LIE': lambda d: cols(d, RED, GOLD), 'MUN': lambda d: rows(d, GOLD, RED, WHITE),
    'HKA': lambda d: rows(d, RED, WHITE, RED, WHITE, RED, WHITE), 'HDA': lambda d: rows(d, WHITE, RED, WHITE), 'BRW': lambda d: rows(d, BLUE, GOLD),
    'GEN': lambda d: cross(d, WHITE, RED), 'PRM': lambda d: cross(d, GOLD, BLUE), 'GDT': lambda d: rows(d, RED, WHITE, RED),
}


def save(side, draw):
    flag = Image.new('RGB', (N, N))
    draw(ImageDraw.Draw(flag))
    mask = Image.new('L', (N, N))
    ImageDraw.Draw(mask).ellipse([0, 0, N - 1, N - 1], fill=255)
    flag.putalpha(mask)
    flag.resize((SIDE, SIDE), Image.LANCZOS).save(OUT / f'{side}.webp', quality=88)


if __name__ == '__main__':
    for side, draw in FLAGS.items():
        save(side, draw)
