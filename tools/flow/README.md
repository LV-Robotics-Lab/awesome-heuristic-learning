# Flow control in BEACON

[Mixing](#mixing-dye-with-a-clock) · [Falling film](#falling-film) · [Sloshing](#sloshing) · [Vortex oscillator](#vortex-oscillator)

The four experiments implement Algorithms 13, 8, 11 and 12. We test the published controllers in BEACON. The coding-agent search and the remaining nine tasks are outside this reproduction.

## Mixing dye with a clock

[Run two tanks](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#flow) · [Switch every step on the right](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?compare=fast#flow) · [Per-action checks](fields.csv)

Start with a square of dye in a cavity. Moving the top and bottom walls in opposite directions stretches the square. Switching to the side walls cuts across those streaks. A very short dwell time gives the flow little time to develop. The comparison shows how much this timing matters.

Paul Garnier, Jonathan Viquerat and Elie Hachem describe how coding agents used simulator feedback to search for control rules in [Heuristic Learning for Active Flow Control Using Coding Agents](https://arxiv.org/abs/2607.11565). The [mixing task](https://github.com/DonsetPG/fluid-heuristic-learning/blob/3a947219d30c27f0de5067fe54561a401cfd1d12/all_prompt_markdowns/heuristic-learning__beacon_hl_goals__03_MIXING_HL.md) has a particularly simple solution. [Algorithm 13](https://arxiv.org/html/2607.11565v1#alg13) takes the zero-based step number `t` and returns `(1, 2)[(t // 4) % 2]`. Action 1 drives the top wall right and the bottom wall left. Action 2 drives the right wall up and the left wall down. Each action lasts 0.5 s. The program reads no dye or velocity sensors. Feedback shaped the program during search.

The trace writes the published pseudocode in Python and includes the evaluation loop. The [browser implementation](../../docs/lab/flow/engine.js) runs the rule while a [WebAssembly solver](mixing.cpp) evolves two independent cavities. The right-hand comparison and its settings are ours. This experiment reproduces the final rule for `mixing-v0` with the default initial condition.

### When does a simple timer count as learning?

The two possible commands move opposing walls in different directions. Once the switching interval `D` has been chosen, the entire decision is `(1, 2)[(t // D) % 2]`. The published agent used observations about its trials to change its code during development. The resulting rule needs only the clock at run time. The simulator still solves the flow equations at every step.

### Which interval works best?

[Compare four and six](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?compare=6#flow) · [All 100 intervals](sweep.csv)

Keep the first action horizontal and the order `(1, 2)` fixed. Change only the number of actions before each switch. Intervals from 1 to 100 exhaust the distinct positive integer choices for this 100-action episode. Longer intervals give the same actions as 100. This sweep was our comparison. It leaves out unequal dwell times, other wall orders, feedback and other starting states.

At each action boundary BEACON takes the negative mean absolute difference between the dye concentration and 0.25. The score sums all 100 rewards. An interval of **four** leads on score because the tank mixes quickly. An interval of **six** has the most uniform dye in the last frame. Both results use the same initial square.

| Actions per switch | Switches | Score | Last mean error |
| ---: | ---: | ---: | ---: |
| 1 | 99 | −13.372287 | 0.033069 |
| 2 | 49 | −10.711627 | 0.014716 |
| 3 | 33 | −7.996362 | 0.001850 |
| 4 | 24 | −7.425247 | 0.002028 |
| 5 | 19 | −7.593406 | 0.001979 |
| 6 | 16 | −7.896644 | 0.001619 |
| 7 | 14 | −8.903242 | 0.002717 |
| 100 | 0 | −17.493441 | 0.090575 |

A quick check gives the same winner. Any interval of at least 26 spends its first 26 actions on the horizontal pair. At that point it has already scored −7.483. Even a perfect mix on every subsequent step could not match the four-step score.

### Three reference traces

These three examples include a separate digest for the dye so the velocity and pressure fields can be inspected independently.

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
node tools/flow/viewport.mjs http://127.0.0.1:4214/
```

Use `HP_BROWSER=webkit` with the [layout check](viewport.mjs) to run it on Playwright WebKit. Add `HP_TOUCH=1` for a touch viewport at double pixel density. The check measures the gap between the dye scale and the two sets of readings. It also checks short landscape windows in both languages across all four tasks. The action counter and playback controls stay outside the drawings.

For the full interval comparison, run these commands with the same environment and server.

```sh
MPLBACKEND=Agg NUMBA_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 \
  "$work/env/bin/python" tools/flow/sweep.py "$work/mixing.py" "$work/sweep.csv"
diff -u tools/flow/sweep.csv "$work/sweep.csv"
node tools/flow/sweep.mjs http://127.0.0.1:4214/
```

For each interval [sweep.py](sweep.py) starts a fresh episode. After every action it hashes the four arrays in the order concentration, horizontal velocity, vertical velocity and pressure using the layout above. A second digest covers the ordered 100 raw 32-byte digests. [sweep.mjs](sweep.mjs) performs the same check from the browser’s independently computed states. The comparison file stays in Node. Chrome 159 matched all 10,000 field checkpoints against BEACON. Across 100 intervals, the largest absolute differences were 1.07 × 10⁻¹⁴ for total return and 4.86 × 10⁻¹⁶ for the final mean absolute error.

The simulation advances 250 solver updates of 0.002 s per action. It preserves BEACON’s staggered velocities, pressure boundary conditions, in-place dye update order and initial dye slice `[25:75,25:75]` on a 102 × 102 array. The view shows the 100 × 100 interior. Color interpolation and conversion to display precision occur only after each snapshot. Changing speed changes how often the page paints, while every numerical update still runs.

## Falling film

[Compare jet timing](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fluid=film&jetRef=instant#flow) · [Turn off the lower jets](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fluid=film#flow) · [Checkpoints](film.csv) · [Algorithm 8](https://arxiv.org/html/2607.11565v1#alg8)

A ripple travels downstream before it reaches a jet. Each jet has ten probes upstream, and each probe reports mass flow. The controller estimates the shape of the disturbance from those readings. It stores the estimate for 11 actions, or 0.55 s, before responding. In the upper film you can watch the surface flatten as the wave passes successive jets. Select a jet and pause on line 4 to inspect its actual readings.

The [authors’ task](https://github.com/DonsetPG/fluid-heuristic-learning/blob/3a947219d30c27f0de5067fe54561a401cfd1d12/all_prompt_markdowns/heuristic-learning__beacon_hl_goals__01_SHKADOV_HL.md) is to hold the thickness near 1. The five commands change the flow around five points on the wall. Each signal combines the mean flow deviation, a difference between the ends of the window, the bend near the middle and the final reading. The gain falls by 5% at each successive jet. A small deadband suppresses weak commands, and the controller retains 84% of the preceding command.

### What does the delay contribute?

We changed only the signal lookup, from `history[max(0, t - 11)]` to `history[t]`. The immediate rule keeps the same features, gains, limits and smoothing. A second comparison sets all five inputs to zero. The three programs start from the same wave and see the same inlet perturbations for each seed. The table gives total rewards, where zero is best.

| Seed | Extra reset steps | Delay 11 | No delay | Jets off |
| --- | ---: | ---: | ---: | ---: |
| 0 | 197 | −0.456351 | −2.588533 | −2.310300 |
| 1 | 68 | −0.344083 | −2.007062 | −2.217025 |
| 2 | 28 | −0.286064 | −2.160615 | −2.201032 |
| 3 | 121 | −0.440291 | −2.560155 | −2.227907 |
| **Mean** | | **−0.381697** | **−2.329091** | **−2.239066** |

For these four seeds, delaying the response reduced the mean cumulative squared thickness penalty by 83.0% compared with leaving the jets off. The immediate controller did worse than the idle one on seeds 0 and 3. Other gains could favor other delays. These are our paired trials with the paper’s coefficients.

**Reading the scene.** The dots mark the ten upstream probes for the selected jet. Jet 1 maps to Python index 0. A cool arrow shows a command that increases local flow, a warm arrow one that reduces it. The solver adds a positive command to the right-hand side that the time integrator then subtracts. The dashed line marks unit thickness. The view enlarges the thickness and shows the portion of the film around the jets. The shading follows the slope of the computed one-dimensional field.

**Scoring.** At each action boundary, BEACON checks 50 cells downstream of each jet. The page shows the root mean square of the 250 deviations from thickness 1. The environment multiplies the squared value by the spatial step of 0.2 and subtracts it from the return. The score sums 400 of these penalties. The instantaneous error and the total score answer different questions.

### Running the film check

The [browser solver](../../docs/lab/flow/film.js) and [Python driver](film.py) follow the constants printed in Algorithm 8 and use the oldest available signal during startup. For an even window of ten values, the sixth reading supplies the midpoint as in the [authors’ example](https://github.com/DonsetPG/DonsetPG.github.io/blob/3c36e949a97afe562818758816c572677959fd42/src/content/posts/heuristic-learning-for-fluid-dynamics-a-case-study.html#L183-L211). The blog prints additional digits and omits the startup convention. The two versions need not generate identical commands.

[BEACON](https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/shkadov/shkadov.py) initializes from [a field of thicknesses and flow rates](https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/shkadov/init_field.dat). [film.bin](../../docs/lab/flow/film.bin) contains the first 1,100 thicknesses followed by the first 1,100 flow rates in little-endian binary64. For each seed we use the same number of extra unforced reset steps as Python’s `random.randint(0, 400)` and generate NumPy RandomState’s uniform inlet noise from a separate MT19937 stream. The simulator performs 50 two-step Adams–Bashforth updates per action. It interpolates the command over the first 20. The inlet noise continues from reset through the episode.

Use the [environment above](#reproduction) and keep the two tasks’ initialization files in separate directories.

```sh
beacon=https://raw.githubusercontent.com/jviquerat/beacon/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon
mkdir -p "$work/shkadov"
for f in shkadov.py init_field.dat; do
  curl -fL "$beacon/shkadov/$f" -o "$work/shkadov/$f"
done
MPLBACKEND=Agg NUMBA_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 \
  "$work/env/bin/python" tools/flow/film.py "$work/shkadov" "$work/film"
cmp docs/lab/flow/film.bin "$work/film/film.bin"
diff -u tools/flow/film.csv "$work/film/film.csv"
node tools/flow/film.mjs http://127.0.0.1:4214/
node tools/flow/film-ui.mjs http://127.0.0.1:4214/
```

The [browser test](film.mjs) checks both fields after every reset and action in the same byte order as the initialization. The reference CSV stays outside the browser. Chrome 159 matched all 4,812 field digests and all 24,000 scalar commands. The maximum absolute difference in return was below 5 × 10⁻¹⁶. The [interface test](film-ui.mjs) checks both languages, jet selection, step controls, the two reference settings and small screens.

## Sloshing

[Run the tanks](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fluid=sloshing#flow) · [Algorithm 11](https://arxiv.org/html/2607.11565v1#alg11) · [Native step code](https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/sloshing/sloshing.py#L141-L166) · [Step checks](sloshing.csv)

One tank rides on a cart that can accelerate horizontally. A second cart receives zero acceleration. Both start with the same wave. The aim is to flatten the water surface near height 1. The drawings use a coordinate system fixed to each cart. They show all 200 heights and a few arrows sampled from the signed flow rates. The orange arrow above the tank shows its command.

The paper describes a free-surface observation. [BEACON returns](https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/sloshing/sloshing.py#L227-L244) 100 alternating samples of mass flow. We pass those public observations to the printed policy. It projects them onto a unit-length sine vector, differences consecutive projections, clips the command and smooths it with the previous command. We used 100 equally spaced points including both endpoints on [0, 1]. The appendix leaves those endpoints unspecified. Using 100 left edges or 100 midpoints gave the same exit and score.

| Rule | Actions | Highest cell at exit or comparison | Return | Reason for stopping |
| --- | ---: | ---: | ---: | --- |
| Algorithm 11 | 11 | 2.015186 | −0.419373 | Height above 2 |
| No acceleration | 11 | 1.054009 | −0.348727 | Same elapsed time |
| No acceleration | 200 | 1.019666 | −2.156478 | Full horizon |

**Why the length matters.** The published program as implemented here crosses the height limit after 0.55 s. BEACON sets a provisional penalty of −10, then overwrites it with the ordinary reward before returning. Future penalties also disappear once the episode ends. The two short rows give the comparison at the same time. The authors’ own trace and its length are unknown. This test cannot establish that they saw the same termination.

The [reset data](../../docs/lab/flow/release.bin) contain the 200 heights and 200 mass flow rates in that order as little-endian binary64 numbers from the [repository’s initial condition](https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/sloshing/init_field.dat). The browser computes each subsequent field from the Rusanov fluxes and the two-step Adams–Bashforth update. Each control interval contains 50 steps of 0.001 s. Command interpolation lasts 10 substeps. The reference digest covers all 202 heights followed by 202 mass flow rates, including both ghost cells. Chrome matched all 211 field digests. Maximum return difference was below 5 × 10⁻¹⁶.

## Vortex oscillator

[Run the cylinders](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fluid=vortex#flow) · [Algorithm 12](https://arxiv.org/html/2607.11565v1#alg12) · [Native model](https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/vortex/vortex.py) · [Step checks](vortex.csv)

A crossflow drives a cylinder attached to a spring and a damper. The paper’s controller uses a fixed amplitude and interpolates 18 phase values at evenly spaced steps from 0 through 799. The step index is its only changing input. An action sets the gain and phase of a term in the wake equations. The physical forcing also depends on the wake, so even constant commands can produce varying forces.

The two cylinders use the same scale. The blue arrows show the direction of the incoming stream. The model evolves four numbers, the real and imaginary components of the wake and cylinder amplitudes. There is no spatial fluid field. A five-stage low-storage Runge–Kutta solver takes five steps of 0.1 s for each command. We retained the [original reward](https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/vortex/vortex.py#L197-L208), including its use of 0.1 s as the divisor of displacement differences between decisions.

The phase schedule scored 62.421489 over 800 actions. The unforced comparison scored 0.006075. A zero physical gain corresponds to an amplitude command of −1. Over all 1,600 steps, maximum absolute differences from native BEACON were below 8 × 10⁻¹⁶ in the four state variables, 1.5 × 10⁻¹⁵ in displacement and 3 × 10⁻¹⁴ in cumulative return in Chrome 159.

## Reproducing the two additional environments

Use the environment above. [control.py](control.py) checks the source and reset-file digests before loading either simulator. The [browser experiments](../../docs/lab/flow/dynamics.js) run separate [equation solvers](../../docs/lab/flow/models.js). Playback speed changes presentation time only. The browser test checks manual stepping, playback and fast-forward.

```sh
beacon=https://raw.githubusercontent.com/jviquerat/beacon/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon
for f in sloshing/sloshing.py sloshing/init_field.dat vortex/vortex.py; do
  curl -fL "$beacon/$f" -o "$work/${f##*/}"
done
MPLBACKEND=Agg NUMBA_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 \
  "$work/env/bin/python" tools/flow/control.py "$work" "$work/output"
cmp docs/lab/flow/release.bin "$work/output/release.bin"
diff -u tools/flow/sloshing.csv "$work/output/sloshing.csv"
diff -u tools/flow/vortex.csv "$work/output/vortex.csv"
node tools/flow/controls.mjs http://127.0.0.1:4214/
node tools/flow/interactive.mjs http://127.0.0.1:4214/
```

Other math libraries can round projections, trigonometric functions and sums differently. Compare those columns with a tolerance. The height and discharge checkpoints, stop flags and action counts must agree exactly.
