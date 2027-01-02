"""Prepare the compiler and content pins. Pass the pinned tracker and wasm-clang roots."""
from pathlib import Path
import hashlib, io, json, sys, tarfile, zlib

lab = Path(__file__).resolve().parents[2] / 'docs' / 'lab'
out = lab / 'code-general-tracking'
dist = lab / 'vendor' / 'wasm-clang'
src, clang = map(Path,sys.argv[1:])
dist.mkdir(exist_ok=True,parents=True)
out.mkdir(exist_ok=True,parents=True)

def pin(data):
    return [len(data),hashlib.sha256(data).hexdigest()]

def headers():
    # Only the C library, the system headers and their parent directories.
    buf = io.BytesIO()
    with tarfile.open(clang/'sysroot.tar') as f,tarfile.open(fileobj=buf,mode='w',format=tarfile.GNU_FORMAT) as g:
        for x in f:
            name = x.name.rstrip('/')
            if (name in ['lib','lib/wasm32-wasi','lib/wasm32-wasi/libc.a','lib/clang'] or
                    name.startswith('lib/clang/') or
                    (name.startswith('include') and not name.startswith('include/c++') and not name.endswith('.hpp'))):
                g.addfile(x,f.extractfile(x) if x.isfile() else None)
    return buf.getvalue()

bins = {}
for name in ['clang','lld','memfs','sysroot.tar']:
    b = headers() if name=='sysroot.tar' else (clang/name).read_bytes()
    gz = zlib.compressobj(8, zlib.DEFLATED, 31)
    blob = gz.compress(b)+gz.flush()
    (dist/(name+'.gz')).write_bytes(blob)
    bins[name]=pin(b)
    print(name,len(blob))
(dist/'shared.js').write_bytes((clang/'shared.js').read_bytes()+b'\nexport {API};\n')
(dist/'LICENSE.txt').write_bytes((clang/'LICENSE').read_bytes())
(dist/'LLVM-License.txt').write_bytes((clang/'LICENSE.llvm').read_bytes())
(dist/'bins.js').write_text('export const bins='+json.dumps(bins,indent=2)+';\n')
pins={name:pin((src/name).read_bytes()) for name in [
    'g1_tracker/'+p for p in ['g1body.c','g1_numbers.npz','g1body.py','estimator.py','tracker.py','__init__.py']
]+['scripts/example.py']}
(out/'pins.js').write_text('export const revision="5fdd59a48c83a88990546993fa0f2bfb24b299e2";\nexport const pins='+json.dumps(pins,indent=2)+';\n')
