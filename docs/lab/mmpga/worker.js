
import {prepare} from './world.js';
import {Execution} from './controller.js';
import {History} from './history.js';

let source,history,world,branch;
function palette(xml){
  const materials={};
  for(const [,name,rgba] of xml.matchAll(/<material name="([^"]+)" rgba="([^"]+)"/g))
    materials[name]=rgba.split(/\s+/).slice(0,3).map(Number);
  const rgb={};
  for(const [,mesh,name] of xml.matchAll(/<geom class="seen" type="mesh" mesh="([^"]+)" material="([^"]+)"/g)){
    if(/^(headphones|desk|chair|lower-shelves|upper-shelves(?:-sides)?|shelf-worktop)\./.test(mesh))
      rgb[mesh]=materials[name]||[.69,.65,.6];
  }
  return rgb;
}
self.onmessage=async({data:{op,seq,way,index,ticks}})=>{
  try{
    if(op==='boot'){
      const {open,xml}=await prepare();
      source={open,rgb:palette(xml)};
      postMessage({type:'boot'});
    }else if(op==='reset'){
      if(world){world.dispose();world=history=null}
      world=source.open();
      branch=way===1?0:1;
      history=new History(new Execution(world,branch));
      const s=history.view(0);
      postMessage({type:'reset',seq,s,info:{...history.info,rgb:source.rgb,branch}},[s.pose.buffer]);
    }else{
      const s=history.advance(op,index,ticks);
      postMessage({type:'view',seq,s},[s.pose.buffer]);
    }
  }catch(e){postMessage({type:'error',seq,message:String(e?.message||e),stack:e?.stack?.slice(0,450)})}
};
