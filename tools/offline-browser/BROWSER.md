# Heuristic Computer Use · 离线工作台

[Open the workbench](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hcuSeed=930839204&hcuPolicy=frozen#offline-browser) · [中文入口](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hcuSeed=930839204&hcuPolicy=frozen#offline-browser) · [sunheyi6’s release](https://github.com/sunheyi6/heuristic-computer-use/tree/f51784d879813d2e33755322537330d651271a16/records/browser) · [Per-case comparison](browser.json)

## Try the same request twice

Select **Round 2**, **Round 3** or **Compact** below the page. Each version starts on a new page built from the selected seed. ✓ and × show this visit’s results with the number of browser requests. The page stays in Chinese because its labels are input to the program.

- [Look up an order, case 43](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hcuSeed=930839168&hcuPolicy=02#offline-browser). The update notice has one button, “继续” (Continue). Round 2 returns `None`. Round 3 knows how to dismiss this notice. Step back to the click and choose **Before** to see the control under the pointer.
- [Tap a color, case 41](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hcuSeed=930839166&hcuPolicy=02#offline-browser). Select **Inspect** after the canvas read. The modal obscures the board. Round 3 closes it, then searches the visible pixels for the largest exact-color square. Compact uses the longest horizontal run.
- [Export a row, case 85](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hcuSeed=930839210&hcuPolicy=frozen#offline-browser). Inspect the final CSV. The customer name includes a comma. The original parser checks the header and one complete record.
- [Create a ticket, case 79](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hcuSeed=930839204&hcuPolicy=frozen#offline-browser). Follow three previous-month clicks from January 2030 into October 2029. [Case 7](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hcuSeed=930839132&hcuPolicy=frozen#offline-browser) also changes priority. [Case 16](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hcuSeed=930839141&hcuPolicy=frozen#offline-browser) has no matching order.

One step advances to the next page request, the return from `act`, or the grade. **Calls** records named Python helpers with their actual nesting. **Inspect** includes the latest page read, pattern checks, local variables and the line events in the outer functions. The pixel scan reports the best length and coordinates from the completed loop. **Original** opens the matching source line. Selecting an earlier step shows a scriptless snapshot captured during this run. Playback resumes from the newest live state without executing an old click twice.

## 同一个请求，三版程序

下方按钮会把同一随机种子交给另一版程序，重新生成工作台。✓、× 和旁边的次数来自当前页面实际运行。工作台保留中文，因为控件的原文就是程序输入。

- [查询第 43 例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hcuSeed=930839168&hcuPolicy=02#offline-browser)里，第二轮程序看见“继续”就停了，第三轮会先关闭弹窗。回看点击步骤，点“看操作前”检查指针下的控件。
- [画布第 41 例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hcuSeed=930839166&hcuPolicy=02#offline-browser)会遮住目标。读画布后点“本步数据”，比较程序收到的图。第三轮找最大同色正方形，精简版找最长同色水平线段。
- [导出第 85 例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hcuSeed=930839210&hcuPolicy=frozen#offline-browser)的客户名含逗号。判分器会按 CSV 规则检查表头和唯一一笔订单的各个字段。
- [工单第 79 例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hcuSeed=930839204&hcuPolicy=frozen#offline-browser)要从 2030 年 1 月往前翻三次，到达 2029 年 10 月。[第 7 例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hcuSeed=930839132&hcuPolicy=frozen#offline-browser)要选“紧急”，[第 16 例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hcuSeed=930839141&hcuPolicy=frozen#offline-browser)则应避免创建工单。

单步推进到下一次页面操作、程序返回或判分。“调用”列出实际进入的命名函数。“本步数据”可看最新的页面观测、正则匹配、局部变量和外层函数走过的源码行。像素循环完成后展示实际找到的长度与坐标。回看使用本次运行已经采集的只读页面，继续运行时不会把旧的点击再执行一遍。

## What runs

The [eight pinned inputs](../../docs/lab/offline-browser/sources.js) come from commit `f51784d879813d2e33755322537330d651271a16`. We found no reuse licence in this revision. The demo checks SHA-256 at load time and leaves the original files upstream. A failed fetch offers a local folder picker. Choose the extracted `records/browser` folder from that revision, keeping its subfolders. Only the eight named files are read and checked locally.

- [cases.py](https://github.com/sunheyi6/heuristic-computer-use/blob/f51784d879813d2e33755322537330d651271a16/records/browser/cases.py) creates each request and its separate page configuration from the published holdout plan. The policy receives only the request and the original `UI` methods.
- [policy_worker.py](https://github.com/sunheyi6/heuristic-computer-use/blob/f51784d879813d2e33755322537330d651271a16/records/browser/policy_worker.py) validates and compiles the selected Python source in Pyodide. [The observer](../../docs/lab/offline-browser/observe.py) replaces the subprocess JSON pipe with a worker request. WebAssembly JSPI suspends the original Python stack. Other engines re-evaluate the prefix up to the next call, checking every earlier request against this session’s own replies. No published trajectory is an input.
- [browser.py](https://github.com/sunheyi6/heuristic-computer-use/blob/f51784d879813d2e33755322537330d651271a16/records/browser/browser.py) supplies the exact `VIEW` function for page reads. [The bridge](../../docs/lab/offline-browser/frame.js) runs the original [HTML workbench](https://github.com/sunheyi6/heuristic-computer-use/blob/f51784d879813d2e33755322537330d651271a16/records/browser/workbench.html) at 1,040 or 1,200 × 820 CSS pixels. Scaling in the gallery changes only the outer view. Synthetic DOM clicks, input events and selection changes replace Playwright’s trusted input. The notice and editor are momentarily inert as they open to prevent focus moving away from the gallery controls. The bridge records the page’s own CSV Blob bytes in memory.
- In a [sandboxed iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe), only script execution and form processing are enabled for the original handlers. The child has an opaque origin. A nonce limits scripts, and the frame’s content security policy blocks connections and [form navigation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/form-action). The synthetic page has no live account, external URL field, popup, top navigation or system download. The enclosing gallery still needs to load the interpreter and verified sources.
- The board supplies a PNG from its actual canvas. With the update dialog open, the bridge composites its measured backdrop and the dialog’s rendered DOM. If SVG projection is unavailable it covers the measured dialog rectangle with its background color and labels the observation `masked`. This is a different capture method from Playwright’s screen crop.
- The 70-request cap, the 500 ms per-wait cap, the page’s own timers and the final delay plus 65 ms are retained. Manual pauses leave the page clock running. The interactive worker does not apply the native tool’s 20-second process timeout. The author’s `grade` checks the final answer, writes and files. A failed grade triggers the same extra diagnostic read outside the policy’s action count.

上述提交没有找到可复用许可。网页按需取回八个固定文件，逐个核验 SHA-256。若无法连接，可选择原仓对应版本中解压后的 `records/browser` 文件夹，保留子目录结构。工作台本身只处理合成数据，不能访问外部账号、提交到网络或触发系统下载。页面由原作生成，表单与画布使用真实 DOM 事件。与原生 Playwright 相比，输入事件由网页派发，CSV 在内存中截取，画布直接读取 PNG 并叠加实际弹窗。若浏览器不支持弹窗投影，图中以背景色遮住弹窗区域，观测会标明 `masked`。程序暂停时页面的计时仍会继续。保留每局 70 次操作、每次最多等待 500 毫秒以及收尾等待，移除原生子进程的 20 秒超时，便于单步观察。

## Paired verification · 逐项核验

The 96 requests include 24 each for orders, CSV, tickets and colored dots. Of the 96, 48 have no target and 24 use remixed layouts. [The author’s scripts](https://github.com/sunheyi6/heuristic-computer-use/tree/f51784d879813d2e33755322537330d651271a16/records/browser) and the browser each ran all three versions. All 288 complete outcomes matched on the request, answer, error, events and decoded file contents. Round 2 missed 12 present targets. Each later program recovered all 12.

| Program | Source bytes | Passes in each run | Released actions | Instrumented native | Chrome | Changed action streams vs release |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Round 2 | 10,290 | 84/96 | 649 | 655 | 623 | 19 |
| Round 3 | 10,777 | 96/96 | 794 | 802 | 768 | 19 |
| Compact | 6,905 | 96/96 | 805 | 813 | 777 | 18 |

We compared Chromium 143.0.7499.4 with Playwright 1.57.0, Python 3.12.15 and Pillow 11.3.0 against Chrome 159.0.8154.113 with Pyodide, Python 3.14.2 and Pillow 12.2.0. No intentional playback delay was added. The policy received no test results. The full comparison ran through the JavaScript Promise Integration (JSPI) path. A separate [compatibility check](prefix.json) forced Python prefix recomputation on six seeds per program. All 18 outcomes also matched.

- The same 815 commands ran in the same order per case across all three executions. Chrome logged 493 clicks, 207 fills, eight selections, 72 board reads and 35 taps. All 780 page reads immediately preceding a command matched the native observations. All 31 CSV files matched byte for byte, including the UTF-8 signature. The 12 extra diagnostic reads taken after a failure also matched.
- Chrome ran 1,179 page reads and 174 waits. The instrumented native run had 1,230 and 225. On seeds 930839132, 930839156 and 930839180, each policy made its final page read on opposite sides of the zero-delay submission timer. Native still saw a form and Chrome saw the confirmation. Both recorded one correct submission. Exact whole observation streams therefore differ.
- Full RGB bytes agreed on 70 of 72 observations. In Round 2 on seeds 930839166 and 930839191, a modal remained over the board. The projected dialog differed from native screenshot pixels. All 72 binary masks comparing every observed pixel with the requested color matched exactly. No click location was adjusted.
- The [interface test](ui.mjs) checked English and Chinese, widths from 320 to 1,420 CSS pixels, a blocked frame connection, an inaccessible parent document, the step and pause controls, source and call selection, earlier page states, cancellation, verified upstream loading and the local picker after a deliberate hash failure.

四类任务各 24 例。96 例中有 48 例无目标，24 例重新组合页面布局。288 次的任务、答案、错误、记录事件和解码后的 CSV 均与发布记录和原生复测一致。第二轮漏掉 12 个存在的目标，后两版都找到了。三个版本合计有 56 次相对发布记录的读页或等待次数变化。去除读页和等待后，815 次操作逐项一致，操作前的 780 份页面观测与 31 份 CSV 原字节也与原生一致。

原生复测有 1,230 次读页与 225 次等待，Chrome 有 1,179 次和 174 次。种子 930839132、930839156、930839180 的工单提交延迟为零。三版程序最后一次读页时，原生仍看到表单，Chrome 已显示确认。两端各只记录一次正确提交。72 张画布中，70 张的 RGB 字节完全一致。第二轮有两张带弹窗的图像存在像素差异，但全部 72 张的目标颜色逐像素匹配掩码及点击坐标均一致。另在 Chrome 强制走兼容路径，对 6 个种子各测三版程序，18 次的最终结果均一致。

The earlier [independent native comparison](README.md) and [its report](report.json) remain separate. The instrumented native run additionally records input and raw file hashes. The comparison harness keeps reference results in Node and checks each completed run there. Each result hash in [browser.json](browser.json) covers the ordered JSON tuple `[spec, task, answer, events, downloads, error]` from the browser. `commands` excludes page observations and timed waits. `beforeAction` compares hashes for the last page observation before an action or return, omitting views immediately followed by another view or a wait. `dispatchViews` further excludes the last observation before a return.

## Run the checks

Use the pinned checkout, Python 3.12, Playwright 1.57.0 and Pillow 11.3.0 for the independent native run. Install the matching Chromium build with Python Playwright. Keep `native.jsonl` in a scratch directory. From this repository’s root with Node 22+ and Playwright for Node installed, run the following. The comparison expects the browser source directory in `SRC`, for example `/path/to/heuristic-computer-use/records/browser`.

```sh
python -B tools/offline-browser/native_views.py "$SRC" "$TMPDIR/native.jsonl"
node tools/offline-browser/compare.mjs "$SRC" "$TMPDIR/native.jsonl" "$TMPDIR/browser.json"
node tools/offline-browser/ui.mjs "$SRC"
```

Set `CHROME` to a Chrome executable if desired. By default the test server serves the checked-out upstream inputs over loopback. `HCU_REMOTE=1` allows the eight pinned file URLs instead. `HCU_BAD=1` exercises the digest failure and local folder fallback in the UI test. `HCU_PREFIX=1` selects the compatibility path for the comparison. `HCU_SEEDS=930839132,930839141,930839166,930839168,930839204,930839210` selects the six cases in the compatibility report across all versions. Test files are separate from the demo.
