"""Rebuild the selected 6.3 player from a pinned upstream go/ checkout."""
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
import argparse
import subprocess

HERE = Path(__file__).resolve().parent
DEMO = HERE.parents[1] / 'docs' / 'lab' / 'go63'
HEADERS = {
    '6.3/selected/solution.h': 'aa9800673b0643fc1445d5a0c08f0c16034bdacd94a379f6cbc08d6b27244aa6',
    'board.h': '1bcdb81738102f4b15ec5cb42c597f22e78003364fb07800d44dacc39b9bde0f',
    'api.h': '05515ef8fa9646a642095123498b02d7226f012b07de6586a2caffadb94d069f',
}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('go', type=Path, help='beating-neural-nets/go directory')
    parser.add_argument('sdk', type=Path, help='WASI SDK root, tested with 35.0')
    parser.add_argument('--write', action='store_true', help='install the new module after checking inputs')
    args = parser.parse_args()
    with TemporaryDirectory() as temp:
        base = Path(temp)
        # Isolate the three verified files from unrelated include paths.
        for name, expected in HEADERS.items():
            data = (args.go / name).read_bytes()
            if sha256(data).hexdigest() != expected:
                raise SystemExit('Source mismatch for ' + name)
            (base / name).parent.mkdir(exist_ok=True, parents=True)
            (base / name).write_bytes(data)
        exe = base / 'player.wasm'
        subprocess.run([args.sdk.resolve() / 'bin/clang++', '-O3', '-ffp-contract=off',
                        '-std=c++17', '-DNDEBUG', '-fno-exceptions', '-mexec-model=reactor',
                        '-I', base, '-I', base / '6.3/selected', HERE / 'bridge.cc',
                        '-Wl,-z,stack-size=2097152,--strip-all,--max-memory=268435456',
                        '-o', exe], check=True)
        data = exe.read_bytes()
    target = DEMO / 'player.wasm'
    if args.write:
        target.write_bytes(data)
    print(len(data), 'bytes', sha256(data).hexdigest())
    if target.read_bytes() != data:
        raise SystemExit('Different module. Check SDK release, flags and source revision.')

if __name__ == '__main__':
    main()
