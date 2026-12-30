"""Rebuild only resize.cpp with contraction on in the macOS arm64 Ninja build.

Run from the directory containing nofma/ after build-resize.sh. The second
module and all of its changed objects go in on/. Preserve the first build.
"""
from pathlib import Path
import shlex
import subprocess


def main():
    base = Path('nofma').resolve()
    out = base.parent / 'on'
    out.mkdir(exist_ok=True)
    commands = subprocess.check_output(
        ['ninja', '-t', 'commands', 'opencv_python3'], cwd=base, text=True).splitlines()
    compile_one, = (s for s in commands if s.endswith('/imgproc/src/resize.cpp'))
    archive, = (s for s in commands if 'ar qc lib/libopencv_imgproc.a' in s)
    link, = (s for s in commands if ' -o lib/python3/cv2.' in s)

    def run(line):
        args = shlex.split(line)
        for i, arg in enumerate(args):
            args[i] = (arg.replace('modules/imgproc/CMakeFiles/opencv_imgproc.dir/src/resize.cpp.o',
                                   '../on/resize.cpp.o')
                       .replace('lib/libopencv_imgproc.a', '../on/libopencv_imgproc.a')
                       .replace('lib/python3/cv2.', '../on/cv2.'))
        subprocess.run(args, cwd=base, check=True)

    assert compile_one.count('-ffp-contract=off') == 1
    run(compile_one.replace('-ffp-contract=off', '-ffp-contract=on'))
    (out / 'libopencv_imgproc.a').unlink(missing_ok=True)
    add, index = archive.split(' && ')[2:4]
    assert 'ar qc ' in add and 'ranlib ' in index
    run(add)
    run(index)
    run(link.split(' && ')[1])
    assert list(out.glob('cv2.*.so'))


if __name__ == '__main__':
    main()
