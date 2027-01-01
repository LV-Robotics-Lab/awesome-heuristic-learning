// Run just the planner on the same native detections in an isolated interpreter.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {local} from '../dyno/local.mjs';

const test=await local([resolve(process.argv[2])]);
const out=resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
try{
  await test.page.evaluate(async script=>{
    const {runtime}=await import('/lab/jepa2265/source.js');
    const {sources}=await import('/lab/novakfoam/pa/assets.js');
    const [py,files]=await Promise.all([runtime(['numpy','opencv-python']),sources(new AbortController().signal)]);
    py.FS.writeFile('policy.py',files['policy.py'].text);
    py.runPython(script);
    window.compare=py.globals.get('compare');
    window.calib=files['calib_sim.json'].text;
  },readFileSync(new URL('fixed.py',import.meta.url),'utf8'));
  for(let seed=100;seed<120;seed++){
    const row=await test.page.evaluate(async seed=>{
      const data=await fetch('/private/'+seed+'.json').then(r=>r.text());
      return JSON.parse(compare(data,calib));
    },seed);
    console.log(seed,JSON.stringify(row));
    writeFileSync(join(out,seed+'.planner.json'),JSON.stringify(row));
  }
}finally{await test.close()}
