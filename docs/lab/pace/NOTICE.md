# Pace controllers and G1 course

[Old Ideas, New Authors](https://rpm-lab-umn.github.io/perceptive-locomotion/) by Srinivas Kantha Reddy, Avinash Siravuru and Karthik Desingh describes **Pace17**. Their interactive demo uses **Pace24**. Both were evaluated in simulation. See the [authors’ version guide](https://github.com/sri299792458/perceptive-humanoid-locomotion/tree/57a7d97c226472e2dc4ef34117583c04e8915de9#which-controller-should-i-run).

## What the page loads

- [Controller source and bridge](https://github.com/sri299792458/perceptive-humanoid-locomotion/tree/57a7d97c226472e2dc4ef34117583c04e8915de9). The browser requests the authors’ own files from GitHub at this revision, with a jsDelivr fallback. The source viewer displays these files as published. The browser uses the authors’ JavaScript bridge and runs the policy in WebAssembly.
- **Pace24** uses the [published engine archive](https://github.com/RPM-lab-UMN/perceptive-locomotion/blob/b90bef51b0ba0b11aa74c177a19f209ea766b9da/assets/engine.zip). Only `pace24.wasm` from that archive runs. Its fingerprint matches the [authors’ checksum](https://github.com/sri299792458/perceptive-humanoid-locomotion/blob/57a7d97c226472e2dc4ef34117583c04e8915de9/web/pace24.sha256).
- **Pace17** uses a local build. Selecting it, including as a comparison, requests the Pace17 headers and a 38 MiB [BrowserCC 0.1.1](https://www.npmjs.com/package/browsercc/v/0.1.1) package from npm. In a separate worker, the page directs the public Pace24 entry point to include `pace17/walk.h`, generates the six model arrays and compiles the controller. The browser verifies the resulting binary and can cache it locally. This build is an adaptation by the gallery. [BrowserCC](https://github.com/BertalanD/browsercc) is by Daniel Bertalan and is distributed under the MIT license.
- The [Watch Your Step](https://leggedrobotics.github.io/watch-your-step/) project serves the robot XML, terrain, lane metadata and display meshes. The gallery uses its own renderer, controls, call recorder and JavaScript implementation of the [headless lane protocol](https://github.com/sri299792458/perceptive-humanoid-locomotion/blob/57a7d97c226472e2dc4ef34117583c04e8915de9/demo.py). Both controllers run with [MuJoCo 3.16.0](../vendor/mj316/LICENSE), matching that protocol. See also [third-party notices](../vendor/mj316/LICENSES_THIRD_PARTY.md).
- Each remote asset is checked against [its SHA-256 fingerprint](pins.json) before use. The browser requests public files without credentials. It builds and simulates locally. The policy receives sensor values and terrain samples. No build service receives the simulation state.

## Reuse

The linked controller repository at the revision above does not specify a general redistribution license. The external code, policy binaries, robot and terrain files, and model meshes stay on their respective hosts. The gallery does not include copies of those assets or grant rights to redistribute them. The license of each external project governs its own material. Access to the remote hosts is necessary on a fresh browser. If a required file fails verification, the simulation stops.

See the [comparison method and numerical results](../../../tools/pace/README.md).
