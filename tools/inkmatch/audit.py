"""Checks inside a temporary test worker. Reference arrays never enter the page."""
import hashlib
from js import ink_plain
import io


def test_shapes():
    return json.dumps(dict(versions=json.loads(versions()), names=sorted(archives)))


def difference(a,b):
    assert a.shape==b.shape and np.all(np.isfinite(a)) and np.all(np.isfinite(b))
    return float(np.max(np.abs(a-b)))


def run_set(name, entries):
    tracing(False)
    if name not in archives:
        archives[name]=ZipFile(ROOT/name)
    pixels=np.stack([trials.decode(archives[name],k) for k in json.loads(entries)])
    x=trials._encode_images(pixels)[None]
    g,q=x[:,:20],x[:,20:]
    gg=full.distances(g,g,1)
    ctx=full.context(gg)
    raw=full.distances(q,g,1)
    costs=predict(raw,ctx)
    verdict=summarize(costs)
    matrix=np.stack(list(costs.values()))[:,0]
    assert np.array_equal(matrix.argmin(2),np.stack(list(verdict[0].values()))[:,0])
    return pixels,x[0],gg[0],ctx[0,0],raw[0],select(raw,ctx)[0],matrix


def plain(q,g):
    a,b=np.ascontiguousarray(q,dtype="f"),np.ascontiguousarray(g,dtype="f")
    out=np.empty((len(a),len(b),68),dtype="f")
    assert ink_plain(a.ctypes.data,b.ctypes.data,out.ctypes.data,1,len(a),len(b),1)==0
    return out


def audit(name, entries, reference, control):
    # Recompute both 20 x 20 Cartesian products first.
    pixels,x,gg,ctx,raw,features,costs=run_set(name,entries)
    report={}
    if control:
        for result,query in [(gg,x[:20]),(raw,x[20:])]:
            np.testing.assert_array_equal(result,plain(query,x[:20]))
        report["plain_pairs"]=800
    # Only after completing prediction open the native check file.
    ref=np.load(io.BytesIO(reference.to_py()),allow_pickle=False)
    assert hashlib.sha256(pixels.tobytes()).hexdigest()==str(ref["pixels"])
    checks=dict(x=x,gallery=gg,ctx=ctx,query=raw,metric=features,scores=costs)
    report["maxima"]={k:difference(v,ref[k]) for k,v in checks.items()}
    report["points_changed"]=int(np.count_nonzero(np.any(x[...,:2]!=ref["x"][...,:2],axis=(1,2))))
    report["costs"]=costs.tolist()
    return json.dumps(report,separators=(",",":"),allow_nan=False)


def check_visit():
    # Test the C++ trace paths against the same unmodified plain code.
    ref=plain(current.q[0],current.g[0])
    np.testing.assert_array_equal(ref,current.raw[0])
    return json.dumps([array(z[0,0]) for z in current.costs.values()])
