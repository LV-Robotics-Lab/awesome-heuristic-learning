import {invoke} from '../calls.js';
// Revo3 policy and original scene by Lixin Xu, with meshes and dynamics
// from BrainCoTech/RevoSysID. See the adjacent MIT license.
const source = 'https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/minimal.py';

import {solver,world} from '../vendor/mj315/index.js?v=contacts';
import {scene,policy} from './model.js?v=joint5';

export async function load({zh, signal, options={}}) {
  if(options.ballPolicy==='91'){
    const {load91}=await import('./revo91.js');
    return load91({zh,signal,options});
  }
  const [api, modelBytes, {math,raw}] = await Promise.all([
    solver(signal,options.accelerate),scene(signal),policy(signal)
  ]);
  signal?.throwIfAborted();
  const mj = world(api,modelBytes);
  const {model,data} = mj;
  let duration;
  function setDuration(seconds) {
    duration = seconds === 20 ? 20 : 10;
  }
  setDuration(options.duration);
  try {
    // The packed model has 21 hand hinges, then the free ball joint.
    const packed = raw.match(/\[\*b"([^"]+)"\]/)?.[1];
    if (packed?.length !== 21 || packed[5] !== ',' || model.nu !== 21 || model.nv !== 27 || model.nbody !== 59) {
      throw new Error('Unexpected Revo3 model or weights');
    }
    // The alternate trial changes the sixth byte (thumb_CMR) only. Keep
    // raw immutable so the original source remains available for comparison.
    let literal=packed;
    const lines = [
      't = 8 * d.time',
      'wave = [3, sin(t), cos(t)]',
      'b = [*b"' + literal + '"]',
      'W = b ** c_[15:18]',
      'u = wave @ W',
      'd.ctrl = .5 + u * 3e-20',
      'mj_step(m, d)'
    ];
    function setThumb(variant){
      literal=variant==='dot'?packed.slice(0,5)+'.'+packed.slice(6):packed;
      lines[2]='b = [*b"' + literal + '"]';
    }
    setThumb(options.thumb);
    const weights = new Float64Array(63);
    const u = new Float64Array(21);
    const dt = model.opt.timestep;
    let turns, rate, wave;
    function reset() {
      mj.mj_resetData(model, data);
      // minimal.py starts with fresh data, before any forward solve.
      turns = rate = 0;
      wave = null;
    }
    function* tick() {
      const t = 8 * data.time;
      yield {line: 0, value: t.toFixed(3) + ' rad'};

      const s = invoke('math.sine',()=>math.sine(t)), c = invoke('math.cosine',()=>math.cosine(t));
      yield {line: 1, value: '[3, ' + s.toFixed(2) + ', ' + c.toFixed(2) + ']'};

      const b = Array.from(literal, x => x.charCodeAt(0));
      yield {line: 2, value: b.length + ' B · b[5] = ' + b[5]};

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
        u[j] = invoke('math.dot',()=>math.dot(weights[j],weights[21 + j],weights[42 + j],s,c));
      }
      yield {line: 4, value: 'u[5] ' + u[5].toExponential(3)};

      const ctrl = data.ctrl;
      for (let j = 0; j < 21; j++) ctrl[j] = .5 + u[j] * 3e-20;
      // The graph follows the actual actuator update, even when paused mid-tick.
      wave = {angle:t, ctrl:ctrl.slice()};
      yield {line: 5, value: 'ctrl[5] ' + ctrl[5].toFixed(4)};

      invoke('mj_step',()=>mj.mj_step(model, data));
      // Rotate the ball's local angular velocity into the world frame.
      // Only its signed vertical component contributes to the counter.
      const v = data.qvel, R = data.xmat, k = R.length - 3;
      rate = (R[k] * v[24] + R[k + 1] * v[25] + R[k + 2] * v[26]) / (2 * Math.PI);
      turns += rate * dt;
      yield {line: 6, value: data.time.toFixed(3) + ' s'};
      return data.time >= duration - dt * .5;
    }
    function readout() {
      return [
        [zh ? '绕 Z 轴圈数' : 'Z turns', (Math.abs(turns) < .005 ? 0 : turns).toFixed(2)],
        [zh ? '转速' : 'Spin', rate.toFixed(2) + (zh ? ' 圈/秒' : ' rev/s')]
      ];
    }
    const camera = {target: [-.085, .006, .019], eye: [.135, .16, .25]};
    reset();
    return {mj, model, data, setDuration, setThumb, raw, lines, source, tick, reset, readout, camera, waveState:()=>wave};
  } catch (error) {
    model.delete();
    throw error;
  }
}
