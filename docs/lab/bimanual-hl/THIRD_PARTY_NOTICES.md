# Third-Party Notices & Attributions

This repository includes third-party robot descriptions and CAD meshes used to
reconstruct the bimanual MuJoCo 3.6 simulation with exact kinematic and contact
parity. Permission to redistribute both vendor robot models in this repository
was obtained from the respective hardware makers.

## MakerMods Metal Arm (`assets/robots/metal-arm.urdf`, `assets/meshes/metal/`)
- **Source:** `makermods-robotics/metal-python-ros` (`metal_sdk/example/urdf/`)
- **License:** MIT License (Copyright (c) 2025 MakerMods); full license text is
  preserved verbatim in `assets/robots/metal-arm.urdf.LICENSE`.

## AgileX Robotics PiPER Arm (`assets/robots/piper-arm.urdf`, `assets/meshes/piper/`)
- **Source:** AgileX Robotics PiPER manipulator URDF & CAD visual/collision meshes.
- **License:** MIT License (Copyright AgileX Robotics), redistributed with permission.

## Physics Engine & Dependencies
- **MuJoCo 3.6.0:** Apache License 2.0 (Google DeepMind)
- **NumPy, SciPy, OpenCV, Pillow:** Respective open-source licenses (BSD / Apache-2.0 / HPND).

## Heuristic Learning Benchmark Reference
- Inspired by the Real-World Heuristic Learning benchmark rules proposed by
  Jiayi Weng (`@Trinkle23897`) and the task-oriented contact physics methodology
  of LitchiCore (arXiv:2612.40699).
