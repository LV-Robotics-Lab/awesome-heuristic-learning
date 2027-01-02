# Photo Gate

[Try photo 5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pet=5&light=clear#photo-gate) to see a correction. [Try photo 2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pet=2&light=clear#photo-gate) to see a new mistake. Select a score cell to see which windows it covers. The dashed outline is the reflected contribution. **Weights** gives the largest term by absolute value in that cell and links both parameter files.

## What runs

The browser runs shohuku’s [published v05 and v06 comparison](https://github.com/shohuku/heuristic-learning-as-code/blob/cf47a2281a2ebc461b1af6183706e18b46a1f937/examples/photos/README.md#reproduce) from commit `cf47a228`. Both versions have complete fitted parameters in the author's [sample](https://github.com/shohuku/heuristic-learning-as-code/tree/cf47a2281a2ebc461b1af6183706e18b46a1f937/examples/photos/sample). The final v11 depends on additional training descriptors that the sample omits. Its published accuracy belongs to a separate experiment.

Both [Python policies](../../docs/lab/photo-gate/original/ledger/versions/) are unmodified. Each reads 64 × 64 RGB pixels. The program compares 900 overlapping 6 × 6 windows with 400 learned filters. Positive and negative responses exceeding the threshold enter separate channels. Pooling those 800 channels over nine cells gives 7,200 features. A positive weighted sum predicts cat.

Version 06 also processes a horizontal reflection and adds descriptors at corresponding indices before standardization. Its training penalty changed from 10,000 to 3,000. Differences between versions can reflect both changes. The player groups the weighted terms into nine signed sums from the actual final dot product. Each cell covers ten windows per axis, with a two-pixel step and six-pixel window width. A box therefore spans 24 pixels per side, and adjacent boxes overlap. In the reflected pass, a left cell includes evidence from the right of the input. Rounding applies only to display.

[The observer](../../docs/lab/photo-gate/observe.py) records selected lines and return frames in Pyodide. The player replays these recorded values and call paths. Earlier checkpoints keep the decisions hidden. The heatmaps show patch standard deviation, peak absolute response or count of surviving channels, scaled independently per image. The pooling grid sums feature values within each cell. Only the decision grid includes the fitted classifier weights.

## Images and provenance

The upstream program [takes the first 120 cats and 120 dogs](https://github.com/shohuku/heuristic-learning-as-code/blob/cf47a2281a2ebc461b1af6183706e18b46a1f937/examples/photos/page.py#L94-L103) from the practice pool. This gives indices 0–119 and 120–239 respectively. These photos were available during development. Their results measure agreement on the bundled practice sample, outside the separate promotion and secret evaluation sets.

The worker fetches the two original sample arrays on demand from GitHub with a jsDelivr fallback. It checks their SHA-256 hashes and all local program and parameter files against [hashes.json](../../docs/lab/photo-gate/hashes.json). The original setup uses local files, process pools and locks. Only the required upstream functions are loaded from the helper modules. The worker uses the original `practice_photo`, `seed_for` and `through_the_camera` functions to reproduce the deterministic camera simulation.

A local JPEG, PNG or WebP stays on the device. The browser decodes it onto white, then the upstream `square` helper center-crops and resizes with Lanczos. Camera noise uses a separate deterministic seed for local photos. The classifier sees no file name, camera setting or true label.

The sample images come from [Oxford-IIIT Pet](https://www.robots.ox.ac.uk/~vgg/data/pets/) by Parkhi, Vedaldi, Zisserman and Jawahar (2012), credited under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) by [the upstream author](https://github.com/shohuku/heuristic-learning-as-code/blob/cf47a2281a2ebc461b1af6183706e18b46a1f937/examples/photos/README.md#photos). The authors retain individual image rights. Crops, thumbnails, reflections and simulated camera variants remain under that license. The upstream program carries the [MIT license](../../docs/lab/photo-gate/original/LICENSE).

## Verification

Run with NumPy and Pillow from the repository root. Set `GATE_DATA` to a directory containing both original sample NPY files to use a local copy.

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 python3 -B tools/photo-gate/native.py
python3 -m http.server 8080 --bind 127.0.0.1
```

[The comparison page](http://127.0.0.1:8080/tools/photo-gate/verify.html) checks every camera image hash and both outputs against [native Python](native.json). The native run independently checks the author's [published practice bits](https://github.com/shohuku/heuristic-learning-as-code/blob/cf47a2281a2ebc461b1af6183706e18b46a1f937/examples/photos/results/practice.json). The original [decoder](https://github.com/shohuku/heuristic-learning-as-code/blob/cf47a2281a2ebc461b1af6183706e18b46a1f937/examples/photos/page.py#L30-L32) uses most-significant bit first with 600 cats followed by 600 dogs. No answer file enters the gallery worker.

| Camera | v05 correct / 240 | v06 correct / 240 | Corrected | New errors |
| --- | ---: | ---: | ---: | ---: |
| Clear | 178 (74.17%) | 182 (75.83%) | 12 | 8 |
| Dusk | 182 (75.83%) | 174 (72.50%) | 17 | 25 |
| Night | 149 (62.08%) | 149 (62.08%) | 16 | 16 |
| Rotated | 143 (59.58%) | 142 (59.17%) | 9 | 10 |

[Browser results](verified.json) matched all 960 camera images and 1,920 decisions. For six fixed indices under all four camera settings, the comparison also checks the 16 checkpoints per run, their source locations and call paths, both margins and all nine contributions per version. The largest absolute score difference was below 0.000000174.
