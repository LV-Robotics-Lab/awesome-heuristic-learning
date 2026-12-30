import {nested} from '../calls.js';
import {referenceFile} from '../reference.js';
import {parseNotebook, fromProgram, step, rmse, linesFor, revision, source} from './engine.js?v=paths';
import {uVal, yVal} from './measurements.js';
import {apparatus} from './apparatus.js';

const end=uVal.length-1,begin=50;
const phase=new Float64Array(uVal.length);
for(let i=begin;i<=end;i++)phase[i]=phase[i-1]+uVal[i]*.45;
const fmt=n=>Number.isFinite(n)?n.toFixed(3)+' V':'—';

export async function load({view,zh,signal,seekTo}){
  const tr=(a,b)=>zh?b:a;
  const response=await referenceFile('https://raw.githubusercontent.com/'+revision,{signal,credentials:'omit'});
  if(!response.ok)throw Error(tr('Cannot load tank weights','水箱模型参数加载失败'));
  const model=await parseNotebook(await response.text());
  const {P,raw}=model;
  signal.throwIfAborted();
  const root=document.createElement('div');
  root.className='hp-tanks';
  root.innerHTML=`<div class="tank-body">
    <div class="tank-model" role="img"></div>
    <div class="tank-display">
      <div class="tank-input"><span>${tr('Pump input','水泵输入')}</span><output>—</output></div>
      <div class="tank-real"><span>${tr('Measured','实测水位')}</span><output>—</output></div>
      <div class="tank-est"><span>${tr('Predicted','预测水位')}</span><output>—</output></div>
      <div class="tank-diff"><span>${tr('Absolute error','绝对误差')}</span><output>—</output></div>
    </div></div>
    <div class="tank-tools"><button class="tank-zoom" aria-pressed="false">${tr('Zoom in','放大')}</button>
    <input type="range" min="50" max="${end}" value="50" step="1" aria-label="${tr('Seek to sample','跳转至样点')}">
    <button class="tank-worst">${tr('Largest error','最大误差')}</button>
    <button class="tank-finish">${tr('Run to end','算至末尾')}</button></div>
    <div class="tank-credit"><span>${tr('Lower sensor · volts','下水箱传感器 · 伏特')}</span>
    <a href="https://doi.org/10.4121/12960104.v1" rel="noopener noreferrer" target="_blank">${tr('Schoukens et al. · CC BY-SA 4.0','Schoukens 等 · CC BY-SA 4.0')}</a></div>`;
  view.replaceChildren(root);
  const q=s=>root.querySelector(s);
  const viewport=q('.tank-model'),slider=q('input'),zoom=q('.tank-zoom');
  const values=Array.from(root.querySelectorAll('output')),machine=apparatus(viewport);
  let state=fromProgram(model.encoded),focus=false,dirty=true,last='';
  const position=()=>Math.max(begin,state.inputs.length-1);
  function draw(){
    const i=position(),predicted=state.predicted[i];
    // The pump advances on the input row. The prediction and error stay
    // blank until the output row has actually evaluated this sample.
    const mark=state.inputs.length+'/'+state.predicted.length;
    if(last===mark&&!dirty)return;
    last=mark;dirty=false;
    const u=state.inputs[i]??uVal[i],measured=yVal[i];
    const numbers=[u,measured,predicted,Math.abs(measured-predicted)];
    for(let j=0;j<numbers.length;j++)values[j].textContent=fmt(numbers[j]);
    machine.update({u,measured,predicted,phase:phase[i],zoom:focus});
    slider.value=i;
    slider.setAttribute('aria-valuetext',i+' · '+(i*4)+' s');
    viewport.ariaLabel=tr('Lower tank sensor ','下水箱读数 ')+fmt(measured)+tr(', prediction ','，预测 ')+fmt(predicted);
  }
  function seek(k,finish=false){
    if(!Number.isInteger(k)||k<begin||k>end)return;
    state=fromProgram(model.encoded);dirty=true;
    // Seeking always reintegrates. A held-out reading never corrects x.
    seekTo(()=>!finish&&state.predicted.length>k);
  }
  slider.oninput=()=>seek(Number(slider.value));
  q('.tank-finish').onclick=()=>seek(end,true);
  q('.tank-worst').onclick=()=>{
    const ref=fromProgram(model.encoded);
    let worst=begin,largest=0;
    for(let i=begin;i<=end;i++){
      for(const event of step(ref)){}
      const error=Math.abs(yVal[i]-ref.predicted[i]);
      if(error>largest){largest=error;worst=i}
    }
    seek(worst);
  };
  zoom.onclick=()=>{
    focus=!focus;dirty=true;
    zoom.setAttribute('aria-pressed',String(focus));
    zoom.textContent=focus?tr('Full rig','全景'):tr('Zoom in','放大');
    draw();
  };
  const observer=new ResizeObserver(()=>{dirty=true;draw()});
  observer.observe(viewport);
  draw();
  return {
    raw,lines:linesFor(model),source,P,dt:.04,draw,seek,
    get readoutX(){return state.readoutX},
    *tick(){return yield* nested('step',step(state))},
    reset(){state=fromProgram(model.encoded);dirty=true},
    time:()=>position()*4+' s',
    readout:()=>[
      [tr('Sample','样点'),String(position())],
      ['RMSE',Number.isFinite(rmse(state))?rmse(state).toFixed(4)+' V':'—']
    ],
    destroy(){observer.disconnect();machine.destroy();root.remove()}
  };
}
