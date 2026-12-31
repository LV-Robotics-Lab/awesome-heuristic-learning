# Table structure from pixels

[Try the observatory table](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#table-grid) · [Try Regional totals](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grid=regions-jpeg&gridModel=hl1k#table-grid) · [中文示例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grid=s440#table-grid) · [Results](results.json)

Saidgurbuz’s [15,904-byte predictor](https://github.com/Saidgurbuz/table-extract-hl/blob/4b3fe55fdae278868ec80ceccefa34ce51d52c38/table_extract_hl/hl16k.py) includes the parameters of 255 decision trees. The [996-byte predictor](https://github.com/Saidgurbuz/table-extract-hl/blob/4b3fe55fdae278868ec80ceccefa34ce51d52c38/table_extract_hl/hl1k.py) uses ink patterns and gaps. Both recover a grid from one cropped grayscale table. Neither reads cell text or locates tables on a page.

* On **Observatory**, follow the 15,904-byte program through the border test and several scales. At y = 473 the base score is −1.67, the vote is −2.67 and the final score is +0.24. That cut survives. Switch to 996 bytes to see how ten predicted rows replace seven and all three merges disappear.
* On **Regional totals**, the smaller program finds all eight annotated merges. The larger one finds four.
* On **15 merges · 440**, both programs find 16 rows and 15 columns. Inspect the first column across rows 12 and 13. The smaller program misses this merge.

Click a cell or use the arrow keys to inspect its row, column and span. **Input** shows the unprocessed grayscale crop. **Open image** accepts local PNG and JPEG crops up to 4 MiB, 64 to 2,048 pixels per side and 1.5 megapixels total. The file stays in the browser.

## What was compared

[Native Python](native.py) runs the two pinned source files without instrumentation. [The Chrome check](check.mjs) drives the actual selectors, step control and run-to-end button. All 20 comparisons on ten crops matched on the decoded pixel digest, quarter turns, every row and column edge and every span in order. The 16 predictions on the eight [annotated cases](https://github.com/Saidgurbuz/table-extract-hl/tree/4b3fe55fdae278868ec80ceccefa34ce51d52c38/demo/cases) also matched the author’s saved structures, including mistakes. Only the independent check reads those structures. The live page loads pixels and code.

The examples include selected successes and failures. The author’s [equal-weight mean over samples of Docling, SynthTabNet and PubTabNet](https://github.com/Saidgurbuz/table-extract-hl/blob/4b3fe55fdae278868ec80ceccefa34ce51d52c38/docs/metrics.md#equal-weight-mean-over-docling-synthtabnet-and-pubtabnet) gives a broader picture. The 15,904-byte program scores 91.87 on GriTS-Top and gets 40.09% of complete grids exactly right. The 996-byte program scores 85.57 and gets 28.39% exactly right. One misplaced span spoils an exact match.

## Execution and checks

The browser [adapter](../../docs/lab/table-grid/bridge.py) inserts suspension points after selected statements in the verified Python syntax trees. It reads native arrays and local scores while the generators are suspended. The trace groups repeated operations and shows up to 16 interval acceptances individually. Calls come from Python monitoring callbacks for program entries and selected array operations. The final partition comes directly from the predictor’s return value.

Use Python 3 with Pillow and NumPy plus Node, Playwright and Chrome. Serve the repository’s docs directory, then run the checker in a second terminal.

~~~sh
python3 -m http.server 4306 --bind 127.0.0.1 --directory docs
~~~

~~~sh
node tools/table-grid/check.mjs
~~~

Set SITE to a different local server URL ending in a slash or PYTHON to a preferred Python executable. An optional GRID_CACHE directory can supply the native check with the exact files arranged as at the pinned commit. [Source and image digests](../../docs/lab/table-grid/manifest.js) and [annotation digests](expected.json) apply in either case.

## Sources and terms

Saidgurbuz retains authorship of the programs and the four drawn examples. The six numbered grayscale crops are adapted from [IBM SynthTabNet](https://github.com/IBM/SynthTabNet) via the [IBM Research Deep Search conversion](https://huggingface.co/datasets/docling-project/SynthTabNet_OTSL/tree/3c8eeb05a11261fa6ed2864aa079ac62e6cd8333) under [CDLA-Permissive-1.0](https://cdla.dev/permissive-1-0/). This demo fetches the public files on demand and verifies SHA-256 before use. It bundles no upstream programs or crops.

两版原程序都直接处理灰度像素。点击「原图」可看输入，选择切线可追踪得分变化，点击格子可检查合并范围。十张样例上的 20 份结果与原生 Python 逐项一致，其中也包括程序认错的地方。样例经过挑选，不能用来估算总体识别率。
