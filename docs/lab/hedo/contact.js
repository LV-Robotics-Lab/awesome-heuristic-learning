// Use only the pinned DOM-free simulation module and its inline Wasm.
// Recording is at the JS / Wasm boundary. The binary has no source map.
export function drape(html,record=true){
  const script=html.split('<script id="sim">')[1].split('</script>')[0];
  const bytes=Uint8Array.from(atob(html.match(/const WASM='([^']+)'/)[1]),x=>x.charCodeAt(0));
  if(!WebAssembly.validate(bytes))throw Error('WebAssembly SIMD required');
  const lines=script.split('\n');
  function insert(n,pattern,call){
    const index=n-80;
    if(!lines[index].includes(pattern))throw Error('Missing source L'+n);
    lines[index]=lines[index].replace(pattern,call);
  }
  if(record){
    insert(216,'P.gnorm = pd[12];','P.gnorm = pd[12]; tap(216,A);');
    insert(245,'core.begin(KA);','core.begin(KA); tap(245,A);');
    insert(252,'update();','update(); tap(252,A,k+1);');
    insert(252,'return k;','tap(251,A);return k;');
    insert(261,'A.t += dt;','A.t += dt; tap(261,A);');
    insert(266,'A.breeze();','{ A.breeze(); tap(266,A) }');
    insert(267,'forget();','forget();tap(267,A);');
    insert(311,'A.step(dt);','tap(311,A);A.step(dt);');
  }
  let batch,step=0,it=0;
  const push=(pos,owner,value,fields={})=>batch.push({pos,cycle:step,it,step,owner,calls:[{path:owner,n:1}],value,...fields});
  function tap(pos,A,index){
    const root='step › A.step';
    if(pos===311)push(pos,'step',(step-1)+' / 150');
    if(pos===266)push(pos,root+' › A.breeze',A.wind.map(x=>x.toFixed(1)).join(' ')+' m/s');
    if(pos===245){
      it=0;
      push(pos,root+' › A.prepare › core.begin',A.n+' × 3',{xyz:Float32Array.from(A.x)});
    }
    if(pos===216)push(pos,root+' › A.solve › grad › core.grad',A.P.gnorm.toExponential(2)+' N');
    if(pos===252){
      it=index;
      push(pos,root+' › A.solve › update › core.update','#'+it,{xyz:Float32Array.from(A.x)});
    }
    if(pos===251)push(pos,root+' › A.solve',A.res.toExponential(2));
    if(pos===267)push(pos,root+' › forget',String(A.split));
    if(pos===261){
      const loaded=[];
      for(let i=0;i<A.n;i++)if(A.load[i*2]>0)loaded.push(i);
      push(pos,root+' › A.finish',A.t.toFixed(4)+' s',{contacts:Uint16Array.from(loaded),res:A.res,iterations:A.it,time:A.t});
    }
  }
  const Driver=Function('tap','"use strict";\n'+lines.join('\n')+'\nreturn Driver;')(tap);
  const drive=Driver(bytes,{level:0},()=>{}),A=drive.A;
  if(!A.self||!A.core)throw Error('Contact engine unavailable');
  const mesh={uv:Float32Array.from(A.UV),face:Uint16Array.from(A.face),xyz:Float32Array.from(A.x),center:A.c.slice(),radius:A.R};
  function advance(){
    batch=[];step++;it=0;
    drive.step(1/300);
    if(record)Object.assign(batch.at(-1),{cycleEnd:true,last:step===150});
    return batch;
  }
  return {advance,mesh,A};
}
