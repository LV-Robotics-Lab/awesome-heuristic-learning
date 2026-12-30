# Reproduce the five-task comparison · 复现实验

The commands below start in the showcase repository. Use a clean directory for results. The published checks used macOS arm64, Python 3.12.15, MuJoCo 4.2.0, NumPy 2.6.0, Pillow 13.0.0, Node.js 26.15.0, Chrome 159.0.8154.113 and Playwright Core 1.56.1. Native rendering needs a working OpenGL context. On a headless Linux host check the upstream EGL instructions. Renderer, browser and architecture changes can shift results.

以下命令从展示站仓库根目录运行。结果写入新的临时目录。原生渲染依赖可用的 OpenGL 环境，在无显示设备的 Linux 主机上请按上游说明检查 EGL。更换硬件、渲染器或浏览器版本可能影响结果。

## Source and native run · 原生程序

```sh
set -eu
RUN=$(mktemp -d)
echo "$RUN"
SRC="$RUN/source"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
git clone --filter=blob:none --no-checkout https://github.com/cooleryu/hl-jepa.git "$SRC"
git -C "$SRC" -c core.autocrlf=false checkout --detach 39f7363f161ce67c906683f6381406cecad07782
(cd "$SRC" && uv sync --frozen --python 3.12.15)
PY="$SRC/.venv/bin/python"
export PYTHONPATH="$SRC" PYTHONDONTWRITEBYTECODE=1
"$PY" tools/hl3550/preflight.py "$SRC" --runtime
nice -n 12 "$PY" tools/hl3550/native.py "$RUN"
nice -n 12 "$PY" tools/hl3550/starts.py > "$RUN/starts.log"
```

The source and runtime manifests identify the code used for the comparison. Omit `--runtime` only to check the source and bundled policy independently of future changes to the shared engine. The wrapper invokes the official evaluator with `--policy policy.py --split holdout --workers 1`. It saves the rows passed to the report function after the worker finishes. It leaves reset, execution and grading with the evaluator. The separate start pass checks object parameters, joint positions and the first command.

源文件与运行时清单对应本次对照使用的版本。若只需核实源码与打包的策略，可省略 `--runtime`。原生脚本调用原版评测器，在工作进程结束后从汇总函数的输入保存逐局记录。重置、执行和判分均由原评测器完成。单独的首帧检查还保留物理参数、关节位置与首个指令。

## Sensor comparison · 相机核对

This check uses two development seeds and requires a recent Node.js supporting ES modules and WebAssembly. It transfers native transforms to the sensor for an isolated same-pose comparison. Live evaluation starts from its own reset and never reads these files.

用开发集两个种子单独核对相机，需要支持 ES 模块和 WebAssembly 的新版 Node.js。此处把原生位姿交给浏览器相机，从相同位置比较画面。正式评测从自己的重置状态运行，全程独立于这些采样文件。

```sh
nice -n 12 "$PY" tools/hl3550/samples.py "$RUN/samples"
nice -n 12 node tools/hl3550/samples.mjs "$RUN/samples"
nice -n 12 "$PY" tools/hl3550/compare.py "$RUN/samples" > "$RUN/calibration.json"
```

## Chrome, paired trials and UI · 浏览器与逐局对照

The UI check uses the generated site and a locally installed Google Chrome. Start this loopback-only server in a second terminal at the repository root. End it with Ctrl+C.

界面检查需要已生成的站点和已安装的 Google Chrome。请在仓库根目录另开终端，运行仅监听本机的服务，完成后按 Ctrl+C 退出。

```sh
python3 tools/hl3550/serve.py --port 8000
```

Continue in the original terminal. The worker requests only loopback files. For a development smoke test use `0 7` as the two trailing arguments of the browser command and save to a separate log.

回到原终端继续。测试进程仅向本机请求文件。若只想快速检查开发集，可在 browser 命令末尾加 `0 7`，并另存输出。

```sh
npm install --ignore-scripts --prefix "$RUN" playwright-core@1.56.1
export PLAYWRIGHT_CORE="$RUN/node_modules/playwright-core"
nice -n 12 node tools/hl3550/browser.mjs http://127.0.0.1:8000/ > "$RUN/holdout.log"
"$PY" tools/hl3550/summary.py "$RUN"
nice -n 12 node tools/hl3550/ui.mjs http://127.0.0.1:8000/docs/ "$RUN/screens"
```

`summary.py` requires a full set of 2,000 unique paired keys. It writes `results.csv` and `verification.json` in the run directory. The UI assertions compare selected seeds against the checked-in CSV. Inspect any difference before replacing evidence. Wall time and policy latency are machine dependent.

`summary.py` 要求两端各有 2,000 个互不重复、能够配对的测试起点，在运行目录生成逐局表格和核对摘要。界面测试用仓库中的 CSV 核对所选种子。请先分析差异，再考虑更新证据。运行时间与策略延迟依赖机器。

## Rebuild the camera · 重新构建相机

The shipped sensor is ready to use. To regenerate it, run the following only in a disposable copy. These commands replace the compressed WebAssembly, the bundled upstream files and the local digest manifest. Use WASI SDK 35.0 and the same Python version for byte comparisons.

仓库已提供可用的相机。下面的可选步骤会覆盖相机二进制、上游源文件副本和摘要清单，仅在临时副本里执行。若要核对完整字节，请使用 WASI SDK 35.0 和相同的 Python 版本。

```sh
nice -n 12 "$PY" tools/hl3550/build.py /path/to/wasi-sdk-35.0
"$PY" tools/hl3550/package.py
"$PY" tools/hl3550/preflight.py "$SRC" --runtime
```
