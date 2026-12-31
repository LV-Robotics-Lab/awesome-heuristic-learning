"""Assemble the browser inputs and their digest manifest outside the checkout."""
from pathlib import Path
from hashlib import sha256
import json
import shutil
import sys
from inject import FUNCS

target = Path(sys.argv[1])
web = Path(sys.argv[2])
target.mkdir(parents=True, exist_ok=True)
pairs = {
    'planner.bin': 'traced.wasm', 'rack.bin': 'case.bin', 'shelves.bin': 'mb.f32',
    'baxter.cpp.txt': 'compact/baxter.cpp',
    'audit.cpp.txt': Path(__file__).with_name('audit.cpp'),
    'travel.js': web/'travel.js',
    'baxter.bin': 'model/baxter.bin', 'model.json': 'model/model.json'
}
for dst, src in pairs.items():
    shutil.copyfile(src, target/dst)
valid=Path('allowed.txt').read_text().strip()
assert len(valid) == 1800 and set(valid) <= set('01')
files={k: sha256((target/k).read_bytes()).hexdigest() for k in sorted(pairs)}
(target/'inputs.js').write_text(
    'export const stamps='+json.dumps(files,separators=(',',':'))+';\n'
    'export const frames='+json.dumps(FUNCS)+';\n'
    'export const allowed="'+valid+'";\n'
)
