# Crazyflie replanning

- [travisergodic / isy-drone-heuristic-learning](https://github.com/travisergodic/isy-drone-heuristic-learning/tree/470fc24df6704c706eb5068b52ca87e7232d36d1) provides the flight policy, planning equations, search objective, two tuned plans and evaluation protocol. The site requests the upstream Python and JSON files at runtime and checks the pinned digests. This viewer implements a single-vehicle search in NumPy and instruments the original Python controller.
- [Learning Systems and Robotics Lab, LSY Drone Racing](https://github.com/learnsyslab/lsy_drone_racing/tree/b68b703351f7c964197a1bf8e2d871dc7079674e) provides the Level 2 scenario and native reset generator. [MIT license](../drone/LICENSE-LSY.txt).
- [Crazyflow 0.4.0](https://github.com/learnsyslab/crazyflow/tree/c95f69bc54f830e859fee4ac5734bf571acd81f3) by Martin Schuck and contributors provides the cf21B model, controller and physical constants. [MIT license](../drone/LICENSE-Crazyflow.txt). See [shared scene and dynamics credits](../drone/NOTICE.md) for the mesh packer, collision body and the Threefry sampler. The inverse error function follows Mike Giles, [Approximating the erfinv function](https://people.maths.ox.ac.uk/gilesm/files/gems_erfinv.pdf).

[Run the validation](../../../tools/lsy-safe4/README.md)
