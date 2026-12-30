"""Adapt the pinned MIT LZMA decoder to a side-effect-free ES module."""
import hashlib
from pathlib import Path
import shutil
import sys

package = Path(sys.argv[1])
root = Path(__file__).resolve().parents[2] / 'docs/lab/gaofive'
data = (package / 'src/lzma-d.js').read_bytes()
if hashlib.sha256(data).hexdigest() != '5995a52fee48eb099976d754de8dda1d5d2b8f0400c2393faefacc4bbf7e6f7b':
    raise ValueError('Expected lzma 2.3.2')
text = data.decode().split("    /// If we're in a Web Worker")[0]
text += '    return {decompress:decompress};\n}());\nexport {LZMA};\n'
(root / 'lzma.js').write_text('// Adapted to ES modules. Worker handler and CommonJS exports removed.\n' + '\n'.join(line.rstrip() for line in text.splitlines())+'\n')
shutil.copyfile(package / 'LICENSE',root / 'LICENSE-LZMA.txt')
