// Input is sampled at physics boundaries. The page never writes joint angles.
const binding={ArrowUp:'UP',ArrowDown:'DOWN',ArrowLeft:'LEFT',ArrowRight:'RIGHT',
  KeyW:'UP',KeyS:'DOWN',KeyA:'LEFT',KeyD:'RIGHT',ShiftLeft:'SHIFT',ShiftRight:'SHIFT'};
export function keyboardUI(t){
  const labels={UP:'W',LEFT:'A',DOWN:'S',RIGHT:'D',SHIFT:'Shift'};
  const key=(k,glyph,action)=>{
    const shortcut=k==='SHIFT'?'Shift+W Shift+ArrowUp':labels[k]+' Arrow'+k[0]+k.slice(1).toLowerCase();
    return `<button class="g1-key" type="button" data-key="${k}" title="${action}" aria-label="${action}" aria-keyshortcuts="${shortcut}" aria-pressed="false"><span>${glyph}</span><small>${labels[k]}</small></button>`;
  };
  const group=name=>`role="group" aria-label="${name}"`;
  return {
    head:`<div class="g1-mode" ${group(t('Command source','速度指令来源'))}>
      <button data-auto aria-pressed="true">${t('Auto','自动')}</button><button data-drive aria-pressed="false">${t('Drive','手动')}</button>
    </div>`,
    pad:`<div class="g1-pad" ${group(t('Hold to steer','按住控制'))}>
      ${key('LEFT','←',t('Turn left (A)','左转 (A)'))}
      ${key('UP','↑',t('Walk forward (W)','前进 (W)'))}
      ${key('DOWN','↓',t('Walk backward (S)','后退 (S)'))}
      ${key('RIGHT','→',t('Turn right (D)','右转 (D)'))}
      ${key('SHIFT',t('Sprint','快跑'),t('Tap to toggle sprint, or hold Shift + W to run straight','点击切换快跑，或按住 Shift + W 直行加速'))}
    </div><output class="g1-command" aria-live="off"></output>`,
  };
}

export function bindKeyboard({panel,t,signal,ready,resume}) {
  const pad=panel.querySelector('.g1-pad'),stage=panel.querySelector('.viewport');
  const auto=panel.querySelector('[data-auto]'),drive=panel.querySelector('[data-drive]');
  const keys=[...pad.querySelectorAll('button')];
  const status=panel.querySelector('.g1-command');
  const held=new Map();
  let manual=false,latched=false;
  function active(){
    return new Set([...held.values(),...(latched?['SHIFT']:[])]);
  }
  function show(){
    auto.setAttribute('aria-pressed',String(!manual));
    drive.setAttribute('aria-pressed',String(manual));
    const pressed=active();
    for(const b of keys)b.setAttribute('aria-pressed',String(pressed.has(b.dataset.key)));
  }
  function clear(){held.clear();latched=false;show()}
  function reset(){manual=false;clear()}
  function start(){
    if(!manual){manual=true;show()}
    resume(false);
  }
  auto.onclick=()=>{reset();resume(true)};
  drive.onclick=start;
  function press(id,key){
    if(!ready()||held.has(id))return;
    if(key!=='SHIFT')start();
    held.set(id,key);show();
  }
  function release(id){if(held.delete(id))show()}
  const options={signal};
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||!ready()||document.hidden||document.querySelector('dialog[open]'))return;
    if(e.target.closest?.('input,select,textarea,[contenteditable],[role=slider]'))return;
    // A pointer click often leaves the demo tab focused. Keep arrows for tab
    // navigation there, but accept the letter keys immediately.
    if(e.code.startsWith('Arrow')&&e.target.closest?.('.lab-tabs'))return;
    const bounds=stage.getBoundingClientRect();
    if(bounds.bottom<80||bounds.top>innerHeight-80)return;
    if(e.key==='Escape'&&manual&&!e.defaultPrevented&&!panel.querySelector('.expanded')){
      reset();resume(true);return;
    }
    const dir=binding[e.code];
    if(!dir)return;
    if(dir!=='SHIFT')e.preventDefault();
    if(!e.repeat)press(e.code,dir);
  },options);
  window.addEventListener('keyup',e=>release(e.code),options);
  window.addEventListener('blur',clear,options);
  document.addEventListener('visibilitychange',clear,options);
  document.addEventListener('focusin',e=>{
    if(e.target.closest?.('dialog,input,select,textarea,[contenteditable]'))clear();
  },options);
  for(const b of keys){
    const key=b.dataset.key;
    b.oncontextmenu=e=>e.preventDefault();
    b.onpointerdown=e=>{
      if(!ready()||e.button!==0)return;
      e.preventDefault();
      if(key==='SHIFT'){latched=!latched;show();return}
      b.setPointerCapture(e.pointerId);press(e.pointerId,key);
    };
    b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>release(e.pointerId);
    b.onkeydown=e=>{
      if(e.code!=='Space'&&e.code!=='Enter')return;
      e.preventDefault();
      if(!e.repeat){
        if(key==='SHIFT'){latched=!latched;show()}
        else press(e.code,key);
      }
    };
    b.onblur=()=>{release('Space');release('Enter')};
  }
  return {reset,clear,keys:()=>manual?[...active()]:null,paint(state){
    const {V,W,fallen}=state.drive;
    if(fallen){clear();status.textContent=t('Fell · Reset','跌倒 · 请重置');return}
    const msg='V\u00a0'+V.toFixed(2)+'   W\u00a0'+W.toFixed(2);
    if(status.textContent!==msg)status.textContent=msg;
  }};
}
