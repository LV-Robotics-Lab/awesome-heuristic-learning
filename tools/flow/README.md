# Mixing dye with a clock

[Run two tanks](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#flow) · [Switch every step on the right](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?compare=fast#flow) · [Per-action checks](fields.csv)

Start with a square of dye in a cavity. Moving the top and bottom walls in opposite directions stretches the square. Switching to the side walls cuts across those streaks. A very short dwell time gives the flow little time to develop. The comparison shows how much this timing matters.

Paul Garnier, Jonathan Viquerat and Elie Hachem describe how coding agents used simulator feedback to search for control rules in [Heuristic Learning for Active Flow Control Using Coding Agents](https://arxiv.org/abs/2607.11565). The [mixing task](https://github.com/DonsetPG/fluid-heuristic-learning/blob/3a947219d30c27f0de5067fe54561a401cfd1d12/all_prompt_markdowns/heuristic-learning__beacon_hl_goals__03_MIXING_HL.md) has a particularly simple solution. [Algorithm 13](https://arxiv.org/html/2607.11565v1#alg13) takes the zero-based step number `t` and returns `(1, 2)[(t // 4) % 2]`. Action 1 drives the top wall right and the bottom wall left. Action 2 drives the right wall up and the left wall down. Each action lasts 0.5 s. The program reads no dye or velocity sensors. Feedback shaped the program during search.

The trace writes the published pseudocode in Python and includes the evaluation loop. The [browser implementation](../../docs/lab/flow/engine.js) runs the rule while a [WebAssembly solver](mixing.cpp) evolves two independent cavities. The right-hand comparison and its settings are ours. This experiment reproduces the final rule for `mixing-v0` with the default initial condition. It does not repeat the agent search or evaluate the other twelve tasks.

## Scores

At each action boundary BEACON takes the negative mean absolute difference between the dye concentration and 0.25. Sum those 100 rewards. Scores closer to zero reflect more uniform dye through the episode. Both comparisons change only the dwell time.

| Rule | First eight actions | Native return |
| --- | --- | ---: |
| Algorithm 13 | `11112222` | −7.425247 |
| Every step | `12121212` | −13.372287 |
| Fixed horizontal pair | `11111111` | −17.493441 |

For each action, [reference.py](reference.py) imports the [unmodified BEACON module](https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/mixing/mixing.py) after checking its digest. The [table](fields.csv) records one-based action counts, chosen actions, individual rewards, cumulative returns and two SHA-256 digests. One covers concentration. The other covers the concatenated horizontal velocity, vertical velocity and pressure fields, in that order. Each array is serialized in C order as little-endian binary64 values, including its boundary cells. The table is test data. The running demo has no dependency on it.

Chrome 159 matched all 300 actions and both field digests at all 300 checkpoints. The largest absolute difference was 2.06 × 10⁻¹⁵ or less for a single reward and 8.89 × 10⁻¹⁵ or less for a cumulative return. The reduction order differs between NumPy and the scalar loop. The test allows 10⁻¹² for rewards and returns and requires byte equality for the four fields.

## Reproduction

Run these commands at the repository root. The reference run used CPython 3.12 on Apple silicon. The browser test uses a current Node.js and Playwright with Chromium. Set `HP_BROWSER=chrome` to run the locally installed Chrome.

```sh
work=$(mktemp -d)
python3.12 -m venv "$work/env"
"$work/env/bin/python" -m pip install numpy==2.2.6 scipy==1.15.3 numba==0.61.2 \
  gymnasium==1.2.3 matplotlib==3.10.7
curl -fL https://raw.githubusercontent.com/jviquerat/beacon/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/mixing/mixing.py \
  -o "$work/mixing.py"
MPLBACKEND=Agg NUMBA_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 \
  "$work/env/bin/python" tools/flow/reference.py "$work/mixing.py" "$work/table.csv"
diff -u tools/flow/fields.csv "$work/table.csv"
```

The compiled solver is included. To rebuild it, set `WASI_SDK_PATH` to [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35). The solver uses no host functions. Retain IEEE operation order and disable fused multiply-add contraction.

```sh
"$WASI_SDK_PATH/bin/clang++" tools/flow/mixing.cpp -std=c++17 -ffp-contract=off \
  -fno-fast-math -O3 -msimd128 -mbulk-memory -fno-exceptions -fno-rtti \
  -Wall -Wextra -mexec-model=reactor -Wl,--strip-all -o docs/lab/flow/mixing.wasm
python3 -m http.server 4214 --bind 127.0.0.1 --directory docs
```

In a second terminal, run the numerical comparison and the interaction tests.

```sh
node tools/flow/check.mjs http://127.0.0.1:4214/
node tools/flow/gallery.mjs http://127.0.0.1:4214/
```

The simulation advances 250 solver updates of 0.002 s per action. It preserves BEACON’s staggered velocities, pressure boundary conditions, in-place dye update order and initial dye slice `[25:75,25:75]` on a 102 × 102 array. The view shows the 100 × 100 interior. Color interpolation and conversion to display precision occur only after each snapshot. Changing speed changes how often the page paints, while every numerical update still runs.
