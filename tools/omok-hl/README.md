# Gomoku · round 5

[Play the browser demo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#omok-hl) · [Original player](https://github.com/sjjeong94/omok-hl/tree/cbdf3e07d179933817f3ad0f45649bf78c205257/players/pilot/round-005) · [Reference results](verified.json)

Select **Play black** or **Play white** to play against the round 5 pilot. Black plays first. Five or more consecutive stones in any direction wins. **Self-play** starts two instances of the same pilot. Each keeps its own tree. A new game, a change of simulation limit, or undo starts fresh search state.

The browser runs the published Python engine and its learned pattern tables under CPython via Pyodide in a worker. The release files are fetched on demand, pinned by commit and checked against the [SHA-256 manifest](../../docs/lab/omok-hl/source.js). GitHub or its CDN must be reachable. The worker calls the same function as the standard input wrapper in player.py. The default browser limit is 128 simulations per move. Select 512 or the original 10,000 for a larger search. A new limit restarts the game.

## Reading the board

- A copper dot marks the last stone. Small numbered discs are suggested points in the adjacent list. The outline marks the branch currently sampled or selected.
- Before visits, percentages give the initial search weights. After visits, N is the visit count and Q the mean backed-up value. These values are from the side choosing the move. A cross marks a refuted move. Visits from an earlier turn can survive subtree reuse.
- The engine may force a win or block immediately without spending any tree simulations. These decisions display tactical points. When no suggestion has been made yet, the side panel shows recent moves.
- Each search finishes in the worker before its captured steps play. [Observer hooks](../../docs/lab/omok-hl/observe.py) record the executing Python stack and copy root values at selected source lines. Ordinary backups are sampled at simulations 1, 8, 32, 128, 512, 2,048 and 8,192, where reached. The board changes when the legality check returns the move. In human play, the timeline covers the current reply.

## Verification

The browser matched the moves and simulation counts of unmodified native Python on both complete self-play games. The limit of 128 gave 15 plies and 512 gave 25. Three single positions at the 10,000 limit, an immediate win and a mandatory block also matched. The native check compares root priors, visit counts and Q values before and after instrumentation on decisions that used tree search. This checks implementation parity. The author's tournament score against earlier pilots is a separate experiment.

From the repository root, with Python 3.11 or newer and the three original files in a clean directory, run

```sh
python3 tools/omok-hl/check.py /path/to/players/pilot/round-005
python3 -m http.server 8090 --bind 127.0.0.1
```

Open [the local check](http://127.0.0.1:8090/tools/omok-hl/verify.html) and select **Verify**. It runs the browser worker against the same reference and checks that no move follows a human win. The reference records zero-based cells in row-major order from A15 to O1. Neither the player nor the live demo reads the reference.
