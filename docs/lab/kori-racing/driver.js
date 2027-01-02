// Port of Kori's Driver.__call__. The observation holds precisely the RGB
// components that reach actions. Slots 0:192 are row 54, 192:680 are the
// 61 four-pixel rows, and 680:710 are red samples from the dashboard.
import {invoke} from '../calls.js';
const clip=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const road=(pixels,i)=>pixels[i*2+1]<155&&pixels[i*2]>65&&pixels[i*2]<145;
function bands(pixels){
  const runs=[];
  for(let x=0;x<96;x++){
    if(!road(pixels,x))continue;
    let end=x;
    while(end+1<96&&road(pixels,end+1))end++;
    runs.push([x,end]);x=end;
  }
  return runs;
}
function nearest(runs){
  const distance=([a,b])=>Math.abs((a+b)/2-47.5);
  return runs.reduce((a,b)=>distance(a)<=distance(b)?a:b);
}
function visibility(pixels){
  for(let y=0;y<61;y++){
    for(let x=0;x<4;x++)if(!road(pixels,96+y*4+x))return y;
  }
  return 61;
}
export function* drive(d,pixels){
  d.t++; yield [1,d.t];
  const sum=invoke('sum',()=>pixels.subarray(680).reduce((a,b)=>a+b,0));
  d.speed=Math.max(0,(sum-110)/30); yield [2,d.speed];
  d.bands=invoke('bands',()=>bands(pixels)); yield [3,d.bands];
  if(d.bands.length){
    d.group=invoke('nearest',()=>nearest(d.bands)); yield [4,d.group];
    d.turn=clip(((d.group[0]+d.group[1])/2-47.5)*.032,-1,1); yield [5,d.turn];
  }else d.group=null;
  d.target=54; yield [6,d.target];
  if(d.v===4){
    d.clear=invoke('visibility',()=>visibility(pixels)); yield [7,d.clear];
    d.target=50+.87*Math.max(0,d.clear-19); yield [8,d.target];
    if(d.t<22){
      d.turn=0; yield [9,d.turn];
    }
    if(d.t<45){
      d.target=65; yield [10,d.target];
    }
  }
  d.cap=.65; yield [11,d.cap];
  if(d.v===4&&Math.abs(d.turn)<.045&&d.clear>49&&d.speed>50){
    d.cap=.99; yield [12,d.cap];
  }
  const gas=clip((d.target-d.speed)*.09,0,d.cap); yield [13,gas];
  const brake=clip((d.speed-d.target-2)*.025,0,.3); yield [14,brake];
  return [d.turn,gas,brake];
}
