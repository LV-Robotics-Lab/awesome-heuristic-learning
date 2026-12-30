"""Re-evaluate the published play() on precisely the inputs observed in Chrome.

This is only a policy-interface unit test. It cannot publish a task verdict.
The independent native simulation in observe.py is the physical comparison.
"""
import json
from pathlib import Path
import sys

import numpy as np
from inputs import check
from observe import Observer


def main():
    root=Path(sys.argv[1]).resolve()
    check(root)
    sys.path.insert(0,str(root))
    import policy
    from arena.episode import Episode
    from arena.robot import EpisodeOver, make_handle

    row=json.loads(Path(sys.argv[2]).read_bytes())
    expected=row['record']
    assert row['direct']['identical']
    ep=Episode(row['result']['task'],'test',row['result']['seed'])
    widths=iter(expected['widths'])
    runs=iter(enumerate(expected['durations']))

    def render(name):
        assert name=='top'
        a=sys.stdin.buffer.read(640*480*3)
        return np.frombuffer(a,dtype='u1').reshape(480,640,3)

    def measured(arm):
        expected_arm,value=next(widths)
        assert arm==expected_arm
        return value

    def advance(request):
        i,duration=next(runs)
        assert abs(request-duration)<1e-12,(i,request,duration)
        if i+1==expected['counts']['run']:
            raise EpisodeOver

    ep.controller.measured_width=measured
    ep.handle=make_handle(ep.controller,advance,render,None)
    test=Observer(ep)
    try:
        policy.play(ep.handle)
    except EpisodeOver:
        pass
    got=test.report()
    assert not sys.stdin.buffer.read(1)
    for key in ['rgb','width','run','goal']:
        assert expected['counts'][key]==got['counts'][key],key
    for key in ['rgb','width']:
        assert expected['hashes'][key]==got['hashes'][key],key
    assert got['arms']==expected['arms']
    g=np.abs(np.asarray(got['goals'])-np.asarray(expected['goals']))
    assert g.ndim==2 and g.shape[1]==13 and np.max(g)<1e-12,np.unravel_index(np.argmax(g),g.shape)
    t=np.abs(np.asarray(got['durations'])-np.asarray(expected['durations']))
    print(json.dumps(dict(rgb=got['counts']['rgb'],width=got['counts']['width'],
          goals=len(g),requests=len(t),maxPositionM=float(g[:,:3].max()),
          maxRotationElement=float(g[:,3:12].max()),maxOpeningM=float(g[:,12].max()),
          maxRequestS=float(t.max())),allow_nan=False))


if __name__=='__main__':
    main()
