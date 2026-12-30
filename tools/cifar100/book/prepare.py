"""Extract the 36 unmodified test inputs. Keep upstream files private."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path

BASE = Path(__file__).resolve().parents[3] / 'docs'
DATA = BASE / 'lab/cifar100/book'
MODEL = '8e504e08c1b269f6eebc922e813bf2e1510f8891108cef7d218dc6b0eb2f5d27'
PROGRAM = '2d2e3ae99726b954773a5e4771105cb1fcbb045410f48f06e3b811e71e330067'
TEST = 'd8b1e6b7b3bee4020055f0699b111f60b1af1e262aeb93a0b659061746f8224a'


def read(path, digest):
    contents = path.read_bytes()
    if sha256(contents).hexdigest() != digest:
        raise ValueError(f'Unexpected SHA-256 for {path}')
    return contents


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('data', type=Path, help='Unpacked cifar-100-binary directory')
    parser.add_argument('--private', type=Path, help='Prepare a local-only cache from this beating-neural-nets checkout')
    args = parser.parse_args()
    example = read(args.data / 'test.bin', TEST)[:36 * 3074]
    target = DATA / 'examples.bin'
    target.write_bytes(example)
    print(target.name, len(example), sha256(example).hexdigest())
    if args.private:
        src = args.private / 'cifar100/no-imports'
        dst = BASE / 'media/sources'
        dst.mkdir(exist_ok=True, parents=True)
        (dst / 'cifar-rules.bin').write_bytes(read(src / 'weights/rules', MODEL))
        (dst / 'cifar-rules.c.txt').write_bytes(read(src / 'native/rules.c', PROGRAM))
        print('Private originals in', dst)


if __name__ == '__main__':
    main()
