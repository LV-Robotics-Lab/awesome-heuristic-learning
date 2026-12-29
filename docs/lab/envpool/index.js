// Copyright 2026 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// Adapted from EnvPool v1.4.0. The JS controller handles one cart at a time.
const source = 'https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L143-L155';
const raw = `# InvertedDoublePendulum.__call__ · excerpt
lower, upper = np.arctan2(obs[:, 1:3], obs[:, 3:5]).T
speed, lower_rate, upper_rate = obs[:, 5:8].T
force = -(0.14356 * obs[:, 0] + 0.25291 * speed)
force -= 2.05959 * lower + 6.21395 * upper
force -= 0.92724 * lower_rate + 0.91623 * upper_rate
return np.clip(force[:, None], -1, 1)`;

const lines = [
  'x, s, c = observe_cart_and_links(d)',
  'lower, upper = arctan2(s, c)',
  'v, w1, w2 = clip(d.qvel, -10, 10)',
  'u = -(0.14356*x + 0.25291*v)',
  'u -= 2.05959*lower + 6.21395*upper',
  'u -= 0.92724*w1 + 0.91623*w2',
  'd.ctrl[0] = clip(u, -1, 1)',
  'mj_step(m, d, nstep=5)'
];

export async function load({mj, zh, signal}) {
  const response = await fetch(new URL('./scene.xml.txt', import.meta.url), {signal});
  if (!response.ok) throw new Error('Pendulum scene HTTP ' + response.status);
  const xml = await response.text();
  signal?.throwIfAborted();
  const model = mj.MjModel.from_xml_string(xml);
  let data;
  try {
    data = new mj.MjData(model);
    const dt = 5 * model.opt.timestep;
    let push, sign;
    function reset() {
      mj.mj_resetData(model, data);
      // A repeatable perturbation within the EnvPool reset distribution.
      data.qpos.set([.08, .095, .085]);
      data.qvel.set([.06, .05, -.08]);
      mj.mj_forward(model, data);
      push = 0;
      sign = 1;
    }
    function kick() {
      push = sign * 300;
      sign = -sign;
    }
    function* tick() {
      const pos = data.qpos, x = pos[0];
      const s = pos.slice(1).map(Math.sin), c = pos.slice(1).map(Math.cos);
      yield {line: 0, value: 'x ' + x.toFixed(4) + ' m'};
      const lower = Math.atan2(s[0], c[0]), upper = Math.atan2(s[1], c[1]);
      yield {line: 1, value: lower.toFixed(3) + ', ' + upper.toFixed(3)};
      const [v, w1, w2] = data.qvel.map(a => Math.max(-10, Math.min(10, a)));
      yield {line: 2, value: 'v ' + v.toFixed(4) + ' m/s'};

      let u = -(.14356 * x + .25291 * v);
      yield {line: 3, value: u.toFixed(6)};
      u -= 2.05959 * lower + 6.21395 * upper;
      yield {line: 4, value: u.toFixed(6)};
      u -= .92724 * w1 + .91623 * w2;
      yield {line: 5, value: u.toFixed(6)};
      data.ctrl[0] = Math.max(-1, Math.min(1, u));
      yield {line: 6, value: data.ctrl[0].toFixed(6)};

      // A button press applies an external cart force for just one interval.
      // The controller continues to own its actuator throughout the push.
      data.qfrc_applied[0] = push;
      for (let i = 0; i < 5; i++) mj.mj_step(model, data);
      data.qfrc_applied[0] = push = 0;
      mj.mj_rnePostConstraint(model, data);
      yield {line: 7, value: data.time.toFixed(2) + ' s'};
      return data.time >= 15 - dt * .5 || data.site_xpos[2] <= 1;
    }
    function readout() {
      const x = data.qpos[0];
      return [
        [zh ? '小车位置' : 'Cart position', (Math.abs(x) < .0005 ? 0 : x).toFixed(3) + ' m'],
        [zh ? '摆尖高度' : 'Tip height', data.site_xpos[2].toFixed(3) + ' m']
      ];
    }
    const camera = {target: [0, 0, .56], eye: [.34, -3.16, 1.02]};
    reset();
    return {model, data, raw, lines, source, tick, reset, readout, camera, dt, kick};
  } catch (error) {
    data?.delete();
    model.delete();
    throw error;
  }
}
