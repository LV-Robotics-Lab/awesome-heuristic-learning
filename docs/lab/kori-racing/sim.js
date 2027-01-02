import {integrate,reset} from '../drive/car.js';
import {loadBox} from '../classic/box/physics.js';
import {nested,invoke} from '../calls.js';
import {drive} from './driver.js';
export async function kernels(bytes){
  const [road,eye]=await Promise.all(['../drive/road.wasm','sensor.wasm'].map(async name=>loadBox(await bytes(name))));
  return {road,eye};
}
export function begin(api,seed,v){
  const {road,eye}=api;
  const s=reset({road},seed);
  const mesh=new Float64Array(eye.memory.buffer,eye.polygons(),17*s.map.n);
  for(const [i,tile] of s.map.tiles.entries()){
    mesh.set(tile.pavement.flat(),i*17);
    mesh[i*17+8]=+!!tile.border;
    if(tile.border)mesh.set(tile.border.flat(),i*17+9);
  }
  return {s,d:{t:0,v,turn:0},eye};
}
export function observe({s,eye}){
  const [x,y,a,vx,vy]=s.state,zoom=.6*Math.max(1-s.clock,0)+2.7*6*Math.min(s.clock,1);
  new Uint8Array(eye.memory.buffer,eye.labels(),s.map.n).set(s.flags);
  eye.observe(s.map.n,x,y,a,zoom,Math.sqrt(vx*vx+vy*vy));
  return new Uint8Array(eye.memory.buffer,eye.data(),710).slice();
}
export function* step(task){
  const {s,d}=task;
  task.pixels=invoke('observe',()=>observe(task)); yield [15,task.pixels.length];
  s.command=yield* nested('drive',drive(d,task.pixels)); yield [16,s.command];
  // Kori sends numpy.float64 controls to Gymnasium, so do not cast to float32.
  yield* nested('integrate',integrate(s));
  s.t++;
  s.points-=.1;
  s.beyond=Math.abs(s.state[0])>2000/6||Math.abs(s.state[1])>2000/6;
  s.lap=!s.beyond&&(s.seen===s.map.n||!!s.state[47]);
  s.score+=s.beyond?-100:s.points-s.score; yield [17,s.score];
  s.done=s.lap||s.beyond||s.t>=1000; yield [18,s.done];
}
