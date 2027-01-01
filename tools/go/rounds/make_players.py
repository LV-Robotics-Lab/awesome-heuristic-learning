"""Compile only the distinct C++ sources. Weights remain separate and are never linked in."""
import argparse
import gzip
from pathlib import Path
import subprocess as sp
from tempfile import TemporaryDirectory

from instrument import observe
from rounds_data import SOURCE, WEB, lineage, unique, isolate, digest


def compile_one(sdk, go, out, name, row, trace):
    flags=['-DGO_REVISION']
    if row['series']=='6.2':
        # Same two logarithm wrappers as the 6.2 match player.
        flags.extend(['-DGO62_SELECTED','-Wl,--wrap=log1pf,--wrap=logf'])
    with TemporaryDirectory() as d:
        tmp=Path(d)
        src=isolate(go,tmp,row)
        if trace:
            revised,_=observe(src,row['series'])
            (tmp/'solution.h').write_text(revised)
        exe=tmp/'player.wasm'
        sp.run([sdk.resolve()/'bin/clang++','-O3','-ffp-contract=off','-std=c++17',
                '-DNDEBUG','-fno-exceptions','-mexec-model=reactor','-I',tmp,
                *flags,SOURCE.parent/'bridge.cc',
                '-Wl,-z,stack-size=16777216,--strip-all,--max-memory=536870912',
                '-o',exe],check=True)
        binary=exe.read_bytes()
    # Force a fixed OS tag too, across versions of Python and host zlib.
    data=bytearray(gzip.compress(binary,compresslevel=6,mtime=0))
    data[9]=255
    out.mkdir(parents=True,exist_ok=True)
    path=out/(name+'.bin')
    path.with_suffix('.part').write_bytes(data)
    path.with_suffix('.part').replace(path)
    return len(binary),len(data),digest(binary)


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('go',type=Path)
    ap.add_argument('sdk',type=Path)
    ap.add_argument('--output',type=Path,default=WEB/'wasm')
    ap.add_argument('--only',nargs='+')
    ap.add_argument('--resume',action='store_true')
    ap.add_argument('--plain',action='store_true',help='Compile uninstrumented headers to a separate test directory')
    args=ap.parse_args()
    if args.plain and args.output.resolve()==(WEB/'wasm').resolve():
        ap.error('--plain requires --output outside the web tree')
    rows=lineage(args.go)
    for name in unique(rows,args.only):
        if args.resume and (args.output/(name+'.bin')).exists():
            continue
        sizes=compile_one(args.sdk,args.go,args.output,name,rows[name],not args.plain)
        print(name,*sizes,flush=True)


if __name__=='__main__':
    main()
