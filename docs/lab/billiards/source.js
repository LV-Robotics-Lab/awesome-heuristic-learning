import {link} from './program.js';
import {upstream,revision} from './manifest.js';

const external=' target="_blank" rel="noopener noreferrer"';
export function explain(parent,t,rows){
  parent.innerHTML='<h3>'+t('One photograph, one stroke','一张图，一杆球')+'</h3><p>'+
    t('The Panda must sink only the red ball. Full places white across the table. Center and Dense restrict its starting region. Dense adds three yellow balls. Each group has 200 seeds, 918240600–918240799. The same seed in different groups can place every ball differently.',
      'Panda 要让红球单独落袋。全台组的白球可以出现在球桌各处，中心组和密集组限定白球起始区域。密集组增加三颗黄球。每组有 200 个种子，范围为 918240600–918240799。不同组别即使使用同一种子，所有球的初始位置也可能不同。')+'</p><p>'+
    t('Compare Full and Dense at 918240612. The layout menu also links to eight trials where Chrome and the published verdict differed, and one where Chrome and native Python disagreed. These shortcuts load the starting inputs. The local run determines its own verdict.',
      '用种子 918240612 对比全台组和密集组。布局菜单另列 Chrome 与作者记录判定不同的 8 局，以及 Chrome 与原生 Python 判定不同的 1 局。选项只载入初始输入，最终判定由当前运行给出。')+'</p><p>'+
    t('Auto shows detection boxes, refined centers and candidate velocity arrows on the initial camera image. RGB shows the exact unmarked input. The program chooses a shot once from that image. Joint feedback then drives the arm with a rigid cue. Drag the 3D scene to orbit or use Follow to track the white and red balls.',
      '自动视角在相机图像上叠加检测框、球心和候选初速度箭头。RGB 视角显示未经标注的原始输入。程序只根据这张图选一次击球方案。随后由关节反馈驱动机械臂，球杆刚性固定在手上。拖动三维场景可自由环绕，跟随视角依次追踪白球和红球。')+'</p><p>'+
    t('Live trace uses short expressions. Each visit follows a computation in the original Python or a block of MuJoCo steps. Select a visited line or contact to inspect that instant. To strike and Run to end still execute every intervening tick. These jumps retain key events and skip drawing intermediate frames. During review, Next visit follows saved stops until you reach the live position.',
      '逐行执行使用简写表达式。每条记录对应原始 Python 的运算或一批 MuJoCo 物理步。点选已执行行或接触事件可查看当时的状态。「到击球」与「运行到结束」仍会计算全部中间物理步，仅保留关键事件并跳过中间帧绘制。回看时「下一记录」沿已保留的停顿位置前进，直至回到实时状态。')+'</p><p>'+
    t('Original displays CharlieDreemur’s exact files fetched at revision ','原始代码展示按固定版本获取的 CharlieDreemur 源文件，版本为 ')+
    '<code>'+revision.slice(0,10)+'</code>'+t('. Highlighting follows expression boundaries within the long fifth line.','。高亮范围会定位到第五行内部的具体表达式。')+'</p>';
  return rows.map(row=>{
    const section=document.createElement('section');
    const h=document.createElement('h4'),a=document.createElement('a'),p=document.createElement('p');
    a.target='_blank';a.rel='noopener noreferrer';a.href=link(row.file,row.line);
    a.textContent=row.file.split('/').at(-1)+' L'+row.line+' ↗';
    h.append((row.index+1)+' · '+row.title+'  ',a);
    p.textContent=row.note;
    section.append(h,p);parent.append(section);return section;
  });
}

export function originals(root,t,signal){
  root.innerHTML='<div class="bill-buttons"><select aria-label="'+t('Source file','源文件')+'"><option value="">'+
    t('Follow step','跟随步骤')+'</option></select><button>'+t('Copy','复制')+'</button><a'+external+'></a></div><div class="bill-text"></div>';
  const select=root.querySelector('select'),button=root.querySelector('button'),a=root.querySelector('a'),text=root.querySelector('.bill-text');
  const scroll=root.parentElement;
  for(const name of Object.keys(upstream))select.add(new Option(name,name));
  let source,current,here,loaded,highlight,timer;
  function draw(force){
    if(!source){
      text.textContent=t('Checking files…','校验文件中…');
      button.disabled=true;return;
    }
    button.disabled=false;
    const file=select.value||current?.file||'solution.py';
    const row=file===current?.file?current:undefined;
    if(file!==loaded){
      loaded=file;here=null;highlight=null;
      text.replaceChildren();
      const parts=document.createDocumentFragment();
      source[file].split('\n').forEach((value,i)=>{
        const div=document.createElement('div'),code=document.createElement('code'),n=document.createElement('b');
        n.textContent=i+1;code.textContent=value;div.append(n,code);parts.append(div);
      });
      text.append(parts);scroll.scrollTop=0;
    }
    a.href=link(file,row?.line);a.textContent=file.split('/').at(-1)+' ↗';
    if(!force&&here===row)return;
    here=row;
    if(highlight){
      highlight.classList.remove('bill-here');
      const code=highlight.lastChild;code.textContent=code.textContent;
    }
    highlight=row&&text.children[row.line-1];
    if(!highlight||root.hidden)return;
    highlight.classList.add('bill-here');
    let active=highlight;
    if(row.range){
      const [u,v]=row.range,code=highlight.lastChild,raw=code.textContent;
      active=document.createElement('mark');active.textContent=raw.slice(u,v);
      code.replaceChildren(raw.slice(0,u),active,raw.slice(v));
    }
    const top=active.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
    scroll.scrollTop+=top-scroll.clientHeight*.37;
  }
  select.onchange=()=>draw(true);
  button.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(source[loaded]);
      button.textContent=t('Copied','已复制');
    }catch{button.textContent=t('Select text','请选择文本')}
    clearTimeout(timer);timer=setTimeout(()=>{button.textContent=t('Copy','复制')},1200);
  };
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  return {
    load(files){source=files},
    position(row,follow){
      current=row;
      if(follow)select.value='';
      if(!root.hidden)draw(follow);
    }
  };
}
