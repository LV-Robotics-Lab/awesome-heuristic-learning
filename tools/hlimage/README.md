# How extra rules change a classifier

[Xisen Wang’s Phase 2 experiment](https://github.com/xisen-w/hl-imagenet/blob/64cf016273a511edf1b89a8620b2c9dc996c7b11/docs/phase2/blog.md) · [Prediction code](https://github.com/xisen-w/hl-imagenet/blob/64cf016273a511edf1b89a8620b2c9dc996c7b11/hlinet/classifier/predict.py#L149-L207) · [Every prediction](predictions.csv)

The classifier sees one 64 × 64 photo and must choose one of ten labels. A color histogram can support several guesses. Yellow, for example, is evidence for both a banana and a school bus. The first program scores all ten labels and compares the strongest contenders in pairs. The second runs eight more checks that can replace the winner.

The last checks helped on the pictures used to write the rules. On fresh pictures they overturned more correct decisions than they repaired.

| Split | Images | After pairwise reranking | After all checks | Fixed | Broke | Still wrong with a different label |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Training | 2,000 | 1,107 (55.35%) | 1,680 (84.00%) | 579 | 6 | 104 |
| Validation | 2,000 | 1,038 (51.90%) | 1,011 (50.55%) | 167 | 194 | 280 |

Each row compares two calls to the public `predict` function on the same images. **Fixed** counts errors turned into correct answers. **Broke** counts correct answers turned into errors. A switch from one incorrect answer to another changes the label without changing accuracy. The four rates match the [author’s summary](https://github.com/xisen-w/hl-imagenet/tree/64cf016273a511edf1b89a8620b2c9dc996c7b11#current-reproducible-results) at the displayed precision. Python’s `format(1011 / 2000, '.1%')` prints 50.5% because of binary floating-point rounding. The exact fraction is 50.55%. We compared the reported rates. The per-image file contains our own predictions.

## Reconstructing the split

The [dataset description](https://github.com/xisen-w/hl-imagenet/blob/64cf016273a511edf1b89a8620b2c9dc996c7b11/docs/phase2/phase2_eda.md) lists class IDs, ranges and image statistics. Sort the 500 JPEG filenames within each class alphabetically, including their number as text. Take positions 0–199 for training and 200–399 for validation. The first four filenames end in `_0.JPEG`, `_1.JPEG`, `_10.JPEG` and `_100.JPEG`. Only 121 of the first 200 are also in the first 200 by numerical suffix.

We identified the order by comparing the mean hue, saturation, value and Laplacian variance for each class to the published training statistics. All **40 of 40** values matched at the published precision. The numerical order matched **0 of 40**. For golden retrievers, the reported averages are 36.9, 90.5, 141.7 and 5,976. The numerical split gives 38.9, 90.2, 140.8 and 5,835.

The numerical order is a useful diagnostic. It gives 1,076 and 1,394 correct predictions for the first 200 suffixes per class, then 1,071 and 1,277 for suffixes 200–399. The latter range includes examples used to tune the rules. These counts cannot measure generalization.

## Reproduce the comparison

Use Python 3.12 on a machine with Git. Our run used CPython 3.12.15 on Apple silicon. The original JPEGs come from the [Stanford archive](https://cs231n.stanford.edu/tiny-imagenet-200.zip). The script checks the commit and archive digest, keeps the upstream Python and parameter files unchanged, and calls OpenCV on the original JPEG bytes. It does not train a model or rerun the agent that wrote the rules.

~~~sh
work=$(mktemp -d)
git clone https://github.com/xisen-w/hl-imagenet "$work/hl"
git -C "$work/hl" checkout 64cf016273a511edf1b89a8620b2c9dc996c7b11
curl -fL https://cs231n.stanford.edu/tiny-imagenet-200.zip -o "$work/tiny.zip"
python3.12 -m venv "$work/env"
. "$work/env/bin/activate"
python -m pip install numpy==2.2.6 opencv-python-headless==4.12.0.88 \
  scikit-image==0.26.0 scipy==1.17.1 networkx==3.7
python -B tools/hlimage/evaluate.py "$work/hl" "$work/tiny.zip" "$work/predictions.csv"
cmp tools/hlimage/predictions.csv "$work/predictions.csv"
~~~

For the diagnostic, repeat the Python command with `--order number` and a different output filename. No test-set accuracy is reported.
