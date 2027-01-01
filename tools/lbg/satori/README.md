# LunarLander · When is a correction too late?

[Compare two descents](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&policy=timing&start=72050&edit=20#classic) · [A launch beyond the four switches](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&policy=timing&start=72615&edit=20#classic) · [Review a rescue found offline](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&policy=timing&start=72500&edit=21#classic) · [中文对照](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&env=lunar&policy=timing&start=72050&edit=20#classic)

In [a discussion about program feedback](https://github.com/Trinkle23897/beating-neural-nets/issues/12#issuecomment-8268523314), Jiayi Weng asks how a learning system should use the feedback it receives. [SatoriYoukai’s study](https://github.com/SatoriYoukai/heuristic-learning-studies/tree/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/selected/menu) examines that question on Weng’s [published flight controller](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/hl_benchmark/policies/lunar_lander.py). Could a perfect choice among the proposed edits save a bad descent?

## Try it

1. Start on **72050**. A uses all four edits. B keeps those edits and lowers the height gain from 0.5 to 0.35. Choose **First split**. At decision 51 the launch histories still match. A wants to coast. B requests the main engine. **Step line** applies the commands to two independent Box2D worlds.
2. **First rule** pauses at decision 117, counting from zero. A has one leg touching the ground. The 16 combinations all give the same actions throughout this particular flight. Even allowing any of the four physical actions from this point on, every continuation fails. **Finish both** shows A hit the surface and B come to rest.
3. Switch B to **Offline switches**. This selector offers starts where all 16 fixed combinations failed but a sequence of changes succeeded. Each step the browser computes the 16 actions. If they disagree it reads one digit from the path in the trace and selects a combination supporting that action. These paths use future outcomes. They demonstrate what is possible on a particular start. They cannot predict which switch to use on an unseen start.

开局 72050 点「首次分歧」，第 51 步两侧仍在相同位置，A 选择滑行，B 已经准备点火。按「逐行」让两条指令真正生效。再点「首次触发」，A 的一条支腿已经着地。到这时才接管，即使用完全部四种物理动作，也找不到成功的结局。「离线切换」展示另一类开局，固定组合都会失败，但提前看过终局就能挑出一条成功路径。

## Counting outcomes

The study counts a terminal reward of +100. The simulator gives this reward when the body goes to sleep. It can settle away from the middle of the pad. A total return of at least 200 is a different test. Every row uses the same 1,024 starts, 72000–73023. The study also used these starts to investigate edits, so this is a paired comparison on that panel.

| Program | Version | Terminal +100 | Return ≥200 |
| --- | ---: | ---: | ---: |
| Four edits off | 0 | 701 | 679 |
| Four edits on (A) | 15 | 567 | 560 |
| Reverse every eligible side jet | 16 | 536 | 529 |
| Only the reversed side rule | 17 | 666 | 659 |
| Weng’s tuned program | 18 | 1,021 | 1,020 |
| Reverse just the first eligible jet | 19 | 555 | 547 |
| Change only the height gain (B) | 20 | 928 | 927 |

Reversing the first one-leg correction brought the body closer to vertical one frame later on **897 of 901** eligible starts. It saved 50 flights and lost 62. An immediate improvement in angle was a poor guide to the landing outcome. The two earlier gain settings diverge in free flight, before contact.

## How much can switching help?

- **Fixed settings.** The four bits enable a two-foot shutdown, a one-foot steering rule, reduced turning near the pad and more lift near the pad. An observer allowed to select the best fixed combination separately for each launch could cover **745** starts. The remaining **279** defeated all 16 combinations.
- **Switching mid-flight.** The [original evidence](https://github.com/SatoriYoukai/heuristic-learning-studies/blob/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/selected/menu/evidence.md) establishes 12 additional successes and 176 impossible starts, leaving 91 open. That gives a lower bound of 757 and an upper bound of 848.
- **Exhaustive result on these starts.** The [complete search](bound.json) adds 19 rescues to the 745 fixed successes. The other 260 starts have no landing path through the four switches. That gives **764 of 1,024** with perfect hindsight, under the terminal +100 test. The chooser may change settings at every eligible step. It knows how choices will turn out. An online policy would have to make those choices from its observations. The gain change and versions 16–20 fall outside this set.
- **Unrestricted actions after contact.** For 72050 we also checked all 1,681 terminal paths from step 117 in the study’s unrestricted experiment. Their lengths were 5 (813), 6 (836) and 7 (32). No path starts with another terminal path. The counts cover all branches because 813 × 16 + 836 × 4 + 32 = 4⁷.

The [search](branches.mjs) branches only on distinct engine commands at the current state. It restores the Wasm memory and the index into the launch’s random draws at each fork. Every physics step uses two draws, including coasting. Sampling can find a success but cannot certify failure. The [native check](verify.py) independently traverses each small tree using the upstream controller, verifies that the histories cover all available choices and compares steps, terminal rewards and returns. The [tree file](trees.jsonl.gz) stores the action prefixes at disagreements, their allowed commands, and the terminal results.

### Why 72615 matters

On [start 72615](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&policy=timing&start=72615&edit=20#classic), the four switches first become eligible at step 119. The alternative gain changes the command at step 42 and lands after 284 steps. Even an ideal sequence of switch settings can no longer help once the flight reaches step 119.

The 259 smaller negative trees contain 45,089 terminal paths. We checked them and the 19 successful paths using the study’s own checker. The last tree alone has 16,650,617 leaves. Two traversals, one in [native Gymnasium](native-72615.json) and one in [Wasm](wasm-72615.json), agreed on every branching mask and terminal outcome as recorded by the traversal digest. Each simulation took 39,203,298 physics steps with shared prefixes. The native search calls the original Python rule with all 16 settings at every step. The Wasm search computes their set of possible commands directly.

The digest records a descending depth-first traversal. Each fork emits the bit mask of distinct commands, then two little-endian bytes of elapsed steps. Leaves use 16 for failure or 17 for a landing followed by the same step count field. It does not compare floating-point states. For a separate check with a fresh world, the first leaf and every 16,384th leaf were replayed from reset through the original code. All 1,017 matched the action prefix, duration, termination and cumulative return exactly.

## Reproduce the comparisons

Use Python 3.12 with Gymnasium 1.3.0, NumPy 1.26.4, Box2D 2.3.10 and pygame-ce. We used the [Box2D build described here](../box2d/README.md#rebuild-and-verify) on macOS arm64 with the specified rotations and compiler settings. The stock macOS wheel diverged on seed 72001. Use a local checkout of each linked source at its pinned revision. From the gallery root, set `study` to the `selected/menu` directory of SatoriYoukai’s checkout, `policies` to `heuristic_learning/hl_benchmark/policies` in Weng’s checkout and `native` to the native Box2D build directory. The upstream scripts check both Python policy digests.

```sh
here="$PWD/tools/lbg/satori"
work=$(mktemp -d)
export PYTHONPATH="$native/library"
python "$here/streams.py"
python "$study/repro/replay.py" --source "$policies" 72000:73024 > "$work/panel.csv"
python "$study/repro/replay.py" --source "$policies" --search free --limit 4096 72050 > "$work/suffix.csv"
python "$study/repro/check_suffix.py" "$work/suffix.csv"
python "$study/repro/check_menu.py" --source "$policies" --live
python "$here/compare.py" "$study" "$work/panel.csv" "$work/suffix.csv" "$work/archive.json"
node "$here/check.mjs" "$work/panel.csv" "$work/verification.json"
python "$here/verify.py" "$study/repro" "$policies" "$here/trees.jsonl.gz" "$here/switching.json" "$work/verified.json"
cmp "$here/switching.json" "$work/verified.json"
```

[Archive check](archive.json) · [WebAssembly check](verification.json) · [Native witnesses and bounds](switching.json). The archive and the fresh Python runs agree on all 21,504 outcomes and lengths, with maximum return difference below 2 × 10⁻¹². The JavaScript controller and WebAssembly physics matched those Python returns and lengths across 4,917,871 steps. We also compared first eligible steps, first differing actions, first side-rule timing and termination flags. The numerical sweep runs in Node. The [Chrome test](screen.mjs) exercises all versions on 72050, each offline witness, narrow screens, switching environments, exact stops and autoplay.

To regenerate the bounded search from scratch, use a fresh output folder. The sequence of search budgets and orders is recorded in [search.py](search.py). The generated browser module contains only the action choices at forks. The 32 KiB start file contains only two 128-bit PCG64 state words per start.

```sh
python "$here/search.py" "$work/panel.csv" "$work/search"
python "$here/verify.py" "$study/repro" "$policies" "$work/search/trees.jsonl" "$work/search/bounded.json" "$work/from-search.json"
cmp "$here/switching.json" "$work/from-search.json"
python "$here/paths.py"
node tools/preview.mjs 4198
```

From another terminal with Playwright and Chrome available, run `node tools/lbg/satori/screen.mjs http://127.0.0.1:4198/`. An optional second argument saves screenshots.

## Reproduce the largest tree

Use the same shell variables and panel as above. Set `box2d` to the pybox2d source checkout used for the native build. Use the pinned source and compiler settings on both builds. The native search uses a temporary single-world allocator. It copies and restores the process-local physics world at each fork along with the Python contacts, random state and previous shaping reward. Keep this separate build on the Python path only for `branch_walk.py`. The fresh-reset check uses the ordinary build again.

```sh
echo 72615 > "$work/one.txt"
SIGN=1 ORDER=reverse node "$here/branches.mjs" "$work/panel.csv" "$work/last.jsonl" 20000000 "$work/one.txt"
python "$here/branch_build.py" "$box2d" "$work/fork"
PYTHONPATH="$work/fork/library" python "$here/branch_walk.py" "$study/repro" "$policies" 72615 "$work/native.json"
python "$here/recheck.py" "$study/repro" "$policies" "$work/native.json" "$work/last.jsonl"
python "$here/bound.py" "$work/panel.csv" "$work/verified.json" "$work/native.json" "$work/last.jsonl" "$work/bound.json"
cmp "$here/bound.json" "$work/bound.json"
```

The published summaries and sampled paths can also be checked without rebuilding the large tree. Use `native-72615.json` and `wasm-72615.json` as the last two inputs of `recheck.py`.
