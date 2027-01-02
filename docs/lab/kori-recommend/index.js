import {view} from '../program-view/view.js?v=line2';
import {policies,worlds} from './engine.js';
import {guide,ids} from './guide.js';
import {cards} from './cards.js';

const code='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/recommend/';
const abc=i=>'ABC'[i],pct=x=>(100*x).toFixed(2)+'%',triple=v=>v.map(pct).join(' · ');
const options=(values,labels=values)=>values.map((v,i)=>'<option value="'+v+'">'+labels[i]+'</option>').join('');
export function mount(context){
  const {tr:t}=context;
  view(context,{
    id:'kori-recommend',style:new URL('./style.css',import.meta.url),link:code+'run.cpp',
    top:'<span class="kr-title"></span><select class="kr-policy" aria-label="'+t('Policy','策略')+'">'+options(policies)+'</select>'+
      '<select class="kr-world" aria-label="'+t('Preference change','偏好变化')+'">'+options(worlds,[t('Stable','无变化'),t('Favorite fades','热门降温'),t('New favorite','冷门逆袭')])+'</select>',
    html:'<div class="kr-wrap"><div class="kr-config"><select class="kr-seed" aria-label="'+t('Stream','模拟流')+'">'+
      options(Array.from({length:512},(_,i)=>61000+i),Array.from({length:512},(_,i)=>t('Seed ','种子 ')+(61000+i)))+'</select>'+
      '<label><input type="checkbox" class="kr-cold">'+t('Cold start','冷启动')+'</label><label><input type="checkbox" class="kr-lines">'+t('By line','逐行')+'</label>'+
      '<output class="kr-num"></output></div><div class="kr-forecast"></div><div class="kr-grid">'+cards(t)+'</div>'+
      '<div class="kr-feedback"><div><b class="kr-action"></b><div class="kr-update"></div></div><button class="kr-flip"></button></div>'+
      '<div class="kr-summary"><div class="kr-clicks"></div><div class="kr-side"></div></div>'+
      '<div class="kr-jumps">'+[t('Change','偏好变化'),t('First exposure','首次展示'),t('New default','新首选')].map(x=>'<button>'+x+'</button>').join('')+'</div></div>',
    loading:t('Loading synthetic feeds…','正在载入模拟推荐流…'),
    note:t('Kori · Each simulated feed has 3,072 turns. The policy sees only clicks or skips on the card it shows. The true rates are for you. Cold start skips the 1,536 warm-up views. Flipping one response lets you compare against the unedited run.',
    'Kori · 每组模拟 3,072 次推荐。策略只知道展示的卡片有没有被点击，真实概率仅供你查看。冷启动会跳过 1,536 次预热展示。反转一次反馈后，可与未改动的同一策略比较。'),
    traceNote:t('One cycle is one recommendation. The trace groups the executed C++ branches. The clicked topic, user feedback and updated default are saved in one character.',
      '一轮对应一次推荐。跟踪按实际执行的 C++ 分支分组。程序用一个字符保存展示项、点击反馈和更新后的首选。'),
    worker:new URL('./worker.js',import.meta.url),cycles:true,showInitial:true,cyclesPerFrame:12,delay:37,chunk:1536,seekChunk:600,
    bind:actions=>bind(context,actions)
  });
}
function bind(context,{$,all,t,start,seekTo,signal}){
  $('.kr-title').replaceWith(context.onlinePicker('kori-recommend'));
  const narrow=matchMedia('(max-width: 460px)');
  const picker=$('.online-picker'),longName=picker.options[0].text;
  function labels(){
    picker.options[0].text=narrow.matches?t('Feed','推荐'):longName;
    const names=narrow.matches?[t('Stable','无变化'),t('Decline','热门降温'),t('Rise','冷门逆袭')]:
      [t('Stable','无变化'),t('Favorite fades','热门降温'),t('New favorite','冷门逆袭')];
    Array.from($('.kr-world').options).forEach((o,i)=>o.text=names[i]);
  }
  labels();narrow.addEventListener('change',labels,{signal});
  const params=new URLSearchParams(location.search);
  const seed=$('.kr-seed'),policy=$('.kr-policy'),world=$('.kr-world'),cold=$('.kr-cold'),lines=$('.kr-lines');
  const pick=(el,key,fallback)=>el.value=[...el.options].some(o=>o.value===params.get(key))?params.get(key):fallback;
  pick(seed,'recSeed','61000');pick(policy,'recPolicy','Follow');pick(world,'recWorld','hidden');
  cold.checked=params.get('recCold')==='1';
  const valid=x=>Number.isInteger(+x)&&+x>0&&+x<=3072?+x:0;
  const jumps=[...all('.kr-jumps button')],faces=[...all('.kr-card')],flipButton=$('.kr-flip');
  const config=flip=>({seed:+seed.value,policy:policy.value,world:world.value,cold:cold.checked,flip});
  const cue=name=>e=>e.cycleEnd&&e.cycle===e.frame[({change:'change',probe:'probed',switch:'switched'})[name]];
  const round=n=>e=>e.cycleEnd&&e.cycle===n;
  const files={},table=guide(t);
  let current=null,flip=valid(params.get('recFlip')),rows=[];
  function restart(next=0,seek=0){
    const url=new URL(location.href);
    flip=next;
    for(const [key,x] of Object.entries({Seed:seed.value,Policy:policy.value,World:world.value,Cold:+cold.checked,Flip:flip,Step:seek,Cue:0})){
      if(x)url.searchParams.set('rec'+key,x);else url.searchParams.delete('rec'+key);
    }
    history.replaceState(history.state,'',url);
    start(config(flip),!seek);
    if(seek)seekTo(round(seek));
  }
  jumps[1].title=t('First time the changed card appears after the shift','偏好变化后，第一次展示发生变化的卡片');
  jumps[2].title=t('First turn ending with a better default after the shift','偏好变化后，第一次以更好的首选结束的轮次');
  for(const x of [seed,world,cold,policy])x.onchange=()=>restart();
  jumps.forEach((b,i)=>b.onclick=()=>seekTo(cue(['change','probe','switch'][i])));
  flipButton.onclick=()=>{if(current)restart(flip?0:current.cycle,flip||current.cycle)};
  const write=(key,s)=>$('.kr-'+key).textContent=s;
  const clicked=r=>r?t('clicked','已点击'):t('skipped','已跳过');
  function paint(e,c){
    current=e;
    const f=e?.frame,id=e?.id||0,n=e?.cycle||0,shown=id>=11,seen=id>=12,updated=id>=16;
    const hidden=c.world==='hidden',steady=c.world==='stable';
    for(const b of jumps)b.disabled=!e||steady;
    flipButton.disabled=!seen&&!flip;
    write('flip',flip?t('Undo #','撤销 #')+flip:t('Flip response','反转反馈'));
    write('num',n+' / 3072');
    if(!e){
      for(const name of ['action','update','forecast','clicks','side'])write(name,'—');
      for(const card of faces){card.className='kr-card';for(const out of card.querySelectorAll('output,span'))out.textContent=''}
      return;
    }
    const {old,up,change,a,r}=f,changed=n>=change;
    const target=hidden?up:old;
    write('forecast',steady?t('Preferences stay the same for all 3,072 turns.','3,072 轮中偏好保持不变。'):
      (changed?t('Since #','从第 '):t('At #','将在第 '))+change+t(' · ',' 轮起 · ')+abc(target)+(hidden?t(' rises from 30% to 70%',' 从 30% 涨到 70%'):t(' falls from 50% to 10%',' 从 50% 降到 10%')));
    for(const [i,card] of faces.entries()){
      const selected=shown&&i===a;
      card.classList.toggle('kr-shown',selected);
      card.querySelector('span').textContent=selected?(seen?(r?'✓ ':'× ')+clicked(r):t('Shown','已展示')):'';
      const [estimate,truth]=card.querySelectorAll('output');
      estimate.textContent=pct((updated?f.after:f.before)[i]);
      const shifted=!steady&&changed&&i===target;
      truth.textContent=(shifted?hidden?70:10:i===old?50:30)+'%';
      truth.classList.toggle('kr-changed',shifted);
    }
    const action=shown?(a===f.g?t('Default ','首选 '):t('Test ','试探 '))+abc(a):t('Choosing from A, B and C','正在从 A、B、C 中选择');
    write('action',action+(seen?' · '+clicked(r)+(flip===n?t(' (flipped)','（已反转）'):''):''));
    write('update',updated?abc(a)+' '+pct(f.before[a])+' → '+pct(f.after[a])+(id===19?t(' · Next default ',' · 下一首选 ')+abc(f.next):''):
      seen?c.policy==='Freeze'?t('Estimates frozen','估计固定不变'):t('Updating the estimates…','正在更新估计…'):t('Current default ','当前首选 ')+abc(f.g));
    write('clicks',c.policy+' · '+(f.clicks+(seen?r:0))+t(' clicks',' 次点击'));
    write('side',(flip?t('Original','未改动'):f.peer)+' · '+(f.side+(seen?f.peerClick:0))+t(' clicks',' 次点击')+(shown?' · '+abc(f.peerAction):''));
    if(e.last&&!steady&&(!f.probed||!f.switched))write('update',!f.probed?t('Never tried the changed topic.','变化后未试过该项。'):t('No switch to a better default.','未换到更好的首选。'));
    if(flip&&e.last)write('update',t('Choices changed on ','有 ')+f.differences+t(' turns.',' 轮展示项不同。'));
  }
  return {
    files(info){
      Object.assign(files,info.files);
      return Object.fromEntries(Object.entries(files).map(([key,text])=>[key,{title:key,text,link:code+key}]));
    },
    program(c){
      rows=ids(c.policy).map(i=>table[i]);
      return {size:c.policy,file:'run.cpp',lines:rows.map(([file,,name,note],i)=>[i+1,name,note,file])};
    },
    sourceLine(i){return rows[i-1][1]},
    statement(i,key){return files[key].split('\n')[rows[i-1][1]-1].trim()},
    ready(){return config(flip)},
    byLine(){return lines.checked},
    delay(){return lines.checked?390:0},
    landmark(){
      const point=params.get('recCue'),step=valid(params.get('recStep'));
      if(point==='end')return e=>e.last;
      if(['change','probe','switch'].includes(point))return cue(point);
      return step?round(step):null;
    },
    value({id,cycle,frame:f}){
      switch(id){
        case 3:return (cycle-1)%192+1+' / 192';
        case 5:case 7:return abc(f.candidate);
        case 6:return f.spent+' / 8';
        case 11:return 'a = '+abc(f.a)+' · g = '+abc(f.g);
        case 12:return f.roll+' → '+clicked(f.r)+(flip===cycle?t(' (flipped)','（已反转）'):'');
        case 13:return t('Hold','不更新');
        case 14:return triple(f.posterior);
        case 15:return pct(f.posterior[0]/4096);
        case 16:return triple(f.after);
        case 17:return triple(f.nextValue);
        case 18:return abc(f.next);
        case 19:return (f.r*9+f.a*3+f.next).toString(18).toUpperCase()+' · '+abc(f.next);
        default:return abc(f.a);
      }
    },paint
  };
}
