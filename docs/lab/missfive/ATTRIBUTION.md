# Make It Miss · Five

Copyright 2026 Misakago and contributors. Distributed under the [Apache License 2.0](LICENSE.txt) with the [upstream notices](NOTICE.txt). The source revision is [9b6485b](https://github.com/Misakago/make-it-miss/tree/9b6485bdd100982ba7b9d05c27e6cce05d2014c9). The separate Panda throwing experiment and the author's recorded media are outside this five-task runner.

The [source manifest](sources.js) identifies each unchanged Python file, including the three policies, Cartesian gripper rig, task scenes, judges and the private judge adapter. The gallery converts the live TypeScript camera, physics and contact-meter code to local JavaScript modules using [build.mjs](../../../tools/missfive/build.mjs). Modified files carry change notices. The gallery adds source tracing, controls, an external viewer and verification scripts. The viewer's lights and target marks never enter the controller's images.

The shared gallery runtime includes [MuJoCo 4.2.0](../vendor/mujoco-LICENSE.txt), [Three.js](../vendor/three-LICENSE.txt), [Pyodide](../pybot/LICENSE-Pyodide.txt), [CPython](../pybot/LICENSE-Python.txt), NumPy and OpenCV. The Python binary wheels carry their own licenses. See also [the release’s browser dependencies and source locations](https://github.com/Misakago/make-it-miss/blob/9b6485bdd100982ba7b9d05c27e6cce05d2014c9/public/five/THIRD-PARTY-NOTICES.txt).
