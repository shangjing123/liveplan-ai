"""Paths and render settings shared by the local video utilities."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "video_output"
W, H = 1080, 1920
FFMPEG = ("ffmpeg", "-y", "-hide_banner", "-loglevel", "error")
AAC = ("-c:a", "aac", "-b:a", "192k")
CAPTURE_DIR = ROOT / "local-backend" / "data" / "visual"
CAPTURE_SERIES = "auto-1782919667445"
SCREENSHOTS = {
    key: CAPTURE_DIR / f"{CAPTURE_SERIES}-{page}.png"
    for key, page in (("overview", "investOverview"), ("tasks", "controlTable"), ("live", "liveScreen"))
}


def font(size, light=False):
    # The audio-only tool does not require Pillow.
    from PIL import ImageFont

    weight = "Light" if light else "Medium"
    return ImageFont.truetype(f"/System/Library/Fonts/STHeiti {weight}.ttc", size)


def cover(img, width=W, height=H):
    from PIL import Image

    iw, ih = img.size
    scale = max(width / iw, height / ih)
    nw, nh = int(iw * scale), int(ih * scale)
    image = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left, top = (nw - width) // 2, (nh - height) // 2
    return image.crop((left, top, left + width, top + height))
