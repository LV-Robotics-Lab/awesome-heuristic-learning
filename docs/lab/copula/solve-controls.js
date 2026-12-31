import {cases} from '../solve/cases.js';
import {faces,palette} from './face-grid.js';

export function solveControls({options,t,q,view,el,button,change,select,send}){
  const {seed,depth,layout,mix,start,fault}=options;
  const faults={
    blind:t('Fixed pickup','固定抓取点'),wrist:t('Locked wrist','锁定手腕'),open:t('Open gripper','夹爪不闭合')
  };
  const drop=select(t('Six-face trial','六面魔方试验'),'layout',{},layout,layout=>
    change({layout,seed:null,depth:null,mix:null,pose:null}));
  function trial(c){
    const tag='#'+c.layout+' · ';
    if(c.fault)return tag+faults[c.fault];
    if(c.moves){
      if(c.depth===1)return tag+c.moves[0];
      return tag+c.start.map((x,i)=>(x>0?'+':'')+Math.round(x*(i===2?180/Math.PI:1000))).join(' ')+'°';
    }
    return tag+(c.mix?t('Mix + solve','打乱再复原'):t('Solve','复原'))+' · '+c.depth;
  }
  if(!layout)drop.add(new Option(t('Custom','自定')+' · '+seed,'0'));
  for(const [label,from,end] of [
    [t('Scrambles','多步打乱'),27,50],
    [t('One turn per start','单步复原'),1,18],
    [t('X, Y (mm) and yaw','横纵位移（毫米）与偏航角'),19,26],
    [t('Expected failures','预期失败对照'),51,53]
  ]){
    const group=el('optgroup');group.label=label;
    for(const row of cases.slice(from-1,end)){
      const item=new Option(trial(row),row.layout);
      item.title=t('Seed ','种子 ')+row.seed;
      group.append(item);
    }
    drop.append(group);
  }
  drop.value=String(layout);
  drop.title=trial(options)+' · '+t('seed ','种子 ')+seed;
  q('.program-size').textContent=t('6 faces','六面');
  q('.bench').classList.add('six-face');
  q('.blurb').textContent=(fault?t('Fault test. ','故障对照。')+faults[fault]+'. ':
    mix?t('The arms scramble the cube and set it down. ','双臂先打乱魔方，再将它放下。'):
      t('The cube starts scrambled. ','魔方起初已被打乱。'))+
    t('Search uses the 54 sticker colors. The arms use measured poses and joint feedback. This experiment is separate from the 5,081 B policy.',
      '搜索程序读取 54 个色块。双臂根据实测位姿和关节反馈转动魔方。本实验单独计分，不计入 5,081 字节的五项任务。');
  const overlay=el('div','table-actions'),info=el('span','table-status');
  const finish=button('piper-finish',t('Finish','跑完'),()=>send('finish'));
  const jump=button('piper-turn',t('First turn','首转'),()=>send('checkpoint'));
  finish.title=t('Run to end','运行到结束');
  jump.title=t('Pause at the first twist','暂停在第一次转面时');
  let wide=false;
  const overview=button('piper-overview',t('Wide','全景'),()=>{
    wide=!wide;
    overview.textContent=wide?t('Detail','近景'):t('Wide','全景');
    view.dispatchEvent(new CustomEvent('piper-camera',{detail:wide?'overview':'detail'}));
  });

  // The unfolded net stays in the original frame during whole-cube rolls.
  // Its colors change once for each accepted move, independently of the camera.
  const net=el('div','cube-net');
  net.setAttribute('role','img');
  net.title=t('Last accepted sticker layout. From left to right, L F R B. U is above F and D is below it.',
    '上次通过判定的色块布局。横排从左到右为左、前、右、后，上下两块为顶面和底面。');
  const tiles=[],panels=[];
  for(const name of faces){
    const side=el('span');
    side.style.gridArea=name;panels.push(side);
    for(let n=0;n<9;n++){
      const tile=el('i');tiles.push(tile);side.append(tile);
    }
    net.append(side);
  }

  const sheet=el('section','table-sheet solve-sheet');
  sheet.hidden=true;
  const edit=button('piper-edit-start',t('Setup','设置'),()=>{
    send('pause');sheet.hidden=false;sheet.scrollTop=0;close.focus({preventScroll:true});
  });
  function hide(){
    if(sheet.hidden)return;
    sheet.hidden=true;edit.focus({preventScroll:true});
  }
  const close=button('sheet-close',t('Back','返回'),hide);
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide()}};
  sheet.append(close,el('h3','',t('Set up a scramble','自定打乱方式')));
  const form=el('form');
  function field(title,node){
    const label=el('label','',title);
    label.append(node);form.append(label);
    return node;
  }
  function pick(title,choices,key){
    const node=field(title,el('select'));
    for(const [k,v] of choices)node.add(new Option(v,k));
    node.value=String(key);return node;
  }
  const task=pick(t('Start','开局'),[
    [0,t('Already scrambled','从打乱状态复原')],[1,t('Arms scramble first','双臂先打乱')]
  ],Number(mix));
  const size=pick(t('Turns','打乱步数'),[3,5,8].map(n=>[n,n]),depth===1?3:depth);
  function numeric(title,value,min,max,step=1){
    const node=field(title,el('input'));
    Object.assign(node,{type:'number',min,max,step,required:true,value});return node;
  }
  const word=numeric(t('Seed','种子'),seed,0,4294967295);
  word.inputMode='numeric';
  const pin=el('input');
  pin.type='checkbox';pin.checked=!!start;
  const lock=el('label','solve-pin',t('Set pickup pose','指定初始位姿'));
  lock.prepend(pin);form.append(lock);
  const xyz=['X (mm)','Y (mm)',t('Yaw (°)','偏航角 (°)')].map((label,i)=>{
    const max=i===2?6:25,factor=i===2?180/Math.PI:1000;
    const node=numeric(label,Number(((start?.[i]||0)*factor).toFixed(4)),-max,max,'any');
    return node;
  });
  pin.onchange=()=>xyz.forEach(node=>node.disabled=!pin.checked);
  pin.onchange();
  const go=el('button','piper-apply',t('Run custom trial','运行自定试验'));go.type='submit';
  form.append(go);
  form.onsubmit=e=>{
    e.preventDefault();
    const pose=pin.checked?xyz.map((v,i)=>v.valueAsNumber*(i===2?Math.PI/180:.001)).join(','):null;
    change({layout:0,seed:word.valueAsNumber,depth:size.value,mix:task.value,pose});
  };
  sheet.append(form,el('p','',
    t('The small map shows the last accepted turn. Each twist needs four loaded fingertips. Both grippers must release before the final check. The three fault tests are only available in the trial menu.',
      '展开图在四个指尖均受力且转动达标后更新。结束时两个夹爪必须松开。三种故障对照可从上方试验菜单选择。')));
  overlay.append(finish,jump,edit,overview);
  let prior,layer;
  function paint(s){
    if(s.reset)hide();
    finish.hidden=!!s.done;
    jump.hidden=!!s.done||s.progress>0||s.phase==='turn'||s.phase==='check';
    if(s.stickers&&prior!==s.stickers){
      prior=s.stickers;
      tiles.forEach((tile,i)=>tile.style.backgroundColor=palette[prior[i]]);
      net.setAttribute('aria-label',t('Confirmed faces ','已确认贴面 ')+[...faces].map((f,i)=>f+' '+prior.slice(9*i,9*i+9)).join(', '));
      net.dataset.stickers=prior;
    }
    if(layer!==s.active){
      layer=s.active;
      panels.forEach((node,i)=>node.classList.toggle('twisting',i===layer));
    }
    const action=!s.mixed?t('Mix','打乱'):t('Solve','复原');
    const phase=s.phaseName||s.phase;
    info.textContent=s.score?s.score.passed?t('Solved and released','已复原并松爪'):
      (fault?faults[fault]+' · ':'')+t('Failed','未通过'):
      [action,s.move,phase].filter(Boolean).join(' · ');
    info.title=s.score?.reason||'';
    info.classList.toggle('miss',s.score?.passed===false);
    info.classList.toggle('piper-moving',!s.score);
    net.dataset.turn=String(s.progress);
  }
  // Keep each file copyable byte for byte. Loading another source does
  // not restart the trial or alter the recorded trace.
  function originals(raw,scroller,program,render,signal){
    if(scroller.querySelector('.cube-source'))return;
    const source=el('div','cube-source');
    const pick=el('select');
    pick.setAttribute('aria-label',t('Source file','源文件'));
    for(const file of ['solve-cell.js','facelets.js','cube-policy.js','starts.js','challenge.js'])
      pick.add(new Option(file,file));
    const notice=el('span');
    notice.setAttribute('role','status');source.append(pick,notice);raw.before(source);
    pick.onchange=async()=>{
      pick.disabled=true;notice.textContent=t('Verifying…','正在核对…');
      try{
        const {original}=await import('../solve/index.js');
        const data=await original(pick.value,signal);
        if(signal.aborted)return;
        Object.assign(program,data);render();scroller.scrollTop=0;
        notice.textContent='';
      }catch{
        if(signal.aborted)return;
        pick.value=program.source.split('/').at(-1);
        notice.textContent=t('Could not verify this file.','无法核对这个文件。');
      }finally{pick.disabled=false}
    };
  }
  return {mount(){view.append(overlay,net,info,sheet)},paint,hide,originals};
}
