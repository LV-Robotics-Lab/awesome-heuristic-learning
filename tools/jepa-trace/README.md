# Tabletop trace checks

## Live traces

The compact statements describe measured operations. A controller can visit an operation several times in one cycle. A simulator update can also occur between two Python calls. At speed, the worker sends the latest cycle and the state reached by those operations. Single stepping exposes each suspension.

For Brian, JEPA RGB, Trinkle, 5 KB Robot and DemoParty, **Original** highlights the lines reported by CPython within the current cycle. The bright mark is the most recent line, or the suspended generator line when the interpreter exposes it. A second module such as `eye.py` or `judge.py` has its own line numbers. The color marks use DOM ranges and leave the underlying source and copy operation unchanged. Browsers without custom highlight support retain the source location in the footer.

**Calls** includes the monitored frame starts and generator resumes. A resume can re-enter several suspended frames. These entries do not imply an additional policy evaluation. The monitor records selected policy, adapter and extension calls. It does not attempt to instrument every operation inside NumPy, OpenCV or MuJoCo. For example, one Gao servo command calls five WebAssembly batches, each containing two integration steps. The trace counts the actual batch calls.

## Browser checks

Use Chrome with Playwright. Serve the repository’s `docs` directory on loopback and pass that URL as the first argument. Use one browser worker at a time.

```sh
nice -n 12 node tools/jepa-trace/workers.mjs http://127.0.0.1:8000/
nice -n 12 node tools/jepa-trace/source.mjs http://127.0.0.1:8000/
```

[workers.mjs](workers.mjs) sends messages to the production module worker and checks statement order, call ownership, actual movement and observation timing, reset behavior, fast completion and delayed verdicts. It includes the two Brian / JEPA RGB routes, 5 KB Robot, Trinkle, Five Demos, Copula, MyJEPA, Gao, Tang, DemoParty and the Code2JEPA and Cheng contact fixtures. It also exercises selected failures. Available per-example expectations are compared in Node after a run. No reference trajectories or class labels are sent to any policy. The separate 11M-ACT and Cheng sensor probes have their own checks.

[source.mjs](source.mjs) checks the live page under reduced motion. It compares the copyable text with the program supplied by the real worker, checks source ranges on individual steps, tests pause and reset, and verifies the SHA-256 of the on-demand Tang, Gao and MyJEPA texts. The remote-source tests require network access. On JS ports the upstream Python text is a reference for comparison. It is never inferred by translating the compact statements back to Python.

## Tang’s first-approach experiment

[The 4,868-byte program](https://x.com/ZenghaoTang/status/2137949095679443322) is evaluated under [YQ’s RGB probe](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/peers/probes.py). The fixture supplies synthetic colors, initial joint values and a known displacement. The tracked-wrist case removes the blue patch and waits for the program to clear its queue before supplying a new head image. The tool position comes from forward kinematics on the corresponding joint command. A pair passes when its displacement residual is at most 2.5 mm. This test ends at the first approach height. It measures neither contact nor grasp success.

With the reviewed plaintext policy and the pinned probe from the [Gao and Tang reproduction notes](../gaofive/README.md), use a new output path outside the served directory. The first script checks both source digests and executes only the readable controller and the RGB probe subset. The second runs the browser’s JS port and compares the two streams. No generated command file is loaded by the lab.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 python3 tools/jepa-trace/tang_commands.py "$TANG_PY" "$PEERS/probes.py" /tmp/tang-commands.jsonl.gz
nice -n 12 node tools/jepa-trace/tang_commands.mjs /tmp/tang-commands.jsonl.gz
```

The comparison covers all 500 released input pairs and 1,000 first approaches. All 1,200 head images and 200 observed wrist images matched byte for byte, including the cancellation indices. The largest absolute difference over 65,252 sixteen-axis commands was below 2 × 10⁻¹⁴ in the original joint units. Across endpoints the largest difference was below 3.2 × 10⁻¹³ mm. Both implementations followed the shift on 460 of 500 pairs. The browser test also compares the midpoint of the two displayed gripper pads with the measured tool position in the selected examples.

### Compare the displayed scene with the worker

For Copula Lab the test delays the PiPER visual module and checks that execution and reset stay disabled until the renderer is ready. [frames.mjs](frames.mjs) compares Three.js world transforms and camera pixels with positions, rotations and images from the worker. It checks the active line, value, clock and measurements after manual steps, live updates, resets and replays. The number of sampled frames depends on rendering speed.

```sh
HP_BROWSER=chrome node tools/jepa-trace/frames.mjs http://127.0.0.1:8000/
```
