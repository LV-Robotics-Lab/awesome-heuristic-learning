"""Optional, verification only. Recreate the native input images byte-for-byte.

The website reads neither this output nor any of the data used to produce it.
Use the same Python environment as native.py. Run once per numerical reference.
"""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path

for key in ("OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENCV_FOR_THREADS_NUM"):
    os.environ[key] = "1"
os.environ.update(SDL_VIDEODRIVER="dummy", SDL_AUDIODRIVER="dummy", PYGAME_HIDE_SUPPORT_PROMPT="1")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("--group",choices=["360-300000","360-100000"])
    args = parser.parse_args()
    root = args.reference.resolve()
    if root.is_relative_to(Path(__file__).resolve().parents[2]/'docs'):
        raise ValueError("Keep numerical comparisons outside docs")
    out = root / 'rgb'
    out.mkdir(exist_ok=True)
    import cv2
    import gymnasium as gym
    import gym_pusht  # noqa: F401
    import numpy as np
    cv2.setNumThreads(1)
    frames = 0
    for group in ("360-300000","360-100000"):
        if args.group and args.group!=group: continue
        with (root/(group+'.jsonl')).open() as f:
            for i,line in enumerate(f):
                record = json.loads(line)
                env = gym.make('gym_pusht/PushT-v0', obs_type='pixels_agent_pos')
                try:
                    o, _ = env.reset(seed=record['seed'])
                    with gzip.open(out/(str(record['seed'])+'.gz'),'wb',compresslevel=1) as fp:
                        for j, (x,y,sha) in enumerate(record['observations'][:-1]):
                            img = o['pixels'].tobytes()
                            if [x,y] != o['agent_pos'].tolist() or hashlib.sha256(img).hexdigest() != sha:
                                raise ValueError(f'Observation mismatch at {i}, {j}')
                            fp.write(img)
                            frames += 1
                            o, *_ = env.step(np.asarray(record['actions'][j], np.float32))
                finally:
                    env.close()
                if (i+1)%100==0:
                    print(i+1,frames,flush=True)
    print("All input image hashes verified", frames, flush=True)

if __name__ == "__main__":
    main()
