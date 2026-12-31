# Five RGB tasks in Make It Miss

[Run a fresh simulation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#make-it-miss) · [Pinned release](https://github.com/Misakago/make-it-miss/tree/9b6485bdd100982ba7b9d05c27e6cce05d2014c9/five) · [Source checksums](sources.json) · [Measurements](results.csv)

**Earbuds.** [Remove the dark ports in V2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=earbuds&revision=next&cue=white#make-it-miss) and switch to V3 on the same pair. The [color experiment](ports.md) compares the 4,405- and 4,740-byte versions on all 128 pairs in Chrome and native MuJoCo. The checks below cover V1 and its prototypes.

## Try the same scene twice

Select **Shoves** and **Seed 1**. Compare the [first program](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shoves&layout=1&revision=once#make-it-miss), [second program](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shoves&layout=1&revision=rescan#make-it-miss) and [V1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shoves&layout=1#make-it-miss). A 40 ms push can erase credit for a successful lift. Watch which program asks for a new photograph. **First push** recomputes the episode and pauses at the first applied wrench. The same release also handles undisturbed letters, the quarter turn, two markers and the earbuds with their hinged case.

**Inspect** shows the requested pose, instantaneous servo setpoint and physical measurement. The program receives only the RGB images it requests. Click the image for the exact latest observation. Finish two programs on the same seed and renderer to compare their view counts, move counts and verdicts under Inspect. The independent spectator view has its own lighting, camera and target corners. Rotating it has no effect on the experiment. To compare renderers, choose the same seed and change the RGB renderer in Inspect before starting over.

## Scope

These results belong to Misakago's independent Cartesian-gripper MuJoCo rig. They establish no performance on physical robots or in other teams’ environments. The author’s 4,050 bytes count [policy.py](../../docs/lab/missfive/policy.py) including imports, comments, whitespace and newline. The two early programs occupy 1,374 and 1,587 bytes. Python, NumPy, OpenCV, the dynamics, camera, servos and scoring code are separate. The programs are fixed during testing.

The host builds the MJCF from three spawned NumPy random streams, adjusts the shifted camera and lighting, then lets the objects settle under gravity for 120 ms. The orthographic lens covers 520 × 384 mm at 1,040 × 768 pixels. Arm 0 approaches from above and can roll. Arm 1 approaches from behind. The quintic reference changes only actuator controls. The solver runs at 2 ms, with contact checks after each integration. The Python judge observes at movement boundaries and every 10 ms. It owns the shoves. End-of-episode checks include another 600 ms of passive settling, a 2 mm penetration cap, forbidden contacts, solver warnings and finite state. There are limits of 45 simulated seconds, 64 observations and 96 motor calls.

The gallery runs these trusted, hash-checked files in a dedicated browser worker. It shares one Python interpreter between policy and judge as in [the upstream browser runner](https://github.com/Misakago/make-it-miss/blob/9b6485bdd100982ba7b9d05c27e6cce05d2014c9/src/five/live/five.worker.ts). The published native benchmark also has a separate policy process and a wall-clock watchdog. The browser and local CPython debugging runs omit that isolation and watchdog.

## Verification

Two upstream verifiers checked all 50,000 archived records, ten groups of 5,000. The archive contains 49,999 passes. Its [only miss](https://make-it-miss.togetherconsider.workers.dev/five/?results=1&cell=shoves-standard&trial=1372) was standard Shoves trial 1372, zero-based index 1371, [seed 5765513359403292](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shoves&layout=5765513359403292#make-it-miss). This is a record audit. The gallery never consumes those records as observations, actions, poses or scores.

The focused sample includes the first recorded trial and seed 1 in each of ten groups, the published miss and both early programs on seed 1 for standard and shifted letters, shoves and the cube. The menu offers the historical programs for the two letter tasks. The local checks additionally exercise the early cube branch.

### Focused trials

| Execution | Release passes | Once passes | Rescan passes | RGB frames | Moves |
| --- | ---: | ---: | ---: | ---: | ---: |
| Native OpenGL | 20/21 | 4/6 | 6/6 | 104 | 1,020 |
| Chrome WebGL 2 | 21/21 | 4/6 | 6/6 | 100 | 984 |
| Chrome software camera | 21/21 | 4/6 | 6/6 | 100 | 984 |

On macOS arm64, CPython 3.12.15 and 3.13.18 produced identical 33-run native logs with the locked libraries. Chrome 159.0.8154.113 used worker WebGL 2 with SwiftShader or the release’s software rasterizer. The stepped version matched the synchronous browser reference in all 66 pairs, including the 200 RGB images, 1,968 motor requests, force pulses, terminal state hashes and verdicts. There were 387,310 guarded integrator steps. Feeding those exact images to native Python preserved the order of requests, arm IDs and durations. The largest difference in any position or opening was 0.0000616 mm. The maximum angular difference was 0.000000423 rad. Most packed command streams differed at the bit level.

**Trial 1372 diverged.** The archive and the native rerun both missed. Native requested 11 images and 91 moves. E and P finished 51.757 and 53.492 mm from target. Both browser cameras passed in 7 images and 55 moves. In the WebGL run the second movement already differed by 0.00339 mm in X, 0.00235 mm in Y and 0.000533 rad in yaw. As a separate diagnostic, [boundary.py](boundary.py) applied each command list to a freshly constructed native simulation. The native list still failed and both browser lists passed. The difference survives a common physics implementation. This check does not isolate a single cause or count as an additional policy trial.

### Randomized cross-check

For each task we sampled 50 standard and 50 shifted seeds from the archive without replacement. `random.Random(4050)` draws the indices in the order used by `bench.TASKS` before reading each group’s scores. For every selected seed we ran the final policy from reset in native MuJoCo and in the gallery with WebGL 2. [The 500 pairs](sample.csv) are a reproducible diagnostic on public cases. They do not estimate the success rate on new seeds. The 66 synchronous comparisons above are a separate test.

| Task | Native passes | Browser passes | Images, native / browser | Moves, native / browser |
| --- | ---: | ---: | ---: | ---: |
| Letters | 100/100 | 100/100 | 534 / 535 | 3,926 / 3,935 |
| Cube | 100/100 | 100/100 | 100 / 100 | 1,100 / 1,100 |
| Pens | 100/100 | 100/100 | 200 / 200 | 2,200 / 2,200 |
| Earbuds | 100/100 | 100/100 | 300 / 300 | 2,200 / 2,200 |
| Shoves | 100/100 | 100/100 | 730 / 730 | 5,674 / 5,674 |

All 500 recorded outcomes were passes and both reruns passed every case. The two renderers produced different image hashes on every trial. Count differences occurred only on [shifted Letters #1595](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters&shift=1&layout=1278718703604549#make-it-miss). Native took six photographs and 46 moves. Chrome took seven and 55.

When fed Chrome's 1,865 images, native Python issued the same sequence of image and movement requests, the same arm choices and the same durations. For the 15,109 moves, 104,361 of 120,872 numeric fields agreed exactly. Only 15 whole command streams had equal hashes. Maximum differences reached 0.00009222 mm in position or gap and 0.000002878 rad in angle. The five trials above 0.000001 rad were all Earbuds. The browser checks covered 681,966 trace steps and 3,020,830 guarded physics steps.

## What the trace means

The [step adapter](../../docs/lab/missfive/bridge.py) compiles the original source with explicit stops at assignments, predicates, iterations, jumps and calls to motion helpers. Predicates pass their original values back to Python. Visual operations run inside the original NumPy and OpenCV expressions. CPython monitoring supplies executed lines and real nested calls. Original keeps the exact source text and highlights source spans, including separate spans for one-line branches. During a move the gripper’s calling statement stays active while the host integrates. A trace cycle contains at most eight 10 ms servo samples plus any Python work leading to the movement. Playback holds briefly on decisions while the simulation clock is stationary. As in the release, sensors and judges read the transforms left by the last integration step. The external viewer projects the integrated joint positions using a separate data object. This preserves the original solver state and can put the viewer one 2 ms step ahead of the last sensor transform.

The pinned upstream camera uses Three.js r188. The gallery shares r180 with its other simulations. To test for a rendering change, set `THREE_BUILD` to the `build` directory from the upstream lockfile’s `three@0.188.0` package. The reference worker then uses those checked modules. The gallery side still uses its own renderer. The OpenCV wheel is pinned by SHA-256 and identical to the upstream browser dependency. CPython uses headless OpenCV 5.1 and NumPy 2.6. The browser uses OpenCV 4.11 and NumPy 2.4.6.

The [test worker](trial.js) checks the highlighted span, suspended call stack, RGB capture, every motion packet, the absence of dynamics during image processing and the two contact clocks. It also reruns the same seed through the synchronous motor loop and the unmodified Python entry point extracted from the pinned browser worker. It compares all image bytes, packed commands, ordering, times, applied pushes, final time, qpos, qvel, ctrl, applied forces and judge output. [compare.py](compare.py) separately feeds the browser image stream into the unmodified native controller. This last test isolates action calculations from rendering and dynamics.

## Recheck locally

Check out Misakago/make-it-miss at `9b6485bdd100982ba7b9d05c27e6cce05d2014c9` outside this gallery. Use the original `five/requirements.txt` under CPython 3.12 with an OpenGL context. Set `UPSTREAM` to that checkout and `OUT` to an empty directory outside the web root. Run in the gallery root. Node 26.15 and Playwright with Chrome are needed for the browser checks. Serve `docs/` at the URL in `SITE`, for example with `python -m http.server 8080 -d docs`.

```sh
export SITE=http://127.0.0.1:8080/ HP_BROWSER=chrome
(
  cd "$UPSTREAM"
  python -B five/verify.py --out five/evidence/primary
  python -B tools/five/crosscheck.py --out five/evidence/primary \
    --expect-summary dcc1daeb9a0fe89d8f7c194956998007db8d044a434e769a9b2d7a0c9540a6ad \
    --json "$OUT/audit.json"
)
python -B tools/missfive/native.py "$UPSTREAM" > "$OUT/native.jsonl"
node tools/missfive/check.mjs "$UPSTREAM" "$OUT"
python -B tools/missfive/compare.py "$UPSTREAM" "$OUT"
python -B tools/missfive/boundary.py "$UPSTREAM" "$OUT"
node tools/missfive/ui.mjs
```

To repeat the larger diagnostic, set `SAMPLE=1` and run `native.py`, `check.mjs` and `compare.py` in a separate output directory. They produce `sample.csv`. For bounded browser sessions, pass `START=0 STOP=100` to `check.mjs`, followed by `START=100 STOP=200` and so on up to 500. The final sample uses one WebGL 2 run per scene. The reference column remains empty there. Run `python -B tools/missfive/report.py` to check the committed CSV files, deterministic draw and policy digests without the simulators. Treat seeds as exact decimal integers or strings when importing the CSV files.

`node tools/missfive/build.mjs "$UPSTREAM"` regenerates the Python mirrors, license, notices, sources manifest and JavaScript built from TypeScript. It checks the input hashes first. Local imports replace the bundler paths. The MuJoCo module is injected, archive writers are omitted and motion can yield at judge boundaries. The RGB rendering, model generation and judge algorithms remain the author's. See [attribution](../../docs/lab/missfive/ATTRIBUTION.md).

## 中文

[同一个布局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shoves&layout=1#make-it-miss)下对比单次观察、复看与发布版。第一次推移会撤销对应字母的有效夹取记录。点击“首次推移”从头重新计算，停在判定程序施加外力的时刻。点击 RGB 查看程序最近请求的俯视图。测量面板可以切换渲染方式，并查看动作目标、伺服给定值和实际开度。

这是 Misakago 自建的 MuJoCo 双夹爪仿真，只能说明该环境下的表现。没有实体机器人测试。发布版的 4,050 字节只计算原始 Python 程序，另外提供 1,374 与 1,587 字节的历史版本。程序只读图像，看不到任务名称、种子、物体坐标或判定状态。浏览器和本地调试省略了原生基准中的独立策略进程和墙钟超时机制。

原生程序与浏览器对比时，33 组中有 32 组判定相同。差异出在第 1372 次，原生需要 11 幅图和 91 条指令，E 和 P 最终偏差超过 51 毫米。浏览器两种相机都用 7 幅图和 55 条指令通过。把这三组指令分别交给同一原生物理环境，仍是原生指令失败，两组浏览器指令通过。另用作者同步执行版本复核浏览器逐步模式，两种后端的 66 组图像、动作和终态均匹配。

另从公开记录中按任务各抽取 50 个标准开局和 50 个偏移开局。用 `random.Random(4050)` 在读取每组结果前确定下标。[这 500 对仿真](sample.csv)在作者记录、原生复跑和浏览器中都通过。每对完整图像序列的哈希均不同。只有[偏移拼字第 1595 次](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters&shift=1&layout=1278718703604549#make-it-miss)的动作条数不同，原生 6 幅图、46 条指令，浏览器 7 幅图、55 条指令。这个抽样不能推断全新布局的通过率。

把浏览器的 1,865 幅图单独交给原生 Python，拍照和动作顺序、夹爪编号、持续时长均一致。15,109 条指令的 120,872 个数值中，104,361 个完全相同，只有 15 整局的指令哈希相同。最大位置或开度差 0.00009222 毫米，最大角度差 0.000002878 弧度。这 500 对未另跑同步浏览器对照。

两套校验程序核对了全部 50,000 条作者记录，其中 49,999 次通过。唯一失败是标准推移第 1372 次。重新运行时，相机、数值库和物理接触可能改变结果。浏览器会现场计算。逐行模式用暂停点保留原表达式，真实调用由 CPython 和仿真器记录。每 2 毫秒检查一次接触，每 10 毫秒调用判定程序。测试同时核对了同步执行版本，还将浏览器的相同图像交给原生程序，单独比较动作计算。
