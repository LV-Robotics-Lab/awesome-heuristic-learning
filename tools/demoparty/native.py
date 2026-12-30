"""Observe the original benchmark without replacing controller methods."""
import contextlib
import io
import json
import os
from pathlib import Path
import sys
import numpy as np

from pack import verify

SEEDS=(None,42,1037858385120418)


def evaluate(src,requested):
    verify(src)
    sys.path.insert(0,str(src.resolve()))
    import run
    run.cv2.setNumThreads(1)
    monitor=sys.monitoring
    tool=monitor.PROFILER_ID
    monitor.use_tool_id(tool,'YAM reference')
    commands=[]; samples=[]; phases=[]; state=[]
    def returned(code,offset,value):
        frame=sys._getframe(1)
        if code is run.Controller.__call__.__code__:
            agent=frame.f_locals['s']
            if frame.f_locals['i'].rgb is not None:
                samples.append(len(commands))
            if not phases or phases[-1][1]!=agent.phase:
                phases.append([len(commands),agent.phase])
            commands.append(value.copy())
            state[:] = [agent.frames,agent.retries]
        elif value is not None:
            raise ValueError('Unexpected judge result')
    monitor.register_callback(tool,monitor.events.PY_RETURN,returned)
    monitor.set_local_events(tool,run.Controller.__call__.__code__,monitor.events.PY_RETURN)
    path=os.environ.get('YAM_TRACES')
    if path:
        Path(path).mkdir(parents=True,exist_ok=True)
    for seed in SEEDS:
        label=str(seed) if seed is not None else 'default'
        if requested and label not in requested:
            continue
        for task in run.TASKS:
            samples.clear();commands.clear();phases.clear();state.clear()
            with contextlib.redirect_stdout(io.StringIO()):
                ok=run.run(task,seed,False)
            if path:
                np.save(Path(path)/f'{task}-{label}.npy',np.array(commands))
            assert state[0]==len(samples)
            print(json.dumps(dict(task=task,layout=label,passed=bool(ok),steps=len(commands),
                frames=state[0],retries=state[1],requests=samples,phases=phases)),flush=True)


if __name__=='__main__':
    evaluate(Path(sys.argv[1]).resolve(),set(sys.argv[2:]))
