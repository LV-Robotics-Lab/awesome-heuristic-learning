"""Compare transforms and physics on saved local control sequences.

This diagnostic uses only fresh native NPZ output. It is never imported by
the browser application. All intermediate XML and arrays stay in a temporary
directory outside the served tree.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np
from native import original


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', type=Path)
    parser.add_argument('native', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('seeds', type=int, nargs='*', default=[3,30007,30237,40101])
    args=parser.parse_args()
    root,_,records=original(args.project)
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(root.parent))
    import experiment
    import scene
    import mujoco as mj
    assert mj.__version__=='3.2.7'
    cases=[]
    with TemporaryDirectory() as tmp:
        path=Path(tmp)
        for seed in args.seeds:
            hard=records[seed]['stress']
            xml=scene.xml(seed,hard)
            d=experiment.reset(mj.MjModel.from_xml_string(xml))
            with np.load(args.native/f'{seed}.npz',allow_pickle=False) as trial:
                assert trial['seed']==seed
                case={'seed':seed,'qpos':d.qpos.tolist(),'ctrl':d.ctrl.tolist(),
                      'samples':len(trial['ctrl'])}
                (path/f'{seed}.xml').write_text(xml)
                for key in ('ctrl','tool','qpos','contacts'):
                    trial[key].astype('<f8').tofile(path/f'{seed}.{key}')
                cases.append(case)
        (path/'cases.json').write_text(json.dumps(cases))
        script=Path(__file__).with_name('calibrate.mjs')
        report=subprocess.check_output(['node',str(script),tmp],text=True)
    print(report)
    args.out.write_text(json.dumps(json.loads(report),indent=2)+'\n')


if __name__=='__main__':
    main()
