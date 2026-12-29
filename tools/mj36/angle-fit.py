"""Generate the arctangent coefficients in trig.c using the Remez algorithm.

Requires mpmath. This calculation is independent of all episodes and policies.
"""
from pathlib import Path
from mpmath import mp

mp.dps = 75
span = mp.mpf(1) / 64
n = 7


def target(z):
    return mp.atan(mp.sqrt(z)) / mp.sqrt(z) - 1 if z else mp.mpf(0)


def generate():
    nodes = [span * (1 - mp.cos(mp.pi * i / n)) / 2 for i in range(n+1)]
    for _ in range(6):
        system = mp.matrix([[z**i for i in range(n)] + [(-1)**j]
                            for j, z in enumerate(nodes)])
        p = mp.lu_solve(system, mp.matrix([target(z) for z in nodes]))

        def error(z):
            return target(z) - sum(p[i] * z**i for i in range(n))

        roots = [mp.findroot(lambda z: mp.diff(error, z), a, solver="newton", tol=mp.mpf("1e-57"))
                 for a in nodes[1:-1]]
        nodes = [nodes[0], *roots, nodes[-1]]
    return [float(c) for c in p[:-1]]


if __name__ == "__main__":
    values = generate()
    source = Path(__file__).with_name("trig.c").read_text()
    table = source.split("static const double coeff[] = {")[1].split("};")[0]
    assert values == [float(v) for v in table.split(",")]
    print(values)
