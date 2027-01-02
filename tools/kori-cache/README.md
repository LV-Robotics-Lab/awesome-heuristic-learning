# Which block should leave?

Run [Decay on Glimpse](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?cacheSlots=1000&cacheRule=decay#kori-cache) or [try Blend at 500 slots](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?cacheSlots=500&cacheRule=blend#kori-cache). The cache begins empty. Both policies see the same block number, one request at a time. Every miss requires a fetch and an insertion. At capacity, admitting a block forces out another one.

Press **Next eviction** from the start at 1,000 slots. On read 1,010 both policies evict block 3 to make room for block 1,000. Press **Next split** to see the first request where the hit decisions differ. On read 4,480 Decay still holds block 741. ARC needs a fetch and evicts block 1,928.

## What changes with experience?

- **Decay** tracks a block's last visit and heat. Old heat fades exponentially over a time scale of six cache capacities. A return within three requests adds 0.22. A more distant return or a new block adds 1. The request number plus the scaled logarithm of heat gives the priority. A full cache removes its lowest priority, breaking ties by smaller block number. A bounded list retains the access histories of recent evictions.
- **Blend** additionally tracks short and medium return rates. Their difference determines how much of the priority comes from Decay and how much comes from a capped visit count. The mixing weight adapts during playback. The formula and constants stay fixed.
- **ARC** moves a returning block into its frequent list. Seeing a recently evicted block adjusts the target split between recent and frequent blocks. The gallery runs this baseline first on each request, then traces the selected rule. The comparison updates after both decisions.

Each square is one slot. A newly admitted block occupies the slot freed by its victim. The three labels below each grid magnify neighboring slots. This layout illustrates membership and has no effect on the policy. Run to the end and scrub backwards to revisit each decision. The browser stores slot checkpoints every 64 requests and applies changes only up to the selected operation.

## Checks

| Slots | ARC misses | Decay misses | Blend misses |
| ---: | ---: | ---: | ---: |
| 500 | 5,932 | 4,944 | 5,102 |
| 1,000 | 4,733 | 3,813 | 3,813 |
| 2,000 | 2,562 | 2,562 | 2,562 |

The three Glimpse rows match [the published results](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/cache/scores.csv). Across the authors' full 27 settings Decay missed **more** often than ARC, 14,544,487 versus 12,584,356. The authors [tuned Blend after inspecting those settings](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/cache/USAGE.md). The browser runs only the Glimpse trace.

[Verified comparisons](verified.json) cover all 6,015 requests, both rules and three capacities. We ran the published C++ totals, then instrumented a temporary copy to record eviction IDs. Across 36,090 paired requests, the JavaScript module under Node and C++ agreed on the block, hit decision and victim for both the selected rule and ARC. The largest absolute differences were below 8 × 10⁻¹⁵ for heat and 1.1 × 10⁻¹¹ for priority. The JavaScript implementation scans the resident set for its minimum and uses insertion-ordered maps for the histories. These checks compare decisions rather than runtime. A separate Chromium run reproduced the six displayed totals.

## Sources and verification

The original [C++ experiment](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/extensions/cache) is available under [MIT](../../docs/lab/kori-cache/LICENSE.txt). **Original** shows the unchanged files. **Live trace** follows the JavaScript port with C++ line numbers. The first row pairs the two runs per request for display. Blend lines 27 and 28 form one update in the viewer.

The [cache2k trace collection](https://github.com/cache2k/cache2k-benchmark/tree/738948d580e757377e755f0c3bfa2ac8f818ffcd#traces) credits the Glimpse access pattern to the authors of Kim et al. (OSDI 2000) and Lee et al. (SIGMETRICS 1999). The browser fetches [the pinned gzip file](https://raw.githubusercontent.com/cache2k/cache2k-benchmark/738948d580e757377e755f0c3bfa2ac8f818ffcd/traces/src/main/resources/org/cache2k/benchmark/traces/trace-glimpse.trc.bin.gz) from GitHub or jsDelivr, verifies the SHA-256 digest and reads big-endian unsigned 32-bit IDs. If the hosts are unreachable, the same file can be opened locally.

From the gallery root, use Python 3.10+, a C++17 compiler and Node 24 or newer. Supply the pinned upstream directory and compressed trace.

```sh
python3 tools/kori-cache/verify.py /path/to/heuristic-learning-experiments/extensions/cache /path/to/trace-glimpse.trc.bin.gz
```
