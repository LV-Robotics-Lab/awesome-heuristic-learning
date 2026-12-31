import {tag} from '../program-view/view.js?v=survey4';
import {archive} from './frame.js';
import {labels,summary,taskText,explain} from './describe.js';

export function display({panel,signal,tr:t},driver,{pause,focus}){
  const $=s=>panel.querySelector(s);
  const bank=$('.hc-world'),surface=$('.hc-surface'),overlay=$('.hc-marks');
  const drawer=$('.hc-drawer'),content=$('.hc-body'),details=$('.hc-details'),close=$('.hc-close');
  const zoom=$('.hc-zoom'),beforeButton=$('.hc-before'),names=labels(t);
  let before=false;
  let cached=null,key='',mode=0,current,history,step=-1,version,drag=null,dx=0,dy=0;
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const locate=(el,x,y,w,h)=>{
    el.style.left=x+'px';el.style.top=y+'px';
    if(w!=null){el.style.width=w+'px';el.style.height=h+'px'}
    return el;
  };
  function align(){
    if(!current||!driver.page)return;
    const page=driver.page,s=before?current.before:current.state;
    const sw=surface.clientWidth,sh=surface.clientHeight;
    if(!sw||!sh)return;
    if(!s.focus)return;
    const region=mode===1?{x:0,y:0,w:page.w,h:page.h}:s.focus;
    const padding=mode===1?0:s.modal||s.board?27:12;
    const k=mode===2?Math.max(1,sw/(region.w+padding*2)):Math.min(1.16,
      sw/(region.w+padding*2),sh/(region.h+padding*2));
    const centered=(extent,world,mid,delta)=>{
      if(extent>=world*k)return (extent-world*k)/2;
      return clamp(extent/2-k*mid+delta,extent-world*k,0);
    };
    const x=centered(sw,page.w,region.x+region.w/2,dx);
    const y=centered(sh,page.h,region.y+region.h/2,dy);
    bank.style.width=page.w+'px';bank.style.height=page.h+'px';
    bank.style.transform='translate('+x+'px,'+y+'px) scale('+k+')';
    overlay.replaceChildren();
    const add=(cls,b)=>locate(tag(overlay,'div',cls),x+b.x*k,y+b.y*k,b.w*k,b.h*k);
    if(before&&current.op!=='tap'){
      add('hc-hit',s.current);
      locate(tag(overlay,'b','hc-press'),x+current.anchor.x*k,y+current.anchor.y*k);
    }else if(current.op==='view'){
      for(const c of s.controls){
        const b=c.box;
        if(c.disabled||b.w*k<29||s.controls.length>17&&b.w<62)continue;
        const l=x+b.x*k-4,r=y+b.y*k-5;
        if(l>sw-15||r>sh-15||l<0||r<0)continue;
        locate(tag(overlay,'b','hc-index',String(c.ref)),l,r);
      }
    }else if(current.op==='tap'||current.scan.point&&s.events.some(a=>a.kind==='tap')){
      const [px,py]=current.scan.point,n=current.scan.best;
      const m=Math.floor(n/2)-n+1;
      if(s.board){
        const a=s.board;
        add('hc-extent',{x:a.x+px+m,y:a.y+py+(version==='frozen'?0:m),
          w:n,h:version==='frozen'?1:n});
        locate(tag(overlay,'b','hc-center'),x+(a.x+px)*k,y+(a.y+py)*k);
      }
    }else if(['click','fill','select'].includes(current.op)&&s.current){
      const c=s.controls.find(a=>a.ref===current.args[0]);
      if(c&&(!s.modal||s.focus.x<=c.box.x&&c.box.x+c.box.w<=s.focus.x+s.focus.w&&
        s.focus.y<=c.box.y&&c.box.y+c.box.h<=s.focus.y+s.focus.h))add('hc-hit',s.current);
    }
    surface.dataset.zoom=String(mode);
    zoom.textContent=[t('Full page','整页'),t('Zoom in','放大'),t('Auto fit','跟随')][mode];
    zoom.title=t('Change the view only. Drag to pan when zoomed.','只改变观察范围。放大后可拖动。');
  }
  const observer=new ResizeObserver(align);
  observer.observe(surface);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  zoom.onclick=()=>{mode=(mode+1)%3;dx=dy=0;align()};
  surface.onpointerdown=e=>{
    if(mode!==2||e.button!==0)return;
    drag=[e.clientX-dx,e.clientY-dy];surface.setPointerCapture(e.pointerId);
  };
  surface.onpointermove=e=>{
    if(!drag)return;
    dx=e.clientX-drag[0];dy=e.clientY-drag[1];align();
  };
  surface.onlostpointercapture=()=>{drag=null};

  function shut(){drawer.hidden=true;content.replaceChildren()}
  function inspect(){
    if(!current)return;
    pause();drawer.hidden=false;content.replaceChildren();
    const e=current;
    const view=history.slice(0,step+1).findLast(x=>x.op==='view');
    const canvas=history.slice(0,step+1).findLast(x=>x.op==='canvas');
    $('.hc-heading').textContent='#'+(step+1)+' · '+summary(e,t);
    const line=text=>tag(content,'p','',text);
    const block=(title,value,show=true)=>{
      const section=tag(content,'details');
      tag(section,'summary','',title);
      section.open=show;
      tag(section,'pre','',typeof value==='string'?value:JSON.stringify(value,null,2));
    };
    const toggle=(file,pos)=>{
      shut();focus(file,pos);$('.rv-raw select').focus({preventScroll:true});
    };
    line(explain(e,t,version));
    if(e.last)block(t('Original grade','原作判分'),{
      error:e.error,answer:e.answer,events:e.events,downloads:e.downloads,target:e.target
    });
    else if(e.op==='mount')block(t('Input to act','act 收到的任务'),e.task);
    else if(e.op==='finish')block(t('Policy return','程序返回'),e.answer);
    else block(t('Browser request','浏览器请求'),[e.op,...e.args]);
    if(!e.last&&(e.state.files.length||e.state.events.length)){
      const csv=e.state.files.map(f=>({name:f.name,text:new TextDecoder().decode(
        Uint8Array.from(atob(f.data),x=>x.charCodeAt(0)))}));
      block(t('Written so far','已产生的记录'),{events:e.state.events,csv});
    }
    if(canvas){
      const img=tag(content,'img','hc-raster');
      img.alt=t('Actual PNG delivered to the policy','程序实际收到的 PNG');
      img.src='data:image/png;base64,'+canvas.result;
      block(t('Canvas observation','画布观测'),{surface:canvas.surface,...e.scan});
    }
    if(e.checks.length)block(t('Pattern checks','模式匹配'),e.checks);
    if(e.local)block(t('Python locals at this call','调用时的 Python 局部变量'),e.local);
    if(view)block(t('Latest view() response','最近的 view() 返回'),view.result,e.op==='view');
    if(e.last_view)block(t('Diagnostic view after grading','判分后的页面记录'),e.last_view,false);
    const path=tag(content,'details');
    tag(path,'summary','',t('Executed lines','执行路径')+' · '+e.file);
    const rows=driver.files[e.file].split('\n');
    if(!e.lines.length)tag(path,'p','',t('No new line events.','没有新的行事件。'));
    for(const n of e.lines){
      const b=tag(path,'button','hc-line','L'+n+'   '+rows[n-1].trim());
      b.onclick=()=>toggle(e.file,n);
    }
    line(t('This list follows line events in the outer functions. The pixel loop is represented by its entry and measured result. Calls lists the named Python helpers.',
      '这里按顺序展示外层函数的行事件。像素循环记录入口与实际结果，命名辅助函数见“调用”。'));
    const f=history[0];
    block(t('Case and runtime','用例与运行环境'),{seed:f.spec.seed,level:f.spec.level,
      remix:!!f.spec.remix,delayMs:f.latency,viewport:[f.width,f.height],pageSize:f.pageSize,
      python:driver.info.python,pillow:driver.info.pillow,engine:driver.info.jspi?'JSPI':'Python prefix'},false);
    content.scrollTop=0;close.focus({preventScroll:true});
  }
  details.onclick=inspect;close.onclick=()=>{shut();details.focus({preventScroll:true})};
  document.addEventListener('keydown',e=>{
    if(!drawer.hidden&&e.key==='Escape'){
      e.preventDefault();close.click();
    }
  },{signal});

  const renderer={
    clear(){
      shut();current=null;step=-1;key='';mode=0;dx=dy=0;before=false;beforeButton.hidden=true;
      cached?.remove();cached=null;overlay.replaceChildren();
      $('.hc-request').replaceChildren();
      $('.hc-action').textContent='…';$('.hc-result').textContent='';
      details.disabled=zoom.disabled=true;
    },
    paint(events,index,stage,prior=false){
      shut();
      if(index<0)return;
      history=events;step=index;version=stage;
      const e=current=events[step];
      before=prior&&!!e.before;
      beforeButton.hidden=!e.before;
      beforeButton.setAttribute('aria-pressed',String(before));
      beforeButton.textContent=before?t('Show result','看结果'):t('Before','看操作前');
      const review=before||step<events.length-1;
      const page=driver.page,first=events[0],task=first.task;
      const id=String(first.spec.seed)+'/'+step+'/'+stage+'/'+review+'/'+before;
      if(key!==id){
        dx=dy=0;
        cached?.remove();cached=null;
        page.frame.style.visibility=review?'hidden':'visible';
        if(review){
          cached=archive(driver.files['workbench.html'],page,(before?e.before:e.state).html);
          bank.append(cached);
        }
        key=id;
      }
      const request=$('.hc-request');request.replaceChildren();
      if(task.color)tag(request,'i','hc-swatch').style.background=task.color;
      const text=taskText(task,t);request.title=text;
      const [subject,...rest]=text.split(' · ');
      tag(request,'strong','',subject);
      if(rest.length)tag(request,'span','',rest.join(' · '));
      else tag(request,'span','',first.skin+' · '+first.latency+' ms');
      $('.hc-action').textContent=(e.action||0)+' · '+(e.op==='tap'?t('Tap','点击'):names[e.op]);
      const result=$('.hc-result');result.textContent=result.title=summary(e,t);
      result.dataset.status=e.last?(e.error?'fail':'pass'):'';
      details.disabled=zoom.disabled=false;
      surface.dataset.review=String(review);align();
    }
  };
  beforeButton.onclick=()=>{pause();renderer.paint(history,step,version,!before)};
  return renderer;
}
