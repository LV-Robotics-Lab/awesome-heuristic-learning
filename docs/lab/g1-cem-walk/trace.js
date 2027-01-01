import {tag} from '../program-view/view.js';
import {meta} from './manifest.js';
import {upstream} from './source.js';
import {explain,format as f,laneName,foot,put} from './ui.js';

// Preserve repeated calls and distinguish the two feet even when their source line is identical.
export function pathFor(state,info){
  const lines=[],calls=[],stack=[],counts={};
  let solved=false;
  for(const word of state.seq){
    const id=(word>>8)&63;
    if(word&0x4000){
      const [file,fn,first]=info.catalog[id],visit=(counts[fn]||0)+1;
      counts[fn]=visit;
      const call={id,file,fn,first,visit,depth:stack.length,at:lines.length,parent:stack.at(-1)};
      calls.push(call);stack.push(call);
    }else if(word&0x8000){
      const call=stack.pop();
      if(call.id!==id)throw Error('Unbalanced call trace');
      if(call.fn==='mj_step')solved=true;
      if(lines.length===call.at)call.at=Math.max(0,call.at-1);
    }else{
      const call=stack.at(-1);
      if(call.id!==id)throw Error('Line outside recorded function');
      lines.push({call,n:word&255,solved,at:lines.length});
    }
  }
  return {lines,calls};
}

function marker(t,state,row){
  const {fn,visit}=row.call,n=row.n;
  if(fn==='Robot.reset'){
    if(n===69)return [t('Place the pelvis','放置骨盆'),'−10.0, 0.0, 0.793 m'];
    if(n===70)return [t('Set the starting attitude','初始化姿态'),'XYZ → q'];
    if(n===73)return [t('Set the base velocity','初始化基座速度'),'6 DoF'];
    if(n===74)return [t('Solve initial contacts','求解初态接触'),'0.000 s'];
  }
  if(fn==='Episode.step'){
    if(n===85)return [t('Read sole loads','读取足底法向力'),state.force.map(x=>f(x,1)).join(' / ')+' N'];
    if(n===95)return [t('Compare landing sides','判断是否交替'),t('Switches ','换步 ')+state.swaps];
    if(n===109)return [t('Advance both feet and body','积分全身状态'),f(state.time,3)+' s'];
  }
  if(fn==='Foot.update'&&n===61){
    const i=visit-1,x=state.feet[i];
    const word=x[5]?t('counted','计入落脚'):x[6]?t('settling','稳定承重中'):x[7]?t('touchdown','触地'):x[0]?t('loaded','承重'):t('swing','卸载');
    return [foot(t,i)+' · '+word,x[6]||x[5]?f(x[4]*1000,0)+' ms':t('Lift ','抬脚 ')+f(1000*x[1],1)+' mm'];
  }
  if(fn==='body_motion'&&n===25)return [t('Forward and lateral speed','前向和横向速度'),state.body.slice(2).map(x=>f(x,3)).join(' / ')+' m/s'];
  if(fn==='Controller.control'){
    if(n===(state.rising?67:68))return [t('Adjust swing timing','调节摆动时机'),foot(t,state.swing)+(state.rising?' ↑':' ↓')+' × '+f(state.scale,3)];
    if(n===70)return [t('Advance gait phase','更新步态相位'),f(state.phase,3)+' rad'];
    if(n===106)return [t('Target left knee','左膝目标'),f(state.knee[0],3)+' → '+f(state.knee[1],3)+' rad'];
  }
  if(fn==='Baseline.targets'){
    if(n===45)return [t('Advance gait phase','更新步态相位'),f(state.phase,3)+' rad'];
    if(n===67)return [t('Target left knee','左膝目标'),f(state.knee[0],3)+' → '+f(state.knee[1],3)+' rad'];
  }
  if(fn==='Robot.torques'&&n===79)return [t('Limit left knee torque','左膝力矩限幅'),f(state.knee[2],2)+' → '+f(state.knee[3],2)+' N·m'];
  if(fn==='check'&&n===51)return [t('Check the full run','评估完整一局'),JSON.parse(state.report).passed?t('Pass','通过'):t('Fail','未通过')];
}

export function pane(ctx,actions){
  const {panel,pretty,tr:t}=ctx;
  const $=s=>panel.querySelector(s);
  const scroll=$('.scrollcode'),listing=$('.listing'),raw=$('.rv-raw'),file=$('.rv-raw select'),link=$('.rv-raw a');
  const guide=$('.rv-guide'),watch=$('.watch output'),where=$('.rv-location');
  const head=document.createElement('div');head.className='cem-codehead';scroll.before(head);
  const lane=tag(head,'button','cem-lane-key'),label=tag(head,'code'),back=tag(head,'button','cem-summary',t('Tick','本拍'));
  const calls=tag(head,'button','cem-calls',t('Calls','调用'));
  let mode='trace',tree=false,index=1,info,data,seq,point=-1,cache=[],current;
  const colors=new Map(),files={};
  put($('.program-size'),'500 Hz');
  function highlight(s){
    if(!colors.has(s))colors.set(s,pretty(s));
    return colors.get(s).cloneNode(true);
  }
  const choose=side=>{index=side;put(lane,laneName(t,index)+' ⇄');lane.dataset.cem=index};
  choose(index);
  const buttons=[...panel.querySelectorAll('[data-version]')];
  function view(name){
    mode=name;tree=false;
    for(const button of buttons)button.classList.toggle('on',button.dataset.version===name);
    raw.hidden=name!=='raw';guide.hidden=name!=='guide';listing.hidden=head.hidden=name!=='trace';
    scroll.scrollTop=0;
    if(name==='raw')source(current?.call.file,current?.n);
    draw();
  }
  function source(name,n){
    if(!name||!files[name])name=index?'controller.py':'baseline.py';
    file.value=name;
    const adapter=name==='bridge.py';
    link.href=adapter?new URL('./bridge.py',import.meta.url):upstream.replace('/tree/','/blob/')+name;
    const pre=$('.rv-raw pre');pre.replaceChildren();
    tag(pre,'span','cem-hash',adapter?t('Browser adapter','浏览器适配代码'):'SHA-256 · '+meta.files[name][1]);
    files[name].forEach((text,k)=>{
      const row=tag(pre,'span','rv-srcrow'+(k+1===n?' rv-hot':''));
      tag(row,'i','',k+1);tag(row,'code').append(highlight(text));
    });
    scroll.scrollTop=Math.max(0,(pre.querySelector('.rv-hot')?.offsetTop||0)-scroll.clientHeight*.4);
  }
  function inspect(e){
    const button=e.target.closest('button[data-at]');
    if(!button)return;
    tree=false;
    actions.inspect(Number(button.dataset.at));
  }
  listing.onclick=inspect;
  file.onchange=()=>source(file.value);
  lane.onclick=()=>actions.change(1-index);
  back.onclick=()=>{tree=false;actions.inspect(-1)};
  calls.onclick=()=>{actions.pause();tree=!tree;draw();scroll.scrollTop=0};
  where.onclick=()=>{if(current)view('raw')};
  for(const b of buttons)b.onclick=()=>{if(!b.disabled)view(b.dataset.version)};
  for(const [h,p] of explain(t)){tag(guide,'strong','',h);tag(guide,'p','',p)}
  function watchLine(row){
    current=row;
    const parts=[];
    for(let c=row.call;c;c=c.parent)parts.unshift(c.fn);
    put(label,parts.join(' › '));label.title=label.textContent;
    put($('.watch span'),row.call.file);
    const values=data.feet[row.call.visit-1];
    const landing=row.call.fn==='Foot.update'&&values&&[49,50,51,52,53].includes(row.n)?
      [f(values[2]*1000,0)+' ms',f(values[1]*1000,1)+' mm',f(values[3]*1000,1)+' mm'].join(' · '):'';
    put(watch,marker(t,data,row)?.[1]||landing||row.call.fn+'()');
    watch.title=landing?t('Flight · Lift · Advance','腾空 · 抬升 · 前摆'):watch.textContent;
    put(where,'L'+row.n+' ↗');
    where.disabled=false;
    if(where.disabled)put(where,'L'+row.n);
  }
  function draw(){
    back.hidden=point<0&&!tree;
    calls.setAttribute('aria-pressed',String(tree));
    if(!seq||!info){
      if(!guide.hidden)return;
      put(label,t('Ready','准备就绪'));listing.replaceChildren();
      tag(listing,'p','cem-preview',t('Load the original files to trace both controllers.','加载原始文件后，可逐行检查两版控制器。'));
      tag(listing,'p','cem-preview',t('Choose Explain for inputs, observations and the landing test.','在讲解中查看控制输入、观测和落脚判定。'));
      put($('.watch span'),'MuJoCo');put(watch,'3.10.0');put(where,'');return;
    }
    const {lines,calls:visits}=seq;
    const marks=lines.map(x=>[x,marker(t,data,x)]).filter(([x,m])=>m&&x.call.visit<=2&&
      (x.call.fn!=='check'||x.n===51));
    for(let k=marks.length-1;k>0;k--)if(marks[k-1][0].call===marks[k][0].call&&marks[k][0].n===marks[k-1][0].n)marks.splice(k,1);
    const last=marks.at(-1)?.[0]||lines.at(-1);
    // A physical event, never a timer, chooses the live focus in a completed tick.
    const landed=marks.find(([p])=>p.call.fn==='Foot.update'&&data.feet[p.call.visit-1]?.[5]);
    const force=marks.find(([p])=>p.call.fn==='Controller.control'&&[67,68].includes(p.n)&&data.phase>0&&Math.abs(data.scale-1)>.001);
    const focus=point<0?(data.report?last:landed?.[0]||force?.[0]||last):lines[point];
    watchLine(focus);
    put(calls,t('Calls ','调用 ')+visits.length);
    if(mode!=='trace')return;
    let i=0;
    function row(at,no,text,caption='',value='',path=''){
      let r=cache[i];
      if(!r){
        const el=tag(listing,'button','cem-row'),num=tag(el,'i'),head=tag(el,'small'),output=tag(el,'output'),code=tag(el,'code');
        r=cache[i]={el,num,head,code,output};
      }
      i++;
      const {el,num,head,output,code}=r;
      el.dataset.at=at;el.title=path||text;
      el.classList.toggle('cem-focus',at===focus.at&&!tree);
      el.classList.toggle('cem-detail',!caption);
      el.hidden=false;put(num,no);put(head,caption);put(output,value);
      if(code.dataset.source!==text){
        code.dataset.source=text;code.replaceChildren(highlight(text));
      }
    }
    if(tree){
      for(const c of visits)row(c.at,c.first,'  '.repeat(c.depth)+(c.depth?'↳ ':'')+c.fn+'()','','',c.file+' · '+c.first);
    }else if(point>=0){
      for(let k=Math.max(0,point-8);k<Math.min(point+12,lines.length);k++){
        const p=lines[k],s=p.call.file;
        row(k,p.n,files[s]?.[p.n-1]?.trim()||p.call.fn+'()',s+' · '+p.call.fn,marker(t,data,p)?.[1]||'');
      }
    }else for(const [p,[caption,value]] of marks){
      row(p.at,p.n,files[p.call.file][p.n-1].trim(),caption,value,p.call.file+' · '+p.call.fn+' · '+p.n);
    }
    for(;i<cache.length;i++)cache[i].el.hidden=true;
    if(!tree&&point>=0){
      const el=listing.querySelector('.cem-focus');
      if(el)scroll.scrollTop+=el.getBoundingClientRect().top-scroll.getBoundingClientRect().top-scroll.clientHeight*.4;
    }else if(!tree){
      const el=listing.querySelector('.cem-focus:not([hidden])');
      if(el){
        const box=el.getBoundingClientRect(),clip=scroll.getBoundingClientRect();
        if(box.bottom>clip.bottom)scroll.scrollTop+=Math.ceil(box.bottom-clip.bottom);
        else if(box.top<clip.top)scroll.scrollTop+=Math.floor(box.top-clip.top);
      }
    }
  }
  function enable(v){
    for(const b of buttons)b.disabled=b.dataset.version==='raw'&&!v;
    calls.disabled=lane.disabled=!v;
    where.disabled=true;
  }
  enable(false);view('trace');
  return {
    init(initial,side){
      info=initial;files['bridge.py']=info.bridge.split('\n');
      for(const [s,code] of Object.entries(info.text))files[s]=code.split('\n');
      file.replaceChildren(...['controller.py','baseline.py','artifacts/selected.json','model.py','simulation.py','evaluate.py','train.py','bridge.py'].map(s=>new Option(s==='bridge.py'?s+t(' · browser',' · 浏览器'):s,s)));
      choose(side);enable(true);listing.replaceChildren();cache=[];
    },
    paint(state,sequence,side,pos){
      if(index!==side){tree=false;choose(side);if(mode==='raw')source(side?'controller.py':'baseline.py')}
      data=state;seq=sequence;point=pos;
      if(actions.playing())tree=false;
      draw();
    },
    step(){if(mode!=='trace')view('trace');tree=false}
  };
}
