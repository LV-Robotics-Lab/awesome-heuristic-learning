# 19×19 Go opening

This example implements the [6.2 starter policy](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/6.2/start/solution.h) in JavaScript. It uses the [board rules](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/board.h) and [genmove driver](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/main.cc). The scope is the opening, up to 24 alternating moves. The fitted players, model weights, stochastic training sampler, pass logic for late play and territory scoring lie outside this demo.

For each turn the browser constructs chains, liberties and legal intersections, including captures and positional repetition checks. It applies the starter's position and tactical preferences, consumes a seeded perturbation at each legal intersection, and converts the resulting scores to integer root counts. The interface displays the surviving candidates. The move with the largest count wins, with ties broken in row-major order.

## Reading a move

[Inspect move 24 with seed 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?move=24&line=8#go). White has 340 legal points. F17 and D11 start at 3.059. F17 earns 0.5 for diagonal support from E16 with open space and about 0.708 for reducing the liberties of a three-stone black chain. A seeded draw adds about 0.012. The final score of 4.279014 becomes an integer weight of 3,066. The starter computes these weights directly without playing out future games.

The threshold is half the largest weight rounded down, or 1,533. F17, D11, H17 and D9 survive. The engine plays F17. Choosing the same seed repeats the random draws, while every move is computed from the position at that turn.

## Verify

Run `node tools/go/check.mjs` with Node 22 or later. This compares the four 24-move sequences and a digest of all 34,656 intersection counts with the C++ reference. Only the test stores expected moves. The website computes the position and decision at every step.

To obtain the move sequences from the upstream checkout at the revision linked above, run the following in its root.

~~~sh
clang++ -O2 -ffp-contract=off -std=c++17 -Igo -Igo/6.2/start go/main.cc -o /tmp/hp-go-ref
for seed in 1 2 3 4; do
  for i in {1..12}; do printf 'genmove B\ngenmove W\n'; done | /tmp/hp-go-ref --seed "$seed"
done
~~~

Each seed starts a new process with one player shared by Black and White. To reproduce the root-count checksum, collect `out[point(i)]` for intersections 0 through 360 immediately after the call to `player.search`. Serialize the integer array of shape 4 × 24 × 361 as UTF-8 JSON without spaces or a trailing newline, then compute SHA-256. The comparison uses separate single-precision multiplications and additions. On Apple silicon the default compiler settings changed one root count by one while leaving all moves unchanged.
