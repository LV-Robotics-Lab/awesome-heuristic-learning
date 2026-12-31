# One classifier, two ways to score an image

[Try the table](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=154&kernel=table#mnist) or [follow the FFT](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=154#mnist). Draw a digit and switch between them. Both use the same 57 bytes from [Miles Cranmer’s 154-byte Python expression](https://x.com/MilesCranmer/status/2137236204248764563). The [Go port by Yasuhiro Matsumoto](https://x.com/mattn_jp/status/2137407743426441687) shows how to do part of the calculation once, before seeing any digits. The browser implements that idea in [JavaScript](../../docs/lab/mnist/fold.js).

## What is stored?

Each key byte supplies one column of ten weights through integer powers 11 to 20 with signed 64-bit overflow. For each position and each of six derivative channels, the inverse transform assigns a cosine contribution to each of the 57 features. Combine those contributions with the ten weights in advance. The result is a table `K[y,x,p,q,d]` of 28 × 28 × 3 × 2 × 10 double-precision numbers, or 376,320 bytes (367.5 KiB) for the table alone.

The ten small maps grow as each term joins the first channel. Every new digit starts with fresh scores. At an inked pixel the program multiplies its brightness by the six derivatives and looks up the corresponding contributions to all ten scores. A blank pixel contributes zero. The lowest total wins. No label enters the computation.

The table can be reused across images. **Reset** clears it. Pause while building and use **Step line** or **Calls** to inspect a particular term. Once the table is ready, the orange band follows the row that contributes to the bars. On subsequent digits, the trace skips the building loop.

## Equivalence check

[The original Go source](https://github.com/mattn/go-neo-mnist/blob/154eb1c916245a8e0a318bb55915dea3e3f0e8dd/classify.go) omits the common positive divisor 3 × 2 × 28 × 54 = 9,072. We divide the table scores by this factor only when comparing them with the normalized FFT scores. Across the 10,000 MNIST test images, the largest absolute score difference divided by the largest absolute FFT score for the same image was 4.41 × 10⁻¹⁵ or less. The two routes agreed with the [saved NumPy predictions](https://github.com/mattn/go-neo-mnist/tree/154eb1c916245a8e0a318bb55915dea3e3f0e8dd/testdata) on every digit, including all 489 errors. They achieved 95.11% accuracy. This checks a finite test set. Floating-point rounding can matter on a near tie.

The port, the table and the live trace have separate costs. The 154-byte figure measures the original Python program. The expanded Go and JavaScript routines are longer. No training pass happens during the conversion.

## Repeat the comparison

Use a recent Node.js and the Go version specified in the upstream module. From the gallery repository root run

~~~sh
work=$(mktemp -d)
git clone https://github.com/mattn/go-neo-mnist.git "$work/port"
git -C "$work/port" checkout --detach 154eb1c916245a8e0a318bb55915dea3e3f0e8dd
(cd "$work/port" && go test -count=1 ./...)
node tools/neo/compare.mjs "$work/port"
~~~

The test checks the pinned classifier and test fixtures by SHA-256. It verifies a canceled build, a fresh 57-term build, the cached branch, a reset and all ten scores per image. It downloads the [benchmark data](../MNIST.md) as text. To use a local copy, set `MNIST_BENCH` to its filename.

For an optional element-by-element check, create `export_test.go` in the temporary Go checkout containing

~~~go
package neomnist
import ("encoding/binary"; "os"; "testing")

func TestExport(t *testing.T) {
    f, err := os.Create("table.bin")
    if err != nil { t.Fatal(err) }
    defer f.Close()
    if err := binary.Write(f, binary.LittleEndian, k); err != nil { t.Fatal(err) }
}
~~~

~~~sh
(cd "$work/port" && go test -count=1 -run TestExport)
node tools/neo/compare.mjs "$work/port" "$work/port/table.bin"
~~~

Across 47,040 elements the maximum difference divided by the largest absolute Go value was below 4.72 × 10⁻¹⁶ on Apple silicon. To exercise the UI and run the full table path in Chromium, serve the gallery in another terminal with `node tools/preview.mjs 4292`. With Playwright and Chrome available, run

~~~sh
SITE=http://127.0.0.1:4292/ node tools/neo/browser.mjs "$work/port"
~~~
