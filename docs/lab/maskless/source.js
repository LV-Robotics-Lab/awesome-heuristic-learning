import {link,chair,license} from './program.js';
import {revision,upstream} from './manifest.js';

const newTab=' target="_blank" rel="noopener noreferrer"';
const out=(url,label)=>'<a href="'+url+'"'+newTab+'>'+label+' ↗</a>';
export const credits=()=>out(chair,'PUMaVOS · Bekuzarov et al.')+' · '+out(license,'CC BY 4.0');

export function explain(parent,t,rows){
  parent.innerHTML='<h3>'+t('How a label crosses a frame','标注如何传到下一帧')+'</h3><p>'+
    t('Start with two pucks or a chair reflected in glass. Edit the first labels to change what Maskless follows. Every later mask comes from the program. The simulation and the annotation files supply no positions or corrections during tracking.',
      '可选择两枚碰撞的圆盘或玻璃上的椅子倒影。修改首帧标注即可改变跟踪目标。后续掩码全部由程序生成，跟踪时不会读取仿真位置或后续标注。')+'</p><p>'+
    t('The first pass shows the steps behind one prediction. Run then advances frame by frame. Step stops at a computation. Calls lets you inspect each of the eleven motion rows. The timeline recalls frames you already computed. Run to end still processes every frame.',
      '自动运行先展示一次预测的各个步骤，然后逐帧推进。单步会在一次运算后停下，调用列表能逐行查看 11 组运动搜索。时间轴可回看已算出的画面。「运行到结束」仍会计算每一帧。')+'</p><p>'+
    t('Auto overlays the selected operation. Posterior shows a foreground probability map before the final label decision. A brighter color means a larger value. Point at the image to inspect one location. The display rounds to 8 bits while the tracker uses float32. Labels shows a contour and the path of recent centroids.',
      '自动视图叠加当前步骤的结果。后验视图显示最终标签判定前的前景概率，颜色越亮表示数值越大。指向画面可查看局部读数。显示时舍入到 8 位，跟踪器使用 float32。掩码视图会标出轮廓和近期质心轨迹。')+'</p><p>'+
    t('Core uses motion and appearance. Refined adds object-level votes and two edge adjustments. The byte counts cover the Python tracker. Live trace summarizes its expressions. Original shows the verified files from ZemingL at revision ',
      '基础版结合运动与外观，改进版增加整物体投票和两次边界校正。字节数仅统计 Python 跟踪程序。逐行执行采用简写，原始代码展示从 ZemingL 获取并校验的文件。固定版本为 ')+
    '<code>'+revision.slice(0,10)+'</code>.</p><p>'+
    t('The puck camera comes from a 30 fps MuJoCo simulation. The 60 photographs and first annotation of the reflection are from ',
      '圆盘画面来自每秒 30 帧的 MuJoCo 仿真。倒影的 60 张实拍照片与首帧标注来自 ')+credits()+'. '+
    out(new URL('NOTICE.md',import.meta.url),t('Image credits','影像署名'))+'</p>';
  return rows.map(row=>{
    const section=document.createElement('section'),h=document.createElement('h4'),p=document.createElement('p');
    h.innerHTML=(row.index+1)+' · '+row.title+' '+out(link(row.file,row.source),row.file+' L'+row.source);
    p.textContent=row.note;
    section.append(h,p);parent.append(section);return section;
  });
}

export function originals(root,t,signal){
  root.innerHTML='<div class="ms-files"><select aria-label="'+t('Source file','源文件')+'"><option value="">'+
    t('Follow step','跟随步骤')+'</option></select><button>'+t('Copy','复制')+'</button><a'+newTab+'></a></div><div class="ms-text"></div>';
  const select=root.querySelector('select'),button=root.querySelector('button'),a=root.querySelector('a'),text=root.querySelector('.ms-text');
  const scroll=root.parentElement;
  for(const name of Object.keys(upstream))select.add(new Option(name,name));
  let files,current,loaded,highlight,timer;
  function draw(follow){
    button.disabled=!files;
    if(!files){text.textContent=t('Checking source files…','校验源文件中…');return}
    const file=select.value||current.file,row=file===current.file?current:null;
    if(file!==loaded){
      loaded=file;highlight=null;
      text.replaceChildren();
      const nodes=document.createDocumentFragment();
      files[file].split('\n').forEach((value,i)=>{
        const div=document.createElement('div'),code=document.createElement('code'),n=document.createElement('b');
        n.textContent=i+1;code.textContent=value;div.append(n,code);nodes.append(div);
      });
      text.append(nodes);scroll.scrollTop=0;
    }
    a.href=link(file,row?.source);a.textContent=row?'L'+row.source+' ↗':t('File ↗','文件 ↗');
    if(highlight){
      highlight.classList.remove('ms-here');
      const code=highlight.lastChild;code.textContent=code.textContent;
    }
    highlight=row&&text.children[row.source-1];
    if(!highlight||root.hidden)return;
    highlight.classList.add('ms-here');
    let active=highlight;
    if(row.span){
      const [u,v]=row.span,code=highlight.lastChild,raw=code.textContent;
      active=document.createElement('mark');active.textContent=raw.slice(u,v);
      code.replaceChildren(raw.slice(0,u),active,raw.slice(v));
    }
    const top=active.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
    if(follow||top<42||top>scroll.clientHeight-35)scroll.scrollTop+=top-scroll.clientHeight*.4;
  }
  select.onchange=()=>draw(true);
  button.onclick=async()=>{
    try{await navigator.clipboard.writeText(files[loaded]);button.textContent=t('Copied','已复制')}
    catch{button.textContent=t('Select text','请选择文本')}
    clearTimeout(timer);timer=setTimeout(()=>{button.textContent=t('Copy','复制')},1200);
  };
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  return {
    load(v){files=v},
    position(row,follow){
      current=row;
      if(follow)select.value='';
      if(!root.hidden)draw(follow);
    }
  };
}
