"""Run the original certify.run with the source renderer and judge."""
import json
import os
import numpy as np
from pathlib import Path
import sys

from pack import PINS, CASES, sha


def run(src, filter_task=None):
    for file,digest in PINS.items():
        if sha((src/file).read_bytes())!=digest:
            raise ValueError(file)
    sys.path[:0]=[str(src/'targets'),str(src)]
    import certify, eye, brain
    trace=os.environ.get('JEPA_TRACES')
    commands=[]; images=[]
    if trace:
        Path(trace).mkdir(parents=True,exist_ok=True)
        # Read the original return values without wrapping either method.
        monitor=sys.monitoring
        tool=monitor.PROFILER_ID
        monitor.use_tool_id(tool,'PiPER verification')
        def returned(code,offset,value):
            if code is brain.Policy.command.__code__:
                commands.append(value.copy())
            else:
                images.append(5*len(commands))
        monitor.register_callback(tool,monitor.events.PY_RETURN,returned)
        for method in (brain.Policy.command,eye.Camera.view):
            monitor.set_local_events(tool,method.__code__,monitor.events.PY_RETURN)
    for task,indices in CASES.items():
        if filter_task and task!=filter_task:
            continue
        model=certify.make(task)
        cam=eye.Camera(model)
        cases=list(map(json.loads,(src/f'targets/results/holdout/{task}.jsonl').read_text().splitlines()))
        try:
            for index in indices:
                row=cases[index]
                seed=int(row['seed'])
                commands.clear();images.clear()
                result=certify.run(model,cam,task,seed)
                if trace:
                    assert result['frames']==len(images)
                    np.savez(Path(trace)/f'{seed}-native.npz',commands=np.array(commands),images=images)
                print(json.dumps(dict(task=task,index=index,seed=seed,result=result)),
                      flush=True)
        finally:
            cam.r.close()


if __name__=='__main__':
    run(Path(sys.argv[1]).resolve(),sys.argv[2] if len(sys.argv)>2 else None)
