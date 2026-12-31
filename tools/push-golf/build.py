"""Build a private copy of the Push-T solver with a corrected camera.

Run build.py WASI_SDK PYMUNK_TAR_GZ [--out FILE]. The gallery's existing
build.py pins the SDK command, Pymunk tarball bytes and compiler flags.
Nothing is changed under pixel/. Only the camera is patched on a temp copy.
"""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from types import ModuleType

HERE = Path(__file__).resolve().parent
PIXEL = HERE.parent / 'pixel'
SITE = HERE.parents[1] / 'docs/lab/push-golf'
BASE = {
    'build.py':'2fcb0175b891206e7b78d7608b8bd9ea14ef1826a7709999446736d06d4923e7',
    'camera.c':'2c481a68abeda16898736971f33bab2f9800bfdec7f65b9f8344587674376c3d',
    'world.c':'d7b7321ed17cc3d5442400baafe6ecbe99e115a76e29ed93b5bf949ba798b7b6',
}

def read(name):
    raw=(PIXEL/name).read_bytes()
    if sha256(raw).hexdigest()!=BASE[name]:
        raise ValueError("Use the matched pixel sources listed in README.md")
    return raw.decode()

def patch(source):
    # Draw contact normals in a positive grid with an extra pixel around
    # the image. Accumulating subpixel positions in that coordinate system
    # reproduces the original float32 blend across powers of two.
    source=source.replace('float q=y,delta=', 'float q=y+1,delta=')
    source=source.replace('float f=q-j;', 'float f=q-j; --j;')
    # Discard a stroke whose entire centre segment misses the viewport.
    # The two rounded caps and offset polygon must still be rasterized.
    before=source.index("    if(q>0)")
    end=source.index("    double scale=",before)
    stroke="\n".join("    "+line for line in source[before:end].splitlines())
    return source[:before]+"""    double exit=1.0;
    if(sx<0 && u<0)exit=fmin(exit,(double)x/w);
    if(sx>0 && u>512 && w)exit=fmin(exit,(double)(512-x)/w);
    if(sy<0 && v<0)exit=fmin(exit,(double)y/h);
    if(sy>0 && v>512 && h)exit=fmin(exit,(double)(512-y)/h);
    if(q<=exit && (w || (x>=0 && x<=512)) && (h || (y>=0 && y<=512))){
"""+stroke+"\n    }\n"+source[end:]

def main():
    code=read('build.py')
    m=ModuleType('pixel_builder')
    m.__file__=str(PIXEL/'build.py')
    exec(compile(code,m.__file__,'exec'),m.__dict__)
    with TemporaryDirectory() as tmp:
        m.SITE=SITE
        m.BASE=Path(tmp)
        (m.BASE/'world.c').write_text(read('world.c'))
        (m.BASE/'camera.c').write_text(patch(read('camera.c')))
        m.main()

if __name__=='__main__':
    main()
