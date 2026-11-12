"""Danh mục phụ kiện nhân vật từ "Roguelike Characters pack" của Kenney (CC0).

Tải: https://opengameart.org/sites/default/files/Roguelike%20Characters%20pack.zip
Chạy: python3 scripts/prepare-parts.py <thư mục đã giải nén> web
Kết quả: web/assets/parts/roguelike-characters.png + web/runtime/parts.js
(ô 16x16, cách nhau 1px; mỗi phụ kiện là [cột, hàng]).
"""
import json
import os
import shutil
import sys

from PIL import Image

SRC, WEB = sys.argv[1], sys.argv[2]
sheet = f'{SRC}/Spritesheet/roguelikeChar_transparent.png'
os.makedirs(f'{WEB}/assets/parts', exist_ok=True)
shutil.copyfile(sheet, f'{WEB}/assets/parts/roguelike-characters.png')
im = Image.open(sheet).convert('RGBA')


def filled(c, r):
    box = (c * 17, r * 17, c * 17 + 16, r * 17 + 16)
    return im.crop(box).getbbox() is not None


def cells(cols, rows, keep=lambda c, r: True):
    return [[c, r] for r in rows for c in cols if keep(c, r) and filled(c, r)]


PARTS = {
    'body': {'name': 'Thân', 'items': cells(range(0, 2), range(0, 4))},
    'legs': {'name': 'Quần', 'items': cells([3], range(0, 10))},
    'feet': {'name': 'Giày', 'items': cells([4], range(0, 10))},
    'torso': {'name': 'Áo / giáp', 'items': cells(range(6, 18), range(0, 10))},
    'beard': {'name': 'Râu', 'items': cells(range(19, 27), range(0, 12), lambda c, r: r % 4 == 3)},
    'hair': {'name': 'Tóc', 'items': cells(range(19, 27), range(0, 12), lambda c, r: r % 4 != 3)},
    'hat': {'name': 'Mũ', 'items': cells(range(28, 32), range(0, 9))},
    'shield': {'name': 'Khiên', 'items': cells(range(33, 41), range(0, 9))},
    'weapon': {'name': 'Vũ khí', 'items': cells(range(42, 54), range(0, 10))},
}
ORDER = ['body', 'legs', 'feet', 'torso', 'beard', 'hair', 'hat', 'shield', 'weapon']
with open(f'{WEB}/runtime/parts.js', 'w', encoding='utf8') as f:
    f.write('// Phụ kiện nhân vật 16x16 (Kenney Roguelike Characters, CC0) - sinh bởi scripts/prepare-parts.py.\n')
    f.write("export const PARTS_IMAGE = 'assets/parts/roguelike-characters.png';\n")
    f.write('export const PART_ORDER = ' + json.dumps(ORDER) + ';\n')
    f.write('export const PARTS = ' + json.dumps(PARTS, ensure_ascii=False) + ';\n')
for k in ORDER:
    print(k, len(PARTS[k]['items']))
