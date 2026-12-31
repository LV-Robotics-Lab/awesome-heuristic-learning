// This function and browser.py's reviewed VIEW function run in the sandbox.
// There is no policy source or access to the outer DOM in this realm.
function inside(key,view){
  'use strict';
  const events=[],files=[],pending=[],blobs=new Map();
  const byRef=n=>document.querySelector('[data-ref="'+Number(n)+'"]');
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const box=e=>{
    if(!e?.isConnected||!e.getClientRects().length)return null;
    const {x,y,width:w,height:h}=e.getBoundingClientRect();
    return {x,y,w,h};
  };
  const name=e=>e?.getAttribute('aria-label')||e?.labels?.[0]?.firstChild?.textContent.trim()||
    e?.innerText?.trim()||e?.placeholder||'';
  const board=()=>document.querySelector('canvas');
  const dialog=()=>document.querySelector('dialog[open]');
  const overlay=e=>getComputedStyle(e,'::backdrop').backgroundColor;

  // Capture the workbench's own Blob at the download boundary. The anchor
  // still receives its click. No navigation or OS download is permitted.
  const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
  URL.createObjectURL=b=>{const url=create(b);blobs.set(url,b);return url};
  URL.revokeObjectURL=url=>{blobs.delete(url);return revoke(url)};
  HTMLAnchorElement.prototype.click=function(){
    const b=blobs.get(this.href);
    if(!this.download||b?.type!=='text/csv;charset=utf-8')throw Error('Unexpected download');
    this.addEventListener('click',e=>{
      e.preventDefault();
      pending.push(b.arrayBuffer().then(bytes=>files.push({name:this.download,
        data:btoa(String.fromCharCode(...new Uint8Array(bytes)))})));
    },{once:true});
    this.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));
  };
  addEventListener('submit',e=>{
    if(e.target.method!=='dialog')e.preventDefault();
  });
  window.record=async data=>{events.push(structuredClone(data))};

  // ui.canvas() observes the visible board. In a normal browser a page
  // cannot take a Playwright screenshot. Use the live bitmap, including
  // the measured veil and projected dialog if one still covers the board.
  async function pixels(){
    const c=board(),r=box(c);
    if(!r)throw Error('No visible canvas');
    const modal=dialog();
    if(!modal)return {png:c.toDataURL(),surface:'canvas'};
    const out=document.createElement('canvas');
    out.width=c.width;out.height=c.height;
    const g=out.getContext('2d');
    g.drawImage(c,0,0);
    g.fillStyle=overlay(modal);g.fillRect(0,0,c.width,c.height);
    const d=box(modal),left=d.x-r.x,top=d.y-r.y;
    const ghost=modal.cloneNode(true);
    ghost.style.cssText='position:static;display:block;margin:0;width:'+d.w+'px;height:'+d.h+'px';
    const shell=document.createElement('div'),style=document.createElement('style');
    const computed=getComputedStyle(modal);
    shell.style.setProperty('--accent',computed.getPropertyValue('--accent'));
    shell.style.font=computed.font;shell.style.color=computed.color;
    style.textContent=document.querySelector('style').textContent;
    shell.append(style,ghost);
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+d.w+'" height="'+d.h+'">'+
      '<foreignObject width="100%" height="100%">'+new XMLSerializer().serializeToString(shell)+
      '</foreignObject></svg>';
    try{
      const image=new Image();
      image.src='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg);
      await image.decode();
      const tile=document.createElement('canvas');
      tile.width=Math.ceil(d.w);tile.height=Math.ceil(d.h);
      const context=tile.getContext('2d');
      context.drawImage(image,0,0);
      // Avoid contaminating the board if this engine taints foreignObject.
      if(context.getImageData(20,20,1,1).data[3]!==255)throw Error('Empty projection');
      g.drawImage(tile,left,top);
      return {png:out.toDataURL(),surface:'composite'};
    }catch{
      g.fillStyle=getComputedStyle(modal).backgroundColor;
      g.fillRect(left,top,d.w,d.h);
      return {png:out.toDataURL(),surface:'masked'};
    }
  }

  // This is visual evidence for a previous step only. It is never passed
  // into the policy. The viewer restores it in a separate scriptless frame.
  function picture(){
    const m=dialog(),b=box(m),c=board();
    const copy=document.body.cloneNode(true);
    copy.querySelectorAll('script').forEach(n=>n.remove());
    const fields='input,select,textarea';
    const dest=copy.querySelectorAll(fields);
    document.querySelectorAll(fields).forEach((el,i)=>{
      if(el.localName==='select'){
        Array.from(dest[i].options).forEach((o,n)=>o.toggleAttribute('selected',n===el.selectedIndex));
      }else dest[i].setAttribute('value',el.value);
    });
    if(b){
      const old=copy.querySelector('dialog[open]');
      old.style.cssText='position:fixed;inset:auto;z-index:10;top:'+b.y+'px;left:'+b.x+
        'px;margin:0;width:'+b.w+'px;height:'+b.h+'px;box-shadow:0 0 0 200vmax '+overlay(m);
    }
    if(box(c)){
      const img=document.createElement('img');
      img.src=c.toDataURL();img.width=c.width;img.height=c.height;
      img.style.cssText='display:block;margin:auto;background:white;box-shadow:0 0 0 1px #cbd6df';
      copy.querySelector('canvas').replaceWith(img);
    }
    return copy.outerHTML;
  }
  function state(target,keep){
    const m=dialog(),c=board(),r=box(c);
    const controls=Array.from(document.querySelectorAll('[data-ref]'),e=>({
      ref:Number(e.dataset.ref),name:name(e),box:box(e),disabled:e.disabled
    })).filter(x=>x.box);
    const surface=m||(r&&c)||document.querySelector('#orders');
    return {
      events,files,controls,board:r,focus:box(surface),modal:m?.id||'',
      feedback:document.querySelector('#feedback').textContent,
      summary:document.querySelector('#summary').innerText,
      month:box(document.querySelector('#calendar'))?document.querySelector('#month').textContent:'',
      current:box(target),html:keep?picture():''
    };
  }
  function press(el,x,y){
    const hit=document.elementFromPoint(x,y);
    if(!el.contains(hit))throw Error('The target is occluded');
    const point={clientX:x,clientY:y,bubbles:true,cancelable:true,view:window,button:0};
    const send=(type,E)=>el.dispatchEvent(new E(type,point));
    send('pointerdown',PointerEvent);
    send('mousedown',MouseEvent);
    send('pointerup',PointerEvent);send('mouseup',MouseEvent);
    const editor=document.getElementById('ticket');
    const opening=!editor.open;
    if(opening)editor.inert=true;
    try{send('click',MouseEvent)}finally{if(opening)editor.inert=false}
  }

  let mounted=false,settle=0;
  async function act({op,args=[],config,keep}){
    if(op==='mount'&&!mounted){
      // Prevent the notice from taking keyboard focus away from the outer
      // controls on initial showModal(). Restore it before the first VIEW.
      const notice=document.getElementById('notice');
      notice.inert=true;
      try{window.mount(config)}finally{notice.inert=false}
      mounted=true;settle=config.delay+65;
      return {state:state(null,keep),width:innerWidth,height:innerHeight};
    }
    if(!mounted)throw Error('Not mounted');
    let result=null,surface='',target=null,anchor=null,before=null;
    if(op==='view')result=view();
    else if(op==='wait')await delay(Math.max(0,Math.min(args[0],500)));
    else if(op==='finish'){
      await delay(settle);
      await Promise.all(pending);
      result={events,files:files.map(f=>f.data)};
    }else if(op==='canvas'){
      const x=await pixels();
      result=x.png.split(',')[1];surface=x.surface;target=board();
    }else{
      target=op==='tap'?board():byRef(args[0]);
      const r=box(target);
      if(!r||target.disabled||dialog()&&!dialog().contains(target))throw Error('Reference unavailable');
      const x=r.x+(op==='tap'?args[0]:r.w/2);
      const y=r.y+(op==='tap'?args[1]:r.h/2);
      anchor={name:name(target),box:r,x,y};
      if(keep)before=structuredClone(state(target,true));
      if(op==='tap'||op==='click')press(target,x,y);
      else if(op==='fill'){
        if(target.localName!=='input')throw Error('Expected an input');
        target.value=args[1];
        target.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:args[1]}));
      }else if(op==='select'){
        const choice=Array.from(target.options).find(o=>o.label===args[1]);
        if(!choice)throw Error('Missing option');
        target.selectedIndex=choice.index;
        for(const type of ['input','change'])target.dispatchEvent(new Event(type,{bubbles:true}));
      }else throw Error('Unknown operation');
    }
    await Promise.all(pending);
    return {result,surface,anchor,before,state:state(target,keep)};
  }
  function begin(e){
    if(e.source!==parent||e.data!==key||!e.ports[0])return;
    removeEventListener('message',begin);
    const port=e.ports[0];
    port.onmessage=async({data})=>{
      try{port.postMessage(await act(data))}
      catch(err){port.postMessage({error:String(err.message||err)})}
    };
    port.postMessage({ready:true});
  }
  addEventListener('message',begin);
}

const baseCsp="default-src 'none'; base-uri 'none'; connect-src 'none'; form-action 'none'; frame-src 'none'; "+
  "object-src 'none'; worker-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src-attr 'none'";
const meta=policy=>'<meta http-equiv="Content-Security-Policy" content="'+policy+'">';
const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(20)),n=>n.toString(16).padStart(2,'0')).join('');
const lock=(iframe,w,h)=>{
  iframe.width=String(w);iframe.height=String(h);iframe.tabIndex=-1;
  iframe.style.width=w+'px';iframe.style.height=h+'px';
  iframe.inert=true;iframe.referrerPolicy='no-referrer';
  iframe.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; clipboard-write 'none'; fullscreen 'none'");
};

export function workbench(host,src,view,config,{keep=true,title='Synthetic workbench'}={}){
  const frame=document.createElement('iframe');
  const w=config.compact?1040:1200,h=820;
  lock(frame,w,h);
  frame.setAttribute('sandbox','allow-scripts allow-forms');
  frame.title=title;
  const nonce=randomKey(),key=randomKey(),open='<script nonce="'+nonce+'">';
  const csp=baseCsp+"; script-src 'nonce-"+nonce+"'";
  const channel=new MessageChannel();
  const {port1,port2}=channel;
  let reply,live=true;
  const wait=ms=>new Promise((resolve,reject)=>{
    if(!live)return reject(new DOMException('Closed','AbortError'));
    if(reply)return reject(Error('Overlapping workbench commands'));
    const timeout=setTimeout(()=>{reply=null;reject(Error('Workbench timeout'))},ms);
    reply=data=>{
      clearTimeout(timeout);reply=null;
      data.error?reject(Error(data.error)):resolve(data);
    };
  });
  port1.onmessage=({data})=>reply?.(data);
  function run(op,args){
    const next=wait(15000);
    port1.postMessage({op,args,config:op==='mount'?config:null,keep});
    return next;
  }
  const ready=wait(15000).then(()=>run('mount')).then(r=>{
    if(r.width!==w||r.height!==h)throw Error('Workbench viewport '+r.width+' x '+r.height+' expected '+w+' x '+h);
    return r;
  });
  frame.onload=()=>{
    if(!live)return;
    frame.onload=null;
    // Force the replacement frame's CSS viewport to settle before the case
    // generator opens a modal or measures any controls.
    frame.getBoundingClientRect();
    frame.contentWindow.postMessage(key,'*',[port2]);
  };
  // Only digest-checked content gets the nonce. Keep original layout and JS.
  frame.srcdoc=src.replace('<html lang="zh-CN">','<html lang="zh-CN">'+meta(csp))
    .replace('<script>',open)
    .replace('</html>',()=>open+'('+inside.toString()+')('+JSON.stringify(key)+','+view+');</script></html>');
  host.append(frame);
  return {frame,w,h,run,ready,close(){
    live=false;reply?.({error:'Closed'});port1.close();port2.close();frame.remove();
  }};
}

export function archive(src,page,html){
  const frame=document.createElement('iframe');
  lock(frame,page.w,page.h);
  frame.setAttribute('sandbox','');frame.title=page.frame.title;
  const css=src.match(/<style>[\s\S]*?<\/style>/)[0];
  frame.srcdoc='<!doctype html><html lang="zh-CN">'+meta(baseCsp+"; script-src 'none'")+css+html+'</html>';
  return frame;
}
