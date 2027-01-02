import fs from 'node:fs';
import assert from 'node:assert/strict';
import {batch, traced, unpack, locations} from '../../docs/lab/fmnist-hl-reg/engine.js';
const dir=process.argv[2];
const bytes=s=>new Uint8Array(fs.readFileSync(dir+'/'+s));
const floats=s=>new Float32Array(bytes(s).buffer);
const y=bytes('labels.bin'), pixels=bytes('images.bin');
const report=[];
const demo=new URL('../../docs/lab/fmnist-hl-reg/',import.meta.url);
const source=fs.readFileSync(new URL('engine.js',demo),'utf8').split('\n');
for(const file of ['images.bin','labels.bin','r4.bin','r5.bin'])
  assert.deepEqual(bytes(file),new Uint8Array(fs.readFileSync(new URL(file,demo))));
for(const round of [4,5]){
  const fit=unpack(bytes('r'+round+'.bin').buffer), reference=[floats(round+'-alone.f32'),floats(round+'-batch.f32')];
  const features=floats(round+'-features.f32'), correct=[0,0], different=[],nonfinite=[];
  let flips=0,peakScore=0,peakFeature=0;
  for(let i=0;i<y.length;i++){
    let count=0;
    for(const {pos,data,labels,dx,dy,calls} of traced(batch(pixels,i),round,fit)){
      count++;
      assert(source[locations[pos-1]].includes('yield '));
      assert(calls.length);
      if(pos===6)assert.equal(calls[0].path,round===4?'compare › sobel':'compare › spatial');
      if(pos===11&&!dx&&!dy&&i<24)for(let j=0;j<1516;j++)
        peakFeature=Math.max(peakFeature,Math.abs(features[i*1516+j]-data[1][j]));
      if(!labels)continue;
      if(labels[0]!==labels[1])flips++;
      for(const k of [0,1]){
        if(labels[k]===y[i])correct[k]++;
        const v=reference[k].subarray(i*10,i*10+10);
        if(!v.every(Number.isFinite)){
          assert(v.every(Number.isNaN) && data[k].every(Number.isNaN));
          assert.equal(labels[k],0);
          nonfinite.push([i,k]);continue;
        }
        assert(data[k].every(Number.isFinite));
        if(v.indexOf(Math.max(...v))!==labels[k])different.push([i,k]);
        for(let j=0;j<10;j++)peakScore=Math.max(peakScore,Math.abs(data[k][j]-v[j]));
      }
    }
    assert.equal(count,58);
  }
  assert.equal(different.length,0);
  assert(peakScore<3e-5 && peakFeature<2e-6);
  report.push({round,count:y.length,correct,flips,different,nonfinite,peakScore,peakFeature});
}
console.log(JSON.stringify(report,null,2));
