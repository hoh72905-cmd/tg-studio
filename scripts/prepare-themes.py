"""Chuẩn bị bộ chủ đề và thư viện hình cho TG Studio Web từ các gói CC0 của ansimuz (OpenGameArt).

Tải về (đều CC0 / public domain, xem public-license.txt trong mỗi gói):
  https://opengameart.org/sites/default/files/sunny-land-files.zip
  https://opengameart.org/sites/default/files/gothicvania-cemetery-files_1.zip
  https://opengameart.org/sites/default/files/gothicvania-town-files.zip
  https://opengameart.org/sites/default/files/gothicvania%20church%20files.zip
  https://opengameart.org/sites/default/files/warped_city_files.zip            -> <dl>/warped
  https://opengameart.org/sites/default/files/gothicvania_swamp_files.zip      -> <dl>/swamp
  https://opengameart.org/sites/default/files/Magic-Cliffs-Environment.zip     -> <dl>/cliffs
  https://opengameart.org/sites/default/files/parallax_mountain_pack.zip       -> <dl>/dusk
  https://opengameart.org/sites/default/files/forest_of_illusion_files.zip     -> <dl>/illusion
  https://opengameart.org/sites/default/files/tiny-rpg-forest-files.zip        -> <dl>/tinyforest
Giải nén vào <dl>/sunny, <dl>/cemetery, <dl>/town, <dl>/church (và các thư mục trên) rồi chạy:
  python3 scripts/prepare-themes.py <dl> web/assets
Kết quả: web/assets/themes/* (ô nền, cảnh nền) và web/assets/library/* (dải hoạt ảnh) + library.json.
"""
import glob
import json
import os
import re
import shutil
import sys

from PIL import Image

DL, OUT = sys.argv[1], sys.argv[2]
pick = lambda pat: [p for p in glob.glob(pat) if '__MACOSX' not in p][0]
SUNNY = pick(f'{DL}/sunny/*/PNG')
CEM = pick(f'{DL}/cemetery/*/PNG')
TOWN = pick(f'{DL}/town/*/PNG')
CHURCH = pick(f'{DL}/church/*/')
os.makedirs(f'{OUT}/themes', exist_ok=True)
os.makedirs(f'{OUT}/library', exist_ok=True)


def copy(src, dst):
    os.makedirs(os.path.dirname(f'{OUT}/{dst}'), exist_ok=True)
    shutil.copyfile(src, f'{OUT}/{dst}')


# ---- bộ chủ đề: ô nền + các lớp cảnh nền
copy(f'{SUNNY}/environment/layers/tileset.png', 'themes/forest/tileset.png')
copy(f'{SUNNY}/environment/layers/back.png', 'themes/forest/back.png')
copy(f'{SUNNY}/environment/layers/middle.png', 'themes/forest/middle.png')
copy(f'{SUNNY}/environment/props/spikes.png', 'themes/forest/spikes.png')
copy(f'{SUNNY}/environment/props/spikes-top.png', 'themes/forest/spikes-top.png')
copy(f'{SUNNY}/environment/props/crate.png', 'themes/forest/crate.png')
copy(f'{CEM}/Environment/tileset.png', 'themes/cemetery/tileset.png')
copy(f'{CEM}/Environment/background.png', 'themes/cemetery/background.png')
copy(f'{CEM}/Environment/mountains.png', 'themes/cemetery/mountains.png')
copy(f'{CEM}/Environment/graveyard.png', 'themes/cemetery/graveyard.png')
copy(f'{TOWN}/environment/layers/background.png', 'themes/town/background.png')
copy(f'{TOWN}/environment/layers/middleground.png', 'themes/town/middleground.png')
copy(f'{CHURCH}ENVIRONMENT/tileset.png', 'themes/church/tileset.png')

# nhà thờ: 5 mảng nội thất -> một dải cảnh nền cuộn liền
bgs = Image.open(f'{CHURCH}ENVIRONMENT/backgrounds.png').convert('RGBA')
panels = []
x = 0
while x < bgs.width:  # tách mảng theo cột trong suốt
    col = lambda cx: any(bgs.getpixel((cx, y))[3] for y in range(bgs.height))
    while x < bgs.width and not col(x):
        x += 1
    start = x
    while x < bgs.width and col(x):
        x += 1
    if x > start:
        panels.append(bgs.crop((start, 0, x, bgs.height)))
order = [0, 1, 2, 1, 3, 4, 1] if len(panels) >= 5 else list(range(len(panels)))
strip = Image.new('RGBA', (sum(panels[i].width for i in order), bgs.height))
x = 0
for i in order:
    strip.alpha_composite(panels[i], (x, 0))
    x += panels[i].width
strip.save(f'{OUT}/themes/church/interior.png')

# ---- thư viện hình: dải hoạt ảnh (cắt bỏ viền trong suốt chung của các khung)
num = lambda p: int(re.findall(r'(\d+)\.png$', p)[0]) if re.findall(r'(\d+)\.png$', p) else 0


def frames_from_dir(pattern):
    return [Image.open(p).convert('RGBA') for p in sorted(glob.glob(pattern), key=num)]


def frames_from_strip(path, count):
    im = Image.open(path).convert('RGBA')
    w = im.width // count
    return [im.crop((i * w, 0, (i + 1) * w, im.height)) for i in range(count)]


LIBRARY = []


def add(id, name, frames, fps, size, tags, note=''):
    box = None
    for f in frames:
        b = f.getbbox()
        if b:
            box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    frames = [f.crop(box) for f in frames]
    w, h = frames[0].size
    strip = Image.new('RGBA', (w * len(frames), h))
    for i, f in enumerate(frames):
        strip.alpha_composite(f, (i * w, 0))
    strip.save(f'{OUT}/library/{id}.png')
    LIBRARY.append({'id': id, 'name': name, 'file': f'assets/library/{id}.png', 'frameW': w, 'frameH': h, 'frames': len(frames), 'fps': fps, 'size': size, 'tags': tags, 'credit': note})


SL = 'Sunny Land - ansimuz (CC0)'
GV = 'GothicVania - ansimuz (CC0)'
add('fox-run', 'Cáo (chạy)', frames_from_strip(f'{SUNNY}/spritesheets/payer-run.png', 6), 12, 24, ['hero'], SL)
add('fox-idle', 'Cáo (đứng)', frames_from_strip(f'{SUNNY}/spritesheets/player-idle.png', 4), 8, 24, ['hero'], SL)
add('opossum', 'Chồn túi', frames_from_strip(f'{SUNNY}/spritesheets/oposum.png', 6), 10, 20, ['enemy', 'ground'], SL)
add('frog', 'Ếch xanh', frames_from_strip(f'{SUNNY}/spritesheets/frog-idle.png', 4), 6, 22, ['enemy', 'ground', 'heavy'], SL)
add('frog-jump', 'Ếch xanh (nhảy)', frames_from_strip(f'{SUNNY}/spritesheets/frog-jump.png', 3), 6, 24, ['enemy'], SL)
add('eagle', 'Đại bàng', frames_from_strip(f'{SUNNY}/spritesheets/eagle-attack.png', 4), 10, 30, ['enemy', 'flying'], SL)
add('skeleton', 'Bộ xương', frames_from_dir(f'{CEM}/Sprites/skeleton/*.png'), 10, 34, ['enemy', 'ground'], GV)
add('skeleton-clothed', 'Xương mặc giáp', frames_from_dir(f'{CEM}/Sprites/skeleton-clothed/*.png'), 10, 36, ['enemy', 'ground', 'heavy'], GV)
add('skeleton-rise', 'Xương trồi lên', frames_from_dir(f'{CEM}/Sprites/skeleton-rise/*.png'), 8, 34, ['enemy'], GV)
add('ghost', 'Bóng ma', frames_from_dir(f'{CEM}/Sprites/ghost/*.png'), 8, 40, ['enemy', 'flying'], GV)
add('ghost-halo', 'Ma hào quang', frames_from_dir(f'{CEM}/Sprites/ghost-halo/*.png'), 8, 40, ['enemy', 'flying'], GV)
add('hellhound', 'Chó địa ngục', frames_from_dir(f'{CEM}/Sprites/hell-gato/*.png'), 10, 44, ['enemy', 'boss'], GV)
add('wizard', 'Pháp sư lửa', frames_from_dir(f'{CHURCH}SPRITES/wizard/idle-sprites/*.png'), 8, 50, ['enemy', 'ranged', 'boss'], GV)
add('wizard-fire', 'Pháp sư lửa (tung phép)', frames_from_dir(f'{CHURCH}SPRITES/wizard/fire-sprites/*.png'), 12, 50, ['enemy', 'ranged'], GV)
add('ghoul', 'Ma cà rồng lửa', frames_from_dir(f'{CHURCH}SPRITES/burning-ghoul/sprites/v1/*.png'), 12, 36, ['enemy', 'ground'], GV)
add('villager-oldman', 'Ông lão', frames_from_dir(f'{TOWN}/sprites/oldman-walk/*.png'), 10, 28, ['hero', 'npc'], GV)
add('villager-hatman', 'Người đội mũ', frames_from_dir(f'{TOWN}/sprites/hat-man-walk/*.png'), 10, 30, ['hero', 'npc'], GV)
add('villager-woman', 'Cô gái', frames_from_dir(f'{TOWN}/sprites/woman-walk/*.png'), 10, 28, ['hero', 'npc'], GV)
add('villager-bearded', 'Người râu rậm', frames_from_dir(f'{TOWN}/sprites/bearded-walk/*.png'), 10, 30, ['hero', 'npc'], GV)

# ---- bộ mở rộng: thành phố neon, đầm lầy, vách đá phép thuật, núi hoàng hôn, rừng ảo ảnh, rừng RPG
WARPED = pick(f'{DL}/warped/*/')
SWAMP = pick(f'{DL}/swamp/*/')
CLIFFS = pick(f'{DL}/cliffs/*/PNG')
DUSK = pick(f'{DL}/dusk/*/layers')
ILLU = pick(f'{DL}/illusion/*/Layers')
TINY = pick(f'{DL}/tinyforest/*/PNG')
copy(f'{WARPED}ENVIRONMENT/tileset.png', 'themes/neon/tileset.png')
for n in ['skyline-a', 'buildings-bg', 'near-buildings-bg']:
    copy(f'{WARPED}ENVIRONMENT/background/{n}.png', f'themes/neon/{n}.png')
for n in ['background', 'mid-layer-01', 'mid-layer-02', 'trees']:
    copy(f'{SWAMP}Evironment/{n}.png', f'themes/swamp/{n}.png')
for n in ['sky', 'clouds', 'sea', 'far-grounds']:
    copy(f'{CLIFFS}/{n}.png', f'themes/cliffs/{n}.png')
for n in ['bg', 'montain-far', 'mountains', 'trees', 'foreground-trees']:
    copy(f'{DUSK}/parallax-mountain-{n}.png', f'themes/dusk/{n}.png')
for n in ['tiles', 'back', 'middle']:
    copy(f'{ILLU}/{n}.png', f'themes/illusion/{n}.png')
WC = 'Warped City - ansimuz (CC0)'
SW = 'GothicVania Swamp - ansimuz (CC0)'
TR = 'Tiny RPG Forest - ansimuz (CC0)'
add('cyber-runner', 'Lính neon (chạy)', frames_from_dir(f'{WARPED}SPRITES/player/run/*.png'), 12, 50, ['hero'], WC)
add('cyber-idle', 'Lính neon (đứng)', frames_from_dir(f'{WARPED}SPRITES/player/idle/*.png'), 6, 50, ['hero'], WC)
add('drone', 'Drone tuần tra', frames_from_dir(f'{WARPED}SPRITES/misc/drone/*.png'), 10, 30, ['enemy', 'flying'], WC)
add('turret', 'Tháp súng', frames_from_dir(f'{WARPED}SPRITES/misc/turret/*.png'), 8, 22, ['enemy', 'ranged'], WC)
add('swamp-hunter', 'Thợ săn đầm lầy', frames_from_dir(f'{SWAMP}Sprites/Player/run/*.png'), 14, 44, ['hero'], SW)
add('spider', 'Nhện đầm', frames_from_dir(f'{SWAMP}Sprites/Spider/walk/*.png'), 10, 20, ['enemy', 'ground'], SW)
add('swamp-thing', 'Quái bùn', frames_from_dir(f'{SWAMP}Sprites/Thing/walk thing/*.png'), 8, 40, ['enemy', 'ground', 'heavy'], SW)
add('swamp-ghost', 'Hồn đầm lầy', frames_from_dir(f'{SWAMP}Sprites/Ghost/Flying/*.png'), 8, 40, ['enemy', 'flying'], SW)
add('forest-hero', 'Hiệp sĩ rừng', frames_from_dir(f'{TINY}/sprites/hero/walk/hero-walk-side/*.png'), 10, 24, ['hero'], TR)
add('forest-hero-front', 'Hiệp sĩ rừng (đi xuống)', frames_from_dir(f'{TINY}/sprites/hero/walk/hero-walk-front/*.png'), 10, 24, ['hero'], TR)
add('mole', 'Chuột chũi', frames_from_dir(f'{TINY}/sprites/mole/walk/mole-walk-side/*.png'), 8, 18, ['enemy', 'ground'], TR)
add('treant', 'Người cây', frames_from_dir(f'{TINY}/sprites/treant/walk/treant-walk-side/*.png'), 6, 30, ['enemy', 'ground', 'heavy', 'boss'], TR)

with open(f'{OUT}/library/library.json', 'w', encoding='utf8') as f:
    json.dump(LIBRARY, f, ensure_ascii=False, indent=1)
for e in LIBRARY:
    print(f"{e['id']:18} {e['frameW']}x{e['frameH']} x{e['frames']}")

# module JS cho runtime + trình biên tập (kích thước gốc để pixel sắc nét)
FACES_LEFT = {'opossum', 'eagle', 'skeleton', 'skeleton-clothed', 'skeleton-rise', 'hellhound', 'drone', 'swamp-thing', 'swamp-ghost', 'treant'}
with open(f'{OUT}/../runtime/library.js', 'w', encoding='utf8') as f:
    f.write('// Thư viện hình có sẵn (sinh bởi scripts/prepare-themes.py từ các gói CC0 của ansimuz). Dùng bằng mã "lib:<id>".\n')
    f.write('export const LIBRARY = [\n')
    for e in LIBRARY:
        e = {**e, 'size': e['frameH'], 'facesLeft': e['id'] in FACES_LEFT}
        f.write('  ' + json.dumps(e, ensure_ascii=False) + ',\n')
    f.write('];\nexport const LIBRARY_BY_ID = Object.fromEntries(LIBRARY.map((e) => [e.id, e]));\n')
