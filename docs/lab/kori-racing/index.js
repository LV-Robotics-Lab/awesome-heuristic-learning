import {view,tag} from '../program-view/view.js';
import {guide} from './guide.js';
import {scene} from './scene.js';
import {seeds} from './seeds.js';
const id='kori-racing';
const source='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/racing/driver.py';
const fixed=(x,n=1)=>x==null?'—':x.toFixed(n);
function fmt(x){
  if(Array.isArray(x)||ArrayBuffer.isView(x))return '['+Array.from(x,fmt).join(', ')+']';
  if(typeof x==='number')return String(+x.toFixed(4));
  return String(x);
}
export function mount(c){
  const {tr:t}=c,{lines,sourceLine}=guide(t);
  const top='<span class="kr-menu"></span><select class="kr-track" disabled aria-label="'+t('Track seed','赛道种子')+'"></select>'+
    '<button class="kr-map" disabled>'+t('Map','全图')+'</button>';
  const html='<div class="kr-scene"><canvas class="kr-car" aria-label="CarRacing-v3"></canvas><canvas class="kr-layer"></canvas>'+
    '<aside class="kr-trace"><button class="kr-bend" disabled>'+t('First turn','首个弯道')+'</button>'+
    '<button class="kr-slow" aria-pressed="false" disabled>'+t('Slow trace','慢速逐行')+'</button></aside>'+
    '<div class="kr-time"></div><div class="kr-stat"></div>'+
    '<div class="kr-scan"><output></output><canvas width="96" height="1"></canvas></div></div>'+
    '<div class="kr-data">'+[t('Speed','车速'),t('Target','目标'),t('Clear rows','畅通行数'),t('Steer','转向'),t('Gas','油门'),t('Brake','制动')].map(title=>
      '<span>'+title+'<output>—</output></span>').join('')+'</div>'+
    '<div class="kr-modes">'+[t('Fixed','定速'),t('Adaptive','自适应')].map((label,i)=>
      '<button disabled data-v="'+(4*i)+'"><b>V'+(4*i)+' · '+label+'</b><output></output></button>').join('')+'</div>';
  view(c,{id,top,html,link:source,showInitial:true,cycles:true,delay:20,chunk:3200,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    seekChunk:960,loading:t('Starting Box2D…','正在启动 Box2D…'),
    note:t('Try First turn to see how the driver picks a lane from row 54. V4 checks four columns ahead to adjust its speed. Switch to V0 for a fixed target on the same track.',
      '点「首个弯道」看驾驶程序如何从第 54 行像素选择路线。V4 还扫描前方四列来调速。切到 V0，在同一条赛道对比固定目标速度。'),
    traceNote:t('Each cycle reads one camera frame and advances four wheels and the hull by 20 ms. Live trace shows the browser port. Original opens the published Python.',
      '每轮读取一帧相机输入，再推进四轮和车身 20 毫秒。逐行执行展示浏览器移植代码，原始代码可读作者的 Python。'),
    bind(a){
      const {$,all}=a;
      $('.kr-menu').replaceWith(c.drivePicker(id));
      const params=new URLSearchParams(location.search),track=$('.kr-track'),map=$('.kr-map'),buttons=all('.kr-modes button'),
        outputs=all('.kr-data output'),time=$('.kr-time'),stat=$('.kr-stat'),scan=$('.kr-scan output'),
        bend=$('.kr-bend'),slow=$('.kr-slow'),sensor=$('.kr-scan canvas'),pixel=sensor.getContext('2d');
      bend.title=t('Pause at |steering| ≥ 0.16 from decision 45 onward','从第 45 步起，在首次转向幅度 ≥ 0.16 时暂停');
      slow.title=t('Play one operation at a time instead of one whole decision','每次推进一个实际计算步骤');
      sensor.title=t('Red and green camera values from the 96 columns of row 54','相机第 54 行中 96 列像素的红、绿通道');
      sensor.setAttribute('aria-label',sensor.title);
      const row=pixel.createImageData(96,1);
      let lastPixels=null;
      function paintRow(pixels){
        if(lastPixels===pixels)return;
        lastPixels=pixels;
        for(let i=0;i<96;i++){
          row.data[4*i]=pixels[i*2];row.data[4*i+1]=pixels[i*2+1];row.data[4*i+3]=255;
        }
        pixel.putImageData(row,0,0);
      }
      const drawing=scene($('.kr-car'),$('.kr-layer'),a.signal);
      const results=new Map(),frames=[];
      let files,v=params.get('raceMode')==='0'?0:4,world,frame;
      for(const [list,label] of [[seeds.slice(0,24),t('24 paired tracks','24 条配对赛道')],[seeds.slice(24),t('76 extra · V4','76 条扩展赛道 · V4')]]){
        const group=tag(track,'optgroup');group.label=label;
        for(const k of list)group.append(new Option('#'+k,k));
      }
      if(seeds.includes(+params.get('raceSeed')))track.value=params.get('raceSeed');
      const cfg=()=>({seed:+track.value,v:track.selectedIndex>=24?4:v});
      function run(){
        const next=cfg(),url=new URL(location.href);
        url.searchParams.set('raceSeed',next.seed);
        url.searchParams.set('raceMode',next.v);
        history.replaceState(history.state,'',url);
        a.start(next);
      }
      track.onchange=run;
      const slowMode=()=>slow.getAttribute('aria-pressed')==='true';
      slow.onclick=()=>slow.setAttribute('aria-pressed',String(!slowMode()));
      bend.onclick=()=>{
        if(drawing.isMap())map.click();
        a.seekTo(e=>e.cycle>=45&&e.pos===5&&Math.abs(e.observed)>=.16);
      };
      map.onclick=()=>{map.textContent=drawing.toggle()?t('Follow','跟随'):t('Map','全图')};
      buttons.forEach(btn=>btn.onclick=()=>{v=+btn.dataset.v;run()});
      function paint(e,config){
        if(!config)return;
        const key=config.seed+'-',extra=track.selectedIndex>=24;
        for(const b of buttons){
          const version=+b.dataset.v,active=version===config.v;
          b.disabled=extra&&!version;
          b.setAttribute('aria-pressed',String(active));
          b.querySelector('output').textContent=active?t('Running','运行中'):b.disabled?t('Unpaired','无配对'):(results.get(key+version)||t('Try','试跑'));
        }
        if(!e){
          time.textContent=stat.textContent=scan.textContent='';sensor.hidden=true;
          outputs.forEach(o=>o.textContent='—');return;
        }
        const {frame:f,live,world:w}=e.render,at=e.pos===30||e.pos===31||e.pos===17||e.pos===18;
        const trail=frames.slice(Math.max(0,e.cycle-80),e.cycle).map(f=>f.pose);
        if(at)trail.push(w.state);
        drawing.draw({frame:f,live,world:w,trail,wheel:e.pos>=19&&e.pos<30?e.observed[0]:null});
        time.textContent=e.cycle+' / 1000';
        stat.textContent=t('Return ','回报 ')+fixed(w.score,2);
        sensor.hidden=false;paintRow(f.pixels);
        const group=live[4];
        scan.textContent=group?t('Row 54 · ','第 54 行 · ')+group.join('–'):t('Row 54','第 54 行');
        const vals=[fixed(live[2]),fixed(live[10]??live[8]??live[6]),live[7]??'—',fixed(live[9]??live[5]??(live[3]?.length===0?f.turn:null),2),fixed(live[13],2),fixed(live[14],2)];
        const active=({2:0,6:1,7:2,8:1,10:1,5:3,9:3,13:4,14:5})[e.pos];
        outputs.forEach((o,i)=>{o.textContent=vals[i];o.classList.toggle('kr-hot',active===i)});
        const result=e.last?((e.lap?t('Lap','完圈'):t('Limit','超时'))+' · '+e.cycle):w.seen+' / '+w.map.n;
        if(e.last)results.set(key+config.v,result);
        buttons[config.v===4?1:0].querySelector('output').textContent=result;
      }
      return {
        files:info=>files=info.files,
        ready(){track.disabled=map.disabled=bend.disabled=slow.disabled=false;return cfg()},
        byLine:slowMode,
        delay:()=>slowMode()?170:20,
        program(){frames.length=0;world=frame=null;return {file:'driver.py',size:'50 Hz',lines}},
        sourceLine,statement:(pos,path)=>files[path].text.split('\n')[sourceLine(pos)-1].trim().split('; yield')[0],
        value:e=>fmt(e.observed),
        received(e){
          if(e.initial)world={...e.initial,map:e.map};
          if(e.pos===15){
            frame={pose:world.state.slice(0,3),clock:e.clock,t:e.cycle-1,turn:world.command[0],pixels:e.pixels,live:{}};
            frames.push(frame);
          }
          if(e.pos<=14)frame.live={...frame.live,[e.pos]:e.observed};
          if(e.pos===16)world={...world,command:e.observed};
          if(e.pos===30)world={...world,...e.moved};
          if(e.pos===31)world={...world,seen:e.observed[1]};
          if(e.pos===17)world={...world,score:e.observed};
          e.render={frame,world,live:frame.live};
        },
        paint
      };
    }
  });
}
