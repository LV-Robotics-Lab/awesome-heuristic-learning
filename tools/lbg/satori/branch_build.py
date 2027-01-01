"""Build a separate, temporary Python Box2D runtime for the single-world check."""
import argparse
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'box2d'))
from build import FLAGS, source

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('checkout', type=Path, help='pybox2d checkout containing the pinned revision')
p.add_argument('output', type=Path, help='new temporary source and build directory')
args = p.parse_args()
folder = args.output.resolve()
folder.mkdir(exist_ok=False)
source(args.checkout, folder)
path = folder / 'Box2D/Common/b2Settings.cpp'
src = path.read_text()
lo, hi = src.index('void* b2Alloc('), src.index('// You can modify this')
path.write_text(src[:lo] + (HERE / 'buffer.inc').read_text() + src[hi:])
flags = ' '.join(FLAGS)
subprocess.run([sys.executable, 'setup.py', 'build_ext', '--inplace', '--force'],
               cwd=folder, check=True, env=dict(os.environ, CXXFLAGS=flags, CFLAGS=flags))
print(folder/'library')
