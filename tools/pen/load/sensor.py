"""Independent Python check of the optional live sensor mode (new noise)."""
import csv
import sys

import mujoco as mj
import numpy as np

from native import MASSES, inputs, model


def main():
    rows, pack, evaluate, play, smooth, _ = inputs()
    out = csv.writer(sys.stdout, lineterminator='\n')
    out.writerow(['seed', 'grams', 'median', 'blend'])
    dynamic = pack['dynamic']
    span = pack['static'] - dynamic
    speed = pack['speed'].item()
    for g in MASSES:
        m, hand = model(pack, g)
        empty = mj.MjData(m)
        for row in rows[::6]:
            seed = int(row['seed'])
            m.dof_frictionloss[:22] = pack['static']
            eye = evaluate['drop'](m, hand, seed)
            mj.mj_resetData(m, empty)
            empty.qpos[:22] = 0
            empty.qpos[22:] = [4, 0, 10, 1, 0, 0, 0]
            mj.mj_forward(m, empty)
            noise = np.random.default_rng([seed, 50]).normal(0, .0015, (48, 22))
            states = np.empty((2, 48, 22))
            for k, u in enumerate(play(eye)[1]):
                for index, data in enumerate((hand, empty)):
                    states[index, k] = data.qpos[:22]
                    data.ctrl[::2] = u
                    for _ in range(4):
                        m.dof_frictionloss[:22] = dynamic + span*np.exp(-((data.qvel[:22]/speed)**2))
                        mj.mj_step(m, data)
                        assert not data.warning.number.any()
                    if index:
                        assert not (data.contact.geom == 48).any()
            value = float(smooth['residual'](states[0]+noise, states[1]))
            out.writerow([seed, g, value, smooth['choose'](value)])


if __name__ == '__main__':
    main()
