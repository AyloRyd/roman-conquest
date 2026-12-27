"""Флаги держав и малых стран 1618 и 1700 годов: простые рисунки, кружок 160×160. Нужен Pillow.
Запуск: python tools/art/flags1618.py"""
from pathlib import Path

from PIL import Image

from flags1756 import BLACK, BLUE, GOLD, GREEN, N, RED, WHITE, bavarian, cols, cross, eagle, rows, save, star

OUT = Path(__file__).parents[2] / 'src/assets/flags'
ORANGE = '#e08a2c'


def saltire(d, field, color, w=60):
    """Косой крест от края до края."""
    d.rectangle([0, 0, N, N], fill=field)
    d.line([(0, 0), (N, N)], fill=color, width=w)
    d.line([(N, 0), (0, N)], fill=color, width=w)


def MOS(d):
    # знамя царя: двуглавый орёл, грубо
    d.rectangle([0, 0, N, N], fill=GOLD)
    eagle(d, 320, 340, 270, BLACK)
    for k in (-1, 1):
        d.line([(320, 230), (320 + k * 60, 130)], fill=BLACK, width=54)
        d.ellipse([320 + k * 66 - 42, 80, 320 + k * 66 + 42, 164], fill=BLACK)
        d.polygon([(320 + k * 100, 105), (320 + k * 165, 130), (320 + k * 100, 148)], fill=BLACK)
    d.ellipse([255, 270, 385, 420], fill=RED)


def DNK(d):
    # Даннеброг: крест сдвинут к древку
    d.rectangle([0, 0, N, N], fill=RED)
    d.rectangle([215, 0, 305, N], fill=WHITE)
    d.rectangle([0, 275, N, 365], fill=WHITE)


def BRA(d):
    d.rectangle([0, 0, N, N], fill=WHITE)
    eagle(d, 320, 330, 280, RED)


def ERD(d):
    # Трансильвания: орёл, солнце с месяцем и башни саксонских городов
    d.rectangle([0, 0, N, 300], fill=BLUE)
    d.rectangle([0, 300, N, 350], fill=RED)
    d.rectangle([0, 350, N, N], fill=GOLD)
    eagle(d, 320, 200, 150, BLACK)
    for x in (170, 290, 410):
        d.rectangle([x, 450, x + 70, 540], fill=RED)
        d.polygon([(x - 8, 450), (x + 35, 400), (x + 78, 450)], fill=RED)


def POM(d):
    d.rectangle([0, 0, N, N], fill=WHITE)
    # грифон, грубо: тело, голова с клювом, крыло, лапы
    d.ellipse([230, 260, 420, 470], fill=RED)
    d.ellipse([240, 130, 360, 260], fill=RED)
    d.polygon([(250, 160), (170, 210), (255, 235)], fill=RED)
    d.polygon([(330, 290), (400, 110), (520, 130), (500, 260), (410, 350)], fill=RED)
    for x, y in ((250, 330), (240, 420), (380, 450)):
        d.line([(x, y), (x - 90, y + 60)], fill=RED, width=36)
    d.line([(410, 430), (510, 480), (530, 390)], fill=RED, width=28)


def COS(d):
    # малиновая казацкая хоругвь с крестом
    d.rectangle([0, 0, N, N], fill='#8d2342')
    star(d, 185, 210, 60, 8, GOLD)
    d.rectangle([300, 140, 360, 520], fill=WHITE)
    d.rectangle([210, 250, 450, 310], fill=WHITE)
    star(d, 470, 210, 60, 8, GOLD)


def IRN(d):
    # лев и солнце Сефевидов, грубо
    d.rectangle([0, 0, N, N], fill=GREEN)
    star(d, 360, 230, 130, 12, GOLD)
    d.ellipse([200, 290, 460, 410], fill=GOLD)
    d.ellipse([140, 220, 270, 360], fill=GOLD)
    for x in (215, 265, 375, 420):
        d.rectangle([x, 380, x + 30, 490], fill=GOLD)
    d.line([(450, 330), (530, 280), (510, 210)], fill=GOLD, width=22)


FLAGS = {
    'MOS': MOS, 'DNK': DNK, 'BRA': BRA, 'ERD': ERD, 'POM': POM, 'COS': COS, 'IRN': IRN,
    'ENG': lambda d: cross(d, WHITE, RED),
    'NLD': lambda d: rows(d, ORANGE, WHITE, BLUE),
    # Чехия: красное поле с белым, лев слишком мелок для кружка
    'CZE': lambda d: rows(d, WHITE, RED),
    'PLZ': lambda d: bavarian(d, WHITE, BLUE),
    'SVY': lambda d: cross(d, RED, WHITE),
    'MAN': lambda d: cross(d, WHITE, RED, 60),
    'MGD': lambda d: rows(d, RED, WHITE),
    'VER': lambda d: cols(d, RED, WHITE),
    'OLD': lambda d: rows(d, GOLD, RED, GOLD, RED, GOLD),
}

if __name__ == '__main__':
    for side, draw in FLAGS.items():
        save(side, draw)
    # та же Саксония, но держава
    Image.open(OUT / 'SAX.webp').save(OUT / 'SXN.webp', quality=88)
