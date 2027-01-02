import {view} from '../program-view/view.js?v=line2';
import {guide,line,outcome,value} from './guide.js';
import {scene} from './scene.js';
import {seeds} from './files.js';

const id='olympics',names=['C321','A436'];
const link='https://github.com/ZaclingChang/Heuristic-Olympics/blob/bd4a1040b128849f55e93d8064da3abf6da20858/docs/sprint.md';
const opt=(s,label)=>'<option value="'+s+'">'+label+'</option>';
const num=x=>x==null?'—':x.toFixed(5);

function parameters(src){
  const data=src.text.split('\n');
  const parse=k=>JSON.parse(data.find(s=>s.startsWith(k+' = ')).split(' = ')[1]);
  return {base:parse('BASE'),target:parse('P'),ramp:data.some(s=>s.startsWith('RAMP = '))?parse('RAMP'):[65,75],
    keys:data[27].trim().split(' = ')[0].split(', '),extra:parse('EXTRA')[0]};
}

export function mount(c){
  const {tr:t}=c;
  const top='<span class="olym-title">G1 sprint</span><select disabled class="olym-seed" aria-label="'+t('Starting condition','起跑条件')+'">'+
    seeds.map((s,i)=>opt(s,(i?'#'+i:t('Dev','开发'))+' · '+s)).join('')+'</select>';
  const html='<div class="olym-arena"><canvas class="olym-venue" aria-label="'+t('Two G1 programs on the same 25 m start','两台 G1 在相同起跑条件下进行 25 米短跑')+'"></canvas>'+
    '<output class="olym-clock"></output><select disabled class="olym-view" aria-label="'+t('Camera','视角')+'">'+
    opt('follow',t('Follow','跟随'))+opt('rear',t('Chase','后方'))+opt('side',t('Side','侧面'))+opt('top',t('Above','俯视'))+
    '</select><button disabled class="olym-home" aria-label="'+t('Reset camera','重置相机')+'">⌖</button>'+
    names.map((x,i)=>'<span hidden class="olym-chip" data-side="'+i+'">'+x+'</span>').join('')+
    '<section hidden class="olym-panel"><header><strong></strong><button aria-label="'+t('Close','关闭')+'">×</button></header><p></p><pre></pre></section></div>'+
    '<div class="olym-scores">'+names.map((x,i)=>'<button disabled class="olym-runner" data-side="'+i+'" title="'+t('Rerun and follow ','重新运行并跟踪 ')+x+'">'+
      '<strong>'+x+'</strong><span>'+t(i?'Earlier':'Revised',i?'早期版':'改进版')+'</span><output>—</output><small>—</small></button>').join('')+'</div>'+
    '<div class="olym-actions"><output></output><button disabled class="olym-gait">'+t('Gaits','步态')+'</button><button disabled class="olym-joints">'+
    t('Joints','关节')+'</button><label><input type="checkbox">'+t('By line','逐行')+'</label></div>';
  view(c,{id,link,top,html,cycles:true,cyclesPerFrame:1,delay:13,showInitial:true,followFiles:false,
    chunk:480,seekChunk:160,worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Loading both G1 programs, Python and MuJoCo 4.1…','正在加载两套 G1 程序、Python 和 MuJoCo 4.1…'),
    note:t('The two G1s run in separate simulations with identical starts. On seed 62055, watch the earlier runner’s right knee near 7 m. Try #7 to see the revised runner leave its lane.',
      '两台 G1 在独立仿真中从相同条件起跑。开发种子 62055 下，留意早期版在 7 米处的右膝。换到第 7 组，观察改进版为何出界。'),
    traceNote:t('Each Python policy runs at 50 Hz. The judge checks every 2 ms. Select a runner to follow its calls in a new race. Step through both programs or inspect the 43 outputs in Joints.',
      '每个 Python 策略以 50 Hz 运行，裁判每 2 毫秒检查一次。选一名选手重新比赛并跟踪其调用。可逐行查看双方程序，或点「关节」查看 43 个输出。'),
    bind(a){
      const {$,all,signal,bench}=a;
      const seed=$('.olym-seed'),camera=$('.olym-view'),clock=$('.olym-clock'),slow=$('.olym-actions input');
      const cards=all('.olym-runner'),panel=$('.olym-panel'),gaits=$('.olym-gait'),joints=$('.olym-joints');
      const indicators=$('.olym-actions output'),size=$('.program-size');
      let files,configs,rig,actuatorNames,focus=0,current=null,pane='';
      const reset=()=>a.start({seed:+seed.value,focus});
      seed.onchange=reset;
      camera.onchange=()=>rig.set(camera.value);
      $('.olym-home').onclick=()=>rig.set(camera.value);
      cards.forEach((b,i)=>b.onclick=()=>{focus=i;reset()});
      function inspect(){
        if(!current||!pane)return;
        const {i,tick,key,lanes}=current,cfg=configs[i],status=lanes[i];
        const blend=key>=2?tick.data.blend:status.blend??0;
        const label=$('.olym-panel strong'),desc=$('.olym-panel p');
        let body;
        if(pane==='gait'){
          label.textContent=names[i]+' · '+t('Launch → cruise','起跑 → 巡航')+' · '+(blend*100).toFixed(1)+'%';
          desc.textContent=t('Start + duration in ticks','过渡起点和时长，单位为拍')+'  '+cfg.ramp.map(num).join(' + ')+'    EXTRA '+num(cfg.extra);
          body='         BASE          P     '+t('Current','当前值')+'\n'+cfg.keys.map((k,j)=>{
            const lo=cfg.base[j],hi=cfg.target[j];
            return k.padEnd(4)+[lo,hi,lo+blend*(hi-lo)].map(v=>num(v).padStart(11)).join('');
          }).join('\n');
        }else{
          label.textContent=names[i]+' · '+t('43 joint targets','43 个关节目标角');
          const fresh=key>=15;
          desc.textContent=t('Actuator targets in radians','电机目标角，单位为弧度')+' · '+(fresh?t('This tick','本拍'):t('Last command','上一拍'));
          const u=fresh?tick.ctrl:status.ctrl;
          body=actuatorNames.map((k,j)=>String(j).padStart(2)+'  '+k.padEnd(31)+num(u?.[j]).padStart(10)).join('\n');
        }
        $('.olym-panel pre').textContent=body;
      }
      function toggle(next=''){
        pane=next===pane?'':next;
        if(pane)a.pause();
        panel.hidden=!pane;
        gaits.setAttribute('aria-expanded',String(pane==='gait'));
        joints.setAttribute('aria-expanded',String(pane==='joint'));
        $('.olym-panel pre').scrollTop=0;
        inspect();
      }
      $('.olym-panel button').onclick=()=>toggle();
      gaits.onclick=()=>toggle('gait');joints.onclick=()=>toggle('joint');
      function paint(e){
        if(!e)return;
        current=e;
        const {lanes,i,key,tick}=e;
        const latest=Math.max(...lanes.map(x=>x.status.t)),gun=lanes[0].status.gun;
        const elapsed=latest>=gun?(latest-gun).toFixed(3)+' s':t('Set','准备');
        const first=lanes.filter(o=>o.status.valid).sort((l,r)=>l.status.judge-r.status.judge)[0];
        clock.textContent=lanes.every(l=>l.status.done)&&first?
          '25 m · '+names[lanes.indexOf(first)]+' '+first.status.judge.toFixed(4)+' s':'25 m  ·  '+elapsed;
        bench.dataset.runner=names[i];
        size.textContent=names[i]+' · 50 Hz';
        for(const [j,card] of cards.entries()){
          const s=lanes[j].status,dist=s.mark!==null?25:Math.max(0,s.x);
          card.dataset.result=s.valid?'finish':s.done?'foul':'running';
          card.setAttribute('aria-pressed',String(j===focus));
          card.querySelector('output').textContent=outcome(s,t);
          card.querySelector('small').textContent=dist.toFixed(2)+' m';
          card.style.setProperty('--done',Math.min(100,4*dist)+'%');
        }
        const blend=key>=2?tick.data.blend:lanes[i].blend??0;
        indicators.textContent=names[i]+' · '+t('Cruise ','巡航 ')+(blend*100).toFixed(0)+'%';
        indicators.title='μ '+lanes[i].status.friction.toFixed(5)+' · '+t('Gun','发枪')+' '+gun.toFixed(4)+' s';
        rig.render(lanes);inspect();
      }
      return {
        files:info=>files=info.files,
        ready(info){
          configs=names.map(n=>parameters(files[n+'.py']));
          actuatorNames=info.scene.actuators;
          rig=scene($('.olym-venue'),info.scene,signal,all('.olym-chip'));
          [...cards,seed,camera,$('.olym-home'),gaits,joints].forEach(x=>x.disabled=false);
          return {seed:+seed.value,focus};
        },
        byLine:()=>slow.checked,delay:()=>slow.checked?170:0,
        program(config){
          current=null;toggle();
          return {file:names[config.focus]+'.py',size:names[config.focus]+' · 50 Hz',lines:guide(t)};
        },
        sourceLine:line,
        statement(pos,file){return files[file].text.split('\n')[line(pos)-1].trim()},
        value:e=>value(e,t),paint
      };
    }
  });
}
