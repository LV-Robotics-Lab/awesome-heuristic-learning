"""Build the calibrated, deterministic RGB camera with the WASI SDK."""
import gzip,sys,subprocess,tempfile
from pathlib import Path
root=Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)/'sensor.wasm'
    subprocess.run([Path(sys.argv[1])/'bin/clang','-std=c11','-O3','-Wall','-Wextra',
                    '-ffp-contract=off','-mexec-model=reactor','-Wl,--strip-all',
                    '-Wl,--threads=1','-Wl,--initial-memory=16777216',
                    root/'sensor.c','-o',p],check=True)
    out=root.parents[1]/'docs/lab/hl3550/sensor.bin'
    out.write_bytes(gzip.compress(p.read_bytes(),mtime=0))
    print(p.stat().st_size,out.stat().st_size)
