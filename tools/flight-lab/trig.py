"""Build native diagnostic variants with the same single-precision trig as Wasm.

Only a local experiment. No SDK source or native executables are distributed.
Uses the stock math functions of Emscripten's bundled musl on Apple silicon.
"""
import argparse
import os
from pathlib import Path
import subprocess as sp
import sys
from build import HERE, source

cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument('source',type=Path)
cli.add_argument('build',type=Path)
cli.add_argument('--sdk',required=True,type=Path)
opts=cli.parse_args()
cpp=source(opts.source.resolve())
sdk=opts.sdk.resolve()
if sys.platform!='darwin' or os.uname().machine!='arm64':
    raise SystemExit('This comparison measures Apple arm64 libSystem relative to musl.')
assert '4.0.23' in sp.check_output([sdk/'em++','--version'],text=True)
work=opts.build.resolve()/'math'
work.mkdir(parents=True,exist_ok=True)
musl=sdk/'system/lib/libc/musl/src'
# The private header uses Linux endian macros and a visibility macro.
# Retain the original functions and constants. Supply platform includes here.
header=(musl/'internal/libm.h').read_text()
header=header.replace('#include <endian.h>', '#include <machine/endian.h>').replace(
    '#include "fp_arch.h"','#define hidden __attribute__((visibility("hidden")))')
(work/'libm.h').write_text(header)
cc=os.environ.get('CC','cc')
cxx=os.environ.get('CXX','c++')
flags=['-O3','-ffp-contract=off','-fno-builtin-sinf','-fno-builtin-cosf',
       '-fno-builtin-atan2f','-fno-builtin-atanf','-fno-builtin-asinf']
variants={
    'atan':['atan2f','atanf'],
    'asin':['asinf'],
    'arc':['atan2f','atanf','asinf'],
    'rotation':['sinf','cosf','__sindf','__cosdf','__rem_pio2f','__rem_pio2_large']
}
variants['all']=variants['arc']+variants['rotation']
for kernel in variants['all']:
    sp.run([cc,*flags,'-std=gnu11','-I',work,'-c',musl/'math'/(kernel+'.c'),
            '-o',work/(kernel+'.o')],check=True)
# Darwin combines adjacent floating point sine and cosine calls. Route
# that paired entry point through the same two kernels for rotation tests.
(work/'combined.c').write_text("""#include <math.h>
struct __float2 __sincosf_stret(float x){
    float (*volatile s)(float)=sinf;
    float (*volatile c)(float)=cosf;
    return (struct __float2){s(x),c(x)};
}
""")
sp.run([cc,*flags,'-c',work/'combined.c','-o',work/'combined.o'],check=True)
for label in ('rotation','all'):
    variants[label].append('combined')
sp.run([cxx,*flags,'-std=c++17','-DNDEBUG','-DEIGEN_MPL2_ONLY','-DEIGEN_DONT_VECTORIZE',
        '-I',cpp,'-I',cpp/'core','-isystem',cpp/'eigen','-c',HERE/'driver.cpp',
        '-o',work/'driver.o'],check=True)
for label,keys in {'system':[],**variants}.items():
    sp.run([cxx,work/'driver.o',*(work/(k+'.o') for k in keys),'-o',work/label],check=True)
    print('Built',label,flush=True)
