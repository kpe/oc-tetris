"""Generate PWA icons for TETRA (run: uv run --with pillow python scripts/gen_icons.py)."""

import os

from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "icons")

BG_TOP = (16, 26, 48)
BG_BOT = (7, 11, 22)
COLORS = {
    "I": (63, 216, 240),
    "O": (255, 210, 63),
    "T": (180, 92, 255),
    "S": (74, 222, 128),
    "Z": (255, 92, 108),
    "J": (92, 139, 255),
    "L": (255, 154, 63),
}


def lighten(c, f):
    return tuple(int(v + (255 - v) * f) for v in c)


def darken(c, f):
    return tuple(int(v * (1 - f)) for v in c)


def gradient_bg(size):
    img = Image.new("RGBA", (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        r = int(BG_TOP[0] + (BG_BOT[0] - BG_TOP[0]) * t)
        g = int(BG_TOP[1] + (BG_BOT[1] - BG_TOP[1]) * t)
        b = int(BG_TOP[2] + (BG_BOT[2] - BG_TOP[2]) * t)
        for x in range(size):
            px[x, y] = (r, g, b, 255)
    return img


def block(draw, x, y, s, color):
    r = s * 0.2
    draw.rounded_rectangle(
        [x, y, x + s, y + s],
        radius=r,
        fill=color,
        outline=darken(color, 0.45),
        width=max(2, int(s * 0.05)),
    )
    draw.rounded_rectangle(
        [x + s * 0.12, y + s * 0.10, x + s * 0.88, y + s * 0.38],
        radius=r * 0.5,
        fill=lighten(color, 0.38),
    )


def compose(size=512):
    img = gradient_bg(size)
    k = size / 512

    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    cx, cy = 256 * k, 210 * k
    gd.ellipse([cx - 190 * k, cy - 130 * k, cx + 190 * k, cy + 130 * k], fill=(180, 92, 255, 90))
    glow = glow.filter(ImageFilter.GaussianBlur(60 * k))
    img.alpha_composite(glow)

    draw = ImageDraw.Draw(img)

    cell = 88 * k
    x0, y0 = 124 * k, 122 * k
    for cx_, cy_ in [(1, 0), (0, 1), (1, 1), (2, 1)]:
        block(draw, x0 + cx_ * cell, y0 + cy_ * cell, cell, COLORS["T"])

    cell2 = 76 * k
    gap = 10 * k
    row_colors = [COLORS["J"], COLORS["S"], COLORS["O"], COLORS["I"], COLORS["L"]]
    total = 5 * cell2 + 4 * gap
    x = (size - total) / 2
    y = 366 * k
    for c in row_colors:
        block(draw, x, y, cell2, c)
        x += cell2 + gap

    block(draw, 396 * k, 66 * k, 30 * k, COLORS["Z"])
    block(draw, 84 * k, 88 * k, 22 * k, COLORS["S"])
    return img


def rounded_mask(img, radius):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.size[0] - 1, img.size[1] - 1], radius=radius, fill=255)
    out = img.copy()
    out.putalpha(mask)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    base = compose(512)
    rounded = rounded_mask(base, 108)

    maskable = gradient_bg(512)
    inner = base.resize((440, 440), Image.LANCZOS)
    maskable.paste(inner, (36, 36), inner)

    rounded.resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, "icon-192.png"))
    rounded.save(os.path.join(OUT, "icon-512.png"))
    maskable.save(os.path.join(OUT, "maskable-512.png"))
    maskable.resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, "maskable-192.png"))
    maskable.resize((180, 180), Image.LANCZOS).save(os.path.join(OUT, "apple-touch-icon-180.png"))
    print("icons written to", os.path.abspath(OUT))


if __name__ == "__main__":
    main()
