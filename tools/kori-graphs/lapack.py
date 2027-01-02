"""Build only the routines needed by DSYEVD from Netlib CLAPACK."""
from pathlib import Path
from hashlib import sha256
import os
import re
import shutil
import subprocess
import sys
import tarfile

SOURCE='https://netlib.org/clapack/clapack-3.2.1-CMAKE.tgz'
DIGEST='0b3f782bc24845d85f36bafbff0f2f1384dc72df730fda4e7924ec1a70baca5a'
HERE=Path(__file__).resolve().parent
SITE=HERE.parents[1]/'docs/lab/kori-graphs'

def build(work,sdk):
    base=work/'clapack-3.2.1-CMAKE.tgz'
    assert sha256(base.read_bytes()).hexdigest()==DIGEST
    dep=work/'clapack-3.2.1-CMAKE'
    if not dep.exists():
        with tarfile.open(base) as f:
            f.extractall(work,filter='data')
    lookup=[dep/j for j in ['SRC','BLAS/SRC','INSTALL','F2CLIBS/libf2c']]
    required={}
    def scan(name):
        if name in required:return
        file=next((p/(name+'.c') for p in lookup if (p/(name+'.c')).exists()),None)
        if not file:return
        required[name]=file
        src=re.sub(r'/\*.*?\*/','',file.read_text(errors='ignore'),flags=re.S)
        for fn in sorted(set(re.findall(r'\b([a-z][a-z0-9_]+)\s*\(',src))):
            if fn.endswith('_'):scan(fn[:-1])
            elif '_' in fn:scan(fn)
    scan('dsyevd')
    # DLAMCH only uses formatted Fortran output for a diagnostic on unknown
    # floating-point layouts. Trap instead of concealing that diagnostic.
    guard=work/'format.c'
    guard.write_text('''#include "f2c.h"
extern void abort(void);
integer s_wsfe(cilist *p){abort();}
integer do_fio(integer *p,char *c,ftnlen n){abort();}
integer e_wsfe(void){abort();}
''')
    out=work/'lapack-wasm'
    out.mkdir(exist_ok=True)
    env=dict(os.environ,EMCC_CORES='1',BINARYEN_CORES='1')
    # CLAPACK declares the Fortran string routines with an unused int
    # result in some files. Match their void definition for Wasm's strict ABI.
    files=[guard]
    for src in sorted(required.values()):
        original=src.read_text()
        fixed=original.replace('int s_copy(', 'void s_copy(').replace('int s_cat(', 'void s_cat(')
        if original!=fixed:
            src=out/src.name
            src.write_text(fixed)
        files.append(src)
    print('Netlib routines',len(required),flush=True)
    subprocess.run([str(sdk/'emcc'),'-O3','-ffp-contract=off','-DNO_OVERWRITE','-DNO_BLAS_WRAP','-I'+str(dep/'INCLUDE'),
                    '-c',*map(str,files)],cwd=out,env=env,check=True)
    subprocess.run([str(sdk/'emar'),'rcs',str(work/'netlib.a'),*[f.stem+'.o' for f in files]],cwd=out,env=env,check=True)
    for path,target in [('COPYING','CLAPACK-LICENSE.txt'),('F2CLIBS/libf2c/Notice','f2c-LICENSE.txt')]:
        shutil.copyfile(dep/path,SITE/target)

if __name__=='__main__':build(*(Path(p).resolve() for p in sys.argv[1:]))
