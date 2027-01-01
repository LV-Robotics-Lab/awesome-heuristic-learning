"""Inspect final states on the union of misses, without changing the native scorer."""
from argparse import ArgumentParser
import json
from math import degrees
from pathlib import Path
from unittest.mock import patch

from source import environment, inputs


def diagnostics(world, scene):
    def z(name):
        return float(world.d.body(name).xpos[2])*1000

    def axis(name, i=8):
        return float(world.d.body(name).xmat[i])

    p = world.poses
    if 'cup' in p:
        cup = world.pose('cup')[0]
        return {name:dict(distance_mm=abs(world.pose(name)[0]-cup),axis_y=axis(name,7),
                          peak_mm=world.lift[name], height_mm=z(name)) for name in ('black','red')}
    if 'cube' in p:
        return dict(offset_mm=abs(world.pose('cube')[0]-p['cube'][0]),axis_z=axis('cube'),
                    z_mm=z('cube'),dual=world.bimanual)
    if 'case' in p:
        pivot, angle = world.pose('case')
        return {name:dict(
            x_error_mm=(((world.pose(name)[0]-pivot)*scene.exp(-1j*angle)).real+
                        scene.SLOT*1000*sign*scene.mate_side(world.row)),
            y_error_mm=((world.pose(name)[0]-pivot)*scene.exp(-1j*angle)).imag,
            z_error_mm=z(name)-scene.SEAT_Z*1000,axis_y=axis(name,7))
            for name,sign in [('bud',1),('mate',-1)]}
    return {name:dict(error_mm=abs(world.pose(name)[0]-(90*i-135-75j)),
                      yaw_deg=degrees(world.pose(name)[1]),peak_mm=world.lift[name])
            for i,name in enumerate("JEPA")}


def main():
    ap=ArgumentParser(description=__doc__)
    ap.add_argument('checkout',type=Path)
    ap.add_argument('library',type=Path)
    ap.add_argument('checks',type=Path)
    ap.add_argument('out',type=Path)
    args=ap.parse_args()
    trials=inputs(args.checkout)
    scene, bridge=environment(args.checkout)
    policy=bridge.make_policy(args.library)
    score=scene.Scene.score
    groups=json.loads(args.checks.read_text())['misses']
    rows=[]
    for group in groups:
        key=group['case']
        captured={}
        def observe(world):
            result=score(world)
            captured.update(diagnostics(world,scene))
            return result
        with patch.object(scene.Scene,'score',observe):
            observed=scene.run(trials[key][0],policy)
        rows.append(dict(case=key,task=group['task'],repeat_equal=observed==group['native'],
                         observed=observed,measurements=captured))
        print(key,observed['success'],'repeat',rows[-1]['repeat_equal'])
    args.out.write_text(json.dumps(rows,indent=2)+'\n')


if __name__=='__main__':
    main()
