import {modes,recoverySkills,recoveryControls} from '../g1recover/controls.js';
import {pulseControls} from '../g1-996/controls.js';
import {danceControls} from '../codetrack/controls.js';
import {raceControls} from '../dyno/controls.js';
const floors=[
  ['Platform','标准平台'],['Stone','硬质地面'],['Low friction','低摩擦'],['Soft mat','软垫'],
  ['Uphill 3°','上坡 3°'],['Downhill 3°','下坡 3°'],['Slippery +5°','湿滑 +5°'],['Slippery −5°','湿滑 −5°']
];
function picker(key,label,rows,selected){
  const options=rows.map(([k,title])=>'<option value="'+k+'"'+(k===selected?' selected':'')+'>'+title+'</option>');
  return '<select class="g1-'+key+'" aria-label="'+label+'">'+options.join('')+'</select>';
}
export function g1Family(id,search,t){
  const olympics=id==='olympics';
  const cgt=id==='code-general-tracking';
  const flip=id==='g1flip';
  const recover=id==='zero-nn-g1';
  const track=id==='codetrack';
  const world=id==='g1world',dishes=id==='g1-dishes',snow=id==='g1-snowboard',ding=id==='ding-g1',simon=id==='simon-wbt',bone=id==='boneseed',nav=id==='g1nav',bike=id==='g1bike',trail=id==='g1trail';
  const contact=id==='g1-cem-walk',pace=id==='pace17',wbc=id==='g1-wbc';
  const race=id==='dyno-g1'?raceControls(search,t,picker):null;
  const pulse=id==='g1-996'?pulseControls(search,t,picker):null;
  if(!olympics&&!cgt&&!flip&&!recover&&!track&&!pulse&&!contact&&!pace&&!wbc&&!race&&!world&&!dishes&&!snow&&!ding&&!simon&&!bone&&!nav&&!bike&&!trail&&id!=='g1walk')return;
  const dance=track?danceControls(search,t,picker):null;
  const recovery=recover?recoveryControls(search,t,picker):null;
  const turns=flip?(/^[123]$/.test(search.get('turns'))?Number(search.get('turns')):2):0;
  const ground=/^[0-7]$/.test(search.get('ground'))?Number(search.get('ground')):0;
  const extended=search.get('hold')==='1';
  const head=picker('skill',t('Humanoid program','人形机器人程序'),[
    [0,t('Drive','键盘行走')],...[1,2,3].map(n=>[n,t('Flip ','后空翻 ')+360*n+'°']),...recoverySkills(t),
    [9,t('CodeTrack dance','CodeTrack 舞蹈')], [10,t('996 B · push','996 B · 受推')], [20,t('Contact gait','触地步态')], [19,t('Dyno race','Dyno 直道赛')],
    [11,t('Snowboard','单板滑雪')], [12,t('BONES tracking','BONES 跟踪')], [26,t('G1 · MPC tracking','G1 · MPC 跟踪')], [27,t('25 m sprint','25 米短跑')], [25,t('Track C','动作跟踪 C')], [24,t('SIMON tracking','SIMON 跟踪')],
    [13,t('Navigation','自主导航')], [21,t('Pace terrain','Pace 地形行走')], [22,t('Code as WBC','全身控制')], [14,t('O1 · Terrain','O1 · 地形')],
    [15,t('Dishwashing','洗碗')], [16,t('Cup & carton','放杯与搬箱')], [17,t('Cycling','骑行')], [23,t('Mountain ride','山路骑行')], [18,t('Tennis','网球')]
  ],olympics?27:cgt?26:ding?25:simon?24:trail?23:wbc?22:pace?21:contact?20:race?19:bike?17:world?16:dishes?15:nav?13:bone?12:snow?11:pulse?10:track?9:recovery?.skill??turns)+(race?race.head:pulse?pulse.head:track?dance.head:recover?recovery.head:flip?picker('floor',t('Landing surface','落地表面'),floors.map((l,i)=>[i,t(...l)]),ground):'');
  const extra=track?dance.extra:recover?recovery.extra:flip?
    '<div class="g1-probes"><span>'+t('Foot contact','足底接触')+'</span><div class="g1-sole">'+
    '<i></i>'.repeat(8)+'</div><span class="g1-air"></span></div>'+
    '<button class="g1-inspect">'+(turns===1?t('Landing plan','展体预测'):t('First rotation','第一周'))+'</button>':'';
  let sources,indicators,air,stage;
  function bind(panel,reload,pause){
    const q=x=>panel.querySelector(x);
    stage=q('.stage');
    const skill=q('.g1-skill'),floor=q('.g1-floor');
    skill.onchange=()=>{
      const newTurns=Number(skill.value);
      const url=new URL(location.href);
      for(const k of ['cup','cupMode','carton','cartonMode','wash','turns','ground','hold','line','mode','dv','trial','condition','newtons','angle','slot','trick','slope','calibration','velocity','snowGrip','surface','boneTick','boneJoint','cgtTest','cgtJoint','cgtFrame','simonTick','simonJoint','dingClip','dingCase','course','navSeed','navAt','navPace','navSense','navView','navTick','bike','rider','ride','bikeAt','bikeCam','trail','trailAt','trailCam','race','raceSeed','cemCase','cemAt','cemSide','pacePolicy','paceLane','paceMode','paceSeed','paceTick','paceOp','paceSub','pacePair','paceCam','paceCell','paceMotor','wbcTick','wbcLine','wbcAxis','wbcClip'])url.searchParams.delete(k);
      if(newTurns===27){url.hash='olympics';return reload(url,'.g1-skill')}
      if(newTurns===26){url.hash='code-general-tracking';return reload(url,'.g1-skill')}
      if(newTurns===25){url.hash='ding-g1';return reload(url,'.g1-skill')}
      if(newTurns===24){url.hash='simon-wbt';return reload(url,'.g1-skill')}
      if(newTurns===23){url.hash='g1trail';return reload(url,'.g1-skill')}
      if(newTurns===22){url.hash='g1-wbc';return reload(url,'.g1-skill')}
      if(newTurns===21){url.hash='pace17';return reload(url,'.g1-skill')}
      if(newTurns===20){url.hash='g1-cem-walk';return reload(url,'.g1-skill')}
      if(newTurns===19){url.hash='dyno-g1';return reload(url,'.g1-skill')}
      if(newTurns===18){url.hash='g1-tennis';return reload(url,'.sport-picker')}
      if(newTurns===17){url.hash='g1bike';return reload(url,'.g1-skill')}
      if(newTurns===16){url.hash='g1world';return reload(url,'.g1-skill')}
      if(newTurns===15){url.hash='g1-dishes';return reload(url,'.g1-skill')}
      if(newTurns===14){url.hash='o1';return reload(url,'.walking-picker')}
      if(newTurns===13){url.hash='g1nav';return reload(url,'.g1-skill')}
      if(newTurns===12){url.hash='boneseed';return reload(url,'.g1-skill')}
      if(newTurns===11){url.hash='g1-snowboard';return reload(url,'.g1-skill')}
      if(newTurns===10){url.hash='g1-996';return reload(url,'.g1-skill')}
      if(newTurns===9){url.hash='codetrack';return reload(url,'.g1-skill')}
      if(newTurns>=4){
        if(newTurns!==4)url.searchParams.set('mode',modes[newTurns-4]);
        url.hash='zero-nn-g1';
        return reload(url,'.g1-skill');
      }
      if(newTurns){
        url.searchParams.set('turns',newTurns);
        if(ground)url.searchParams.set('ground',ground);
        if(extended)url.searchParams.set('hold','1');
      }
      url.hash=newTurns?'g1flip':'g1walk';
      reload(url,newTurns?'.g1-skill':'[data-drive]');
    };
    if(race)return race.bind(panel,reload,pause);
    if(pulse)return pulse.bind(panel,reload,pause);
    if(track)return dance.bind(panel,reload,pause);
    if(recover)return recovery.bind(panel,reload,pause);
    if(!flip)return;
    floor.onchange=()=>{
      const url=new URL(location.href);
      url.searchParams.set('ground',floor.value);url.searchParams.delete('line');
      reload(url,'.g1-floor');
    };
    indicators=Array.from(q('.g1-sole').children);air=q('.g1-air');
    q('.g1-inspect').onclick=pause;
  }
  function paint({g1flip:s}){
    if(!flip||!s)return;
    if(s.ground){
      const floor=s.ground;
      stage.querySelector('.g1-floor').title=t('Friction ','摩擦系数 ')+floor.friction+' · '+t('Response ','响应 ')+floor.responseMs+' ms';
    }
    indicators.forEach((dot,i)=>dot.classList.toggle('lit',!!(s.contactMask&(1<<i))));
    air.parentNode.setAttribute('aria-label',s.contacts+t(' of 8 contacts',' / 8 个接触点'));
    let text='';
    if(s.score){
      const {flight,rotation:r}=s.score;
      text=t('Airborne ','腾空 ')+flight+' ms\n'+t('Pelvis ','骨盆 ')+r.pelvis.toFixed(2)+'°\n'+t('Torso ','躯干 ')+r.torso.toFixed(2)+'°';
    }else if(s.opening!=null){
      text=t('Open at ','展体 ')+s.opening+' ms';
    }else if(!s.contacts&&s.clearance>0){
      text=t('Gap ','足底净空 ')+(s.clearance*100).toFixed(1)+' cm';
    }
    if(air.textContent!==text)air.textContent=text;
  }
  function originals(raw,scroller,task,render){
    if(!flip&&!recover||sources||!task.typed)return;
    sources=document.createElement('label');
    sources.className='g1-files';
    const select=document.createElement('select');
    select.setAttribute('aria-label',recover?t('Published source or coefficients','原始程序或参数'):t('Published TypeScript file','作者的 TypeScript 源文件'));
    task.typed.forEach((file,i)=>select.append(new Option(file.name,String(i))));
    sources.append(select);
    raw.before(sources);
    select.onchange=()=>{
      const {text,href}=task.typed[Number(select.value)];
      if(recover)task.language=href.endsWith('.json')?'JSON':href.endsWith('.xml')?'MJCF':'Python · NumPy';
      task.source=href;task.raw=text;render();scroller.scrollTop=0;
      if(recover)raw.closest('.bench').querySelector('.watch output').textContent=task.language;
    };
  }
  if(race)return {...race,head,bind};
  if(pulse)return {...pulse,head,bind};
  if(track)return {...dance,head,track,bind};
  return {head,extra,flip,recover,options:recover?recovery.options:flip?{turns,ground,extended}:null,bind,paint:recovery?.paint??paint,originals};
}
