# Online bin packing

Run `node tools/packing/check.mjs` from the project root with Node 22 or later. The browser uses two published scoring functions on the same sequence of 500 items. It evaluates the discovered programs with the search process held fixed.

- [FunSearch](https://github.com/google-deepmind/funsearch/blob/cc53f274237d7ab05c19df939edbc1f9616a7c19/bin_packing/bin_packing.ipynb) provides the OR3 instance `u500_00` and a priority rule specifically discovered for the OR datasets. The JavaScript implementation merges three neighboring bands with identical score 0.98.
- [Evolution of Heuristics](https://github.com/FeiLiu36/EoH/blob/472545785c936dcfc863d2bc0d6109cf23c7ce62/examples/bp_online/evaluation/heuristic_original_EoH_paper.py) provides the original paper's scoring rule. The [evaluation code](https://github.com/FeiLiu36/EoH/blob/472545785c936dcfc863d2bc0d6109cf23c7ce62/examples/bp_online/evaluation/evaluation.py) processes items in order, with unnormalized capacity.

## Reference outcomes

Each run starts with 500 empty bins of capacity 150. Filter out bins without room, score every remaining candidate, then take NumPy's first maximum in the original order. The strip below the main plot represents all occupied bins and the next empty one. The outline tracks the magnified range. Bin indices start at zero.

Both Python references were run with NumPy 2.2.6. The 500 placements of each browser rule were checked against its corresponding Python result. The digest in the check script is SHA-256 over the selected indices, each written as one unsigned byte in arrival order. The total size is 29,637 units. Occupancy denotes used capacity divided by total capacity of nonempty bins.

| Rule | Bins | Occupancy |
| --- | ---: | ---: |
| FunSearch OR | 204 | 96.9% |
| EoH | 217 | 91.1% |

The comparison covers a single instance. It cannot establish overall performance on OR3 or other packing distributions. [Source and license notes](../../docs/lab/packing/NOTICE.txt)
