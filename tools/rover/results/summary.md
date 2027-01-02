# Muse Rover paired simulation results

Of 1,430 cases, 1,423 matched on outcome, 1,426 on success versus failure, 1,274 on tick count and 0 on the SHA-256 of the full result JSON.

## Results by condition

Each triple gives successes / collisions / timeouts. Loops count once per trial. The final column counts differing outcomes across runtimes.

| Policy | Scenario | Condition | Seeds | Native Go | Chrome Wasm | Differences |
|---|---|---|---|---:|---:|---:|
| v62 | uniform | nominal | 200–299 | 100 / 0 / 0 | 100 / 0 / 0 | 0 |
| v62 | uniform | nominal | 0–99 | 97 / 3 / 0 | 97 / 3 / 0 | 0 |
| v62 | standing | nominal | 0–19 | 15 / 4 / 1 | 15 / 4 / 1 | 0 |
| v62 | perturb75 | steer | 0–99 | 100 / 0 / 0 | 100 / 0 / 0 | 0 |
| v62 | perturb75 | speed | 0–99 | 99 / 1 / 0 | 100 / 0 / 0 | 1 |
| v62 | perturb75 | other | 0–99 | 97 / 3 / 0 | 96 / 4 / 0 | 1 |
| v62 | perturb75 | offset | 0–99 | 10 / 18 / 72 | 10 / 18 / 72 | 0 |
| v62 | perturb75 | nominal | 200–299 | 100 / 0 / 0 | 100 / 0 / 0 | 0 |
| v62 | perturb75 | nominal | 0–99 | 100 / 0 / 0 | 100 / 0 / 0 | 0 |
| v62 | perturb75 | noise | 0–99 | 0 / 0 / 100 | 0 / 0 / 100 | 0 |
| v62 | perturb75 | mask | 0–99 | 0 / 8 / 92 | 0 / 9 / 91 | 1 |
| v62 | perturb75 | imu | 0–99 | 100 / 0 / 0 | 100 / 0 / 0 | 0 |
| v62 | perturb75 | drop | 0–99 | 99 / 1 / 0 | 99 / 1 / 0 | 0 |
| v62 | perturb75 | combined | 0–99 | 0 / 11 / 89 | 0 / 9 / 91 | 2 |
| v62 | loop | nominal | 0–19 | 19 / 1 / 0 | 20 / 0 / 0 | 1 |
| v62 | crossing | nominal | 0–19 | 16 / 1 / 3 | 16 / 1 / 3 | 0 |
| v61 | uniform | nominal | 200, 201, 204, 205, 210, 222, 229, 254, 275, 281 | 10 / 0 / 0 | 10 / 0 / 0 | 0 |
| v57 | uniform | nominal | 200, 201, 204, 205, 210, 222, 229, 254, 275, 281 | 10 / 0 / 0 | 10 / 0 / 0 | 0 |
| v57 | standing | nominal | 0–9 | 4 / 6 / 0 | 5 / 5 / 0 | 1 |
| v57 | crossing | nominal | 0–9 | 8 / 2 / 0 | 8 / 2 / 0 | 0 |
| v50 | uniform | nominal | 200, 201, 204, 205, 210, 222, 229, 254, 275, 281 | 10 / 0 / 0 | 10 / 0 / 0 | 0 |
| v45 | uniform | nominal | 200, 201, 204, 205, 210, 222, 229, 254, 275, 281 | 5 / 5 / 0 | 5 / 5 / 0 | 0 |
| v39 | uniform | nominal | 200, 201, 204, 205, 210, 222, 229, 254, 275, 281 | 4 / 6 / 0 | 4 / 6 / 0 | 0 |

Of 80 planned v62 loop legs, native Go completed 77 and Chrome completed 80. The first failure stops a loop.

## Cases with different outcomes

| Case | Route | Native Go | Chrome Wasm |
|---|---|---|---|
| 57-standing-nominal-6 | door->long_table_side | collision | success |
| 62-loop-nominal-17 | tour | collision | success |
| 62-perturb75-mask-19 | door->wall_side | timeout | collision |
| 62-perturb75-combined-27 | long_table_side->door | collision | timeout |
| 62-perturb75-combined-29 | door->sofa_side | collision | timeout |
| 62-perturb75-other-81 | sofa_side->door | success | collision |
| 62-perturb75-speed-81 | sofa_side->door | collision | success |
