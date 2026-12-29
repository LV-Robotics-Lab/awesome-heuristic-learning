// Revo3 policy and original scene by Lixin Xu, with meshes and dynamics
// from BrainCoTech/RevoSysID. See the adjacent MIT license.
const source = 'https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/minimal.py';

async function loadScene(mj, signal) {
  const response = await fetch(new URL('./scene.bin', import.meta.url), {signal});
  if (!response.ok) throw new Error('Revo3 scene HTTP ' + response.status);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  signal?.throwIfAborted();
  const end = bytes.indexOf(10);
  const {files, policy} = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
  const vfs = new mj.MjVFS();
  try {
    let offset = end + 1;
    for (const [filename, size] of files) {
      vfs.addBuffer(filename, bytes.subarray(offset, offset + size));
      offset += size;
    }
    if (offset !== bytes.length) throw new Error('Incomplete Revo3 bundle');
    const model = mj.MjModel.from_xml_path('revo3_ball_scene.xml', vfs);
    return {model, raw: policy};
  } finally {
    vfs.delete();
  }
}

export async function load({mj, zh, signal}) {
  const {model, raw} = await loadScene(mj, signal);
  let data;
  try {
    // The packed model has 21 hand hinges, then the free ball joint.
    const literal = raw.match(/\[\*b"([^"]+)"\]/)?.[1];
    if (literal?.length !== 21 || model.nu !== 21 || model.nv !== 27 || model.nbody !== 59) {
      throw new Error('Unexpected Revo3 model or weights');
    }
    data = new mj.MjData(model);
    const lines = [
      't = 8 * d.time',
      'wave = [3, sin(t), cos(t)]',
      'b = [*b"' + literal + '"]',
      'W = b ** c_[15:18]',
      'u = wave @ W',
      'd.ctrl = .5 + u * 3e-20',
      'mj_step(m, d)'
    ];
    const weights = new Float64Array(63);
    const u = new Float64Array(21);
    const dt = model.opt.timestep;
    let turns, rate, wave;
    function reset() {
      mj.mj_resetData(model, data);
      mj.mj_forward(model, data);
      turns = rate = 0;
      wave = null;
    }
    function* tick() {
      const t = 8 * data.time;
      yield {line: 0, value: t.toFixed(3) + ' rad'};

      const s = Math.sin(t), c = Math.cos(t);
      yield {line: 1, value: '[3, ' + s.toFixed(2) + ', ' + c.toFixed(2) + ']'};

      const b = Array.from(literal, x => x.charCodeAt(0));
      yield {line: 2, value: b.length + ' B · ' + b[0] + ' … ' + b[20]};

      // NumPy raises each byte to three powers in signed int64. Preserve
      // wraparound before promoting to float64 for the dot product.
      for (let j = 0; j < 21; j++) {
        const byte = BigInt(b[j]);
        let power = byte ** 15n;
        for (let i = 0; i < 3; i++) {
          weights[21 * i + j] = Number(BigInt.asIntN(64, power));
          power *= byte;
        }
      }
      yield {line: 3, value: '3 × 21 · int64'};

      for (let j = 0; j < 21; j++) {
        u[j] = 3 * weights[j] + s * weights[21 + j] + c * weights[42 + j];
      }
      yield {line: 4, value: 'u[0] ' + u[0].toExponential(3)};

      const ctrl = data.ctrl;
      for (let j = 0; j < 21; j++) ctrl[j] = .5 + u[j] * 3e-20;
      // The graph follows the actual actuator update, even when paused mid-tick.
      wave = {angle:t, ctrl:ctrl.slice()};
      yield {line: 5, value: 'ctrl[0] ' + ctrl[0].toFixed(4)};

      mj.mj_step(model, data);
      // Rotate the ball's local angular velocity into the world frame.
      // Only its signed vertical component contributes to the counter.
      const v = data.qvel, R = data.xmat, k = R.length - 3;
      rate = (R[k] * v[24] + R[k + 1] * v[25] + R[k + 2] * v[26]) / (2 * Math.PI);
      turns += rate * dt;
      yield {line: 6, value: data.time.toFixed(3) + ' s'};
      return data.time >= 20 - dt * .5;
    }
    function readout() {
      return [
        [zh ? '绕 Z 轴圈数' : 'Z turns', (Math.abs(turns) < .005 ? 0 : turns).toFixed(2)],
        [zh ? '转速' : 'Spin', rate.toFixed(2) + (zh ? ' 圈/秒' : ' rev/s')]
      ];
    }
    const camera = {target: [-.085, .006, .019], eye: [.135, .16, .25]};
    reset();
    return {model, data, raw, lines, source, tick, reset, readout, camera, waveState:()=>wave};
  } catch (error) {
    data?.delete();
    model.delete();
    throw error;
  }
}
