import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {decode,ladder} from '../../docs/lab/codefield/decode.js';
import {query,workspace} from '../../docs/lab/codefield/field.js';
import {mesh} from '../../docs/lab/codefield/mesh.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
const select=process.argv.slice(2);
for(const {id,tiny} of ladder.filter(m=>!select.length||select.includes(m.id))){
  const start=performance.now();
  const raw=fs.readFileSync('docs/lab/codefield/original/'+id+'.py','ascii');
  const m=decode(raw,id),a=workspace(m);
  const ref=JSON.parse(fs.readFileSync('render-qa/'+id+'.json'));
  if(!tiny)assert.equal(hash(m.b),ref.coeffInt8);
  let pointMax=0;
  for(const [x,y,z,az,pol,...expected] of ref.queries){
    const v=query(a,x,y,z,az,pol);
    for(let j=0;j<4;j++)pointMax=Math.max(pointMax,Math.abs(v[j]-expected[j]));
  }
  const t=performance.now();
  console.log('Decoded',id,Math.round(t-start),'ms. P max error',pointMax);
  if(process.env.QUERIES)continue;
  const axis=new Uint8Array(ref.triangles/2);
  const {positions,faces,colour}=mesh(m,undefined,axis);
  const buildMs=Math.round(performance.now()-t);
  const sorted=new Uint32Array(faces.length);
  let n=0;
  for(let k=0;k<3;k++)for(let i=0;i<axis.length;i++)if(axis[i]===k){
    for(let j=0;j<6;j++)sorted[n++]=faces[i*6+j];
  }
  const c=new Float32Array(positions.length),d=new Float32Array(tiny?1:positions.length/3*8);
  for(let i=0,s=0;i<positions.length/3;i++){
    for(let j=0;j<3;j++)c[3*i+j]=colour[s++];
    if(!tiny)for(let j=0;j<8;j++)d[8*i+j]=colour[s++];
  }
  let posSampleErr=0,colourSampleErr=0;
  for(const [i,x,y,z,...cd] of ref.samples){
    for(let j=0;j<3;j++)posSampleErr=Math.max(posSampleErr,Math.abs(positions[i*3+j]-Math.fround([x,y,z][j])));
    for(let j=0;j<cd.length;j++)colourSampleErr=Math.max(colourSampleErr,Math.abs(colour[i*cd.length+j]-Math.fround(cd[j])));
  }
  const row={id,pointMax,buildMs,vertices:positions.length/3,triangles:faces.length/3,
      xyz:hash(positions)===ref.xyzF32,faces:hash(sorted)===ref.faceU32,
      rgb:hash(c)===ref.cF32,d:hash(d)===ref.dF32,posSampleErr,colourSampleErr};
  if(process.env.FULL_ARRAYS)for(const [key,actual] of Object.entries({c,d})){
    const bin=fs.readFileSync('array-qa/'+id+'-'+key+'.f32');
    const expected=new Float32Array(bin.buffer,bin.byteOffset,bin.byteLength/4);
    assert.equal(actual.length,expected.length);
    let max=0,count=0;
    for(let i=0;i<actual.length;i++){
      if(expected[i]!==actual[i])count++;
      max=Math.max(max,Math.abs(expected[i]-actual[i]));
    }
    row[key+'Array']={length:actual.length,max,count};
    assert(max<=1e-6);
  }
  console.log(row);
  fs.writeFileSync('render-qa/'+id+'-browser.json',JSON.stringify(row)+'\n');
  if(!(row.vertices===ref.vertices&&row.triangles===ref.triangles&&row.faces&&pointMax<1e-6&&posSampleErr<1e-6&&colourSampleErr<1e-5))process.exitCode=1;
}
