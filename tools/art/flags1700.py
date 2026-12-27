"""Флаги стран, которые есть только в сценарии 1700 года: простые рисунки, кружок 160×160. Нужен Pillow.
Запуск: python tools/art/flags1700.py"""
from flags1756 import N, RED, WHITE, rows, save, star


def GTP(d):
    # гольштейнский крапивный лист: зубчатый белый, в середине красный щит
    d.rectangle([0, 0, N, N], fill=RED)
    star(d, 320, 320, 270, 9, WHITE)
    d.polygon([(235, 235), (405, 235), (405, 330), (320, 425), (235, 330)], fill=RED)


FLAGS = {
    'GTP': GTP,
    # куруцы Ракоци: полосы старого венгерского герба
    'KRC': lambda d: rows(d, RED, WHITE, RED, WHITE, RED, WHITE, RED, WHITE),
}

if __name__ == '__main__':
    for side, draw in FLAGS.items():
        save(side, draw)
