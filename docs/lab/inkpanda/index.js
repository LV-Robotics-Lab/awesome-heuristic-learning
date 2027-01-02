import {link,home,download,verifiedZip,size} from './archive.js';

const style=new URL('./style.css',import.meta.url);
const project='hl-lab-handwriting';
function styles(){
  if(document.querySelector('link[href="'+style.href+'"]'))return;
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';sheet.href=style.href;document.head.append(sheet);
}

export function mount(context){
  const {panel,tr:t,signal,digitPicker}=context;
  styles();
  panel.innerHTML=`
    <div class="ip-intro">
      <section class="ip-photo">
        <div class="ip-switch"></div>
        <img alt="${t('Panda and Allegro holding a marker over the writing surface in MuJoCo','MuJoCo 仿真中的 Panda 机械臂和 Allegro 手握着笔悬停在纸面上')}" width="760" height="630" src="${new URL('./preview.webp',import.meta.url)}">
        <span>${t('Simulation preview','仿真预览')} · #910000</span>
      </section>
      <section class="ip-introduction">
        <div><b>Panda + Allegro</b><span>7,559 B</span></div>
        <h3>${t('A robot writes 新年好','让机械臂写下「新年好」')}</h3>
        <p>${t('Start with a picture of the words and a loose pen. Follow the hand as it finds the pen and turns the image into strokes. Only contact with the paper leaves ink.','给它一张字样和一支放在桌上的笔。看它如何找到笔、把图像分成笔画。笔尖实际接触纸面才会留下墨迹。')}</p>
        <div class="ip-launch">
          <button type="button" class="ip-go">${t('Load and run','加载并运行')}</button>
          <button type="button" class="ip-local">${t('Open saved ZIP','打开本地 ZIP')}</button>
          <input type="file" accept=".zip" hidden>
        </div>
        <small>${t('First run loads the author’s 26.1 MiB ','首次运行将加载作者的 26.1 MiB ')}<a href="${link}" target="_blank" rel="noopener noreferrer">${t('session ZIP','会话压缩包')} ↗</a>${t(' and about 25 MiB of simulation files. The code runs locally. Only this exact ZIP works.','和约 25 MiB 的仿真文件。仅支持这份指定压缩包，代码在浏览器本地运行。')}</small>
        <output role="status" class="ip-status"></output>
      </section>
    </div>
    <div class="lab-note">
      <div class="lab-caption"><span class="blurb">${t('Twelve target images and 140 simulation starts. Each trial changes the pen pose, mass and friction.','12 张目标图、140 次仿真开局。每次改变笔的位置、朝向、质量和摩擦系数。')}</span></div>
      <span class="references"><button class="notes">${t('Project details','项目详情')}</button>
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream original-link" href="${home}" target="_blank" rel="noopener noreferrer">${t('Source','源码')} ↗</a></span>
    </div>`;
  const $=s=>panel.querySelector(s);
  $('.ip-switch').append(digitPicker(project));
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:project}));
  const launch=$('.ip-go'),local=$('.ip-local'),status=$('.ip-status'),input=$('.ip-launch input');
  const show=(k,n)=>{status.textContent=t('Receiving ZIP','正在接收 ZIP')+' · '+Math.floor(k/n*100)+'%'};
  async function open(file){
    if(signal.aborted||launch.disabled)return;
    launch.disabled=local.disabled=true;
    status.textContent=t('Checking the author’s archive…','正在核验作者的压缩包…');
    try{
      if(file&&file.size!==size)throw Error('ZIP size');
      const data=file?await verifiedZip(new Uint8Array(await file.arrayBuffer())):await download(signal,show);
      status.textContent=t('Verified. Preparing the simulation…','核验通过，正在准备仿真…');
      const [{play},proof]=await Promise.all([import('./play.js?v=line2'),
        fetch(new URL('./pairs.json',import.meta.url),{signal}).then(r=>r.json()).catch(()=>null)]);
      if(signal.aborted)return;
      play(context,style,data,proof);
      context.onFrame?.();
    }catch(e){
      if(signal.aborted)return;
      launch.disabled=local.disabled=false;
      input.value='';
      status.textContent=file?t('This file does not match the pinned session. Choose the original, unchanged ZIP.','文件与固定版本不符，请选择未经改动的原始 ZIP。'):
        t('Could not load the pinned archive. Retry or download the linked ZIP and open it here.','无法加载指定压缩包。请重试，或将上方链接的 ZIP 下载后在此打开。');
      status.title=String(e.message||e);
    }
  }
  launch.onclick=()=>open();
  local.onclick=()=>input.click();
  input.onchange=()=>{if(input.files[0])open(input.files[0])};
}
