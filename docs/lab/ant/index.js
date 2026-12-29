// Copyright 2021 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// Adapted for browser execution from Jiayi Weng's rhythmic Ant controller.
// The 17 parameters below are the logged ant_h3_428_v1 gait. No MPC is used.
const source = 'https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant.py#L302-L342';
const gait = {
  "ankle_amp": 0.3226052803819716,
  "ankle_bias": 0.36651046903486795,
  "ankle_h2_amp": -0.003434817287963554,
  "ankle_h2_phase": 1.2927488104774438,
  "ankle_h3_amp": -0.06968988354403895,
  "ankle_h3_phase": 1.5873441034476188,
  "dphi": 0.43096661190230784,
  "hip_amp": 0.3618286792202296,
  "hip_bias": 0.12217781430672398,
  "hip_h2_amp": 0.10975404801587477,
  "hip_h2_phase": 2.0862256065597453,
  "hip_h3_amp": 0.04827596673280693,
  "hip_h3_phase": -0.49944083263433436,
  "kd": 0.0,
  "kp": 0.5493824068786054,
  "yaw_gain": -0.12067720879887742,
  "yaw_rate_gain": 0.04418873596679619
};
const raw = `# RhythmicAntAgent.act · excerpt
def act(self, obs: np.ndarray) -> np.ndarray:
    q, dq = decode_ant_joint_state(obs)
    x_velocity = decode_ant_forward_velocity(obs)
    roll, pitch, yaw, roll_rate, pitch_rate, yaw_rate = (
        decode_ant_torso_state(obs)
    )
    foot_contacts = decode_ant_foot_contacts(obs)
    stance_duty = compute_adaptive_ant_stance_duty(
        self._config,
        x_velocity,
    )
    action = compute_rhythmic_ant_action(
        self._config,
        self._state.phase,
        stance_duty,
        q[ANT_Q_INDEX],
        dq[ANT_Q_INDEX],
        roll,
        pitch,
        yaw,
        roll_rate,
        pitch_rate,
        yaw_rate,
        foot_contacts,
    )
    self._state.phase += compute_adaptive_ant_dphi(
        self._config,
        x_velocity,
    )
    return action`;

const order = [6, 7, 0, 1, 2, 3, 4, 5];
const legPhase = [0, Math.PI, 0, Math.PI];
const hipSign = [-1, 1, 1, -1];
const ankleSign = [1, 1, -1, -1];
const headingAxis = [1, 1, -1, -1];
const lines = [
  'q, yaw, wz = observe(d)',
  'p = (phase + LEG_PHASE) % (2*pi)',
  'hip = harmonics(p, sin, HIP)',
  'ankle = harmonics(p, cos, ANKLE)',
  'steer = ky * yaw + kw * wz',
  'goal = joint_targets(hip, ankle, steer)',
  'd.ctrl = clip(kp * (goal - q), -1, 1)',
  'phase += dphi',
  'mj_step(m, d, nstep=5)'
];

function yawAngle(quat) {
  // Preserve both normalizations in decode_ant_torso_state and its Euler helper.
  for (let i = 0; i < 2; i++) {
    const n = Math.hypot(...quat) + 1e-12;
    for (let j = 0; j < 4; j++) quat[j] /= n;
  }
  const [w, x, y, z] = quat;
  return Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
}

function harmonics(phases, wave, joint) {
  return phases.map(p => gait[joint + '_bias'] + (
    gait[joint + '_amp'] * wave(p) +
    gait[joint + '_h2_amp'] * wave(2 * p + gait[joint + '_h2_phase']) +
    gait[joint + '_h3_amp'] * wave(3 * p + gait[joint + '_h3_phase'])
  ));
}

export async function load({mj, zh, signal}) {
  const response = await fetch(new URL('./scene.xml.txt', import.meta.url), {signal});
  if (!response.ok) throw new Error('Ant scene HTTP ' + response.status);
  const xml = await response.text();
  signal?.throwIfAborted();
  const model = mj.MjModel.from_xml_string(xml);
  let data;
  try {
    data = new mj.MjData(model);
    const dt = 5 * model.opt.timestep;
    let phase;
    function reset() {
      mj.mj_resetData(model, data);
      mj.mj_forward(model, data);
      phase = 0;
    }
    function* tick() {
      const pos = data.qpos, q = order.map(j => pos[7 + j]);
      const yaw = yawAngle(pos.slice(3, 7)), wz = data.qvel[5];
      yield {line: 0, value: 'yaw ' + yaw.toFixed(3) + ' rad'};

      const p = legPhase.map(offset => (phase + offset) % (2 * Math.PI));
      yield {line: 1, value: 'p[0] ' + p[0].toFixed(3)};
      const hip = harmonics(p, Math.sin, 'hip');
      yield {line: 2, value: 'hip[0] ' + hip[0].toFixed(3)};
      const ankle = harmonics(p, Math.cos, 'ankle');
      yield {line: 3, value: 'ankle[0] ' + ankle[0].toFixed(3)};

      const steer = gait.yaw_gain * yaw + gait.yaw_rate_gain * wz;
      yield {line: 4, value: steer.toFixed(4) + ' rad'};
      const goal = new Float64Array(8);
      for (let leg = 0; leg < 4; leg++) {
        goal[2 * leg] = hipSign[leg] * hip[leg] + headingAxis[leg] * steer;
        goal[2 * leg + 1] = ankleSign[leg] * ankle[leg];
      }
      yield {line: 5, value: 'goal[0] ' + goal[0].toFixed(3)};

      // The logged variant has kd = 0 and no contact or speed adaptation.
      const ctrl = data.ctrl;
      for (let j = 0; j < 8; j++) {
        ctrl[j] = Math.max(-1, Math.min(1, gait.kp * (goal[j] - q[j])));
      }
      yield {line: 6, value: 'ctrl[0] ' + ctrl[0].toFixed(4)};
      phase += gait.dphi;
      yield {line: 7, value: phase.toFixed(3) + ' rad'};

      for (let i = 0; i < 5; i++) mj.mj_step(model, data);
      mj.mj_rnePostConstraint(model, data);
      yield {line: 8, value: data.time.toFixed(2) + ' s'};
      return data.time >= 15 - dt * .5 || data.qpos[2] < .2 || data.qpos[2] > 1;
    }
    function readout() {
      return [
        [zh ? '前进距离' : 'X position', data.qpos[0].toFixed(2) + ' m'],
        [zh ? '前进速度' : 'X velocity', data.qvel[0].toFixed(2) + ' m/s']
      ];
    }
    const camera = {target: [0, 0, .42], eye: [1.45, -3.4, 2.05], follow: true};
    reset();
    return {model, data, raw, lines, source, tick, reset, readout, camera, dt};
  } catch (error) {
    data?.delete();
    model.delete();
    throw error;
  }
}
