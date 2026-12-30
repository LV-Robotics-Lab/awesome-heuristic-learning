# What changed in the three Trinkle policies?

[Trinkle v0.2.0](https://github.com/CoreSheep/trinkle/releases/tag/v0.2.0) lets several agents suggest edits. The released comparison tests the selected rules against the earlier rules. It does not isolate the effect of adding more agents.

The [paired archive](https://github.com/CoreSheep/trinkle/releases/tag/arcade-v1) gives each policy the same 300 held-out starts per task. A gain is a start on which only the selected rule passed. A loss is the reverse.

| Task | Earlier | Selected | Gains | Losses |
| --- | ---: | ---: | ---: | ---: |
| [Orchard](https://github.com/CoreSheep/trinkle/blob/3562180e3d1b7c2bdc7f7b5a0557ef9417ec9f60/trinkle/games/orchard.py#L135) | 289 | 296 | 10 | 3 |
| [Mosaic](https://github.com/CoreSheep/trinkle/blob/3562180e3d1b7c2bdc7f7b5a0557ef9417ec9f60/trinkle/games/mosaic.py#L141) | 292 | 299 | 8 | 1 |
| [Slingshot](https://github.com/CoreSheep/trinkle/blob/3562180e3d1b7c2bdc7f7b5a0557ef9417ec9f60/trinkle/games/slingshot.py#L114-L115) | 300 | 300 | 0 | 0 |
| **All 900 starts** | **881** | **895** | **18** | **4** |

Orchard adds a small penalty for uneven neighbouring tiles. On seed `2018992935`, the earlier rule reached the target of 384 in 114 moves. The new rule scored more points (2,994 versus 2,622) but peaked at 192 and ran out of moves. This is one of three regressions. Mosaic adds a penalty for deep wells. Slingshot keeps its original rule.

## Check the records

Download [trinkle-games.zip](https://github.com/CoreSheep/trinkle/releases/download/arcade-v1/trinkle-games.zip) and run the checker with Python 3.

```sh
python3 tools/trinkle/check_archive.py /path/to/trinkle-games.zip
```

The script verifies the archive digest and each frozen file in `upgrade/`, checks the selected rules against the candidate lists, and checks for repeated or overlapping seeds within each task. It checks the pass conditions against recorded metrics on all splits and pairs each test by seed. Each task used 128 development and 128 validation cases. These counts come from the authors’ logs. For a fresh simulation, follow the [upstream replay instructions](https://github.com/CoreSheep/trinkle/releases/tag/arcade-v1).
