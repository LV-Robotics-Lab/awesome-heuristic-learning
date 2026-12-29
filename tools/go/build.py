"""Rebuild a Go player from a pinned upstream go/ checkout."""
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
import argparse
import subprocess

HERE = Path(__file__).resolve().parent
DEMO = HERE.parents[1] / 'docs' / 'lab' / 'go63'
PLAYERS = {
    '63-selected': ('6.3/selected', 'player.wasm', 'aa9800673b0643fc1445d5a0c08f0c16034bdacd94a379f6cbc08d6b27244aa6'),
    '62-selected': ('6.2/selected', '62-selected.wasm', '81d1ca6352ce902e6d617371443c579c75ac33074b0ded8ff4840ce197d84c56'),
    '63-start': ('6.3/start', '63-start.wasm', '87b718e2041659c98430845bca3aaf0439430f03725097b5b18d21fc69709f00'),
    '62-start': ('6.2/start', '62-start.wasm', 'eb70e2a2ac2599a58f9c10673f3f24351460935428ea19ce958f71651979ebca'),
}
HEADERS = {
    'board.h': '1bcdb81738102f4b15ec5cb42c597f22e78003364fb07800d44dacc39b9bde0f',
    'api.h': '05515ef8fa9646a642095123498b02d7226f012b07de6586a2caffadb94d069f',
}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('go', type=Path, help='beating-neural-nets/go directory')
    parser.add_argument('sdk', type=Path, help='WASI SDK root, tested with 35.0')
    parser.add_argument('--write', action='store_true', help='install the new module after checking inputs')
    parser.add_argument('--player', choices=PLAYERS, default='63-selected')
    args = parser.parse_args()
    source, name_out, digest = PLAYERS[args.player]
    flags = [] if args.player == '63-selected' else ['-DGO' + args.player.upper().replace('-', '_')]
    if args.player == '62-selected':
        flags.append('-Wl,--wrap=log1pf,--wrap=logf')
    # The 6.2 tactical reader may recurse 48 levels, with a SimBoard per frame.
    stack = 16777216 if args.player == '62-selected' else 2097152
    with TemporaryDirectory() as temp:
        base = Path(temp)
        # Isolate the three verified files from unrelated include paths.
        for name, expected in {**HEADERS, source + '/solution.h': digest}.items():
            data = (args.go / name).read_bytes()
            if sha256(data).hexdigest() != expected:
                raise SystemExit('Source mismatch for ' + name)
            (base / name).parent.mkdir(exist_ok=True, parents=True)
            (base / name).write_bytes(data)
        exe = base / 'player.wasm'
        subprocess.run([args.sdk.resolve() / 'bin/clang++', '-O3', '-ffp-contract=off',
                        '-std=c++17', '-DNDEBUG', '-fno-exceptions', '-mexec-model=reactor',
                        '-I', base, '-I', base / source, *flags, HERE / 'bridge.cc',
                        f'-Wl,-z,stack-size={stack},--strip-all,--max-memory=268435456',
                        '-o', exe], check=True)
        data = exe.read_bytes()
    target = DEMO / name_out
    if args.write:
        target.write_bytes(data)
    print(len(data), 'bytes', sha256(data).hexdigest())
    if target.read_bytes() != data:
        raise SystemExit('Different module. Check SDK release, flags and source revision.')

if __name__ == '__main__':
    main()
