# CARD Humanoid

[oceans’ release](https://github.com/oceanhao/card/tree/1bd4738723f0e2b2f6e1296b828c0fba04c1b4ba/humanoid) includes three Python controllers, a compiled scene and a MuJoCo 3.3.2 WebAssembly engine. The gallery fetches those files from the pinned revision and checks their SHA-256 digests. The handstand needs extra reset and joint-limit constants from the published worker. The loader reads them as numeric arrays. No upstream JavaScript source is evaluated by the gallery.

## Compare the programs

Select Humanoid and keep the seed unchanged while switching between Score and Balance. Select Side push, then Before. The runner has completed 300 decisions, or 4.5 seconds. Six more decisions apply a lateral force of 95 N at the torso. Choose **After** to pause at the end of the sixth decision. The 17 bars show the actual applied motor commands. Choose **Gains** to pause and inspect inputs, coefficients and products from the current decision, along with the packed parameters. The left and right limbs combine sums and differences of paired signals. Balance adds horizontal torso force measurements to those features.

Handstand begins upside down. It adds the selected row of a repeating 17-step pattern and a fixed bias to a linear correction from 41 observation channels. The smaller 6 N push, reset pose and termination tests differ from the upright variants. The handstand controller reads no direct force channels.

The renderer uses body transforms from the same simulation step as the upstream worker. Each decision advances five physics steps of 3 ms. The trace records calls in the running JavaScript implementation. Original shows the exact upstream Python. Source byte counts exclude the simulator, task definition and numerical libraries.

## Evidence

The [published results](https://github.com/oceanhao/card/blob/1bd4738723f0e2b2f6e1296b828c0fba04c1b4ba/humanoid/assets/main.js) cover four push directions. At 95 N for 90 ms, Score completed 166 of 1,024 episodes and Balance completed 1,011. The author reports 510 full handstands in 512 unperturbed episodes and 190 in 192 pushed episodes. These totals are the author’s measurements. This gallery offers one fixed +Y push to make the policies easy to compare.

The [browser check](verification.json) compares a small set of matched trajectories with the [original worker](https://github.com/oceanhao/card/blob/1bd4738723f0e2b2f6e1296b828c0fba04c1b4ba/humanoid/assets/episode.worker.js). It checks every motor, body position and quaternion, torso height, forward displacement and speed, force, reward, cumulative score and termination. It also checks recorded calls and the handstand phase. Across 18 runs and 16,062 decisions in Chrome 159 the maximum absolute difference was zero on every compared channel. On seed 74 with the push, Score fell at step 344, Balance reached step 1,000 and Handstand traveled 4.872 m over 1,000 steps. These comparisons test fidelity to the published browser implementation. They do not measure statistical robustness or physical robot performance.

## Repeat locally

Use Node.js 22 or later, Playwright and Chromium. Set CHROME to the path to Chrome if using a system installation. Set CARD_SRC to the humanoid directory of a local copy of the pinned release. The test server verifies all six assets, then serves them only over loopback and blocks off-site requests. The comparison runs the original worker in a separate browser worker. Do this only with a trusted local checkout.

    node tools/card-humanoid/verify.mjs
    node tools/card-humanoid/ui.mjs

To regenerate the local shape offsets, install NumPy and mujoco==3.3.2 and run the following command. The script checks the mirrored Gymnasium XML before extracting values for rendering.

    python tools/card-humanoid/extract.py

[Upstream notices](https://github.com/oceanhao/card/blob/1bd4738723f0e2b2f6e1296b828c0fba04c1b4ba/humanoid/licenses/NOTICE.txt) cover the simulator and scene dependencies. The repository distributes neither the original controller files nor the compiled physics assets.
