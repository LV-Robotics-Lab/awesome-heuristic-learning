import {fmt,options,source} from './layout.js';

const files={W:'walk.py',B:'sim/bench.py',E:'sim/environment.py',P:'sim/plant.py'};
const names={__call__:'Scalar',step:'Gait.step'};
const stepKeys='B102 B105 B108 B123 B125 B127 B129 B130 B41 W18 W20 W22 W24 W25 W26 W27 W28 W29 W30 W31 W33 W35 W36 W37 W38 W39 W34 W42 W44 W45 W46 W48 W49 W51 B42 B43 B133 B136 B137 E225 P178 P186 B138 B163'.split(' ');
const labels=t=>({
  B102:t('Modelled peak current · mA','估算峰值电流 · mA'),B105:t('Torso tilt · degrees','机身倾角 · 度'),
  B108:t('Sample start · base height in m','记录此拍 · 基座高度 m'),
  B123:t('Current guard tripped?','电流保护触发？'),B125:t('Outside motion limits?','倾角、高度或角速越界？'),
  B127:t('Stop this trial?','本次结束？'),B129:t('Forward command active?','还在前进？'),
  B130:t('Input channels · 61','输入通道 · 61'),
  B41:t('Requested speed · m/s','目标速度 · m/s'),B42:t('14 target angles · rad','14 个目标角 · rad'),
  B43:t('Scaled actions','换算动作'),B133:t('Action held in memory','记住这一拍的动作'),
  B136:t('Motor goals, including jaw','含嘴部的电机目标'),
  B137:t('15 filtered goals · rad','滤波后 15 关节目标 · rad'),
  B138:t('Integrated substeps so far','累计物理子步'),B163:t('Trial stop condition','结束条件'),
  W18:t('Gravity x, pitch rate, request','重力 x、俯仰角速度、指令'),
  W20:t('Missing or invalid readings?','缺测或无效？'),W22:t('Encoder outside limits?','编码器超限？'),
  W24:t('Mix, trim, swing, lift, sway, drive','混合、修正、摆髋、抬膝、侧移、正弦'),
  W25:t('Smoothed command','平滑速度指令'),W26:t('Amplitude','步幅'),
  W27:t('Phase · modulo 16','相位 · 模 16'),W28:t('Phase in radians','相位 · rad'),
  W29:t('Cosine component','余弦分量'),W30:t('Pitch correction','俯仰补偿'),
  W31:t('Knee feedback','双膝反馈'),W33:t('Leg sign · +1 left, −1 right','腿侧 · +1 左，−1 右'),
  W34:t('Targets for this leg','单腿目标'),W35:t('Hip yaw','髋偏航'),W36:t('Hip roll','髋侧倾'),
  W37:t('Hip pitch · rad','髋俯仰 · rad'),W38:t('Knee bend','膝屈伸'),W39:t('Ankle pitch','踝俯仰'),
  W42:t('Raw targets · rad','限幅前目标 · rad'),W44:t('Encoder, target, limit','编码器、目标、上限'),
  W45:t('Before joint limit','关节限幅前'),W46:t('After joint limit','关节限幅后'),
  W48:t('Limited angle','限制后的角度'),W49:t('Blended angle · rad','混合后的角度 · rad'),
  W51:t('14 joint goals · rad','14 个关节指令 · rad'),
  E225:t('Packet interval (s), solver steps','包间隔 (s)、物理子步数'),
  P178:t('BAM · commanded torques','BAM · 电机力矩'),P186:t('Physics time · s','仿真时刻 · 秒')
});
function value(x,t){
  if(Array.isArray(x))return x.map(y=>value(y,t)).join('  ');
  if(typeof x==='number')return Number.isInteger(x)?String(x):fmt(x,5);
  if(typeof x==='boolean')return x?'True':'False';
  return ({complete:t('complete','完成'),current:t('current guard','电流保护'),
    'tilt or height':t('tilt, height or angular rate','倾角、高度或角速度保护')})[x]||String(x);
}
export function jointNames(t){
  const leg=[t('Hip yaw','髋偏航'),t('Hip roll','髋侧倾'),t('Hip pitch','髋俯仰'),t('Knee','膝'),t('Ankle','踝')];
  return [...leg.map(n=>t('L · ','左 · ')+n),t('Neck','颈俯仰'),t('Head pitch','头俯仰'),
    t('Head yaw','头偏航'),t('Head roll','头侧倾'),...leg.map(n=>t('R · ','右 · ')+n)];
}
export function tracer(box,t,pretty,{source:text,metadata},pause){
  const $=s=>box.querySelector(s);
  const label=labels(t),joints=jointNames(t);
  const listing=$('.kd-source'),raw=$('[data-panel=raw]'),picker=raw.querySelector('select');
  const stack=$('.kd-stack'),tag=$('.kd-probe div'),watch=$('.kd-probe pre');
  const rows=new Map(),cache={};
  let selected=null,current;
  picker.innerHTML=options(Object.fromEntries(Object.keys(text).sort((a,b)=>a==='walk.py'?-1:b==='walk.py'?1:a.localeCompare(b)).map(k=>[k,k])));
  function expose(file=picker.value,number){
    picker.value=file;
    const pre=raw.querySelector('pre');
    raw.querySelector('a').href=source+file+(number?'#L'+number:'');
    raw.querySelector('small').textContent=metadata[file][0].toLocaleString('en')+' B · SHA-256 '+metadata[file][1];
    pre.replaceChildren();
    text[file].split('\n').forEach((line,index)=>{
      const el=document.createElement('div'),n=document.createElement('b');
      n.textContent=index+1;el.append(n,pretty(line));pre.append(el);
      if(number===index+1)el.classList.add('kd-at');
    });
    pre.scrollTop=number?Math.max(0,pre.querySelector('.kd-at').offsetTop-pre.clientHeight*.32):0;
  }
  picker.onchange=()=>expose();
  const here=key=>[files[key[0]],Number(key.slice(1))];
  const marker=key=>key[0]+key.slice(1).padStart(2,'0');
  let last='';
  for(const key of stepKeys){
    const [file,n]=here(key);
    if(last!==file){
      last=file;
      const sep=document.createElement('div');sep.className='kd-filename';
      sep.textContent=file;listing.append(sep);
    }
    const el=document.createElement('button'),line=document.createElement('b'),body=document.createElement('code');
    el.className='kd-src';el.dataset.at=key;line.textContent=n;
    cache[file]??=text[file].split('\n');
    const code=key==='B130'?cache[file].slice(129,132).map(s=>s.trim()).join(' '):cache[file][n-1].trimStart();
    body.append(pretty(code));
    const count=document.createElement('small');
    el.title=label[key]+' · '+file+' L'+n;
    el.append(line,body,count);
    el.onclick=()=>{
      if(!current)return;
      pause();selected=key===selected?null:key;
      update(current);
    };
    rows.set(key,{el,count});listing.append(el);
  }
  function peek(lane){
    const [actual,kind,x,side,path,index]=lane.event,key=selected||actual;
    const past=key!==actual,entry=lane.rows[key];
    const row=past?entry:[kind,x,entry?.[2]||1,side,index];
    const detail=[marker(key)];
    if(row){
      if(row[0]==='drive')detail.push(t('Hip sine term','髋正弦分量'));
      else detail.push(label[key]);
      if(key[0]==='W'&&row[3]!=null)detail.push(row[3]===1?t('L','左'):t('R','右'));
      if(key[0]==='P')detail.push('#'+(row[3]+1));
      if(row[4]!=null)detail.push(joints[row[4]]);
      else if(row[2]>1)detail.push('×'+row[2]);
      watch.textContent=value(row[1],t);
      if(row[0]==='joint'&&key==='W37')watch.textContent+='   '+t('sine ','正弦 ')+fmt(lane.obs.drive,5);
    }else{
      detail.push(label[key]);watch.textContent=t('No value on this tick yet.','本拍尚无此项计算值。');
    }
    tag.textContent=detail.join(' · ');
    if(selected){
      const clear=document.createElement('button');clear.textContent=t('Follow ↗','跟随 ↗');
      clear.onclick=()=>{selected=null;update(current)};
      tag.prepend(clear);
    }
    stack.replaceChildren();
    path.forEach((name,j)=>{
      const chip=document.createElement('span');chip.textContent=names[name]||name;
      if(j)stack.append(' › ');stack.append(chip);
    });
    stack.title=t('Live Python call stack','实际 Python 调用栈')+' · '+path.join(' → ');
  }
  function update(lane){
    current=lane;
    const active=lane.event[0];
    for(const [k,node] of rows){
      const n=lane.rows[k]?.[2]||(k===active?1:0);
      node.el.classList.toggle('kd-at',k===active);
      node.el.classList.toggle('kd-seen',n>0);
      node.el.classList.toggle('kd-locked',k===selected);
      const mark=n>1?'×'+n:n?'•':'';
      if(mark!==node.count.textContent)node.count.textContent=mark;
    }
    peek(lane);
    const focus=rows.get(active)?.el;
    if(!selected&&focus&&listing.clientHeight){
      const y=focus.offsetTop,h=listing.clientHeight;
      if(y<listing.scrollTop+16||y+focus.offsetHeight>listing.scrollTop+h-18)
        listing.scrollTop=Math.max(0,y-h*.33);
    }
  }
  return {update,follow(){selected=null},raw(lane){expose(...here(lane.event[0]))}};
}
