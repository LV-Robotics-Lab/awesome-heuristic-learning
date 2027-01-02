import {view} from '../program-view/view.js?v=line2';
import {guide,sourceLine,label,value,margin,signed} from './guide.js';
import {scene} from './scene.js';
import {revision,repo} from './files.js';

const id='kilobyte-libero',link='https://github.com/'+repo+'/tree/'+revision;
const option=(v,text)=>'<option value="'+v+'">'+text+'</option>';
const select=(name,label,opt)=>'<select disabled class="kb-'+name+'" aria-label="'+label+'">'+opt+'</select>';

// Draw exactly the byte mask used in the Python code, including uint8 wrap.
// This annotated copy never enters the policy.
function drawRGB(canvas,{image,table},slot){
  const ctx=canvas.getContext('2d'),rgba=ctx.createImageData(256,256);
  for(let j=0,i=0;j<image.length;j+=3){
    rgba.data[i++]=image[j];rgba.data[i++]=image[j+1];rgba.data[i++]=image[j+2];rgba.data[i++]=255;
  }
  let u,v,h,threshold,n=0,x=0,y=0;
  if(slot){
    const idx=slot[5];u=table[idx];v=table[idx+1];threshold=table[idx+4];h=threshold===49?12:48;
    for(let j=v;j<v+h;j++)for(let i=u;i<u+52;i++){
      const offset=j*256+i;
      if(((image[offset*3+threshold%3]-threshold)&255)<64){
        x+=i;y+=j;n++;
        for(const [channel,tint] of [244,108,35].entries()){
          const o=4*offset+channel;
          rgba.data[o]=.5*(rgba.data[o]+tint);
        }
      }
    }
  }
  ctx.putImageData(rgba,0,0);
  if(slot){
    ctx.strokeStyle='#58ffee';ctx.lineWidth=2;ctx.strokeRect(u-1,v-1,54,h+2);
    if(n){
      ctx.strokeStyle='#fff';ctx.beginPath();ctx.arc(x/n+.5,y/n+.5,3,0,Math.PI*2);ctx.stroke();
    }
  }
  return n;
}
function bytesAt(row,version){
  const stride=version===990?169:168;
  return Array.from({length:7},(_,i)=>row.j+i*stride);
}
function tableView(el,capture,row,version,t){
  const {table}=capture,frag=document.createDocumentFragment();
  const marks=bytesAt(row,version),y=row.slot[5];
  const heading=el.querySelector('output');
  heading.textContent='D · '+table.length+' B   '+t('Action','动作')+' ['+marks.map(i=>table[i]).join(' ')+']   RGB ['+table.slice(y,y+5).join(' ')+']';
  for(let i=0;i<table.length;i+=16){
    const line=document.createElement('div');
    line.textContent=String(i).padStart(4,' ')+'   ';
    for(let j=i;j<Math.min(table.length,i+16);j++){
      const text=table[j].toString(16).padStart(2,'0');
      if(marks.includes(j)||(j>=y&&j<y+5)){
        const mark=document.createElement('mark');mark.className=marks.includes(j)?'kb-active':'kb-pixel';
        mark.textContent=text;mark.title='D['+j+'] = '+table[j];line.append(mark);
      }else line.append(text);
      line.append(' ');
    }
    frag.append(line);
  }
  const pre=el.querySelector('pre');pre.replaceChildren(frag);
  pre.scrollTop=Math.max(0,(pre.children[Math.floor(row.j/16)].offsetTop-pre.offsetTop)-pre.clientHeight*.4);
}
export function mount(c){
  const {tr:t}=c;
  const top='<span class="kb-title">LIBERO</span>'+
    select('version',t('Policy in bytes','程序字节数'),option(990,'990 B')+option(994,'994 B'))+
    select('group',t('Placement and sensor seeds','位置和传感器种子'),option('matched',t('Matched','配对'))+option('fresh',t('Fresh','新布局')))+
    select('layout',t('Starting layout','起始布局'),Array.from({length:40},(_,i)=>option(i+10,'#'+(i+10))).join(''));
  const html='<div class="kb-viewport">'+
    '<canvas class="kb-world" aria-label="'+t('Panda shelving the black book','熊猫机械臂放书入架')+'"></canvas>'+
    '<output class="kb-phase"></output><output class="kb-clock"></output><output class="kb-task"></output>'+
    '<button type="button" class="kb-photo" disabled title="'+t('View the policy input','查看策略输入')+'" aria-expanded="false">'+
    '<canvas width="256" height="256"></canvas><span>RGB</span></button>'+
    '<button type="button" class="kb-home" title="'+t('Reset camera','重置视角')+'">'+c.svg('target')+'</button>'+
    '<div class="kb-bytes" hidden><button type="button" aria-label="'+t('Close','关闭')+'">×</button><output></output>'+
    '<small>'+t('Decimal offsets · Hex bytes · ','十进制偏移 · 十六进制字节 · ')+'<mark class="kb-active">'+t('Action','动作')+'</mark> <mark class="kb-pixel">RGB</mark></small><pre></pre></div></div>'+
    '<div class="kb-stats">'+[t('Grip gap','开度'),t('Book tilt','书本倾角'),t('Z margin','距下界'),t('Last 10','最近十拍')].map((name,i)=>
      '<span><b>'+name+'</b><output>—</output><small>'+['mm','°','mm',''][i]+'</small></span>').join('')+'</div>'+
    '<div class="kb-actions">'+[t('Grasp','抓书'),t('Insert','放书'),t('Release','松开')].map(v=>'<button type="button" disabled>'+v+'</button>').join('')+
    '<button type="button" class="kb-show" disabled aria-expanded="false" title="'+t('Decoded table','查看解压字节')+'">D [ ]</button>'+
    '<label><input type="checkbox">'+t('By line','逐行')+'</label></div>';
  view(c,{id,link,top,html,cycles:true,cyclesPerFrame:1,delay:34,showInitial:true,
    followFiles:false,chunk:240,seekChunk:150,worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Loading the Panda arm, Python and MuJoCo 2.3.7…','正在加载机械臂、Python 和 MuJoCo 2.3.7…'),
    note:t('One RGB frame locates the book and the shelf. Joint readings guide every move. Try 994 B on layout 15 to see why tilting the book matters.',
      '一张首帧定位书和书架，之后每拍读取关节角。在配对布局 15 切换到 994 B 对比，看书的倾角为何影响得分。'),
    traceNote:t('The original Python program runs once per 50 ms. Torque and physics calls alternate 25 times per action. Rows group repeated calls. Select a completed line to revisit it.',
      '每 50 毫秒执行一次原版 Python。每拍交替计算 25 次力矩和物理步，重复调用合并展示。点已执行行可回看。'),
    bind(a){
      const {$,all,signal}=a;
      $('.kb-title').replaceWith(c.tablePicker(id));
      const group=$('.kb-group'),layout=$('.kb-layout'),policy=$('.kb-version'),slow=$('.kb-actions input');
      const query=new URL(location.href).searchParams;
      group.value=query.get('kbSet')==='fresh'?'fresh':'matched';
      policy.value=group.value==='matched'&&query.get('kbPolicy')==='994'?'994':'990';
      layout.value=query.get('kbLayout')||'15';if(layout.selectedIndex<0)layout.value='15';
      const phase=$('.kb-phase'),clock=$('.kb-clock'),task=$('.kb-task'),stats=all('.kb-stats output');
      const buttons=all('.kb-actions button'),photo=$('.kb-photo'),panel=$('.kb-bytes'),data=$('.kb-show');
      let files,rig,capture,previous,current,config,mask=null;
      function read(){
        if(group.value==='fresh')policy.value='990';
        policy.options[1].disabled=group.value==='fresh';
        return {version:+policy.value,layout:+layout.value,set:group.value};
      }
      function swap(){
        const next=read(),url=new URL(location.href);
        for(const [key,v] of Object.entries({kbLayout:next.layout,kbPolicy:next.version,kbSet:next.set}))url.searchParams.set(key,v);
        history.replaceState(history.state,'',url);a.start(next);
      }
      [group,layout,policy].forEach(v=>v.onchange=swap);
      function showData(on){
        panel.hidden=!on;data.setAttribute('aria-expanded',String(on));
        if(on&&current)tableView(panel,capture,current.row,config.version,t);
      }
      function showPhoto(on){
        photo.classList.toggle('kb-large',on);photo.setAttribute('aria-expanded',String(on));
        if(on)showData(false);
      }
      data.onclick=()=>{a.pause();showPhoto(false);showData(panel.hidden)};
      $('.kb-bytes button').onclick=()=>showData(false);
      photo.onclick=()=>{a.pause();showPhoto(!photo.classList.contains('kb-large'))};
      $('.kb-home').onclick=()=>rig?.home();
      a.bench.addEventListener('keydown',e=>{if(e.key==='Escape'){showPhoto(false);showData(false)}},{signal});
      [65,157,185].forEach((tick,i)=>buttons[i].onclick=()=>{
        showData(false);showPhoto(false);
        a.seekTo(e=>e.row.k===tick&&e.pos===13);
      });
      function paint(e){
        current=e;data.disabled=photo.disabled=!e;
        if(!e){
          task.textContent=clock.textContent=phase.textContent='';
          stats.forEach(o=>o.textContent='—');return;
        }
        const {row:r,pos,prior}=e;
        const after=pos>=13,visible=after?r:prior;
        const tick=r.k+(after?1:0);
        rig.update(e.pose,tick,capture.meta,pos>=14?r.hit:prior?.hit);
        phase.textContent=e.last?(r.passed?t('Pass','通过'):t('Miss','未过')):label(r.k,t,config.version);
        phase.classList.toggle('kb-ok',e.last&&r.passed);phase.classList.toggle('kb-no',e.last&&!r.passed);
        clock.textContent=tick+' / 520 · '+(visible?.time??.5).toFixed(2)+' s';
        const slot=pos>=9?r.slot:prior?.slot;
        if(mask!==slot?.[5]){
          const n=drawRGB($('.kb-photo canvas'),capture,slot);mask=slot?.[5];
          $('.kb-photo span').textContent=slot?'RGB · '+n+' px':'RGB';
        }
        if(!panel.hidden)tableView(panel,capture,r,config.version,t);
        const checked=pos>=16?r:prior;
        const supported=checked&&(checked.outline&1)&&!(checked.outline&4);
        task.textContent=r.time+.0001<(r.k+1)*.05+.5?t('MuJoCo reset · unstable start','MuJoCo 重置 · 初态异常'):e.last?(r.physical?t('Resting on the caddy floor','书已落在格底'):t('No sustained floor contact','未持续落在格底'))+' · '+
            (r.hit?t('Point inside','点在框内'):t('Point outside','点在框外')):
          r.k<33?t('Put the book in the back slot','把书放入后格'):
          pos===8?t('Action bytes ','动作字节 ')+'D['+r.j+'::'+(config.version===990?169:168)+']':
          pos===9?t('Target ','目标 ')+r.xy.map(x=>x.toFixed(1)).join(' ')+' mm':
          pos===10&&r.k<157?t('Gripper · ','夹爪 · ')+(r.action[6]>0?t('close','合拢'):t('open','张开')):
          r.k<157?t('Book origin → mint box','书的原点 → 绿色框'):
          (supported?t('On floor','触底'):t('No floor support','未独立触底'))+' · '+
          ((pos>=14?r:prior)?.hit?t('Point inside','点在框内'):t('Point outside','点在框外'));
        const opening=pos>=15?r:prior,goal=pos>=14?r:prior,held=pos>=17?r:prior;
        const readings=[opening?.gap.toFixed(1),visible?.angle.toFixed(1),goal?signed(margin(goal)):null,held?held.held+' / '+Math.min(10,held.k+1):null];
        stats.forEach((o,k)=>{o.textContent=readings[k]??'—';o.classList.toggle('kb-on',pos===[15,13,14,17][k])});
      }
      return {
        files:info=>files=info.files,
        ready(info){
          rig=scene($('.kb-world'),info,signal);
          [group,layout,policy,...buttons].forEach(el=>el.disabled=false);
          return read();
        },
        byLine:()=>slow.checked,delay:()=>slow.checked?175:0,
        program(next){
          config=next;previous=null;mask=null;capture=null;
          showData(false);showPhoto(false);
          const file=next.version===990?'bookfix.py':'shift.py';
          return {file,size:next.version+' B',lines:guide(t,file)};
        },
        sourceLine,statement(pos,file){
          const lines=files[file].text.split('\n'),line=sourceLine(pos);
          return lines.slice(line-1,pos===1?line+1:line).map(s=>s.trim()).join('  ');
        },
        value:(e,config)=>value(e,t,config.version),received(e){
          if(e.capture)capture=e.capture;
          e.prior=previous;if(e.cycleEnd)previous=e.row;
        },paint
      };
    }
  });
}
