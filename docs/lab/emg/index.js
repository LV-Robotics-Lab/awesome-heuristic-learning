// micro-emg2pose © 2026 Alex.Zhang. SPDX-License-Identifier: LicenseRef-MITNC-1.0
// License, including Section 2, applies to the source and adaptations here.
import {js,py,notice,packed,source} from './original.js';
import {guide} from './guide.js';
import {fresh,tick,g,lines,scorer} from './engine.js';
import {diagnostic} from './samples.js';
import {handView} from './hand.js';
import {dialogs} from './dialogs.js';
import {wave} from './signals.js';

const raw='// micro_emg2pose.js · 489 B · Alex.Zhang · LicenseRef-MITNC-1.0\n'+js+
  '\n\n# micro_emg2pose.py · 449 B\n'+py+'\n\n'+notice;
const text=(node,v)=>{if(node.textContent!==v)node.textContent=v};
const degree=v=>(v*180/Math.PI).toFixed(1)+'°';
const score=v=>v===undefined?'—':v.toFixed(2)+'°';
const weights=['r','μ','z','w'];

function heatmap(canvas){
  const ctx=canvas.getContext('2d');
  canvas.width=293*3;canvas.height=16*6;
  const paint=(k,c,h)=>{
    if(!Number.isFinite(h))return;
    const x=Math.min(1,h/3.5),green=c<8;
    ctx.fillStyle=green?'rgb('+(29+69*x)+' '+(49+187*x)+' '+(46+145*x)+')':
      'rgb('+(37+136*x)+' '+(43+140*x)+' '+(53+196*x)+')';
    ctx.fillRect(3*k,6*c,3,5);
  };
  let last,at=-1;
  return r=>{
    if(last!==r){
      ctx.clearRect(0,0,canvas.width,canvas.height);
      last=r;at=-1;
    }
    for(let k=Math.max(0,at);k<=r.t;k++){
      for(let c=0;c<16;c++)paint(k,c,r.history[k*16+c]);
    }
    at=r.t;
    canvas.dataset.channel=r.c;
  };
}

function matrix(node,t,jump){
  const cols=[];
  for(let a=0;a<20;a+=10){
    const key=document.createElement('div');key.className='em-key';
    for(const title of ['j',...weights]){
      const s=document.createElement('span');s.textContent=title;key.append(s);
    }
    node.append(key);
    for(let j=a;j<a+10;j++){
      const button=document.createElement('button');
      button.title=t('Inspect joint ','查看关节 ')+j;
      const label=document.createElement('b');label.textContent=j;button.append(label);
      for(let k=0;k<4;k++){
        const s=document.createElement('span'),i=k*20+j;
        s.textContent=g(i);
        s.title='['+i+'] '+packed[i]+' → '+packed.charCodeAt(i)+' − 80 = '+g(i);
        button.append(s);
      }
      button.onclick=()=>jump(j);
      node.append(button);cols.push(button);
    }
  }
  let prev=-1;
  return j=>{
    if(j===prev)return;
    if(prev>=0)cols[prev].setAttribute('aria-pressed','false');
    cols[j].setAttribute('aria-pressed','true');prev=j;
  };
}

let styleReady;
export async function load({view,zh,signal,restart,refresh,seekTo}){
  const t=(en,cn)=>zh?cn:en;
  styleReady??=new Promise((resolve,reject)=>{
    const sheet=document.createElement('link');
    sheet.id='emg-style';sheet.rel='stylesheet';sheet.href=new URL('./style.css',import.meta.url);
    sheet.onload=()=>resolve();
    sheet.onerror=()=>{sheet.remove();styleReady=null;reject(Error(t('Could not load EMG styles','肌电界面样式加载失败')))};
    document.head.append(sheet);
  });
  await styleReady;
  signal?.throwIfAborted();
  const root=document.createElement('section');
  const q=s=>root.querySelector(s);
  root.className='emg';
  const labels={pulse:t('Pulse test','方波自检'),swap:t('Swap 8 + 8','对调两组'),zero:t('All zeros','全零输入'),
    future:t('Edit future','改动未来'),file:t('Recording','实测记录'),local:t('Local JSON','本地 JSON')};
  const names=[t('Thumb','拇指'),t('Index','食指'),t('Middle','中指'),t('Ring','无名指'),t('Little','小指')];
  const namesOf=k=>(k<4?['CMC FE','CMC AA','MCP FE','IP FE']:['MCP AA','MCP FE','PIP FE','DIP FE'])[k%4];
  root.innerHTML=`
    <div class="em-controls">
      <select class="em-source" aria-label="${t('Input signal','输入信号')}"></select>
      <button class="em-open">${t('Open EMG','导入肌电')}</button>
      <button class="em-weights" aria-pressed="false">${t('80 weights','80 个权重')}</button>
      <button class="em-compare">${t('Compare','核对')}</button>
    </div>
    <div class="em-body">
      <div class="em-scene">
        <canvas class="em-hand" role="img" aria-label="${t('Illustrative hand. Drag to rotate, tap a joint to inspect.','示意手模型。拖动旋转，点击选择关节。')}"></canvas>
        <div class="em-legend"><span></span><b></b></div>
        <button class="em-home" aria-label="${t('Reset view','恢复视角')}">↺</button>
        <span class="em-hint">${t('Drag to rotate','拖动旋转')}</span>
      </div>
      <div class="em-inspect">
        <select class="em-joint" aria-label="${t('Hand joint','手部关节')}"></select>
        <div class="em-angle"></div>
        <div class="em-kind"></div>
        <div class="em-coeff">
          <div><b>g</b><small>${t('byte','字节')}</small><small>−80</small></div>
          ${weights.map(k=>'<div><b>'+k+'</b><code></code><span></span></div>').join('')}
        </div>
        <button class="em-call">${t('Inspect call','查看调用')} ↓</button>
      </div>
    </div>
    <div class="em-bottom">
      <div class="em-title">
        <small></small><select class="em-channel" aria-label="${t('Signal channel','信号通道')}" hidden></select>
        <code class="em-which"></code><button class="em-switch"></button><button class="em-history" aria-pressed="false"></button>
      </div>
      <div class="em-raw" hidden><canvas class="em-chart" aria-label="${t('Current channel, 40 samples and 8-sample lag','当前通道 40 个样本与延后 8 个样本的信号')}"></canvas>
        <div><span class="em-now">X[m]</span><span class="em-then">X[m−8]</span><small class="em-diff">20 ms</small></div>
      </div>
      <div class="em-plot">
        <div class="em-axis"><span>0</span><span>7</span><span>8</span><span>15</span></div>
        <div class="em-h"><canvas aria-label="${t('16 smoothed channel envelopes','16 路平滑包络')}"></canvas><i class="em-cursor"></i><b class="em-hot"></b></div>
      </div>
      <div class="em-matrix" hidden></div>
    </div>
    <div class="em-seek">
      <button class="em-baseline">${t('Baseline','基线')}</button>
      <input type="range" min="-1" max="292" value="-1" aria-label="${t('Signal block','信号块')}">
      <button class="em-edit">2 s</button>
      <button class="em-end">${t('End','结束')}</button>
    </div>`;
  view.append(root);
  const sensor=q('.em-source'),picker=q('.em-joint'),coef=[...root.querySelectorAll('.em-coeff div')].slice(1);
  for(const mode of ['pulse','swap','zero','future'])sensor.add(new Option(labels[mode],mode));
  for(let j=0;j<20;j++)picker.add(new Option('j'+j+' · '+names[Math.floor(j/4)],j));
  const container=view.closest('.bench');
  let sample=diagnostic('pulse'),r,metric,last,chosen=5,showing=false,showFile;
  const canvas=q('.em-hand');
  const plot=heatmap(q('.em-h canvas')),select=matrix(q('.em-matrix'),t,inspect);
  const showInput=wave(root,t,refresh,go);
  const hand=handView(canvas,j=>{chosen=j;if(r.j>=0)inspect(j);else refresh()});
  const bar=q('.em-seek input'),range=q('.em-cursor'),active=q('.em-hot'),caption=q('.em-title small');
  const widgets=dialogs(t,s=>{
    showFile=s;
    if(sensor.options.length===5)sensor.remove(4);
    sensor.add(new Option(labels[s.mode],s.mode));sensor.value=s.mode;
    loadSample(s);
  });
  const sourceLabel=()=>{
    const side=sample.side==='left'?t('Left','左手'):t('Right','右手');
    if(sample.mode==='file')return 'Meta · '+side+' · '+sample.offset;
    if(sample.mode==='local')return t('Local','本地')+' · '+side;
    return t('Synthetic test','合成自检');
  };
  function reset(){
    r=fresh(sample);
    metric=scorer(sample.targets,sample.p);
    last=null;
  }
  function loadSample(s){sample=s;reset();restart()}
  function go(block){
    reset();
    if(block===292)seekTo(()=>false);
    else seekTo(()=>block<0||r.t===block&&r.line===(block<43?7:14));
  }
  function inspect(j){
    chosen=j;
    const block=Math.max(43,r.t);
    reset();
    seekTo(()=>r.t===block&&r.j===j&&r.line===13);
  }
  sensor.onchange=()=>loadSample(['file','local'].includes(sensor.value)?showFile:diagnostic(sensor.value));
  picker.onchange=()=>{
    chosen=Number(picker.value);
    if(r.j>=0)inspect(chosen);
    else refresh();
  };
  q('.em-open').onclick=()=>widgets.file();
  q('.em-compare').onclick=()=>widgets.compare(sample,sourceLabel()+' · '+labels[sample.mode]);
  q('.em-weights').onclick=e=>{
    showing=!showing;
    e.currentTarget.setAttribute('aria-pressed',showing);
    root.classList.toggle('em-expanded',showing);
    q('.em-plot').hidden=showing;
    q('.em-matrix').hidden=!showing;
    refresh();
  };
  q('.em-home').onclick=()=>hand.home();
  q('.em-call').onclick=()=>inspect(r.j<0?chosen:r.j);
  q('.em-baseline').onclick=()=>{reset();seekTo(()=>r.line===6)};
  q('.em-edit').onclick=()=>go(142);
  q('.em-end').onclick=()=>go(292);
  bar.oninput=()=>go(+bar.value);
  root.ondragover=e=>e.preventDefault();
  root.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)widgets.file(e.dataTransfer.files[0])};
  const over=container?.parentElement?.querySelector('.references');
  if(over){
    const license=document.createElement('a');
    license.textContent='MITNC';license.className='upstream emg-terms';
    license.href=new URL('./LICENSE.txt',import.meta.url);license.target='_blank';license.rel='noreferrer';
    over.append(license);
    signal.addEventListener('abort',()=>license.remove(),{once:true});
  }
  function draw(){
    const j=r.j<0?chosen:r.j,focus=r.j>=0;
    if(picker.value!==String(j))picker.value=String(j);
    const staged=focus&&r.pending[j]!==undefined;
    const value=staged?r.pending[j]:r.pose[j];
    text(q('.em-angle'),degree(value));
    const movement=namesOf(j).endsWith('AA')?t('Abduction and adduction','外展与内收'):t('Flexion and extension','弯曲与伸展');
    q('.em-kind').title=movement;
    text(q('.em-kind'),namesOf(j)+' · '+(staged?t('next','待写入'):r.seen?t('live','输出'):'p'));
    q('.em-angle').title=value.toPrecision(12)+' rad';
    for(let k=0;k<4;k++){
      const n=20*k+j,lit=focus&&k<r.weights.length;
      const row=coef[k];
      row.classList.toggle('is-active',lit);
      row.title='g('+n+') = '+packed.charCodeAt(n)+' − 80 = '+g(n);
      text(row.children[1],packed[n]);text(row.children[2],String(lit?r.weights[k]:g(n)));
    }
    const truth=last?.truth;
    text(q('.em-legend span'),sourceLabel());
    text(q('.em-legend b'),sample.targets&&r.seen?
      (truth?t('Measured dots','实测绿点'):t('No label','此帧无标签')):r.seen?
      t('Predicted','预测'):t('Initial pose','初始姿势'));
    q('.em-legend b').classList.toggle('has-ref',!!truth);
    text(caption,showing?t('Weights · ASCII − 80','权重 · ASCII − 80'):t('16 envelopes · h','16 路包络 · h'));
    const rawActive=showInput(r,showing,j,sample.targets);
    caption.hidden=rawActive;
    const band=r.c>=0?'h['+r.c+'] '+(r.h[r.c]?.toFixed(2)??'—'):'t '+r.t+' / 292';
    if(!rawActive)text(q('.em-title code'),showing?'g('+j+') … g('+(j+60)+')':r.t<0?'2 kHz → 50 Hz':band);
    if(showing)select(j);
    else if(!rawActive){
      plot(r);
      range.style.left=(Math.max(0,r.t+.5)/293*100)+'%';
      active.hidden=r.c<0;
      active.style.top=(r.c/16*100)+'%';
    }
    if(+bar.value!==r.t)bar.value=String(r.t);
    root.dataset.block=r.t;
    root.dataset.line=r.line;
    root.dataset.rows=r.seen;
    hand.draw(r,sample.side,j,truth);
  }
  function readout(){
    last=metric(r.O);
    if(sample.targets)return [['MAE',score(last?.mae)],[t('Hold','静止'),score(last?.static)],[t('Valid','有效'),String(last?.count??0)]];
    return [['A',r.A.toFixed(3)],['z',r.z.toFixed(2)],['w',r.w.toFixed(2)]];
  }
  function time(){
    if(r.seen)return (r.seen/2000).toFixed(2)+' s';
    const end=r.t<0?0:r.inputRange?70+40*r.t:r.t?30+40*r.t:0;
    return ((end-1790)/2000).toFixed(3)+' s';
  }
  reset();
  const sizing=new ResizeObserver(()=>refresh());
  sizing.observe(root);
  return {dt:.02,lines,guide:guide(t),raw,source,language:'JS · 489 B / Python · 449 B',
    tick:()=>tick(r),reset,draw,readout,time,destroy(){sizing.disconnect();hand.destroy();widgets.destroy();root.remove()}};
}
