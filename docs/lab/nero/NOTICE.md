# GraspByCode in the browser

The policy and compiled simulation scenes derive from [GraspByCode](https://github.com/yusenthebot/GraspByCode/tree/87fed3d84505bce26dd6544172fc068b691a1d6f) by YusenTheBot, copyright 2026 yusenthebot. The source and adaptations in this directory are subject to the [MIT + NO CLAUDE License](LICENSE), including the restrictions in Section 2. This is a source-available license. The original arm meshes retain their [own notices](THIRD_PARTY.md).

The Python file is the 14,098-byte simulation policy at that revision. At load time an adapter instruments its calls. The JavaScript supplies the depth camera, MuJoCo bindings, audit and viewer. The compressed binaries share a robot model and specify eight initial scenes, including the flexible objects and the launch schedule. They contain no action stream or recorded rollout. The robot, table and object dimensions come from the original simulator. Lighting, camera presets, the rulers and the planned grip marker belong to this viewer.

[How to rebuild the scenes and check the measurements](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/nero)
