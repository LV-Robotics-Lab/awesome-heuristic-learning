import {view} from '../program-view/view.js?v=line2';
import {guide,stages,readout} from './guide.js';
import {scene} from './scene.js';
import {home,link,revision} from './source.js';

const id='cruzr-assembly';
const terms=link+'THIRD_PARTY_NOTICES.md';
const archive=home+'/archive/'+revision+'.tar.gz';
const verify='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/cruzr-assembly/verified.json';
const anchor=(url,title)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+title+' ↗</a>';
function snapshot(old,e,datum){
  const [x,y,z]=e.raw;
  switch(e.pos){
    case 1:return {pose:e.pose,q:z,partMm:1000*(e.pose[5]-datum),plan:old?.plan,stroke:old?.stroke,depth:old?.depth,margin:old?.margin};
    case 6:return {...old,command:x[6]};
    case 7:return {...old,pose:e.pose,partMm:1000*(e.pose[5]-datum)};
    case 12:return {...old,plan:x,stroke:0};
    case 14:return {...old,depth:y,margin:z,stroke:(old.stroke||0)+1};
    case 17:return {...old,depth:x,margin:y};
    case 24:return {...old,edge:x};
    case 25:return {...old,tilt:x};
    default:return old;
  }
}
export function mount(c){
  const {tr:t}=c,{lines,sourceLine}=guide(t),channel='cruzr-'+crypto.randomUUID();
  const top='<span class="cruzr-title">Cruzr S2</span><select class="cz-view" aria-label="'+t('Camera','视角')+'">'+
    [['auto',t('Auto view','自动视角')],['overview',t('Station','全景')],['tool',t('Flywheel','飞轮')],['pin',t('Guide pin','导向销')]]
      .map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select>';
  const html='<div class="cz-viewer"><canvas aria-label="'+t('Cruzr S2 assembly in MuJoCo','MuJoCo 中的 Cruzr S2 装配')+'"></canvas>'+
    '<output class="cz-phase"></output><output class="cz-time"></output><output class="cz-detail"></output>'+
    '<button class="cz-home" type="button" title="'+t('Reset camera','视角复位')+'">'+c.svg('target')+'</button></div>'+
    '<div class="cz-stats">'+[t('Encoder','肩关节读数'),t('Target','伺服目标'),t('Vertical rise','竖直升高'),t('Pin gap · XY','距销 · XY')].map((name,k)=>
      '<span><b>'+name+'</b><output>—</output><small>'+(k<2?'rad':'mm')+'</small></span>').join('')+'</div>'+
    '<div class="cz-actions">'+[t('Pick','抓取'),t('Insert','入销'),t('Regrasp','重抓'),t('Place','放回')].map(name=>'<button disabled type="button">'+name+'</button>').join('')+
    '<label><input type="checkbox">'+t('By line','逐行')+'</label></div>';
  view(c,{id,top,html,link:home+'/tree/'+revision,boot:channel,showInitial:true,cycles:true,cyclesPerFrame:1,
    delay:20,chunk:420,seekChunk:420,followFiles:true,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Starting the original flat60 fixture…','正在初始化原版 flat60 装配台…'),
    note:t('Orange flywheel, teal fixture. Drag to orbit. Each 40 ms checkpoint reruns 20 servo commands and one MuJoCo substep. Perception and planning ran offline.',
      '橙色为飞轮，青色为夹具。拖动旋转视角。每隔 40 毫秒取一个检查点，复算 20 路伺服指令和一个 MuJoCo 物理子步。感知与规划在线下运行。'),
    traceNote:t('Selected source statements from one native flat60 run. At each checkpoint the next controller inputs come from the recording. The insertion and score checks read the original measured evidence.',
      '选自一次原版 flat60 仿真的实际执行语句。每个检查点从原记录读取控制输入，入销判断与评分读取实测证据。'),
    bind(a){
      const {$,all,signal}=a,select=$('.cz-view'),buttons=all('.cz-actions button'),slow=$('.cz-actions input');
      const phase=$('.cz-phase'),time=$('.cz-time'),detail=$('.cz-detail'),values=all('.cz-stats output');
      $('.cruzr-title').replaceWith(c.tablePicker(id));
      let files,rig,current,datum;
      const bus=typeof BroadcastChannel==='function'?new BroadcastChannel(channel):null;
      // File selection can precede the worker's imports and manifest check.
      let canSend=false,chosen=null;
      function sendFile(){
        if(chosen&&canSend&&!signal.aborted){bus.postMessage(chosen);chosen=null}
      }
      if(bus)bus.onmessage=e=>{if(e.data==='ready'){canSend=true;sendFile()}};
      signal.addEventListener('abort',()=>{chosen=null;bus?.close()},{once:true});
      const wait=$('.rv-wait');
      function loading(){
        if(signal.aborted||rig)return;
        wait.innerHTML='<div class="cz-boot"><strong>'+t('Cruzr S2 · Flywheel assembly','Cruzr S2 · 飞轮装配')+'</strong>'+
          '<p class="cz-msg"></p><progress value="0" max="340"></progress>'+
          '<p>'+t('The robot files come from the authors. For non-commercial research and simulation only.','机器人文件直接来自作者，仅供非商业研究和仿真复现。')+
          ' '+anchor(terms,t('Terms','使用条款'))+'</p>'+
          (bus?'<div>'+anchor(archive,t('Fast load · 29 MB archive','快速载入 · 29 MB 原包'))+'<label>'+t('Open .tar.gz','打开 .tar.gz')+
          '<input type="file" accept=".gz,.tgz,application/gzip"></label></div><small class="cz-warning"></small>':'')+
          '<small>'+anchor(verify,t('Check the native comparison','查看原生对照'))+' · '+anchor(link+'tabletop_transfer/fitted_station/pilot_seat.py#L672',t('Insertion code','入销代码'))+'</small></div>';
        const input=$('.cz-boot input');
        if(input)input.onchange=()=>{
          const file=input.files[0];input.value='';
          if(file){$('.cz-warning').textContent=t('Verifying the archive locally…','正在本地校验压缩包…');chosen=file;sendFile()}
        };
        $('.cz-msg').textContent=t('Loading the pinned scene from GitHub. A local archive also works.','正在从 GitHub 载入固定版本的场景，也可直接打开原始压缩包。');
      }
      queueMicrotask(loading);
      function report(v){
        const msg=$('.cz-msg'),bar=$('.cz-boot progress');
        if(!msg)return;
        if(v.stage==='assets'){
          msg.textContent=t('Verified ','已验证 ')+v.n+' / '+v.total+' · '+(v.bytes/1048576).toFixed(1)+' / '+(v.bytesTotal/1048576).toFixed(1)+' MiB';
          bar.value=v.n;
        }else if(v.stage==='compile'){
          bar.value=340;msg.textContent=t('Compiling the 77-body MuJoCo model…','正在编译 77 刚体 MuJoCo 模型…');
          if($('.cz-warning'))$('.cz-warning').textContent='';
        }else if(v.stage==='offline'){
          msg.textContent=t('Some GitHub files could not be fetched or verified. Open the original archive below to run locally.','部分 GitHub 文件无法下载或校验。可打开下方原版压缩包，在本地运行。');
          wait.classList.add('cz-blocked');
        }else if(v.stage==='invalid'&&$('.cz-warning')){
          $('.cz-warning').textContent=t('Archive mismatch. Choose the linked revision without extracting it.','版本不符。请选择上方链接对应的原压缩包，无需解压。');
        }
      }
      select.onchange=()=>rig?.home(select.value);
      $('.cz-home').onclick=()=>rig?.home(select.value);
      const stops=['close','rotary_force_seat','regrasp_close','desk_dropoff_place'];
      buttons.forEach((b,k)=>{b.onclick=()=>a.seekTo(e=>k===1?e.pos===12:e.phase===stops[k]&&e.pos===7)});
      function paint(e){
        if(!e){phase.textContent=detail.textContent=time.textContent='';values.forEach(o=>o.textContent='—');return}
        const s=e.render;
        rig.update(s.pose,e.t);
        phase.textContent=t(...stages[e.phase]);time.textContent=e.t.toFixed(3)+' s';
        const special=e.pos>=8,feed=e.phase==='rotary_force_seat';
        detail.textContent=e.last?(e.raw[0]?t('All 5 checks passed','五项判定通过'):t('Check failed','判定未过')):
          special?readout(e,t):feed&&s.plan?t('Stroke ','进给 ')+Math.min(s.stroke+1,3)+' / 3 · '+s.plan[Math.min(s.stroke,2)].toFixed(2)+' mm':
          t('Checkpoint ','检查点 ')+e.cycle+' / 2128';
        detail.classList.toggle('cz-pass',!!e.last&&!!e.raw[0]);
        const measuring=feed&&s.depth!=null;
        // Context only. The distance overlay is never passed to the policy.
        const toPin=1000*Math.hypot(s.pose[3]-s.pose[3*74],s.pose[4]-s.pose[3*74+1]);
        values[3].previousElementSibling.textContent=measuring?t('Insertion','入销深度'):t('Pin gap · XY','距销 · XY');
        const stats=[s.q,s.command,s.partMm,measuring?s.depth:toPin];
        values.forEach((o,k)=>{o.textContent=stats[k]==null?'—':stats[k].toFixed(k<2?4:2);o.classList.toggle('cz-on',k===({1:0,6:1,7:2,14:3,17:3})[e.pos])});
      }
      return {
        files:info=>files=info.files,
        ready(info){
          bus?.close();rig=scene($('.cz-viewer canvas'),info.geometry,signal);
          buttons.forEach(b=>b.disabled=false);return {};
        },
        report,byLine:()=>slow.checked,delay:()=>slow.checked?190:20,
        program(){current=null;return {file:'plant.py',size:'flat60',lines}},
        sourceLine,statement(pos,file){
          const n=sourceLine(pos),end=({5:229,19:777,26:187})[pos]||n;
          return files[file].text.split('\n').slice(n-1,end).map(s=>s.trim()).join(' ');
        },
        value:e=>readout(e,t),received(e){if(e.cycle===1&&e.pos===1)datum=e.pose[5];current=snapshot(current,e,datum);e.render=current},paint
      };
    }
  });
}
