# GraspByCode · golf.py

The controller, scene models and evaluation logic derive from [GraspByCode at bde6ded](https://github.com/yusenthebot/GraspByCode/tree/bde6ded5bc0a2cdc97c6215ded418e6f6e8dee51), copyright 2026 yusenthebot. The source and adaptations are subject to the [MIT + NO CLAUDE License](LICENSE), including the exclusions in Section 2. This is a source-available license. The arm and gripper retain the MIT notices listed in [Model provenance](THIRD_PARTY.md).

[golf.py.txt](golf.py.txt) and [golf_kernel.py.txt](golf_kernel.py.txt) preserve the published policies byte for byte. The [Python adapter](bridge.py) instruments golf.py and routes model calibration and actuation to MuJoCo in WebAssembly. The comparison uses the unchanged [earlier policy](../nerone/one.py.txt). The viewer shares the [wrist camera](../nero/camera.js), [NERO mesh bundle](../nero/arm.bin), [contact monitor](../nerone/contact.js) and [scoring implementation](../nerone/audit.js). Scene deltas encode reset models. The gallery draws the robot and projects the wrist points for inspection.

[Run the comparisons](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/nerogolf)
