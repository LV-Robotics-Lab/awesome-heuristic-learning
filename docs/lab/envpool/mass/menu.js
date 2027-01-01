import {cases} from './cases.js';
import {gaitOptions,gaitMenu} from '../cpg/menu.js';

const file='https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L807-L906';
const options={mass:'adaptive','mass-raw':'raw','mass-threshold':'threshold','mass-fixed':'fixed'};
const factor=x=>x==null?'—':x.toFixed(4)+'×';
const delta=v=>(v>=1?'+':'−')+(100*Math.abs(v-1)).toFixed(1)+'%';
const change=(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('change'))};
const score=row=>row?row[0]+' / '+row[1].toFixed(2):'—';

export function walkerMenu(selector,search,t,svg,base){
  const policy=search.get('policy'),method=Object.hasOwn(options,policy)?options[policy]:null;
  const names={adaptive:t('Adaptive','自适应'),raw:t('Raw','基础'),threshold:t('Threshold','阈值'),fixed:t('Fixed gain','固定增益')};
  const list=Object.entries(options);
  const select='<label class="pool-policy walker-method"><select aria-label="'+t('Controller','控制器')+'">'+
    '<option value="base">EnvPool</option><optgroup label="'+t('Mass switch','质量突变')+'">'+
    list.map(([k,m])=>'<option value="'+k+'"'+(m===method?' selected':'')+'>'+names[m]+'</option>').join('')+
    '</optgroup>'+gaitOptions(policy,t)+'</select>'+svg('down')+'</label>';
  const gait=gaitMenu(selector,select,search,t,svg);
  if(gait)return gait;
  if(!method)return {...base,head:selector+select+base.head.slice(selector.length)};
  if(!document.querySelector('link[data-walker-mass]')){
    const css=document.createElement('link');
    css.href=new URL('./style.css',import.meta.url);
    css.rel='stylesheet';css.dataset.walkerMass='';document.head.append(css);
  }
  const start=cases.find(c=>c.seed===Number(search.get('seed')))||cases[1];
  const head=selector+select+'<label class="seed mass-case"><select aria-label="'+t('Seed','种子')+'">'+
    cases.map(c=>'<option value="'+c.seed+'"'+(c===start?' selected':'')+'>#'+c.id+' · '+delta(c.mass)+' · '+c.seed+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const controls=t('Jump to the step before the mass changes','跳到质量改变前的最后一步');
  const after=t('Inspect the action 80 ms after the change','查看质量改变 80 毫秒后的动作');
  const overlay='<div class="mass-hud"><div class="mass-stats">'+
    [t('True mass','实际质量'),t('Estimate','质量估计'),t('Gain','增益')].map((label,i)=>
      '<div>'+label+'<output data-mass="'+i+'">—</output></div>').join('')+
    '</div><div class="mass-stats mass-info"><span></span><span></span><span></span></div></div>'+
    '<div class="mass-choice">'+[cases[1],cases[0]].map(c=>'<button data-example="'+c.seed+'" aria-label="'+
      t('Example','示例')+' #'+c.id+' · '+delta(c.mass)+'" title="'+t('Example','示例')+' #'+c.id+' · '+c.seed+'">'+delta(c.mass)+'</button>').join('')+'</div>'+
    '<div class="mass-command"><div><b>'+t('Motors','电机')+'</b><span>'+t('R','右')+'</span><span>'+t('L','左')+'</span></div>'+
    [t('Hip','髋'),t('Knee','膝'),t('Ankle','踝')].map(name=>'<div><small>'+name+'</small><i></i><i></i></div>').join('')+'</div>'+
    '<div class="mass-actions"><button title="'+controls+'" aria-label="'+controls+'" data-jump="before">'+t('Before','切换前')+
    '</button><button data-jump="after" aria-label="'+after+'" title="'+after+'">+80 ms</button>'+
    '<button data-jump="later" title="'+t('Inspect the action 400 ms after the change','查看质量改变 400 毫秒后的动作')+'">+400 ms</button>'+
    '<button aria-expanded="false" class="mass-compare">'+t('Compare','对比')+'</button></div>'+
    '<section hidden class="mass-results" aria-label="'+t('Same seed comparison','同种子对比')+'">'+
    '<header><b></b><button class="mass-close" aria-label="'+t('Close comparison','关闭对比')+'">×</button></header>'+
    '<div class="mass-grid"></div><div class="mass-run"><button>'+t('Run all four','运行四组')+'</button><span role="status"></span></div></section>';
  let q,outputs,info,motors,buttons,panel,details,selectSeed,run,compute,current,reports,waiting=false;
  let fileSelection=null;
  const measured=new Map();
  function render(){
    if(!current||!reports||details.hidden)return;
    const c=cases.find(c=>c.seed===current.seed);
    const [published,native]=reports[c.seed];
    const browser=measured.get(c.seed)||{};
    q('.mass-results header b').textContent='#'+c.id+' · '+c.seed+'  ·  '+delta(c.mass)+' '+t('at ','于 ')+(c.onset*.008).toFixed(3)+' s';
    const title=t('Steps / return','步数 / 累计奖励');
    const heading='<thead><tr><th>'+title+'</th><th>'+t('Published','原作者')+'</th><th>Mac</th><th>'+t('Browser','浏览器')+'</th></tr></thead>';
    const rows=list.map(([k,m])=>{
      const v=browser[m],result=v?[v.steps,v.score]:null;
      return '<tr'+(m===method?' class="mass-current"':'')+'><th>'+names[m]+'</th><td>'+score(published[0][m])+'</td><td>'+
        score(native[0][m])+'</td><td>'+score(result)+'</td></tr>';
    }).join('');
    const history=browser.adaptive?.history;
    const check=[-1,10,50,100,200,400].map(n=>{
      const value=history?.[c.onset+n]?.[0]??(method==='adaptive'?current.checkpoints[n]?.[0]:null);
      return '<tr><th>'+(n===-1?t('Before','切换前'):'+'+(n*8)+' ms')+'</th><td>'+factor(published[1][n]?.[0])+
        '</td><td>'+factor(native[1][n]?.[0])+'</td><td>'+factor(value)+'</td></tr>';
    }).join('');
    q('.mass-grid').innerHTML='<table>'+heading+'<tbody>'+rows+'</tbody></table>'+
      '<p>'+t('Adaptive estimate','自适应控制器估计值')+' · '+t('target ','目标 ')+factor(c.mass)+
      ' · σ '+c.sigma+'</p><table><tbody>'+check+'</tbody></table>'+
      '<p>'+t('Each run starts with the same pose and sensor noise. A fall ends the run. Contact dynamics can diverge across machines.',
        '四组共享相同的初始姿态和观测噪声，跌倒即终止。接触动力学的数值差异可能改变结果。')+'</p>';
    q('.mass-run span').textContent=waiting?t('Computing…','计算中…'):
      (list.every(([,m])=>browser[m])?t('Four local runs complete','本机四组已完成'):t('Compute on this device','在此设备上计算'));
    run.disabled=waiting;
  }
  function close(){
    details.hidden=true;
    q('.mass-compare').setAttribute('aria-expanded','false');
  }
  function mount(host,controller){
    panel=host;
    q=s=>panel.querySelector(s);
    outputs=panel.querySelectorAll('[data-mass]');
    info=panel.querySelectorAll('.mass-info span');
    motors=panel.querySelectorAll('.mass-command i');
    buttons=panel.querySelectorAll('.mass-choice button');
    selectSeed=q('.mass-case select');
    details=q('.mass-results');run=q('.mass-run button');
    compute=controller.compute;
    for(const el of buttons)el.onclick=()=>change(selectSeed,el.dataset.example);
    for(const el of panel.querySelectorAll('[data-jump]'))el.onclick=()=>compute('checkpoint',el.dataset.jump);
    selectSeed.addEventListener('change',close);
    for(const el of panel.querySelectorAll('.toggle,.step,.reset'))el.addEventListener('click',close);
    q('.mass-compare').onclick=()=>{
      if(!details.hidden){close();return}
      controller.pause();details.hidden=false;render();
      q('.mass-compare').setAttribute('aria-expanded','true');q('.mass-close').focus({preventScroll:true});
    };
    q('.mass-close').onclick=()=>{close();q('.mass-compare').focus({preventScroll:true})};
    details.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();q('.mass-close').click()}};
    run.onclick=()=>{if(!waiting&&current){waiting=true;compute('compare');render()}};
  }
  function paint(state){
    if(!state.mass)return;
    current=state.mass;
    if(state.massReports)reports=state.massReports;
    const m=current,c=cases.find(item=>item.seed===m.seed);
    if(selectSeed.dataset.seed!==String(m.seed)){
      selectSeed.dataset.seed=m.seed;
      selectSeed.title=t('Seed ','种子 ')+m.seed+' · σ '+c.sigma;
      for(const [i,opt] of Array.from(selectSeed.options).entries()){
        const item=cases[i];
        opt.label='#'+item.id+' '+delta(item.mass);
        opt.title=String(item.seed);
      }
    }
    const command=m.command||[0,0,0,0,0,0];
    for(const [i,el] of motors.entries()){
      const value=command[Math.floor(i/2)+(i%2)*3];
      el.style.setProperty('--motor',Math.abs(value)*.5*100+'%');
      el.classList.toggle('negative',value<0);
      el.title=value.toFixed(4);
    }
    for(const el of buttons)el.setAttribute('aria-pressed',String(Number(el.dataset.example)===m.seed));
    outputs[0].textContent=factor(m.ratio);
    outputs[1].textContent=factor(m.estimate?.[0]);
    outputs[2].textContent=method==='raw'||method==='threshold'?'—':factor(m.gain);
    info[0].textContent=delta(c.mass)+' @ '+(c.onset*.008).toFixed(3)+' s';
    info[1].textContent=m.estimate?'σ '+m.estimate[1].toFixed(4)+' · n '+m.estimate[2]:t('No estimate','未估计');
    info[2].textContent=m.active?(m.feedback||t('Active','已启用')):t('Base gait','基础步态');
    if(m.finished)measured.set(m.seed,{...measured.get(m.seed),[method]:{...m,history:measured.get(m.seed)?.[method]?.history}});
    if(!details.hidden)render();
  }
  function comparison(data){
    waiting=false;measured.set(data.seed,data.rows);render();
  }
  function originals(raw,scroller,task){
    const {code,initial,tree}=task.massFiles;
    const bar=document.createElement('label'),pick=document.createElement('select');
    pick.setAttribute('aria-label',t('Source file','源文件'));
    for(const key of Object.keys(code))pick.append(new Option(key,key));
    pick.value=fileSelection||initial;bar.className='mass-files';bar.append(pick);
    const body=raw.firstChild;
    raw.prepend(bar);
    function update(){
      const source=pick.value==='walker.py'?file:tree+pick.value;
      fileSelection=pick.value;
      body.textContent=code[pick.value];
      raw.querySelector('a').href=q('.original-link').href=source;
      scroller.scrollTop=0;
    }
    const copy=raw.querySelector('button');
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(body.textContent);copy.textContent=t('Copied','已复制')}
      catch{const range=document.createRange();range.selectNodeContents(body);getSelection().removeAllRanges();getSelection().addRange(range)}
    };
    pick.onchange=()=>{update();copy.textContent=t('Copy','复制')};
    update();
  }
  return {scene:'walker',rule:method,mass:true,head,bytes:'125 Hz',overlay,mount,paint,comparison,originals,
    note:t('The controller sees motion only. Mass and inertia change together. Jump to the switch or run all four controllers on the same start.',
      '控制器只看到运动状态。质量和惯量同时突变。可跳到切换前后，或对同一开局运行四组控制器。')};
}
