"""Create self-contained, layout-stable SVG thumbnails for GitHub's Markdown renderer."""
from pathlib import Path
from xml.etree import ElementTree
ROOT = Path(__file__).resolve().parents[1]


def digits(samples):
    parts = ['<g transform="rotate(-7 150 92) translate(47 15)">',
             '<path fill="#fff" stroke="#ccc" d="M0 0h204v153H0Z"/>',
             '<path stroke="#dadad6" d="M0 51h204M0 102h204M51 0v153M102 0v153M153 0v153"/>']
    for i, num in enumerate([7, 2, 1, 0, 4, 9, 5, 8, 6, 3, 11, 12]):
        pixels = samples[num]['pixels']
        color = '#ff5021' if num in (2, 5, 6) else '#222'
        # Run-length encoding keeps these tiny binary digit previews readable.
        pieces = []
        for y in range(28):
            start = None
            for x in range(29):
                lit = x < 28 and pixels[y*28+x] >= 88
                if lit and start is None:
                    start = x
                if not lit and start is not None:
                    pieces.append(f'M{start} {y}h{x-start}v1H{start}Z')
                    start = None
        parts.append(f'<path fill="{color}" transform="translate({51*(i%4)+2} {51*(i//4)+2}) scale(1.68)" d="{"".join(pieces)}"/>')
    return ''.join(parts) + '</g>'


def generate(samples):
    folder = ROOT / '.github' / 'showcase'
    folder.mkdir(exist_ok=True, parents=True)
    for key in ('pen', 'ball', 'mnist', 'tanks'):
        if key == 'mnist':
            artwork = digits(samples)
        else:
            shape = (ROOT/'docs'/'assets'/f'{key}.svg').read_text(encoding='utf8')
            artwork = shape.replace('<svg ', '<svg x="28" y="8" width="244" height="168" ', 1)
        fig = f'''<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184">
<defs><pattern id="grid" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r=".86" fill="#dfdfdc"/></pattern></defs>
<rect width="300" height="184" rx="12" fill="#fdfcf9"/>
<rect width="300" height="184" rx="12" fill="url(#grid)"/>
{artwork}
</svg>
'''
        ElementTree.fromstring(fig)
        (folder/f'{key}.svg').write_text(fig, encoding='utf8')
