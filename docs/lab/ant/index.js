// Copyright 2021 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// Adapted for browser execution from Jiayi Weng's rhythmic Ant controller.
import {rhythm} from './rhythm.js?v=paths';
import {runAnt} from './experiment.js?v=paths';
import {engine} from '../vendor/mj36/index.js?v=joint';

export async function load({mj, zh, signal, options}) {
  const response = await fetch(new URL('./scene.xml.txt', import.meta.url), {signal});
  if (!response.ok) throw new Error('Ant scene HTTP ' + response.status);
  const xml = await response.text();
  signal?.throwIfAborted();
  const model = mj.MjModel.from_xml_string(xml);
  let data;
  try {
    data = await engine('ant',signal);
    const dt = 5 * model.opt.timestep;
    const early = options?.scene === 'gait' ? rhythm(data,options.trial,zh) : null;
    return runAnt({model,data,zh,dt,mj,options,early});
  } catch (error) {
    model.delete();
    throw error;
  }
}
