# When is it worth trying a machine again?

[Run the comparison](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?banditProblem=0&banditSeed=9600&banditPolicy=A2#kori-bandit) · [Original study](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/bandits/USAGE.md) · [Verification results](verified.json)

Each machine represents one option in a non-stationary Bernoulli bandit. Every turn, a policy chooses one machine and receives a single bit indicating whether it paid. The true payout rates above the machines are visible to the viewer only. A higher Thompson sample (β) wins the pull. Cumulative regret measures the expected prizes lost by choosing a machine below the best available rate. Lower is better.

## Try a change

Select P0 with seed 9600. Press **Next shift** twice. At pull 8,001 machine A now pays 50% of the time while B stays at 30%. The player has little reason to suspect that A has improved. Select a machine to inspect its latest sample or **Retest** to find the next time a policy discounts stale evidence. A retest gives a dormant machine another chance to win the comparison. The policy is free to select a different machine.

The four buttons switch between these players at the same point in the run.

- **A2** adjusts the delay and the weight of old outcomes according to the most promising success rate. Infrequent rewards call for more observations.
- **Global** clears the other arms when it detects a shift on the chosen arm.
- **S160** revisits counts after a fixed 160 inactive rounds and caps their weight using a target of eight.
- **W500** remembers only the last 500 pulls across all arms.

A2, Global and S160 test for a change every fourth observation of the selected machine once they have at least 16. They compare the log likelihood of a single rate against a split at recent windows of 8, 16, 32 and so on. A gain of at least 6.5 triggers a reset. This can happen before or after a real schedule change.

## Scope of the reproduction

The study publishes the [C++17 policies](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/bandits/policies.hpp) and [recorded scores](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/bandits/scores.csv) under the [MIT license](../../docs/lab/kori-bandit/LICENSE.txt). Its instructions call for an external reward simulator. The commit contains no original reward generator. The gallery uses the unmodified policy logic, plus an independent [C++ arena](../../docs/lab/kori-bandit/arena.hpp.txt) for the six deterministic schedules in [SMPyBandits](https://github.com/SMPyBandits/SMPyBandits/blob/89723f14fdb084a1b7a4a94cd1ba2996162a3882/SMPyBandits/configuration_nonstationary.py#L132-L275). For P6 and P7 the original transition generator and parameters are unavailable. Both remain in **Author’s scores**.

The browser runs all four policies for 20,000 pulls on each selected schedule. Each policy has its own `mt19937(seed)`. A separate generator seeded with `seed ^ 0x4f505453` supplies one shared unsigned integer per machine in ascending order on every turn. A prize drops if that integer divided by 2³² is below the current probability. Probabilities and regret use integer thousandths. This makes the comparison reproducible without assuming the same seed reconstructs the original reward stream.

| Mean regret over P0–P5, 128 seeds per schedule | A2 | Global | S160 | W500 |
| --- | ---: | ---: | ---: | ---: |
| Author’s archive | 180.77 | 239.56 | 192.91 | 336.71 |
| Native C++ on the gallery stream | 181.67 | 240.97 | 193.79 | 337.33 |
| Browser WebAssembly on the gallery stream | 181.67 | 240.97 | 193.79 | 337.33 |

A2 had lower mean regret than Global but beat it on only 317 of 768 paired runs in the archive and 322 of 768 in the gallery. P0 accounts for much of the advantage. None of the 3,072 final triples of prizes, regret and reset count matched the corresponding archive triple exactly under the new stream.

## What the trace records

[build.py](build.py) adds logging statements to temporary copies of the two headers. [driver.cpp](driver.cpp) captures the policy inputs, both Gamma draws per machine, Beta samples, branch decisions, evidence calls, reward, updates and regret from the compiled code. The gallery labels lines in the external environment as Arena. **Original** opens the author's policy. Select the second file for the gallery simulator. The watch-bar location jumps to the source of the active statement.

**Step** advances one recorded operation. **Calls** preserves repeated visits and nested evidence calls in order. The machine display reconstructs intermediate counts and outcomes from that prefix of the C++ events. Autoplay shows the operations on the first pull, then complete pulls. Starting at pull eight, it can advance up to 76 pulls per display update, stopping at each real change of odds. All policy decisions run. **Run to end** and the slider use the same simulator. Rewinding restarts the deterministic trial.

## Rebuild and verify

The checked build used Apple clang 21, WASI SDK 35, Node with Playwright and Chrome on macOS arm64. Use a C++17 compiler with libc++ for the native oracle. The standard permits different implementations of Gamma sampling. Another standard library may change draws even for identical seeds. Use a current Node release, Python 3 and a separately installed Playwright and browser.

Serve the repository's `docs` folder from one terminal.

```sh
node tools/preview.mjs 4325
```

From the repository root in another terminal, set `WASI_SDK_PATH` to your WASI SDK installation. Then run the checks in sequence.

```sh
work=$(mktemp -d)
export HP_BROWSER=chrome
python3 -B tools/kori-bandit/build.py "$work"
node tools/kori-bandit/compare.mjs "$work" http://127.0.0.1:4325/
node tools/kori-bandit/trace.mjs http://127.0.0.1:4325/
node tools/kori-bandit/ui.cjs http://127.0.0.1:4325/ "$work"
```

The build writes the native oracle into the temporary folder and the WebAssembly module into the gallery. [engine.js](../../docs/lab/kori-bandit/engine.js) checks SHA-256 pins for the module, both headers and the archive. Compare any compiler-dependent hash change before updating the module pin.

- [compare.mjs](compare.mjs) hashes the complete ordered native and Chrome event records per schedule and seed, with a byte comparison on mismatch. All 61,440,000 pulls agreed on the chosen arm, reward, total prizes, cumulative regret and reset count. Each record uses four little-endian unsigned 32-bit words per player, with the first storing `2 * arm + reward`. The script writes [verified.json](verified.json).
- [trace.mjs](trace.mjs) checks the machine readouts at the start and finish of all 480,000 policy turns for seed 9600. It checks every event prefix on 489 selected turns covering all 28 recorded lines.
- [ui.cjs](ui.cjs) tests desktop and phone layouts, English and Chinese, nested calls, branch jumps, the archive, both source files, all four policies, replay and final scores.

Use `banditProblem=0` through `5`, `banditSeed=9600` through `9727` and `banditPolicy=A2`, `Global`, `S160` or `W500` before the `#kori-bandit` fragment.
