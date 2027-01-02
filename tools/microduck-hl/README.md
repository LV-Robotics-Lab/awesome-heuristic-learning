# Microduck HL

[Run the short walk](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?mhCase=r000000#microduck-hl) · [Try the archived fall](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?mhCase=r004852&mhTick=241#microduck-hl) · [Source](https://github.com/DesertsP/microduck_hl/tree/6e85f2313d3be7b1d92a9786ed7000d03fadfe3c) · [Licenses](../../docs/lab/microduck-hl/NOTICE.md)

Microduck walks from onboard measurements and a speed command. The [controller](https://github.com/DesertsP/microduck_hl/blob/6e85f2313d3be7b1d92a9786ed7000d03fadfe3c/policies/night01_main/controller.c) selects a local feedback law from 52 features, computes 14 commands and applies state-dependent corrections. The developer [fitted some gains using demonstrations from an ONNX policy](https://github.com/DesertsP/microduck_hl/blob/6e85f2313d3be7b1d92a9786ed7000d03fadfe3c/README.en.md#L127). Runtime inference uses the C controller and 30,700,520 bytes of parameters. The browser checks the SHA-256 digest before caching or loading the file.

## What runs

Each trial starts with its registered mass, joint axes, noise stream, friction zones and actuator delay. Only the initial model parameters, noise and commands are prepared offline. The original rollout samples observations at 50 Hz. Its BAM motor dynamics and the MuJoCo 4.2.0 solver advance four times at 5 ms per observation. The browser copies fields across the two Wasm memories and calls the actual contact-force routine. The original collision meshes stay intact. Three.js renders simplified visual meshes with body transforms from the latest solver step.

The live trace groups C calls by their instrumented stack within one cycle. The selected row is taken directly from the return value of nearest. The displayed actions, limited targets and contact forces come from the same rollout row. The original source tab includes both C programs and the Python rules. The browser implements the short and long parts of those rules in JavaScript and uses the revised 50 cm lateral limit on 10 m trials.

The push menu adds a lateral force of ±0.9 N for 100 ms at 2.5 s. This extra test changes the same force field the engine reads. These two variants are excluded from the author's benchmark.

## Comparison

| Trial | Command | Archived ticks | macOS ticks | Chrome ticks | Chrome verdict |
| --- | ---: | ---: | ---: | ---: | --- |
| r000000 | 0.16 m/s | 350 | 350 | 350 | Pass |
| r001024 | 0.20 m/s | 350 | 350 | 350 | Pass |
| r002048 | 0.12 m/s | 350 | 350 | 350 | Pass |
| r004096 | 0.16 m/s | 3,807 | 3,835 | 3,835 | Pass |
| r004852 | 0.16 m/s | 241 | 4,119 | 4,102 | Heading and lateral limits |
| r005120 | 0.20 m/s | 3,286 | 3,291 | 3,296 | Pass |

[Archived and native results](native.json) · [Browser results and C calls](checks.json)

All six pass/fail verdicts agreed in this run. Contact trajectories diverged across builds. In particular, the [Windows archive](https://github.com/DesertsP/microduck_hl/blob/6e85f2313d3be7b1d92a9786ed7000d03fadfe3c/sim/README.md#L39) records a fall at 4.82 s on r004852. Chrome finished at 82.04 s with peak lateral displacement of 50.55 cm and a heading violation. These selected examples do not estimate the benchmark success rate. No hardware was used.

For every browser trial, including both extra pushes, compare.mjs sends all 96 columns of every computed row back through the original Python score and revision modules. It compares the flags, errors, tick count, final position and verdicts, and checks the continuous metrics within 1e-8. A repeated r000000 run after the other trials must have the same full-trajectory digest.

## Rebuild and verify

Use the pinned upstream checkout, uv, WASI SDK 35, Node with playwright-core, Chrome and the gallery preview server. The macOS build uses system Clang with the upstream floating-point flags because Zig 0.14.1 can fail to link on newer macOS SDKs. Other platforms use the upstream compiler.

```sh
TOOLS="$PWD/tools/microduck-hl"
export SRC=/absolute/path/to/microduck_hl
export WASI=/absolute/path/to/wasi-sdk-35.0
cd "$SRC"
git checkout 6e85f2313d3be7b1d92a9786ed7000d03fadfe3c
uv sync --project sim --locked
export PY="$SRC/sim/.venv/bin/python"
uv pip install --python "$PY" --no-deps fast-simplification==0.2.0
"$PY" "$TOOLS/build.py"
"$PY" "$TOOLS/pack.py"
cd "$TOOLS"
export BASE=http://127.0.0.1:4325/
node compare.mjs
node ui.mjs
```

To run the tests without a remote parameter request, set CONSTANTS to the absolute path of policies/night01_main/constants.bin in that checkout. The digest check still runs. The controller and its derivatives retain the upstream [MITNC-1.0 license](../../docs/lab/microduck-hl/LICENSE) including Section 2.
