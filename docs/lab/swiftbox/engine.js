// Insert suspension points into the verified JS bridge only. Wasm executes
// as one call. No intermediate proposals, per-pass scores or timings exist
// in the exported interface. L64 includes the terminating label lookup.
export async function* observe({code,wasm,model},{rgba,w,h,mode}){
  const lines=code.split('\n');
  lines[0]=lines[0].replace('function startEngine','function* startEngine');
  lines[67]=lines[67].replace('function detect','function* detect');
  const after=(n,extra)=>{lines[n-1]+='\n'+extra};
  const add=(n,body='')=>after(n,'yield {pos:'+n+','+body+'};');
  add(55,'fn:"WebAssembly.instantiate",bytes:bytes.length');
  add(56,'fn:"sb_buffer",bytes:model.length');
  add(58,'fn:"Uint8Array.set",bytes:model.length');
  add(59,'fn:"sb_open",bytes:model.length');
  after(61,'let lookups=0;');
  after(64,'lookups++;');
  after(67,'yield {pos:64,fn:"sb_label",count:lookups,labels:labels.slice()};');
  add(70,'fn:"sb_buffer",bytes:rgba.length');
  add(72,'fn:"Uint8Array.set",width:w,height:h');
  // Record options at detect entry and keep both timer reads adjacent to sb_run.
  after(68,'yield {pos:68,mode,iou,threshold};');
  after(75,'yield {pos:74,fn:"sb_run",n,ms};');
  add(77,'fn:"sb_results",bytes:view.byteLength');
  add(81,'box:boxes[i],number:i+1');
  add(85,'fn:"sb_dimensions",packed,v');
  add(89,'raster:rasters[v],number:v+1');
  const start=Function('"use strict";\n'+lines.join('\n')+'\nreturn startEngine;')();
  const detect=yield* start(wasm,model);
  const out=yield* detect(rgba,w,h,mode);
  yield {pos:91,n:out.boxes.length,numViews:out.rasters.length,last:true};
  return out;
}

export function event(raw){
  const {pos,fn,count=1,number,last=false}=raw;
  const owner=pos<68?'startEngine':'detect';
  const calls=fn?[{path:owner+' › '+fn,n:count}]:[];
  if(pos===81)calls.push({path:'detect › f › DataView.getFloat32',n:5},
    {path:'detect › DataView.getInt32',n:1},{path:'detect › boxes.push',n:1});
  if(pos===89)calls.push({path:'detect › rasters.push',n:1});
  return {...raw,owner,calls,cycle:1,cycleEnd:last,
    delay:pos===81?(number<4?420:95):pos===85?50:pos===89?112:190};
}
