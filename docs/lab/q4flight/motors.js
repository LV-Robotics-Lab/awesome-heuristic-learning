// Read only the visible prefix. A trace can contain the entire millisecond,
// including later writes and four integrated poses when a visitor rewinds.
const empty=()=>[null,null,null,null];
const value=x=>Number.isFinite(x)?x.toFixed(5):'—';
const text=(n,s)=>{if(n.textContent!==s)n.textContent=s};

export function motorState(trace,at){
  const frame=trace.states[trace.ops[at]?.frame??0];
  let request=trace.tick>1?trace.states[0].request.slice():empty();
  let kind=trace.tick>1?'previous':'request';
  let queued=empty(),writes=empty(),last=empty(),applied=0,rotor=-1;
  for(let j=0;j<=at;j++){
    const {key,value:v}=trace.ops[j];
    // The circuit first mixes forces, then compensates each motor for lag.
    // A pending compensation is not a request at the motor input.
    if(key==='a112'){kind='mix';request=v.slice()}
    if(key==='c98'){
      if(kind!=='request')request=empty();
      kind='request';request[v[0]]=v[v[0]+1];
    }
    if(key==='p58'){kind='request';request=v.slice()}
    if(key==='m103'){
      queued[v[1]]=v[2];writes[v[1]]=j;
    }
    if(key==='m105'){
      applied=v[0]+1;last=v.slice(2);queued=empty();
    }
    if(j===at){
      if(/^m(?:9[6-9]|10[0-3])$/.test(key))rotor=v[1];
      if(['a104','a105','a106','c95','c96','c97','c98','m91'].includes(key))rotor=v[0];
    }
  }
  const mean=applied===4&&!frame.live;
  const forceKind=mean?'mean':frame.live?'applied':trace.tick>1?'prior':'initial';
  return {request,kind,rotor,writes,applied,forceKind,control:mean?last:queued,force:frame.force};
}

export function motorPanel(root,t,jump){
  const cells=Array.from(root.querySelectorAll('[data-motor]'),box=>({
    box,button:box.querySelector('button'),request:box.querySelector('span'),
    control:box.querySelector('.q4-control'),force:box.querySelector('output')
  }));
  const req=root.querySelector('.q4-request'),input=root.querySelector('.q4-input'),out=root.querySelector('.q4-applied');
  const commands={previous:t('Last req.','上拍指令'),mix:t('Mix','混控'),request:t('Request','指令')};
  const forces={initial:t('Initial','初值'),prior:t('Last mean','上拍均值'),applied:t('Applied','施力'),mean:t('Mean','均值')};
  const title=t('Inspect the latest force written to MuJoCo for motor ','检查最近一次写入 MuJoCo 的单桨推力，电机 ');
  for(const [i,{button}] of cells.entries()){
    button.title=title+(i+1);
    button.setAttribute('aria-label','M'+(i+1)+' · '+button.title);
    button.onclick=()=>jump(+button.dataset.visit);
  }
  return function draw({request,kind,rotor,writes,applied,forceKind,control,force}){
    const mean=forceKind==='mean';
    text(req,commands[kind]);
    text(input,mean?t('Step 4/4','子步 4/4'):t('Queued','待施力')+(control[0]!==null?' '+(applied+1)+'/4':''));
    text(out,forces[forceKind]+(forceKind==='applied'?' '+applied+'/4':''));
    root.dataset.force=forceKind;
    root.dataset.request=kind;
    for(const [i,c] of cells.entries()){
      const {box,button}=c;
      button.disabled=writes[i]===null;
      button.dataset.visit=writes[i]??'';
      text(c.request,value(request[i]));
      text(c.control,value(control[i]));
      text(c.force,value(force[i]));
      box.classList.toggle('q4-selected',rotor===i);
      box.classList.toggle('q4-queued',!mean&&control[i]!==null);
      box.classList.toggle('q4-reverse',force[i]<0);
      box.style.setProperty('--force',Math.abs(force[i])/6.8*50+'%');
    }
  };
}
