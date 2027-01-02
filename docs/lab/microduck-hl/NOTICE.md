# Microduck HL in the browser

The [frozen source](https://github.com/DesertsP/microduck_hl/tree/6e85f2313d3be7b1d92a9786ed7000d03fadfe3c) credits DesertsP and the Microduck HL contributors. Their C controller, registered inputs, scoring logic, Wasm adaptations and derivatives remain subject to the [complete MITNC-1.0 license](LICENSE), including Section 2, and the [original notices](NOTICE). The constants are retrieved on demand from that revision.

The robot is Pollen Robotics’ Microduck. The model in world.bin, the original collision meshes in solids.bin and the simplified display meshes in geometry.bin are distributed on the same CC BY-NC-SA terms as the source geometry. Mesh simplification changes appearance only. See [upstream attribution](UPSTREAM-NOTICE.md), [upstream license](UPSTREAM-LICENSE), [training license](TRAINING-LICENSE) and [BAM attribution and license](BAM-LICENSE.txt). The actuator dynamics use the published HD1910 parameters and Rhoban BAM equations. No affiliation or endorsement is implied.

[MuJoCo 4.2.0](../vendor/mj42/) runs in the browser. Three.js renders the measured body frames. [Build and comparison instructions](../../../tools/microduck-hl/README.md) describe the integration.
