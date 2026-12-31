// Check that each released 3D reference fits the live optional 2D inset.
// Draw calls are inspected numerically. No canvas or prerecorded frames.
import {armPlot} from '../../docs/lab/myo-arm/plot.js';
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const source=process.argv[2]||'native';
const files=(await readdir(join(source,'inputs'))).filter(s=>s.endsWith('-direct-0.bin'));
const label={},msg={};
let xy=[],arcs=[],pointList=[];
const ctx={moveTo(){},lineTo(x,y){pointList.push([x,y])},fillRect(){},clearRect(){},
  stroke(){if(this.strokeStyle==='#accdfa')xy=pointList},fill(){},
  setLineDash(){},beginPath(){pointList=[]},arc(x,y,r){arcs.push([x,y,r])}};
const update=armPlot(()=>({children:[label,{getContext:()=>ctx},msg]}),a=>a);
for(const file of files){
  const [group,mode,i]=file.split('-');
  const rows=JSON.parse(await readFile(join(source,group+'-'+mode+'-'+i+'.json'),'utf8'));
  const row=rows.find(x=>x.key+'.bin'===file);
  const raw=await readFile(join(source,'inputs',file));
  const reference=Float32Array.from(new Float64Array(raw.buffer,raw.byteOffset,3*(row.steps+1)));
  xy=[];arcs=[];
  update({mode,index:+i,sigma:0,reference,target:reference.subarray(0,3),nominal:[],j:0,n:0,stage:'plan'});
  assert.equal(xy.length,row.steps+1);
  assert.ok(xy.every(([x,y])=>x>0&&x<320&&y>0&&y<184));
  assert.ok(arcs.length===2&&arcs.every(a=>a.every(Number.isFinite)));
}
assert.ok(files.length>0);
console.log('All reference projections fit the inset',files.length);
