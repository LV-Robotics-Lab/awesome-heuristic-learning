"""Build the local CPython archive from a pinned public PyBot checkout.

The generated archive contains Python bytecode and a copy of the license.
The module names, imports, priorities and chatbot runtime stay upstream.
"""
import argparse
import hashlib
import importlib.util
import importlib._bootstrap_external as bootstrap
from pathlib import Path
import json
import subprocess
import sys
import tarfile
import zipfile

REV = '7d63c7fbebb44c7e466e5c8b5c1f341ab767929e'
CORE = 'ff3e5f9d9bc8e98ff30b99515535fc24d375994f47a978c61975d653e162ca37'
BOT = Path(__file__).resolve().parents[2] / 'docs/lab/pybot'
FILES = ('pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'pyodide-lock.json', 'python_stdlib.zip')


def digest(b):
    return hashlib.sha256(b).hexdigest()


def package(checkout, core, dest):
    if sys.version_info[:2] != (3, 14) or importlib.util.MAGIC_NUMBER.hex() != '2b0e0d0a':
        raise RuntimeError('This runtime uses CPython 3.14 bytecode.')
    if digest(core.read_bytes()) != CORE:
        raise ValueError('Expected the 314.0.8 core release from pyodide/pyodide.')
    git = ['git', '-C', str(checkout)]
    if subprocess.check_output(git + ['rev-parse', 'HEAD']).decode().strip() != REV:
        raise ValueError(f'Check out PyBot {REV}.')
    dest.mkdir(parents=True, exist_ok=True)
    runtime = dest / 'python'
    runtime.mkdir(exist_ok=True)
    with tarfile.open(core, 'r:bz2') as t:
        for name in FILES:
            data = t.extractfile('pyodide/' + name).read()
            (runtime / name).write_bytes(data)
    # Read committed blobs only. Ignore compiled caches, symlinks and local edits.
    pipe = subprocess.Popen(git + ['archive', '--format=tar', REV, 'bot', 'LICENSE'], stdout=subprocess.PIPE)
    files = {}
    with tarfile.open(fileobj=pipe.stdout, mode='r|') as src:
        for info in src:
            if info.isfile() and (info.name.endswith('.py') or info.name == 'LICENSE'):
                files[info.name] = src.extractfile(info).read()
    if pipe.wait() or len(files) != 529:
        raise RuntimeError('Expected all 528 Python sources and LICENSE.')
    (dest / 'runtime.txt').write_bytes(files['bot/runtime.py'])
    (dest / 'LICENSE-PyBot.txt').write_bytes(files['LICENSE'])
    out = dest / 'bot-7d63c7f.bin'
    sources = hashlib.sha256()
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as z:
        for name, source in sorted(files.items()):
            if name.endswith('.py'):
                sources.update(source)
                code = compile(source, name, 'exec', dont_inherit=True, optimize=0)
                data = bootstrap._code_to_hash_pyc(code, importlib.util.source_hash(source), checked=False)
                name += 'c'
            else:
                data = source
            entry = zipfile.ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            z.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
    assert sources.hexdigest() == '1d2b6b6f7b58c9f68d2eb4482562dbc1e02779f7b22393eba6a379554f9fde05'
    manifest = {'commit': REV, 'pythonSources': len(files)-1, 'compiler': sys.version.split()[0],
                'pyodide': '314.0.8', 'sourceSha256': sources.hexdigest(),
                'artifacts': {f.relative_to(dest).as_posix(): digest(f.read_bytes())
                              for f in [out, dest / 'runtime.txt', *(runtime / name for name in FILES)]}}
    (dest / 'build.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print('Packaged', len(files)-1, 'files in', out.stat().st_size, 'bytes')


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout', type=Path)
    p.add_argument('core', type=Path)
    p.add_argument('--out', type=Path, default=BOT)
    opts = p.parse_args()
    package(opts.checkout, opts.core, opts.out)
