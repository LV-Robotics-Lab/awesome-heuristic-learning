# Third-party notices

This repository is an independent attempt at the "solved JEPA 4+1" Heuristic
Learning challenge. It reuses and modifies a community MuJoCo reconstruction
of the five tasks; the task definitions and evaluator are not ours.

## intact-zero-hl (task reconstruction, MuJoCo scenes, evaluator)

- Source: https://github.com/copula-lab/intact-zero-hl
- License: MIT
- Copyright (c) 2026 Copula Lab
- Files adapted: `sim/env.py`, `sim/eval.py`, `sim/letters.py`,
  `assets/agilex_piper/piper.xml`, `eval/holdout.py`, `requirements.txt`.
- Changes made here: `sim/env.py` passes the MuJoCo model to `Policy` so the
  controller can run numerical inverse kinematics; `sim/policy.py` is replaced
  by our own controller. Task definitions and scoring in `sim/eval.py` are
  unchanged.

The original MIT license text is reproduced below:

```
MIT License

Copyright (c) 2026 Copula Lab

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The original implementation's 5,099-byte policy is kept for comparison in
`reference/policy_copula_lab_5099.py`. Our controller does not import or call
it, but we inspected it and reused its PD/feedforward stabiliser gains and
several validated motion durations and safe heights as development hints.
Task geometry/evaluator code is unmodified except the `Policy(..., m)` call
in `sim/env.py`; `eval/holdout.py` adds `--trials`.

## AgileX PiPER MJCF

- Source: Google DeepMind `mujoco_menagerie/agilex_piper` (MIT), adapted by
  Copula Lab for this workcell.
- License: see `assets/agilex_piper/LICENSE`.

## Inspiration and references

- Jiayi Weng, *Learning Beyond Gradients* and *Beating Neural Nets with Code*
  (Heuristic Learning): https://trinkle23897.github.io/learning-beyond-gradients/ ,
  https://trinkle23897.github.io/beating-neural-nets/
- RoboParty, INTACT-Zero demonstrations: https://roboparty.github.io/INTACT-Zero/
- ZhiyaoWen999/intact-zero-5kb and Foreloop-Lab/INTACT-zero-reproduce are other
  independent reconstructions we were aware of but did not copy code from.
