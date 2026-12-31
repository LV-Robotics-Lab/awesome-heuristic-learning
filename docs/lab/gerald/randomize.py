"""Generate the model parameter draws from each frozen seed, before the policy starts."""
import json
from random import Random


def draws(seed, skip, count, ngeom, ncam):
    # Placement has already consumed this many uniforms. The file provides
    # the exact source-built joint and fixture coordinates for that placement.
    rng = Random(int(seed) ^ 0x5A17)
    if skip < 0:
        # The letter tray is shuffled with sample before drawing four yaw angles.
        rng.sample(range(4), 4)
    for _ in range(abs(skip)):
        rng.random()
    return (
        [rng.uniform(.9, 1.1) for _ in range(count)],
        [rng.uniform(.9, 1.1) for _ in range(ngeom)],
        [rng.uniform(-.00025, .00025) for _ in range(2*ncam)],
        rng.uniform(105, 185), rng.getstate(),
    )


def parameter_packet(*args):
    return json.dumps(draws(*args), separators=(',', ':'))


def checked_resume():
    # Small was tested by the author only on the original range. An empty
    # color mask on a wider start can make a proposed joint target invalid.
    try:
        return resume()
    except (ArithmeticError, ValueError, IndexError) as error:
        fault = None
        tb = error.__traceback__
        while tb:
            if tb.tb_frame.f_code.co_filename == '/program.py':
                fault = tb.tb_lineno
            tb = tb.tb_next
        if fault is None and str(error) != 'Expected 14 finite actuator targets':
            raise
        return json.dumps(['invalid', type(error).__name__, lines, fault or (lines[-1] if lines else None)])


def wrist_inspection():
    """Read the suspended earbud branch without advancing its generator."""
    frame = program.gi_frame.f_locals
    w = frame['w']
    bright = frame['R'] > 120
    keep = frame.get('O0')
    selected = bright if keep is None else bright & keep
    # c and u were just returned by the submitted e(). The next line
    # asks l() to aim 24 mm back from c along the measured axis.
    grasp = frame['c'] - 24 * frame['u']
    if not np.isfinite(grasp):
        return 'null'
    y, x = np.unravel_index(np.argmin(np.abs(w-grasp)), w.shape)
    return json.dumps(dict(aim=[float(grasp.real), float(grasp.imag)],
                           at=[int(x), int(y)], count=int(selected.sum()),
                           bright=int(bright.sum()), masked=keep is not None))
