"""Build OpenCV's 4.13.0 rotated bounding rectangle on the convex hull.

The browser's normal OpenCV still builds the hull. This optional diagnostic
only changes the final calipers algorithm and float convention. No policy
source, decision constant or success threshold changes.
"""
from pathlib import Path
import argparse
import gzip
import hashlib
import subprocess
import tempfile

EXPECTED='ab6fad83bdd949255ace7edba772a3e0c9c3b39266de1f69f4aa6db331d2cb9e'
URL='https://raw.githubusercontent.com/opencv/opencv/4.13.0/modules/imgproc/src/rotcalipers.cpp'
PRE=r"""
// Gallery adapter. Use a flat buffer instead of cv::Mat and preserve CV_32F.
// A hull already ordered by cv2.convexHull(..., clockwise=False) is required.
#include <cmath>
#include <cfloat>
#include <utility>
#include <math.h>
#define CV_PI 3.1415926535897932384626433832795
#define CV_Assert(cond) do { if(!(cond)) __builtin_trap(); } while(0)
#define CV_Error(k,msg) __builtin_trap()
constexpr int capacity=8192;
namespace cv {
struct Point2f { float x,y; };
struct RotatedRect {
    Point2f center;
    struct {float width,height;} size;
    float angle;
};
static float scratch[capacity*3];
template<typename T> struct AutoBuffer {
    explicit AutoBuffer(int n){CV_Assert(n>=0 && n<=capacity*3);}
    T* data(){return scratch;}
};
}
"""
OPEN=r"""
using namespace cv;
extern "C" {
#if __wasm__
#define CALL(s) __attribute__((export_name(#s)))
#else
#define CALL(s)
#endif
static Point2f points[capacity];
static RotatedRect box;
static_assert(sizeof(box)==5*sizeof(float));
CALL(load) Point2f *load() { return points; }
CALL(run) RotatedRect *run(int n) {
    CV_Assert(n>=0 && n<=capacity);
    Point2f out[3];
    box=RotatedRect{};
    double angle=-CV_PI/2;
    static const bool clockwise=false;
    const Point2f* hpoints=points;
"""


def adapt(src):
    code=src.read_bytes()
    assert hashlib.sha256(code).hexdigest()==EXPECTED
    text=code.decode()
    first=text.split('cv::RotatedRect cv::minAreaRect')[0]
    first=first.replace('#include "precomp.hpp"',PRE)
    start=text.index('    if( n > 2 )')
    end=text.index('    CV_DbgCheckGE')
    return first+OPEN+text[start:end]+'    return &box;\n}\n}\n'


def build(source,sdk,target,fusion,native=False):
    cc=sdk.resolve()/'bin/clang++'
    mode='on' if fusion else 'off'
    out=target.resolve()
    with tempfile.TemporaryDirectory() as folder:
        tmp=Path(folder)
        wrapped=tmp/'calipers.cpp'
        wrapped.write_text(adapt(source))
        flags=['-O3','-std=c++17','-ffp-contract='+mode,'-fno-exceptions','-fno-rtti','-fno-strict-aliasing']
        if native:
            subprocess.run(['clang++',*flags,wrapped,'-shared','-fPIC','-o',out],check=True)
            return
        ir=subprocess.check_output([cc,*flags,'-S','-emit-llvm',wrapped,'-o','-'])
        obj=tmp/'kernel.o'
        subprocess.run([cc,'-O3','-ffp-contract=off','-c','-x','ir','-','-o',obj],
                       input=ir.replace(b'llvm.fmuladd.',b'llvm.fma.'),check=True)
        subprocess.run([cc,'-mexec-model=reactor','-Wl,--strip-all',obj,'-o',out],check=True)
    print(out.name,hashlib.sha256(out.read_bytes()).hexdigest(),out.stat().st_size)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path,help=URL)
    p.add_argument('sdk',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--fuse',action='store_true')
    p.add_argument('--native',action='store_true')
    p.add_argument('--pack',action='store_true',help='Write the validated fused WASM as a compressed gallery asset')
    args=p.parse_args()
    build(args.source,args.sdk,args.out,args.fuse,args.native)
    if args.pack:
        from settings import LAB
        assert args.fuse and not args.native
        data=args.out.read_bytes()
        assert hashlib.sha256(data).hexdigest()=='f8fc8865e087ca4e93e71407fc9d004a4edd6d3ffa5fcd40e5676ad7692b8271'
        (LAB/'rect413.bin').write_bytes(gzip.compress(data,mtime=0))
