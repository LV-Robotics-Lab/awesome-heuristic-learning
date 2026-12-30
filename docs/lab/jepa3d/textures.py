"""Procedural warm maple-wood + jet-black laser-engraved A-Z top textures."""

from __future__ import annotations

import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("HJEPA_DATA_DIR", str(REPO_ROOT / ".cache")))
MODELS_DIR = REPO_ROOT / "models"
RESULTS_DIR = REPO_ROOT / "results"
RECORDINGS_DIR = REPO_ROOT / "recordings"

TEXTURE_DIR = DATA_DIR / "mj_assets" / "textures"
PASTEL_TEXTURE_DIR = DATA_DIR / "mj_assets" / "pastel_textures"
COLOR_TEXTURE_DIR = DATA_DIR / "mj_assets" / "color_textures"

TRAIN_FONTS: tuple[str, ...] = ("arialbd", "calibrib", "segoeuib")
TEST_FONTS: tuple[str, ...] = ("verdanab",)
ALL_FONTS: tuple[str, ...] = TRAIN_FONTS + TEST_FONTS
LETTERS: str = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

_FONT_SEARCH_DIRS: tuple[Path, ...] = (
    Path(r"C:\Windows\Fonts"),
    Path("/System/Library/Fonts"),
    Path("/System/Library/Fonts/Supplemental"),
    Path("/Library/Fonts"),
    Path("/usr/share/fonts/truetype/dejavu"),
    Path("/usr/share/fonts/truetype/liberation"),
    Path("/usr/share/fonts/truetype/noto"),
    Path("/usr/share/fonts/truetype/freefont"),
    Path("/usr/share/fonts/dejavu"),
    Path("/usr/share/fonts/liberation"),
    Path("/usr/share/fonts/TTF"),
)

_FONT_CANDIDATES: dict[str, tuple[str, ...]] = {
    "arialbd": ("arialbd.ttf", "Arial Bold.ttf", "LiberationSans-Bold.ttf", "DejaVuSans-Bold.ttf", "FreeSansBold.ttf"),
    "calibrib": ("calibrib.ttf", "Helvetica.ttc", "LiberationSansNarrow-Bold.ttf", "DejaVuSans-Bold.ttf", "FreeSansBold.ttf"),
    "segoeuib": ("segoeuib.ttf", "SFNS.ttf", "HelveticaNeue.ttc", "NotoSans-Bold.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"),
    "verdanab": ("verdanab.ttf", "Verdana Bold.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf", "FreeSansBold.ttf"),
    "ui_regular": ("msyh.ttc", "PingFang.ttc", "NotoSansCJK-Regular.ttc", "segoeui.ttf", "arial.ttf", "Arial.ttf", "Helvetica.ttc", "LiberationSans-Regular.ttf", "DejaVuSans.ttf"),
    "ui_bold": ("msyhbd.ttc", "PingFang.ttc", "NotoSansCJK-Bold.ttc", "segoeuib.ttf", "arialbd.ttf", "Arial Bold.ttf", "Helvetica.ttc", "LiberationSans-Bold.ttf", "DejaVuSans-Bold.ttf"),
}


def resolve_font_path(name: str) -> str | None:
    """Resolve a font name across Windows, macOS, and Linux font directories."""
    candidates = _FONT_CANDIDATES.get(name, (f"{name}.ttf", name))
    for cand in candidates:
        for base in _FONT_SEARCH_DIRS:
            p = base / cand
            if p.is_file():
                return str(p)
    # Last-resort recursive scan for any bold/regular TrueType font on Linux
    if Path("/usr/share/fonts").is_dir():
        want_bold = name.endswith("bd") or name.endswith("b") or "bold" in name
        for p in sorted(Path("/usr/share/fonts").rglob("*.ttf")):
            lo = p.name.lower()
            if want_bold and "bold" in lo and "mono" not in lo:
                return str(p)
            if not want_bold and "regular" in lo and "mono" not in lo:
                return str(p)
    return None


def load_pil_font(name: str, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Load a PIL TrueType font cross-platform with safe default fallback."""
    p = resolve_font_path(name)
    if p:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


FONT_PATHS: dict[str, str | None] = {k: resolve_font_path(k) for k in ALL_FONTS}

# Shared warm maple albedo across ALL 26 letters (zero color coding).
MAPLE_RGB = np.array([234.0, 219.0, 195.0], dtype=np.float32)
INK_RGB = (24, 26, 30)
BORDER_RGB = (196, 174, 144)

# 8 distinct matte pastel tones well-separated from dark slate table (L~54-65),
# all bright (L >= 203 in texture, >= 195 rendered) with chroma spread <= 50 so
# neutral low-saturation detectors remain rock-solid with jet-black ink (L~26).
PASTEL_PALETTE: dict[str, tuple[int, int, int]] = {
    "sky": (184, 212, 230),       # soft sky blue     (L=205.7, spread=46)
    "mint": (180, 224, 204),      # fresh mint green  (L=208.6, spread=44)
    "coral": (238, 192, 196),     # coral pink        (L=206.2, spread=46)
    "lavender": (210, 194, 234),  # soft lavender     (L=203.4, spread=40)
    "butter": (236, 226, 186),    # butter yellow     (L=224.4, spread=50)
    "peach": (236, 206, 188),     # warm peach        (L=212.9, spread=48)
    "sage": (194, 214, 174),      # calm sage         (L=203.5, spread=40)
    "ice": (214, 220, 226),       # cool ice-gray     (L=218.9, spread=12)
}
PASTEL_NAMES: tuple[str, ...] = tuple(PASTEL_PALETTE.keys())


def _make_maple_bg(size: int, seed: int = 7) -> np.ndarray:
    """Create a subtle, consistent warm maple wood grain background."""
    rng = np.random.default_rng(seed)
    y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    grain = (
        np.sin(y * 42.0 + 0.45 * np.sin(x * 9.0)) * 3.8
        + np.sin(y * 96.0 + 0.25 * np.cos(x * 5.0)) * 1.8
        + rng.normal(0.0, 1.2, (size, size)).astype(np.float32)
    )
    img = np.empty((size, size, 3), dtype=np.float32)
    img[..., 0] = MAPLE_RGB[0] + grain
    img[..., 1] = MAPLE_RGB[1] + grain * 0.90
    img[..., 2] = MAPLE_RGB[2] + grain * 0.72
    return np.clip(img, 0, 255).astype(np.uint8)


def _find_font_for_cap_height(font_path: str | None, target_cap_px: float) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Calibrate font point size so uppercase 'H' matches target cap height."""
    if not font_path:
        return ImageFont.load_default()
    probe = ImageFont.truetype(font_path, 100)
    tmp = Image.new("L", (200, 200), 255)
    d = ImageDraw.Draw(tmp)
    bb = d.textbbox((0, 0), "H", font=probe)
    h100 = max(bb[3] - bb[1], 1)
    pt = max(12, int(round(100.0 * target_cap_px / h100)))
    return ImageFont.truetype(font_path, pt)


def generate_letter_texture(
    font_name: str,
    letter: str,
    size: int = 128,
    base_bg: np.ndarray | None = None,
    out_dir: Path = TEXTURE_DIR,
    overwrite: bool = False,
) -> Path:
    """Generate (or reuse cached) 128x128 maple-wood PNG texture for one font/letter."""
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{font_name}_{letter}.png"
    if out_path.exists() and not overwrite:
        return out_path

    if base_bg is None:
        base_bg = _make_maple_bg(size, seed=7)
    img = Image.fromarray(base_bg.copy(), mode="RGB")
    draw = ImageDraw.Draw(img)

    # Subtle bevel border so blocks read crisp even next to each other.
    draw.rectangle([1, 1, size - 2, size - 2], outline=BORDER_RGB, width=2)

    font_path = FONT_PATHS[font_name]
    # Natural cap height ~69% of tile width (within 68-72% spec).
    font = _find_font_for_cap_height(font_path, size * 0.69)

    bbox = draw.textbbox((0, 0), letter, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    # Keep wide glyphs (M, W) comfortably inside bevel border.
    max_w = size * 0.78
    if tw > max_w and font_path:
        scale = max_w / tw
        font = ImageFont.truetype(font_path, max(12, int(font.size * scale)))
        bbox = draw.textbbox((0, 0), letter, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]

    tx = (size - tw) / 2.0 - bbox[0]
    ty = (size - th) / 2.0 - bbox[1]
    draw.text((tx, ty), letter, fill=INK_RGB, font=font)
    img.save(out_path)
    return out_path


def ensure_all_textures(
    fonts: tuple[str, ...] = ALL_FONTS,
    size: int = 128,
    out_dir: Path = TEXTURE_DIR,
    overwrite: bool = False,
) -> dict[tuple[str, str], Path]:
    """Ensure all (font, A-Z) textures exist in out_dir and return their paths."""
    out_dir.mkdir(parents=True, exist_ok=True)
    base_bg = _make_maple_bg(size, seed=7)
    mapping: dict[tuple[str, str], Path] = {}
    for font_name in fonts:
        if font_name not in FONT_PATHS:
            raise ValueError(f"Unknown font: {font_name}")
        for ch in LETTERS:
            mapping[(font_name, ch)] = generate_letter_texture(
                font_name=font_name,
                letter=ch,
                size=size,
                base_bg=base_bg,
                out_dir=out_dir,
                overwrite=overwrite,
            )
    return mapping


def texture_path_xml(font_name: str, letter: str, out_dir: Path = TEXTURE_DIR) -> str:
    """Return forward-slash absolute path suitable for MJCF <texture file='...'>."""
    return str(out_dir / f"{font_name}_{letter}.png").replace("\\", "/")


def _make_pastel_bg(rgb: tuple[int, int, int], size: int, seed: int = 17) -> np.ndarray:
    """Create a subtle matte painted-wood pastel background with gentle micro-texture."""
    rng = np.random.default_rng(seed)
    y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    grain = (
        np.sin(y * 36.0 + 0.35 * np.sin(x * 8.0)) * 1.8
        + rng.normal(0.0, 1.1, (size, size)).astype(np.float32)
    )
    img = np.empty((size, size, 3), dtype=np.float32)
    img[..., 0] = float(rgb[0]) + grain
    img[..., 1] = float(rgb[1]) + grain
    img[..., 2] = float(rgb[2]) + grain
    return np.clip(img, 0, 255).astype(np.uint8)


def generate_pastel_letter_texture(
    color_name: str,
    font_name: str,
    letter: str,
    size: int = 128,
    base_bg: np.ndarray | None = None,
    out_dir: Path = PASTEL_TEXTURE_DIR,
    overwrite: bool = False,
) -> Path:
    """Generate (or reuse cached) 128x128 matte pastel PNG texture for (color, font, letter)."""
    if color_name not in PASTEL_PALETTE:
        raise ValueError(f"Unknown pastel color: {color_name}")
    if font_name not in FONT_PATHS:
        raise ValueError(f"Unknown font: {font_name}")
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{color_name}_{font_name}_{letter}.png"
    if out_path.exists() and not overwrite:
        return out_path

    rgb = PASTEL_PALETTE[color_name]
    if base_bg is None:
        base_bg = _make_pastel_bg(rgb, size, seed=17 + PASTEL_NAMES.index(color_name))
    img = Image.fromarray(base_bg.copy(), mode="RGB")
    draw = ImageDraw.Draw(img)

    border_rgb = tuple(max(0, int(round(c * 0.84))) for c in rgb)
    draw.rectangle([1, 1, size - 2, size - 2], outline=border_rgb, width=2)

    font_path = FONT_PATHS[font_name]
    font = _find_font_for_cap_height(font_path, size * 0.69)

    bbox = draw.textbbox((0, 0), letter, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    max_w = size * 0.78
    if tw > max_w and font_path:
        scale = max_w / tw
        font = ImageFont.truetype(font_path, max(12, int(font.size * scale)))
        bbox = draw.textbbox((0, 0), letter, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]

    tx = (size - tw) / 2.0 - bbox[0]
    ty = (size - th) / 2.0 - bbox[1]
    draw.text((tx, ty), letter, fill=INK_RGB, font=font)
    img.save(out_path)
    return out_path


def ensure_pastel_textures(
    colors: tuple[str, ...] = PASTEL_NAMES,
    fonts: tuple[str, ...] = ALL_FONTS,
    size: int = 128,
    out_dir: Path = PASTEL_TEXTURE_DIR,
    overwrite: bool = False,
) -> dict[tuple[str, str, str], Path]:
    """Ensure cached pastel textures exist under PASTEL_TEXTURE_DIR."""
    out_dir.mkdir(parents=True, exist_ok=True)
    mapping: dict[tuple[str, str, str], Path] = {}
    for ci, color_name in enumerate(colors):
        if color_name not in PASTEL_PALETTE:
            raise ValueError(f"Unknown pastel color: {color_name}")
        base_bg = _make_pastel_bg(PASTEL_PALETTE[color_name], size, seed=17 + ci)
        for font_name in fonts:
            if font_name not in FONT_PATHS:
                raise ValueError(f"Unknown font: {font_name}")
            for ch in LETTERS:
                mapping[(color_name, font_name, ch)] = generate_pastel_letter_texture(
                    color_name=color_name,
                    font_name=font_name,
                    letter=ch,
                    size=size,
                    base_bg=base_bg,
                    out_dir=out_dir,
                    overwrite=overwrite,
                )
    return mapping


def pastel_texture_path_xml(
    color_name: str,
    font_name: str,
    letter: str,
    out_dir: Path = PASTEL_TEXTURE_DIR,
) -> str:
    """Return forward-slash absolute path suitable for MJCF pastel <texture file='...'>."""
    return str(out_dir / f"{color_name}_{font_name}_{letter}.png").replace("\\", "/")


if __name__ == "__main__":
    paths = ensure_all_textures(overwrite=True)
    print(f"Generated {len(paths)} maple-wood textures in {TEXTURE_DIR}")
    sample = np.asarray(Image.open(paths[("arialbd", "J")]))
    print(f"Sample J shape={sample.shape}, corner_rgb={sample[6,6]}, min_rgb={sample.min(axis=(0,1))}")
