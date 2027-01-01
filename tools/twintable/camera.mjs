// Hold MuJoCo geometry fixed to measure rasterisation alone.
// Inputs are native renderer diagnostics. The live camera never reads these files.
import {gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {camera} from '../../docs/lab/twintable/camera.js';
const dir=process.argv[2];
const plan=JSON.parse(readFileSync(join(dir,'plan.json')));
const length=640*480*3;
const results={frames:0,exact:0,pixels:0,differing:0,peak:0,errors:[]};
for(const {key} of plan.items){
  const file=(s)=>gunzipSync(readFileSync(join(dir,key+'.'+s+'.gz')));
  const data=JSON.parse(file('meta')),raw=file('raw'),draw=camera(data),trial=new Uint8Array(length);
  assert.deepEqual(data.tess,[28,16,4]);
  assert.equal(data.geom.length*length,raw.length);
  for(const [frame,g] of data.geom.entries()){
    draw(g.slice(0,data.n*3),g.slice(data.n*3),trial);
    const expected=raw.subarray(frame*length,(frame+1)*length);
    let different=0;
    for(let p=0;p<length;p+=3){
      if(expected[p]!==trial[p]||expected[p+1]!==trial[p+1]||expected[p+2]!==trial[p+2])different++;
    }
    if(different)results.errors.push({key,frame,different});
    results.peak=Math.max(results.peak,different);
    results.differing+=different;results.frames++;results.exact+=Number(!different);
    results.pixels+=length/3;
  }
}
writeFileSync(join(dir,'camera.json'),JSON.stringify(results,null,2)+'\n');
const {errors,...totals}=results;
console.log(totals);
