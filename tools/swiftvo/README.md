# SwiftVO on a short VBR camera sequence

Open [the sequence](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#swiftvo) or [inspect frame 442](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?voFrame=442#swiftvo). The example runs [sqc-cyh's Python program](https://github.com/sqc-cyh/SwiftVO/blob/5c15144a8e77acf1606915e589de7fa237634305/swiftvo.py) on **25 consecutive VBR left-camera images**. The program receives only RGB pixels. The independent reference poses feed the second plot. They do not enter inference.

## What to look for

- **Sequence** follows eleven actual stops per frame. In **Camera**, the 1, 4 and 12 frame comparisons show 32 cells each. The program pads short histories with the first input. In dense mode, the green arrows show horizontal motion before shear correction and the vertical shift between the two aligned images. Their brightness reflects the vote weight. Click a cell or use the arrow keys. The orange outline and two crops show RGB regions around the winning candidate centers, older on the left and current on the right. Arrows include the continuous refinement, so they can differ from the integer winning shift.
- **Inspect frame** runs a new agent from input zero through the preceding frames. It steps through the selected call, including its nested functions. **Calls** revisits actual execution in order. The trace records completed statements via Python's tracing hooks. Repeated coefficient additions pause on the first term, every 32 terms and at the end of a group. The feature product helper pauses at its return. These groups keep the trace readable. Every coefficient remains inspectable.
- **Weights** shows all 465 yaw, 354 forward and 246 lateral terms when line 216 has completed. Select a term to see the original packed bytes, decoded index, coefficient, measured feature, change in the running value and current sum. Inspect the Python byte strings on line 216 under **Original**.
- **Path** plots two scales independently. The last SwiftVO pose has X = −0.01947 and Z = 0.02619 in native units, with yaw −30.425°. The synchronized camera reference has X = −1.46732 m and Z = 3.94907 m, with yaw −23.772°. The short segment starts with an empty estimator history near a turn. No scale fitting, trajectory alignment or full-route ATE and speed measurement was performed. See the [author's route evaluation](https://github.com/sqc-cyh/SwiftVO/tree/5c15144a8e77acf1606915e589de7fa237634305#vbr-evaluation) for their results and conditions.
- **Open frames** accepts 2 to 48 distinct PNG or JPEG files, 512 × 288 pixels, up to 2 MB per file. Choose consistently oriented RGB images of a chronological sequence with numbers in their filenames. Processing is local. Local sequences have no reference overlay. **Inputs** restores the VBR example.

## Inputs, source and licenses

[Campus train 1](https://rvp-group.net/slam-dataset.html) is part of [VBR, A Vision Benchmark in Rome](https://arxiv.org/abs/2404.11322), Brizi et al., ICRA 2024. © 2024 RVP Group, Sapienza University of Rome. The [25 adapted images and their reference data](../../docs/lab/swiftvo/vbr/README.md) are separately licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Retain that attribution and license with the adapted data.

The extractor reads zero-based indices 430 through 454 of /camera_left/image_raw in the [first ROS1 bag](https://www.diag.uniroma1.it/campus_train1/campus_train1_00.bag) via HTTP range requests. The indexed chunks contain the original 1388 × 700 Bayer RGGB8 planes. Bilinear demosaicing followed by full-image Lanczos resizing produces lossless 512 × 288 PNG inputs. These are the preprocessing choices for this demonstration. No published video frames or synthetic views enter the run. We chose the turn from the reference data before running the program.

All 25 image stamps exactly match [ground-truth rows](https://www.diag.uniroma1.it/campus_train1/campus_train1_gt.txt) at nanosecond resolution. We obtain camera poses by right-multiplying each world-from-LiDAR transform by the left-camera extrinsic in [the calibration](https://www.diag.uniroma1.it/campus_train1/vbr_calib.yaml) and left-multiplying by the inverse first camera pose. The plots use X and Z translation and the same matrix-to-yaw convention as the author. The browser verifies the manifest, each PNG and each decoded RGB array by SHA-256.

SwiftVO revision 5c15144a8e77acf1606915e589de7fa237634305 did not include a redistribution license when checked. The program and its parameter bytes are retrieved directly from the upstream repository on opening this demo. A mismatch in the 9,093-byte length or SHA-256 digest af971f642ed71ffaa64a0fbf194319357aaacb8edebfd03f71ae4576facf6c47 stops execution. The interpreter compiles the unchanged bytes. The observer reads frame locals without modifying the program or feeding data back. A browser with WebAssembly JSPI can pause within Python. The fallback computes the same steps and then lets the user review them.

## Verification

[Measured results](checks.json) cover every sequence stop and an independent detailed pass for each of the 25 selected frames. Ordinary Python and the traced runs returned identical matrices locally. Chrome and native Python agreed on the order of 275 sequence stops and 16,526 detailed stops, including line numbers and call paths. The maximum absolute difference in 50 returned pose matrices was 5.56 × 10⁻¹⁷ or less. The comparison includes intermediate arrays, decoder terms and running values. Live and buffered browser runs produced identical JSON traces. The result file contains aggregate differences and a final pose. It provides no playback data to the browser.

Run from this repository's root with Node.js, Playwright, Chrome with JSPI, Python, NumPy and Pillow. The recorded comparison used native Python 3.13.18, NumPy 2.6.0, Pillow 13.0.0, Chrome 159 and browser Python 3.14.2 with NumPy 2.4.6. Serve docs locally and keep the server running.

```sh
python3 -m http.server 4309 --bind 127.0.0.1 --directory docs
```

In a second terminal, point SOURCE at a local copy of the pinned original. The browser independently retrieves it from GitHub. Set PYTHON and CHROME to override local executable selection.

```sh
SOURCE=/path/to/SwiftVO/swiftvo.py
python3 -B tools/swiftvo/native.py "$SOURCE"
node tools/swiftvo/check.mjs --source "$SOURCE" --url http://127.0.0.1:4309/
node tools/swiftvo/chrome.mjs --url http://127.0.0.1:4309/
```

The UI test steps and pauses, checks all 275 source links to their displayed frames and poses, selects a call, switches comparison windows, navigates candidate cells, inspects the three decoder groups, verifies the original source, opens a local sequence in reverse file order and checks English and Chinese at six widths. To regenerate the inputs into a separate directory with curl, NumPy and Pillow, run the following. The exporter verifies the original chunks, decoded RGB pixels and relative camera poses against the manifest. PNG file compression can differ across imaging libraries.

```sh
python3 -B tools/swiftvo/export.py --cache /tmp/vo-bag --output /tmp/vo-export
```

## 中文导读

本例在浏览器内执行原作者 9,093 字节 Python 程序。打开示例时从作者仓库下载指定版本，核验字节数和 SHA-256 后执行。选择「整段执行」逐帧观察，选中「单帧逐行」会从第 430 帧重新计算此前的全部输入，再进入所选帧的真实函数调用。支持 JSPI 时可在 Python 运算中暂停，其余浏览器先算完再回看。

本例使用罗马第一大学 VBR Campus train 1 的左相机第 430 至 454 帧。数据由 RVP Group 发布，采用 CC BY-SA 4.0 许可。原始 1388 × 700 图像经双线性插值解码，再将完整画面缩放至 512 × 288。表中 25 个时间戳与参考位姿逐个精确对应。参考轨迹仅用于对照，程序只读取 RGB 图像。可打开 2 至 48 张同分辨率的 PNG 或 JPEG 测试自己的图像，按文件名中的数字排序，只在本机处理。

「相机」可回看 1、4、12 帧，历史不足时用首帧填充。点选箭头，对照所选候选中心附近的前后图像。「权重」显示 465、354 和 246 项系数及各自输入和累计值。参数解码分组暂停，「原始代码」第 216 行保留作者的全部参数字节。「轨迹」分开显示估计器原始单位和相机参考的米制单位。末帧估计转角 −30.425°，参考 −23.772°。本段从转弯附近重新初始化，未进行尺度拟合，不能据此推断整条路线的精度或帧率。

本机原版与跟踪版输出的位姿矩阵完全一致。Chrome 与本机 Python 共核对 16,801 个停点，行号和调用路径一致，50 个位姿矩阵中元素的最大绝对差不超过 5.56 × 10⁻¹⁷。上方可查对照结果和复算命令。
