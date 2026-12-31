import numpy as np,ctypes as ct,hashlib, csv
from pathlib import Path
def digest(x):return hashlib.sha256(x.tobytes()).hexdigest()
def ptr(array):
    assert array.flags['C_CONTIGUOUS']
    return ct.c_void_p(array.ctypes.data)
def check(lib,cases):
    out=np.zeros((65536,14),'f')
    d=np.zeros(6); report=np.zeros(6);hit=np.zeros(14,'f')
    def valid(q):return lib.valid(ptr(q),ptr(b),len(b))
    for idx,c in enumerate(cases):
        label='rack' if not idx else ('e','m','h')[(idx-1)//600]+str((idx-1)%600+1).zfill(4)
        a=c[:14];z=c[14:28];b=c[28:].reshape(-1,15)
        ok=valid(a) and valid(z)
        row=dict(id=label,allowed=int(ok))
        if ok:
            d.fill(0)
            k=lib.plan(1,ptr(a),ptr(z),1,ptr(b),len(b),len(out),ptr(out),ptr(d))
            if k<0: raise RuntimeError((label,k))
            ans=lib.audit(ptr(out),k,ptr(b),len(b),ptr(c),ptr(report),ptr(hit))
            path=out[:max(k,0)]
            path.tofile(Path('paths')/(label+'.bin'))
            row.update(points=k,used=int(d[2]),result=ans,samples=int(report[0]),length='%.11f'%report[1],position=float(report[4]),ends=float(report[5]),sha256=digest(path))
            if ans!=1:print('fail',label,ans,k,d,report,flush=True)
        yield row
if __name__=='__main__':
    lib=ct.CDLL('./plain.so')
    a=np.fromfile('case.bin',dtype='<f4');cases=np.fromfile('mb.f32',dtype='<f4').reshape(-1,253)
    Path('paths').mkdir(exist_ok=True)
    with open('native.csv','w') as f:
        for i,row in enumerate(check(lib,[a,*cases])):
            if i==0:
                w=csv.DictWriter(f,fieldnames=row.keys(),lineterminator='\n')
                w.writeheader()
            if i%100==0:print(i,row['id'],flush=True);f.flush()
            w.writerow(row)
