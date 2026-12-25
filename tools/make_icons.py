"""元の絵 icon.png（512px の正方形）から、ホーム画面などで使うアイコンを書き出す。

使い方: python tools/make_icons.py
- icon-192.png / icon-512.png: 角を丸め、角の外を透明にする（PC やアプリ一覧でそのまま使われる）
- apple-touch-icon.png: 180px の正方形（iPhone が角を丸める）
- icon-maskable-512.png: 中身を 72% に縮めて真ん中に置き、まわりは端の色をのばして埋める（Android が円などで切り抜く）
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RADIUS = 14 / 64  # 角の丸み（一辺に対する割合）


def rounded(img: Image.Image, size: int) -> Image.Image:
    big = img.resize((size * 4, size * 4), Image.LANCZOS)
    mask = Image.new('L', big.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big.width - 1, big.height - 1), radius=int(big.width * RADIUS), fill=255)
    big.putalpha(mask)
    return big.resize((size, size), Image.LANCZOS)


def maskable(img: Image.Image, size: int, scale: float = 0.72) -> Image.Image:
    inner = int(size * scale)
    small = np.asarray(img.resize((inner, inner), Image.LANCZOS))
    pad = (size - inner) // 2
    rest = size - inner - pad
    arr = np.pad(small, ((pad, rest), (pad, rest), (0, 0)), mode='edge')
    return Image.fromarray(arr)


def main() -> None:
    src = Image.open(ROOT / 'icon.png').convert('RGBA')
    rounded(src, 192).save(ROOT / 'icon-192.png')
    rounded(src, 512).save(ROOT / 'icon-512.png')
    src.convert('RGB').resize((180, 180), Image.LANCZOS).save(ROOT / 'apple-touch-icon.png')
    maskable(src, 512).save(ROOT / 'icon-maskable-512.png')


if __name__ == '__main__':
    main()
