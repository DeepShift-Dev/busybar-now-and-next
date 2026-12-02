#!/usr/bin/env python3
"""
Draws Now & Next's pictures from tools/pictures.py into the files the app shows:

    python3 tools/make_art.py [--sheets <folder>]

- src/images/<name>.png        the 14x14 picture of a block happening now
- src/images/<name>_next.png   the 7x7 picture of the block that comes next
- src/animations/<name>.anim   the move between them, 32x14, in four sections: "arrive" (the next picture grows from
                               its place under the name into the big place), "leave" (the picture now slides out to
                               the left), and the two played backwards, "unarrive" and "unleave"
- src/images/sign_warn.png     the warning sign of a day that cannot be read (the hint cards' button pictures are
                               drawn by src/buttons.ts)
- src/appmeta/icon_*.png       the app's icons, to BUSY's rules: 8x8 in colour, 11x11 in one grey

--sheets also writes enlarged sheets to look at without a BUSY Bar: every picture, the moves frame by frame, and the
icons at 8x.

The .anim files are packed with the BUSY Bar firmware's own encoder (scripts/seq2anim.py of
github.com/busy-app/busybar-firmware), handed the frames directly, at 25 frames a second: the rate the firmware
plays exactly. Set BUSY_FIRMWARE_SCRIPTS to the folder that holds seq2anim.py. Needs Pillow.
"""

import math
import os
import sys
import types
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pictures import PALETTE, PICTURES, grid  # noqa: E402

APP = Path(__file__).resolve().parent.parent
IMAGES = APP / "src/images"
ANIMATIONS = APP / "src/animations"
APPMETA = APP / "src/appmeta"
ENCODER = Path(os.environ.get("BUSY_FIRMWARE_SCRIPTS", APP.parent / ".tools/firmware-encoder/scripts"))

FPS = 25
BIG, SMALL = 14, 7
# The animation's canvas sits on the display at (0, 1): the big picture's place is (1, 0) on it, the next picture's
# place under the name is (17, 7) (on the display: x 1 and 17, y 1 and 8, as in src/front.ts).
CANVAS = (32, 14)
BIG_AT = (1, 0)
SMALL_AT = (17, 7)
# Frames of a move (12 at 25 a second: about half a second), and still frames after it, so the last picture holds
# until the app draws the still picture in its place.
MOVE_FRAMES = 12
LEAVE_FRAMES = 8
HOLD_FRAMES = 4

CLEAR = (0, 0, 0, 0)


def rgba(hex_color):
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def paint(rows, colors):
    """A picture from rows of letters, '.' see-through."""
    image = Image.new("RGBA", (len(rows[0]), len(rows)), CLEAR)
    for y, row in enumerate(rows):
        if len(row) != len(rows[0]):
            raise SystemExit(f"row {y} is {len(row)} wide, not {len(rows[0])}: {row}")
        for x, letter in enumerate(row):
            if letter != ".":
                image.putpixel((x, y), colors[letter])
    return image


COLORS = {letter: rgba(value) for letter, value in PALETTE.items()}


def picture(name, size):
    big, small = PICTURES[name]
    rows = grid(big if size == BIG else small)
    if len(rows) != size:
        raise SystemExit(f"{name}: {len(rows)} rows, not {size}")
    return paint(rows, COLORS)


# --- the move between the Next place and the big place -------------------------------------------------------------


def ease_in_out(t):
    return t * t * (3 - 2 * t)


def ease_in(t):
    return t * t


def at_size(name, size):
    """The picture at a size between 7 and 14: the drawn ones at their own sizes, the big one scaled between."""
    if size <= SMALL:
        return picture(name, SMALL)
    if size >= BIG:
        return picture(name, BIG)
    return picture(name, BIG).resize((size, size), Image.NEAREST)


def frame(image=None, at=(0, 0)):
    canvas = Image.new("RGBA", CANVAS, CLEAR)
    if image is not None and at[0] > -image.width:
        canvas.alpha_composite(image, (max(0, at[0]), at[1]), (max(0, -at[0]), 0))
    return canvas


def arrive(name):
    """The next picture growing from its place under the name into the big place: slowly at first, while the picture
    now gets out of its way."""
    frames = []
    for k in range(MOVE_FRAMES):
        e = ease_in_out(k / (MOVE_FRAMES - 1))
        size = round(SMALL + (BIG - SMALL) * e)
        x = round(SMALL_AT[0] + (BIG_AT[0] - SMALL_AT[0]) * e)
        y = round(SMALL_AT[1] + (BIG_AT[1] - SMALL_AT[1]) * e)
        frames.append(frame(at_size(name, size), (x, y)))
    return frames


def leave(name):
    """The picture now sliding out to the left, faster as it goes, gone two thirds of the way through the move."""
    big = picture(name, BIG)
    frames = []
    for k in range(MOVE_FRAMES):
        e = min(1.0, ease_in(k / (LEAVE_FRAMES - 1)))
        x = round(BIG_AT[0] + (-BIG - 1 - BIG_AT[0]) * e)
        frames.append(frame(big, (x, BIG_AT[1])))
    return frames


def held(frames):
    return frames + [frames[-1]] * HOLD_FRAMES


def sections(name):
    """The four sections of a picture's .anim, each held on its last frame."""
    a, l = arrive(name), leave(name)
    return [("arrive", held(a)), ("leave", held(l)), ("unarrive", held(a[::-1])), ("unleave", held(l[::-1]))]


def encoder():
    """The firmware's converter, handed pictures instead of files. Its command line part wants colorlog, unused here."""
    sys.modules.setdefault("colorlog", types.ModuleType("colorlog"))
    sys.path.insert(0, str(ENCODER))
    try:
        import seq2anim
    except ImportError as err:
        raise SystemExit(f"The firmware's encoder was not found in {ENCODER} ({err}). Set BUSY_FIRMWARE_SCRIPTS.")

    class Direct:
        @staticmethod
        def open(image):
            return image

    seq2anim.Image = Direct
    return seq2anim.BSBAnimConverter()


def save_anim(convert, name, parts):
    frames, meta_sections = [], []
    for section, section_frames in parts:
        meta_sections.append({"name": section, "start": len(frames), "end": len(frames) + len(section_frames) - 1})
        frames += section_frames
    meta = {"fps": FPS, "color_mode": "argb8888", "sections": meta_sections}
    path = ANIMATIONS / f"{name}.anim"
    with open(path, "wb") as out:
        convert._do_convert(meta, frames, out)
    return path.stat().st_size


# --- signs: the warning of a day that cannot be read --------------------------------------------------------------

WARN_14 = """
......yy......
.....yyYY.....
.....yyYY.....
....yyDDYY....
....yyDDYY....
...yyyDDyYY...
...yyyDDyyY...
..yyyyDDyyYY..
..yyyyDDyyyY..
.uyyyyyyyyyYY.
.uyyyyDDyyyyY.
uuyyyyDDyyyyYY
uuuuuuuuuuuuuu
..............
"""

SIGN_COLORS = {
    "y": COLORS["y"],
    "Y": COLORS["Y"],
    "u": COLORS["u"],
    "D": rgba("#2A2E38"),
}


def signs():
    return {"warn": paint(grid(WARN_14), SIGN_COLORS)}


# --- app icons ------------------------------------------------------------------------------------------------------
# The object: two picture cards, the way a Now and Next board holds them; the card in front (now) shows a sun, the one
# behind (next) is blue. 8x8 in three tones per colour, lit from the top right; 11x11 in BUSY's one grey.

ICON_FRONT = """
...bbbbB
...bbbbB
WWWWWbbB
wyYwWbbB
wuywWvbB
wwwwWvvb
gwwwWvv.
ggggg...
"""

ICON_BACK = """
....#######
....#######
....#######
#######.###
#######.###
##...##.###
##...##.###
##...##....
#######....
#######....
#######....
"""


def icons():
    front = paint(grid(ICON_FRONT), COLORS)
    back = paint(grid(ICON_BACK), {"#": rgba("#888888")})
    return front, back


# --- sheets to look at without a bar ------------------------------------------------------------------------------


def enlarge(image, scale, background=(0, 0, 0, 255)):
    tile = Image.new("RGBA", image.size, background)
    tile.alpha_composite(image)
    return tile.resize((image.width * scale, image.height * scale), Image.NEAREST)


def sheet_pictures(path, scale=8):
    names = list(PICTURES)
    per_row = 6
    cell_w, cell_h = (BIG + 3 + SMALL + 3) * scale, (BIG + 5) * scale
    sheet = Image.new("RGBA", (per_row * cell_w, math.ceil(len(names) / per_row) * cell_h), (0, 0, 0, 255))
    draw = ImageDraw.Draw(sheet)
    for i, name in enumerate(names):
        x, y = (i % per_row) * cell_w, (i // per_row) * cell_h
        sheet.alpha_composite(enlarge(picture(name, BIG), scale), (x + scale, y + scale))
        sheet.alpha_composite(enlarge(picture(name, SMALL), scale), (x + (BIG + 3) * scale, y + scale))
        draw.text((x + scale, y + (BIG + 2) * scale), name, fill=(200, 205, 215, 255))
    sheet.save(path)


def sheet_moves(path, names=("homework", "dinner", "bath"), scale=6):
    rows = []
    for name in names:
        for section, frames in sections(name):
            rows.append((f"{name} {section}", frames))
    cell_w, cell_h = (CANVAS[0] + 2) * scale, (CANVAS[1] + 2) * scale
    width = max(len(frames) for _label, frames in rows) * cell_w
    sheet = Image.new("RGBA", (width + 120, len(rows) * cell_h), (30, 30, 30, 255))
    draw = ImageDraw.Draw(sheet)
    for r, (label, frames) in enumerate(rows):
        draw.text((4, r * cell_h + 4), label, fill=(220, 220, 220, 255))
        for k, image in enumerate(frames):
            sheet.alpha_composite(enlarge(image, scale), (120 + k * cell_w, r * cell_h + scale))
    sheet.save(path)


def sheet_icons(path, scale=8):
    front, back = icons()
    tiles = [("8x8", front), ("11x11", back)]
    cell = 14 * scale
    sheet = Image.new("RGBA", (len(tiles) * (cell + scale * 2) + scale * 2, cell + 40), (0, 0, 0, 255))
    draw = ImageDraw.Draw(sheet)
    for i, (label, image) in enumerate(tiles):
        x = scale * 2 + i * (cell + scale * 2)
        sheet.alpha_composite(enlarge(image, scale), (x, scale))
        draw.text((x, cell + 16), label, fill=(220, 220, 220, 255))
        # And at its real size, beside the enlargement.
        sheet.alpha_composite(image, (x + image.width * scale + scale, scale))
    sheet.save(path)


def main():
    args = sys.argv[1:]
    sheets = Path(args[args.index("--sheets") + 1]) if "--sheets" in args else None
    IMAGES.mkdir(parents=True, exist_ok=True)
    ANIMATIONS.mkdir(parents=True, exist_ok=True)
    for name in PICTURES:
        picture(name, BIG).save(IMAGES / f"{name}.png")
        picture(name, SMALL).save(IMAGES / f"{name}_next.png")
    for name, image in signs().items():
        image.save(IMAGES / f"sign_{name}.png")
    convert = encoder()
    total = sum(save_anim(convert, name, sections(name)) for name in PICTURES)
    print(f"{len(PICTURES)} pictures, {len(PICTURES)} moves ({total / 1024:.0f} KiB of animation)")
    front, back = icons()
    front.save(APPMETA / "icon_front_8x8.png")
    back.save(APPMETA / "icon_back_11x11.png")
    if sheets is not None:
        sheets.mkdir(parents=True, exist_ok=True)
        sheet_pictures(sheets / "pictures.png")
        sheet_moves(sheets / "moves.png")
        sheet_icons(sheets / "icons.png")
        print(f"sheets in {sheets}")


if __name__ == "__main__":
    main()
