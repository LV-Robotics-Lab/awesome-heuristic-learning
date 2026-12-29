"""Build single-threaded MuJoCo and separately replaceable libm modules."""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess as sp
import sys
import tarfile
from tempfile import TemporaryDirectory
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mj315.build import extract, CCD

OUT = HERE.parents[1] / 'docs/lab/vendor/mj311'
# EnvPool v1.4.0, envpool/workspace0.bzl.
DIGEST = 'f6346a0bab22bc0db5cabfe299fd3819b8b9bab67907c1ec0d243c675635ea3d'


def unpack(source, root):
    with source.open('rb') as f:
        assert hashlib.file_digest(f, 'sha256').hexdigest() == DIGEST
    with tarfile.open(source) as archive:
        for member in archive:
            filename = member.name.removeprefix('mujoco-3.11.0/')
            if filename == 'LICENSE' or filename.startswith(('include/', 'src/engine/')):
                member.name = filename
                archive.extract(member, root/'mj', filter='data')


def inverse_trig(source):
    """Keep the x86-64 libm rounding at statement boundaries.

    GCC on the reference target contracts the Taylor and table products with
    the following addition. Clang's C mode on WASM contracts only within one
    statement. The last acos branch reuses a separately rounded product.
    """
    def change(code, a, b, count=1):
        assert code.count(a) == count, a
        return code.replace(a, b)
    poly = re.findall(r'\bt = (.+)\*\(x2\*x\);', source)
    assert len(poly) == 2 and poly[0] == poly[1]
    source = change(source, 'res = x+t;', 'res = fma('+poly[0]+',x2*x,x);')
    source = change(source, 'cor=(((hp0.x-r)-x)+hp1.x)-t;',
                     'cor=fma(-('+poly[0]+'),x2*x,((hp0.x-r)-x)+hp1.x);')
    source = change(source, 't+=p;', 't=fma(asncs.x[n+1],xx,p);', 10)
    source = change(source, 'if (m<0) {\n      cor = (hp1.x - cc)-(y+cc)*p;',
                    'volatile double scale=(y+cc)*p; if (m<0) {\n      cor = (hp1.x - cc)-scale;')
    return change(source, 'cor = cc+p*(y+cc);', 'cor=cc+scale;')


def build_math(cc, root, save):
    """Build the GNU C Library functions used in the bounded simulator.

    Keep the unmodified source files in the source archive. Replace glibc's
    private build headers with a small WASI shim in a temporary directory.
    Each module has independent memory and a public, replaceable ABI.
    """
    libc = root/'libm'
    libc.mkdir()
    with ZipFile(HERE/'glibc-2.39-math.zip') as bundle:
        bundle.extractall(libc)
    save('glibc-LICENSE.txt', (libc/'COPYING.LIB').read_bytes())
    files = ['sincostab.c', 's_sin.c', 'e_asin.c', 'e_atan2.c',
             'e_hypot.c', 'e_log_data.c', 'e_log.c']
    tables = {p.name for p in libc.iterdir() if p.suffix in ('.h', '.tbl')}
    config = (libc/'math_config.h').read_text()
    decl = config[config.index('#define LOG_TABLE_BITS'):config.index('#define LOG2_TABLE_BITS')]
    objects = []
    for name in files:
        c = (libc/name).read_text()
        headers = re.findall(r'^#include [<"]([^>"]+)[>"]', c, flags=re.M)
        table_headers = ''.join(f'#include "{h}"\n' for h in headers if h in tables and h!='math_config.h')
        source = table_headers + (decl if name.startswith('e_log') else '')
        source += re.sub(r'^#include.*$', '', c, flags=re.M)
        # On glibc x86-64 hypot uses its general kernel. The resolver picks
        # the FMA math path for the other functions on the reference CPU.
        if name == 'e_asin.c':
            source = inverse_trig(source)
        fused = name != 'e_hypot.c'
        flags = ['-D__FP_FAST_FMA=1', '-ffp-contract=on'] if fused else ['-ffp-contract=off']
        ir = sp.check_output([cc, '-O3', *flags, '-include', HERE/'libm.h', '-S',
                              '-emit-llvm', '-x', 'c', '-', '-o', '-'], input=source.encode(), cwd=libc)
        # Preserve each contracted pair even on a CPU without hardware FMA.
        ir = ir.replace(b'llvm.fmuladd.', b'llvm.fma.')
        lines, seen = [], set()
        for row in ir.splitlines():
            if row.startswith(b'declare double @llvm.fma.f64'):
                if 'fma' in seen:
                    continue
                seen.add('fma')
            lines.append(row)
        obj = libc/(name+'.o')
        sp.run([cc, '-O3', '-ffp-contract=off', '-c', '-x', 'ir', '-', '-o', obj],
               input=b'\n'.join(lines)+b'\n', cwd=libc, check=True)
        objects.append(obj)
    exports = [f'-Wl,--export=g{k}' for k in ('sin','cos','asin','acos','atan2','hypot','log')]
    simd = [HERE.parent/'mj315/fused.c', '-msimd128', '-mrelaxed-simd', '-Wl,--wrap=fma']
    for name, flags in [('scalar', []), ('fused', simd)]:
        dest = libc/(name+'.wasm')
        sp.run([cc, '-O3', '-mexec-model=reactor', *objects, *flags, *exports,
                '-Wl,--strip-all', '-o', dest], check=True)
        save(name+'.bin', dest.read_bytes())


def build_engine(cc, root, save, ccd):
    extract(ccd, CCD, root/'ccd', ['src', 'BSD-LICENSE'])
    (root/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    src = [*sorted(root.glob('mj/src/engine/*.c')), *sorted(root.glob('ccd/src/*.c')),
           HERE/'world.c', HERE/'hyper.c']
    objects = []
    for f in src:
        obj = root/(f.stem+'.o')
        if not obj.exists() or f.stat().st_mtime_ns > obj.stat().st_mtime_ns:
            sp.run([cc, '-std=c11', '-O3', '-ffp-contract=off', '-fvisibility=hidden',
                    '-DNDEBUG', '-D_GNU_SOURCE', '-D_POSIX_C_SOURCE=200809L',
                    '-Imj/src', '-Imj/include', '-Iccd/src', '-I.', '-c', f, '-o', obj],
                   check=True, cwd=root)
        objects.append(obj)
    dest = root/'engine.wasm'
    sp.run([cc, '-O3', *objects, '-mexec-model=reactor', '-Wl,--allow-undefined',
            '-Wl,-z,stack-size=2097152', '-Wl,--initial-memory=50331648', '-Wl,--strip-all',
            '-Wl,--wrap=sin,--wrap=cos,--wrap=asin,--wrap=acos,--wrap=atan2', '-o', dest], check=True)
    save('engine.bin', dest.read_bytes())
    save('MuJoCo-LICENSE.txt', (root/'mj/LICENSE').read_bytes())
    save('libccd-LICENSE.txt', (root/'ccd/BSD-LICENSE').read_bytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('wasi_sdk', type=Path)
    parser.add_argument('archive', type=Path)
    parser.add_argument('libccd', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    hashes = {}

    def save(name, data):
        dest = OUT/name
        if name.endswith('.bin'):
            digest = hashlib.sha256(data).hexdigest()
            hashes[dest.stem] = digest
            print(name, len(data), digest)
            if not args.write:
                assert gzip.decompress(dest.read_bytes()) == data, name
                return
            buf = io.BytesIO()
            with gzip.GzipFile(fileobj=buf, filename='', mode='wb', mtime=0) as packed:
                packed.write(data)
            data = buf.getvalue()
        if args.write:
            dest.parent.mkdir(exist_ok=True, parents=True)
            dest.write_bytes(data)
        else:
            assert dest.read_bytes() == data, name

    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        cc = args.wasi_sdk.resolve()/'bin/clang'
        unpack(args.archive, root)
        build_math(cc, root, save)
        build_engine(cc, root, save, args.libccd.resolve())
        save('build.js', ('// Generated by tools/envpool/engine.py\nexport const hashes = '+
                          json.dumps(hashes, indent=2)+';\n').encode())


if __name__ == '__main__':
    main()
