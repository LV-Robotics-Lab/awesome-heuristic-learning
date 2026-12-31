# A velocity-only MountainCar controller

[The published rule](https://x.com/yiyeguhu/status/2138380713531679050) pushes in the direction of motion. It scales thrust with speed, up to 0.25. Gravity starts the car. Each push adds energy while the reward penalizes squared thrust.

We ran Gymnasium 1.2.3, NumPy 2.4.1 and Python 3.12 with the unmodified `MountainCarContinuous-v0` environment, default horizon and float32 actions. [All 1,000 starts](velocity.csv) reached the summit, averaging 99.3309 return in 721.823 steps. Seeds 0–999 were selected for this check. The post reports 99.33 without a seed list.

Run `python velocity.py > run.csv` here to reproduce the table. The program receives the velocity component of the observation. It has no map or position input.
