import {view} from '../program-view/view.js';
import {guide} from './guide.js';
import {warehouse} from './map.js';

export function mount(c){
  const {tr:t}=c,id='kori-mapf',params=new URLSearchParams(location.search);
  const top='<b>PP · SIPP</b><select class="mf-fleet" disabled aria-label="'+t('Scenario','场景')+'">'+
    '<option value="210">'+t('Warehouse','仓库')+' · 210</option><option value="340">'+t('Warehouse','仓库')+' · 340</option>'+
    '<option value="100">'+t('Grid','网格')+' · 100</option></select>'+
    '<select class="mf-rule" disabled aria-label="'+t('Priority','规划顺序')+'"><option value="risk">'+t('Risk first','风险优先')+'</option>'+
    '<option value="s_repair">'+t('Shortest first','短路程优先')+'</option><option value="volume">'+t('Volume','长路程组')+'</option></select>';
  const html='<div class="mf-map"><canvas aria-label="'+t('Robot routes. Tap a robot to follow it.','机器人路线，点选小车跟随。')+'"></canvas>'+
    '<span class="mf-clock"></span><button class="mf-mode"></button><output class="mf-tip"></output></div>'+
    '<div class="mf-row"><select class="mf-id" aria-label="'+t('Track robot','跟随车辆')+'"></select><output class="mf-info"></output>'+
    '<button class="mf-jump"></button></div><div class="mf-credit"><span class="mf-total"></span>'+
    '<span><a target="_blank" rel="noopener" href="https://www.movingai.com/benchmarks/mapf/index.html">Moving AI</a> · '+
    '<a target="_blank" rel="noopener" href="https://opendatacommons.org/licenses/by/1-0/">ODC BY</a></span></div>';
  const {rows,lines}=guide(t);
  view(c,{id,top,html,cycles:true,showInitial:true,followFiles:true,chunk:2048,seekChunk:256,
    link:'https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/methods/mapf',
    note:t('Robots reserve routes one at a time, then move together. Tap a robot or jump to a wait to see who needs the same cell.',
      '每辆车依次预约路线，然后一起出发。点选一辆车，或跳到让行时刻，查看谁需要同一格。'),
    traceNote:t('One cycle per robot, then one per tick. SIPP counters summarize each search. The traffic.js checks run on the returned paths.',
      '规划阶段每辆车一轮，通行阶段每个时刻一轮。SIPP 计数汇总一次搜索。traffic.js 逐步核对返回的路径。'),
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Loading the planner…','正在加载规划器…'),
    bind(a){
      const {$}=a,choose=$('.mf-id'),fleet=$('.mf-fleet'),rule=$('.mf-rule'),jump=$('.mf-jump'),mode=$('.mf-mode'),
        clock=$('.mf-clock'),info=$('.mf-info'),tip=$('.mf-tip'),total=$('.mf-total');
      let scene,event,record,jobs,files,chosen,overview=false,locked=false;
      const draw=warehouse($('.mf-map canvas'),pick,a.signal);
      const config=()=>({fleet:+fleet.value,priority:rule.value});
      function pick(i){
        if(!record)return;
        chosen=i;locked=true;overview=false;
        if(event?.t===undefined){
          const attempt=record.plan.attempts,index=record.plan.passes.at(-1).jobs.findIndex(j=>j.id===i);
          a.seekTo(e=>e.attempt===attempt&&e.index===index&&e.pos===15);
        }else paint(event,false);
      }
      fleet.onchange=rule.onchange=()=>a.start(config());
      choose.onchange=()=>pick(+choose.value);
      mode.onclick=()=>{
        if(event?.t===undefined){a.seekTo(e=>e.t===0&&e.pos===21);return}
        overview=!overview;paint(event,false);
      };
      jump.onclick=()=>{
        if(!record)return;
        const list=record.waits,now=event?.t??-1;
        const selected=list.findIndex(e=>e.t===now&&e.id===+choose.value);
        const next=selected>=0?list[(selected+1)%list.length]:list.find(e=>e.t>now)||list[0];
        if(!next)return;
        chosen=next.id;locked=true;overview=false;
        a.seekTo(e=>e.t===next.t&&e.pos===21);
      };
      function paint(e,animate){
        if(!scene)return;
        event=e;
        const plan=record?.plan,planning=e?.t===undefined,rank=e?.index??-1;
        let focus=chosen,route,conflict;
        mode.disabled=jump.disabled=choose.disabled=!record;
        if(planning){
          const pass=plan?.passes[(e?.attempt||1)-1],job=pass?.jobs[rank];
          focus=job?.id??pass?.order[0].id??0;
          if(job&&[13,15].includes(e.pos))route=job.route;
          const attempt=e?.attempt??1;
          clock.textContent=t('Attempt ','尝试 ')+attempt;
          mode.textContent=t('To traffic ↗','查看通行 ↗');
          tip.textContent=e?.solved?t('All routes reserved','全部预约完成'):e?.pos===14?t('Retry with #','重试时先排 #')+(focus+1):
            t('Planning ','规划 ')+Math.max(0,rank+1)+' / '+scene.n;
          info.textContent=job?t('Shortest ','最短 ')+job.distance+(route?' → '+(route.length-1):''):t('Priority order','安排顺序');
          total.textContent=e?.solved?t('Expanded ','扩展 ')+plan.expanded:scene.name.split('-')[0]+' · random '+scene.id;
        }else{
          const {t:k}=e,frame=record.frames[k];
          if(!locked){
            const waiting=record.waits.find(item=>item.t+3>=k);
            focus=waiting?.id??plan.paths.findIndex(p=>p.length===plan.makespan+1);
          }
          route=plan.paths[focus];
          conflict=record.waits.find(item=>item.id===focus&&item.t===k);
          clock.textContent=t('Tick ','时刻 ')+k+' / '+plan.makespan;
          mode.textContent=overview?t('Follow','跟随'):t('Overview','全景');
          tip.textContent=conflict?'#'+(focus+1)+t(' yields to #',' 让行给 #')+(conflict.other+1):
            k===plan.makespan?t('All parked','全部到达'):t('Waiting ','等待 ')+frame.waiting+'  ·  '+t('Arrived ','到达 ')+frame.parked;
          const state=k>=route.length-1?t('Parked','已到达'):k&&route[k]===route[k-1]?t('Waiting','等候'):t('Moving','行进');
          info.textContent=state+' · '+Math.min(k,route.length-1)+' / '+(route.length-1);
          total.textContent=t('Attempts ','尝试 ')+plan.attempts+' · '+t('Cost ','总代价 ')+plan.cost;
        }
        choose.value=focus;
        jump.textContent=t('Next wait ↗','下次让行 ↗');
        draw({scene,event:e,plan,focus,route,conflict,rank,planning,overview,
          ms:animate&&a.playing()&&!e?.last?(e?.delay||0)/Number($('.speed select').value)*.9:0});
      }
      return {
        files:info=>files=info.files,
        ready(data){
          jobs=data.jobs;
          for(const [node,key] of [[fleet,'fleet'],[rule,'priority']]){
            node.disabled=false;
            if([...node.options].some(o=>o.value===params.get(key)))node.value=params.get(key);
          }
          return config();
        },
        program(cfg){
          scene=jobs[cfg.fleet];record=null;locked=overview=false;chosen=0;
          choose.replaceChildren(...scene.pairs.map((_,i)=>new Option('#'+(i+1),String(i))));
          return {size:'C++ · Wasm',file:'pp.cpp',lines};
        },
        sourceLine:pos=>rows[pos-1][0],
        statement:(pos,path)=>files[path].text.split('\n')[rows[pos-1][0]-1].trim(),
        received(e){if(e.record)record=e.record},
        value:e=>e.value,paint:e=>paint(e,true)
      };
    }
  });
}
