"""Build the self-contained ray sensor with WASI SDK 35."""
import gzip
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile

root=Path(__file__).resolve().parent
dest=root.parents[1]/'docs/lab/myjepa'
with tempfile.TemporaryDirectory() as tmp:
    file=Path(tmp)/'rays.wasm'
    partition=Path(tmp)/'partition.o'
    subprocess.run([Path(sys.argv[1])/'bin/clang++','-std=c++17','-fno-exceptions','-O3',
                    '-c',root/'partition.cc','-o',partition],check=True)
    subprocess.run([Path(sys.argv[1])/'bin/clang','-std=c11','-O3','-ffp-contract=off',
                    '-mexec-model=reactor','-Wl,--strip-all','-Wl,--threads=1',
                    '-Wl,--initial-memory=20971520',root/'rays.c',partition,'-o',file],check=True)
    data=file.read_bytes()
    with (dest/'rays.bin').open('wb') as out:
        with gzip.GzipFile(filename='',fileobj=out,mode='wb',mtime=0) as z:
            z.write(data)
    sha=hashlib.sha256(data).hexdigest()
    (dest/'sensor.js').write_text("export const digest='"+sha+"';\n")
    print(len(data),sha)
