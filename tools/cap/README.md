# Whiteboard path geometry

The [Code as Policies experiment page](https://code-as-policies.github.io/) pairs commands with generated Python. The browser computes their planar geometry from three consecutive examples in the released whiteboard session.

1. [Draw a hexagon](https://github.com/code-as-policies/code-as-policies.github.io/blob/b17226b82733b6d081d2206b8eab26aec0f815d5/codegen/draw/1.txt). Its radius is 5 cm. Coordinates in the viewer are relative to the centre of the board.
2. [Bisect the hexagon](https://github.com/code-as-policies/code-as-policies.github.io/blob/b17226b82733b6d081d2206b8eab26aec0f815d5/codegen/draw/2.txt). The line joins vertices 0 and 3.
3. [Double both shapes](https://github.com/code-as-policies/code-as-policies.github.io/blob/b17226b82733b6d081d2206b8eab26aec0f815d5/codegen/draw/3.txt). The generated program scales each sequence about the arithmetic mean of its coordinates.

The closed polygon repeats the first vertex. Its seven coordinates average to a point 50/7 mm to the right of centre. Doubling around this point places the geometric centre 50/7 mm to the left of its original position. The two-point diameter stays centred. This small displacement is a consequence of the published program.

Run `node tools/cap/check.mjs` to compare the vertices, bisectors and offsets with an independent trigonometric construction. The view interpolates between waypoints for display. The example covers the generated geometry only. It runs no language model, motor controller or robot simulator. The original text is retrieved for inspection by digest and displayed without execution.
