"""Check the author's two 1704-byte CIFAR-100 programs on the original test split.

Use GNU binutils for x86-64 on Linux or pass the 684-byte interpreter as
--header. --emulator accepts a path to a Linux x86-64 user-mode emulator.
"""
import argparse
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
import tempfile


def check(data, expected):
    if sha256(data).hexdigest() != expected:
        raise ValueError(f'Unexpected SHA-256 {sha256(data).hexdigest()}')
    return data


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('repo', type=Path)
    ap.add_argument('cifar', type=Path)
    ap.add_argument('--header', type=Path)
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument('--emulator', type=Path)
    mode.add_argument('--result', type=Path, help='Verify an existing x86 run instead of executing the binary again')
    args = ap.parse_args()
    source = args.repo.resolve() / 'cifar100/no-imports'
    data = check((args.cifar/'test.bin').read_bytes(),
                 'd8b1e6b7b3bee4020055f0699b111f60b1af1e262aeb93a0b659061746f8224a')
    pixels = b''.join(data[j+2:j+3074] for j in range(0, len(data), 3074))
    with tempfile.TemporaryDirectory() as directory:
        folder = Path(directory)
        (folder/'query.x').write_bytes(pixels)
        (folder/'m').write_bytes(check((source/'weights/py42').read_bytes(),
            '5513f8548396b075921ad646eaec38adabc5726c72ae3eaa5288b7f3cfcee83f'))
        prog = check((source/'python/patches.py').read_bytes(),
            '163bb0b80ce19a08b803ccc56492e7852fecbbccb8ceb4fc194e59f8c87cf526')
        (folder/'predict.py').write_bytes(prog)
        subprocess.run([sys.executable, '-I', '-S', 'predict.py'], cwd=folder, check=True)
        check((folder/'pred').read_bytes(),
              'd103ec1c699bdb9ea9a37db401c82ff9b420135df6441677f94adba6a9f4de33')
        print('py42 10000 predictions match', flush=True)

        if not args.header:
            asm = check((source/'native/prefix.s').read_bytes(),
                '0e1e804f29392e900324b4744bbaec9868985eaa253c80e3f62372af9618a021')
            (folder/'prefix.s').write_bytes(asm)
            subprocess.run(['as','--64','--defsym','RECORD=0','prefix.s','-o','header.o'],
                           cwd=folder, check=True)
            subprocess.run(['objcopy','-O','binary','-j','.text','header.o','header'],
                           cwd=folder, check=True)
        header = (args.header or (folder/'header')).read_bytes()
        if len(header) != 684:
            raise ValueError('Expected exactly 684 interpreter bytes')
        binary = check(header + (source/'weights/prefix1704').read_bytes(),
            '494d56c5c2c64903fcbc17e8b004dcc4006cc119a168ada64333d0242a39af9a')
        if args.result:
            labels = args.result.read_bytes()
            print('Comparing externally generated prefix output')
        else:
            (folder/'prefix1704').write_bytes(binary)
            (folder/'prefix1704').chmod(0o700)
            command = [str(args.emulator.resolve())] if args.emulator else []
            labels = subprocess.run(command + ['./prefix1704'], cwd=folder, check=True,
                                    input=pixels, stdout=subprocess.PIPE).stdout
        check(labels, '12e0c7e7055e11f56a9d85ca23dd80243ffd7e0120069a0a97aeec6559ef3656')
        print('prefix1704 10000 predictions match')


if __name__ == '__main__':
    main()
