# Reproduce the JEPA 3D comparison · 复现实验

Run from the root of a complete showcase checkout. Use a scratch directory for both source and outputs. The reference comparison used macOS 27.3.1 arm64, Python 3.13.18, Node 26.15.0, Playwright Core 1.56.1 and Google Chrome 159.0.8154.113. MuJoCo’s native renderer needs a working OpenGL context. The source selects Arial Bold on the reference machine and may choose a fallback elsewhere. Check the first line in the native log for the font. No font file is redistributed.

从完整的展示仓库根目录运行，另建临时目录存放作者源码与测量输出。原生渲染需要 OpenGL。作者的程序会按本机环境选择字体。本次解析到 Arial Bold，其他系统可在原生日志首行查看实际字体。这里仅附四块积木的贴图。

## Prepare the exact source · 准备源码

```sh
export RUN="$(mktemp -d)"
export SRC="$RUN/heuristic-jepa-3d"
export PYTHONDONTWRITEBYTECODE=1 HJEPA_DATA_DIR="$RUN/assets"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
git clone -n https://github.com/DrErwin/heuristic-jepa-3d.git "$SRC"
git -C "$SRC" -c core.autocrlf=false checkout --detach 853ad169aab6ade81a75749ee9ff09e9aecff7a8
python3.13 -m venv "$RUN/env"
. "$RUN/env/bin/activate"
python -m pip install -r tools/jepa3d/requirements.txt
npm install --prefix "$RUN" playwright-core@1.56.1
export PYTHONPATH="$SRC"
export PLAYWRIGHT_CORE="$RUN/node_modules/playwright-core"
python tools/jepa3d/preflight.py "$SRC" --runtime
```

The preflight checks the author’s report, policy, environment and license against [pinned digests](sources.json). It also verifies the bundled files in [digests.js](../../docs/lab/jepa3d/digests.js). The optional `--runtime` flag checks [the exact browser dependencies](runtime.json) used in this comparison. Record any change before comparing results.

预检核对作者日志、代码、许可和浏览器资源的逐文件 SHA-256。加上 `--runtime` 会同时核对测试时的共享运行时版本。若底层依赖有变化，请在比较时注明。

## Run the browser and native checks · 浏览器与原生运行

In a second terminal, serve the same checkout on loopback. Stop with Ctrl+C when finished. In the original terminal run the serial jobs below. The browser script uses installed Chrome and allows only local requests during the policy test.

另开一个终端，在相同目录启动本地服务。回到第一个终端依次执行后面的测量。浏览器脚本使用已安装的 Chrome，策略测试只允许访问本机。结束后用 Ctrl+C 关闭服务。

```sh
python3 tools/jepa3d/serve.py --port 8000
```

```sh
nice -n 12 python tools/jepa3d/starts.py > "$RUN/starts.jsonl"
nice -n 12 python tools/jepa3d/native.py --all > "$RUN/native.jsonl"
nice -n 12 node tools/jepa3d/browser.mjs http://127.0.0.1:8000/ > "$RUN/browser.jsonl"
nice -n 12 python tools/jepa3d/summary.py --native "$RUN/native.jsonl" \
  --browser "$RUN/browser.jsonl" --starts "$RUN/starts.jsonl" --out "$RUN/paired"
nice -n 12 python tools/jepa3d/calibration.py > "$RUN/calibration.json"
nice -n 12 node tools/jepa3d/ui.mjs http://127.0.0.1:8000/docs/ "$RUN/screens"
```

For a short check, replace `--all` with `70101 70094`, pass the same two numbers after the browser URL and add `--partial` to the summary command. The default summary requires exactly one row per published seed in each run. It checks initial block positions and quaternions, all settled joint positions, active force windows, commands, solver calls, camera reads and final scoring. The browser also checks every command against a second, unmodified Python instance on the same RGB frames. The interface test verifies the SHA-256 of all 4,489 bytes shown in Original.

快速检查时可将 `--all` 换成 `70101 70094`，在浏览器地址后附相同的两个数字，并给汇总命令添加 `--partial`。默认汇总要求三方各自覆盖全部 200 个开局，每个种子恰好一次。程序比较初始积木位姿与静置后的关节状态，核对施力窗口、指令和各函数计数。浏览器还把同一组 RGB 图像送给未插入追踪点的原始 Python 程序，逐周期比对指令。界面测试会核对展示的完整 4,489 字节源码。

- In `results.csv`, each four-digit slot string follows **J E P A**. Read these columns as text to preserve leading zeros. Force intervals are one-based and inclusive. An empty interval means the run had no active force. Each cycle contains 16 physics steps. The environment checks for a force at each substep, including on clean trials. Only `chrome_force_cycles` counts cycles with an active force. The first 30 settling steps and initial camera render are outside these counts.
- `traced_guide_lines` lists the one-based Live trace rows actually reached. The two force rows appear only on the Push menu. `empty_grip_branch` records entry to the low-color cancellation on policy line 37. `wrist_reject_branch` records line 40, reached when the wrist image or a new grasp plan fails. `tested_staging` records entry to the helper `op`, which considers an intermediate drop. It does not establish that a piece was placed there.
- The sensor comparison passes fixed poses from development seeds 2000 and 2011 to both renderers. Only this offline calibration reads saved transforms. Interactive runs recompute poses and pixels at each cycle.
- The integrated interface test uses the measured outcomes of 70101 and 70094. A rendering or policy change may require inspecting a mismatch.

CSV 中的槽位顺序是 J、E、P、A。请按文本读取，保留开头的 0。施力区间含首尾周期。每个物理步都要检查是否施力，`chrome_force_cycles` 仅统计实际发生扰动的控制周期。计数不含初始的 30 个物理步和第一次相机成像。`traced_guide_lines` 是实际执行过的跟踪行，从 1 开始编号。`empty_grip_branch` 和 `wrist_reject_branch` 分别表示程序进入第 37 行的疑似抓空分支和第 40 行的腕部检查或重规划失败分支。`tested_staging` 表示计算过临时落点，不能据此断定积木最终放在那里。

## Optional rebuild · 可选重建

The checked-in sensor runs directly. To regenerate the camera binary with WASI SDK 35 and refresh the package, run the following in a disposable checkout after preflight. This overwrites the packaged Python sources, textures, author reference and digests in that checkout. Inspect the changes before relying on earlier scores.

已有相机程序可以直接运行。若需重建，请先通过预检，再在独立副本执行以下命令。它们会覆盖该副本中的相机程序、源码、贴图、作者对照表和摘要。重新使用旧分数之前应先核对变化。

```sh
nice -n 12 python tools/jepa3d/build.py /path/to/wasi-sdk-35.0
nice -n 12 python tools/jepa3d/package.py
python tools/jepa3d/preflight.py "$SRC" --runtime
```
