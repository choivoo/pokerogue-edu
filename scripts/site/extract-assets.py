"""공식 사이트에 쓸 게임 에셋(배경 장면, 포켓몬 그림)을 assets/ 에서 뽑아 site/media/ 에 만든다.
게임 안에 이미 들어 있는 원본 에셋만 쓴다. (사용법: python3 scripts/site/extract-assets.py)"""
import json
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
IMG = os.path.join(ROOT, "assets", "images")
OUT = os.path.join(ROOT, "site", "media")

# 장면(바이옴) 배경: 배경 + 바닥을 합친다
BIOMES = ["plains", "forest", "cave", "volcano", "beach", "desert", "snowy_forest", "jungle", "lake", "mountain",
          "meadow", "graveyard", "temple", "space", "ruins", "sea", "swamp", "power_plant", "abyss", "ice_cave"]
MONS = [1, 4, 7, 25, 133, 94, 448, 149, 6, 9, 3, 150, 249, 384, 282, 151, 39, 143, 131, 196, 197, 244, 658, 700]


def scene(name):
    bg = Image.open(os.path.join(IMG, "arenas", f"{name}_bg.png")).convert("RGBA")
    out = Image.new("RGBA", bg.size)
    out.paste(bg, (0, 0))
    a = os.path.join(IMG, "arenas", f"{name}_a.png")
    if os.path.exists(a):
        ground = Image.open(a).convert("RGBA")
        out.alpha_composite(ground, (0, bg.size[1] - ground.size[1]))
    out.save(os.path.join(OUT, "biomes", f"{name}.png"), optimize=True)


def mon(dex):
    atlas = Image.open(os.path.join(IMG, "pokemon", f"{dex}.png")).convert("RGBA")
    data = json.load(open(os.path.join(IMG, "pokemon", f"{dex}.json")))
    frames = data["textures"][0]["frames"] if "textures" in data else data["frames"]
    f = frames[0]["frame"]
    sprite = atlas.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
    bbox = sprite.getbbox()
    if bbox:
        sprite = sprite.crop(bbox)
    sprite.save(os.path.join(OUT, "mons", f"{dex}.png"), optimize=True)


if __name__ == "__main__":
    for b in BIOMES:
        try:
            scene(b)
        except Exception as e:
            print("건너뜀(장면)", b, e)
    for m in MONS:
        try:
            mon(m)
        except Exception as e:
            print("건너뜀(포켓몬)", m, e)
    print("완료")
