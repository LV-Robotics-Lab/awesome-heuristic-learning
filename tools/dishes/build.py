"""Compile the MuJoCo 3.3.1 MJCF reader and CPU dynamics for a single browser worker."""
import argparse
import gzip
from hashlib import sha256
import io
import os
from pathlib import Path
import subprocess as sp
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs/lab/dishes/mj331'
sys.path.insert(0, str(HERE.parent))
from mj315.build import CCD

# Names under sources, upstream commit, files compiled, attribution.
PINS = [
    ('mj', 'a209134315dda126a714529bfa80f7478902644d',
     ['include', 'src/cc', 'src/engine', 'src/thread', 'src/user', 'src/xml'], 'LICENSE'),
    ('ccd', CCD, ['src'], 'BSD-LICENSE'),
    ('lodepng', 'b4ed2cd7ecf61d29076169b49199371456d4f90b', ['lodepng.cpp','lodepng.h'], 'LICENSE'),
    ('tinyxml2', '9a89766acc42ddfa9e7133c7d81a5bda108a0ade', ['tinyxml2.cpp','tinyxml2.h'], 'LICENSE.txt'),
    ('tinyobjloader', '1421a10d6ed9742f5b2c1766d22faa6cfbc56248', ['tiny_obj_loader.h'], 'LICENSE'),
    ('qhull', '0c8fc90d2037588024d9964515c1e684f6007ecc', ['src/libqhull_r'], 'COPYING.txt'),
    ('MarchingCubeCpp', 'f03a1b3ec29b1d7d865691ca8aea4f1eb2c2873d', ['MC.h'], 'README.md')
]


def extract(repo, rev, dst, paths):
    # git archive can request unrelated blobs from a sparse checkout.
    raw = sp.check_output(["git", "-C", repo, "ls-tree", "-r", "-z", rev, "--", *paths])
    records = [row.split(b"\t", 1) for row in raw.split(b"\0") if row]
    ids = [meta.split()[2] for meta, _ in records]
    payload = sp.check_output(["git", "-C", repo, "cat-file", "--batch"],
                              input=b"\n".join(ids)+b"\n")
    stream = io.BytesIO(payload)
    for ident, (meta, name) in zip(ids, records):
        fields = stream.readline().split()
        assert fields[:2] == [ident, b"blob"], (name, fields)
        data = stream.read(int(fields[-1]))
        assert stream.read(1) == b"\n"
        out = dst/name.decode()
        assert out.is_relative_to(dst) and ".." not in out.parts
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(data)


def normalized(data):
    return ('\n'.join(s.rstrip() for s in data.splitlines()).strip()+'\n').encode()


def build(sdk, sources, root):
    env = dict(os.environ, EMCC_CORES='1', BINARYEN_CORES='1')
    cc, cpp = sdk/'emcc', sdk/'em++'
    if b'4.0.23' not in sp.check_output([cc,'--version'],env=env):
        raise RuntimeError('Use Emscripten 4.0.23')
    outputs = {}
    for name, rev, paths, notice in PINS:
        extract(sources/name, rev, root/name, [*paths,notice])
        if name != 'MarchingCubeCpp':
            title = {'mj':'MuJoCo','ccd':'libccd'}.get(name,name)
            outputs[title+'-LICENSE.txt'] = normalized((root/name/notice).read_text())
    rt = sdk/'system/lib'
    for name, path in [('Emscripten',sdk/'LICENSE'), ('musl',rt/'libc/musl/COPYRIGHT'),
                       *((x,rt/x/'LICENSE.TXT') for x in ('libcxx','libcxxabi','compiler-rt'))]:
        outputs[name+'-LICENSE.txt'] = normalized(path.read_text())

    (root/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    (root/'world.c').write_bytes((Path(os.environ.get('MJ_TOOLS',HERE.parent))/'mj330/world.c').read_bytes() + (HERE/'extra.c').read_bytes())
    c = sorted(root.glob('mj/src/engine/*.c'))+[root/'mj/src/user/user_init.c']
    c += sorted(root.glob('ccd/src/*.c'))+sorted(root.glob('qhull/src/libqhull_r/*.c'))
    cxx = [p for folder in ('engine','thread','user','xml')
           for p in sorted(root.glob(f'mj/src/{folder}/*.cc'))]
    cxx += [root/'lodepng/lodepng.cpp', root/'tinyxml2/tinyxml2.cpp']
    flags = ['-O3','-ffp-contract=off','-fexceptions','-fvisibility=hidden','-DNDEBUG',
             '-D_POSIX_C_SOURCE=200809L','-D_GNU_SOURCE','-I.','-Iccd/src','-Imj/src',
             '-Imj/include','-Ilodepng','-Itinyxml2','-Itinyobjloader',
             '-Iqhull/src/libqhull_r','-IMarchingCubeCpp','-Wno-macro-redefined',
             '-Wno-deprecated-declarations']
    objects = []
    for f in [*c,*cxx,root/'world.c']:
        obj = f.stem+'.o'
        assert obj not in objects
        objects.append(obj)
        cmd = [cc,'-std=c11'] if f.suffix=='.c' else [cpp,'-std=c++17']
        defines = ['-DMUJOCO_TINYOBJLOADER_IMPL','-DMC_IMPLEM_ENABLE'] if f.name=='user_mesh.cc' else []
        sp.run([*cmd,*flags,*defines,'-c',f.relative_to(root),'-o',obj],cwd=root,env=env,check=True)

    (root/'post.js').write_text('Module["world"]=wasmExports;Module["heap"]=()=>HEAPU8;\n')
    sp.run([cpp,'-O3','-ffp-contract=off','-fexceptions',*objects,
            '-sMODULARIZE=1','-sEXPORT_ES6=1','-sEXPORT_NAME=makeWorld',
            '-sENVIRONMENT=worker,web,node','-sALLOW_MEMORY_GROWTH=1',
            '-sSTACK_SIZE=2097152','-sINITIAL_MEMORY=100663296',
            '-sEXPORTED_RUNTIME_METHODS=FS,UTF8ToString','--post-js','post.js',
            '-lexports.js','-o','scene.mjs'],cwd=root,env=env,check=True)
    outputs['scene.js'] = (root/'scene.mjs').read_bytes()
    raw = (root/'scene.wasm').read_bytes()
    packed = io.BytesIO()
    with gzip.GzipFile(fileobj=packed,filename='',mode='wb',mtime=0) as stream:
        stream.write(raw)
    outputs['engine.bin'] = packed.getvalue()
    digest = sha256(raw).hexdigest()
    outputs['build.js'] = f"export const sha='{digest}';\nexport const size={len(raw)};\n".encode()
    print(len(raw), digest)
    return outputs


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sdk',type=Path,help='Emscripten directory containing emcc')
    parser.add_argument('sources',type=Path,help='Parent of local upstream Git repositories')
    parser.add_argument('--write',action='store_true')
    args = parser.parse_args()
    with TemporaryDirectory() as temp:
        artifacts = build(args.sdk.resolve(),args.sources.resolve(),Path(temp))
    if args.write:
        OUT.mkdir(exist_ok=True)
    for name, data in artifacts.items():
        path = OUT/name
        if args.write:
            path.write_bytes(data)
        elif name.endswith('.bin'):
            assert gzip.decompress(path.read_bytes()) == gzip.decompress(data),name
        else:
            assert path.read_bytes() == data,name
