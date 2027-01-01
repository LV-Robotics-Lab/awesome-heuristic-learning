# 5 GHz patch antenna

The interactive comparison connects to [SheenaAsuka’s antenna study](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/ANTENNA.md). We found no repository-wide license at this revision. The gallery does not mirror the programs, fitted parameters, board masks, reference fields or the author's results table.

The viewer requests the following objects after the visitor chooses to load the two programs. Each object is pinned by length and SHA-256 in [the manifest](manifest.js).

* [H9 predictor](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/src/antenna/stage1.py)
* [H10 predictor](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/src/antenna/stage2.py)
* [H9 parameter table](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/results/antenna/stage1.csv)
* [Both sets of masks and FDTD labels](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/results/antenna/testsets.npz)

The network route tries GitHub's raw endpoint and then jsDelivr with the same commit hash. A local file selection follows the same checks without uploading the selected files. Python runs inside a dedicated worker. The site provides its existing Pyodide, NumPy, SciPy and Three.js installations. The local Python trace, scoring, Three.js view and [paired measurements](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/patch-antenna) are gallery contributions.
