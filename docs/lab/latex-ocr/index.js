import {view,tag} from '../program-view/view.js';
import {project,revision,rows,formulas} from './catalog.js';
import {steps} from './steps.js';
import {features,formula,pixels} from './draw.js';

const url=path=>new URL(path,import.meta.url);
async function localPng(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('image');
  const bitmap=await createImageBitmap(file);
  try{
    const {width:w,height:h}=bitmap;
    if(w<8||h<8||w>1600||h>640)throw Error('size');
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const g=canvas.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(bitmap,0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }finally{bitmap.close()}
}

export function mount(context){
  const t=context.tr;
  const top='<strong class="formula-title">LaTeX OCR</strong>'+
    '<select class="lt-choose" disabled aria-label="'+t('Formula','公式')+'"></select>'+
    '<button class="lt-open" disabled>'+t('My crop','选图')+'</button>'+
    '<input type="file" accept="image/png,image/jpeg,image/webp" class="lt-file" hidden>';
  const html='<div class="lt-body"><div class="lt-line"><strong class="lt-phase"></strong><span class="lt-info"></span></div>'+
    '<div class="lt-crop"><canvas class="lt-ink" aria-label="'+t('Formula and recognized regions','公式及识别区域')+'"></canvas></div>'+
    '<div class="lt-strip"></div><div class="lt-result"><div class="lt-line"><span class="lt-label"></span>'+
    '<button class="lt-copy" hidden>'+t('Copy','复制')+'</button></div><output class="lt-text"></output></div></div>';
  view(context,{id:'latex-ocr',top,html,worker:url('worker.js'),style:url('style.css'),link:project+'/tree/'+revision,
    cycles:true,showInitial:true,followFiles:true,chunk:600,
    loading:t('Opening Python, OpenCV and the symbol bank…','正在加载 Python、OpenCV 与字形库…'),
    note:t('Po Tsui · Try a tight crop of one typeset formula, up to 1,600 × 640 px. Images stay in your browser. Select a symbol to see its candidates before layout analysis.',
      'Po Tsui · 请裁取单个排版公式，最大 1,600 × 640 像素。图片仅在本地处理。点选符号可查看版面解析前的候选。'),
    traceNote:t('Python runs once on each crop. Replay follows captured frames, including main glyph descriptors, selected score batches and recursive region returns. Skipped branches have no values.',
      '每张图运行一次原版 Python。轨迹回看主要字形描述、部分打分批次与递归区域返回的实际调用。未执行的分支没有数值。'),
    bind(a){
      const {$,signal}=a,choose=$('.lt-choose'),open=$('.lt-open'),file=$('.lt-file'),ink=$('.lt-ink'),
        strip=$('.lt-strip'),copy=$('.lt-copy'),text=$('.lt-text'),phase=$('.lt-phase'),label=$('.lt-label'),info=$('.lt-info');
      const requested=new URL(location.href).searchParams.get('formula');
      for(const [k,names] of Object.entries(formulas))choose.add(new Option(t(...names),k));
      if(Object.hasOwn(formulas,requested))choose.value=requested;
      const role={MAIN:t('Expression','表达式'),RAD:t('Radicand','根号内'),FRAC:t('Fraction part','分式区域'),
        SUB:t('Subscript','下标'),SUP:t('Superscript','上标')};
      const names={FRAC_BAR:t('Fraction bar','分数线'),SQRT:t('Root','根号'),OVERLINE:t('Overline','上划线'),UNDERLINE:t('Underline','下划线')};
      const token=item=>item.token||names[item.kind]||item.kind;
      const scores=arr=>arr.map(([key,v])=>key+'  '+v.toFixed(3)).join('     ');
      const lines=steps(t);
      let sources,previous,current,selected,selection=0,shown=null;
      function start(config){
        const u=new URL(location.href);
        if(config.png||config.key==='demo')u.searchParams.delete('formula');else u.searchParams.set('formula',config.key);
        history.replaceState(null,'',u);a.start(config);
      }
      choose.onchange=()=>{
        selection++;choose.querySelector('[value="local"]')?.remove();
        start({key:choose.value});
      };
      open.onclick=()=>{a.pause();file.click()};
      file.onchange=async()=>{
        const input=file.files[0];file.value='';
        if(!input)return;
        const n=++selection;
        let png;
        try{png=await localPng(input)}catch{
          if(n===selection&&!signal.aborted){
            a.edit();failure(t('Use a PNG, JPEG or WebP crop up to 8 MiB and 1,600 × 640 pixels.','请选择不超过 8 MiB、1,600 × 640 像素的 PNG、JPEG 或 WebP 截图。'));
          }
          return;
        }
        if(n!==selection||signal.aborted)return;
        if(!choose.querySelector('[value="local"]'))choose.add(new Option(t('Local image','本地图片'),'local',false,false));
        choose.value='local';choose.selectedOptions[0].disabled=true;
        start({key:'local',png});
      };
      copy.onclick=async()=>{
        const value=current?.tex;
        if(!current?.last)return;
        try{await navigator.clipboard.writeText(value);if(value===current?.tex)copy.textContent=t('Copied','已复制')}
        catch{const range=document.createRange();range.selectNodeContents(text);getSelection().removeAllRanges();getSelection().addRange(range)}
      };
      function failure(msg){
        ink.hidden=true;phase.textContent=t('Try another crop','请换一张图');info.textContent='';
        label.textContent='';text.textContent=msg;copy.hidden=true;strip.replaceChildren();shown=null;choose.selectedIndex=-1;
      }
      function pick(item){
        a.pause();selected=selected===item?null:item;
        draw(current);
      }
      ink.onclick=ev=>{
        if(!current?.symbols)return;
        const r=ink.getBoundingClientRect(),x=(ev.clientX-r.left)*current.image[0]/r.width,y=(ev.clientY-r.top)*current.image[1]/r.height;
        const hit=current.symbols.filter(({box:[u,v,w,h]})=>x>=u-1&&x<=u+w+1&&y>=v-1&&y<=v+h+1)
          .sort((a,b)=>a.box[2]*a.box[3]-b.box[2]*b.box[3])[0];
        if(hit||selected)pick(hit||null);
      };
      function tokens(e){
        if(shown!==e.symbols){
          strip.replaceChildren();shown=e.symbols;

          for(const item of shown){
            const b=tag(strip,'button','lt-token'),tile=tag(b,'canvas');
            const [w,h]=item.mask,scale=48/Math.max(w,h);
            tile.width=tile.height=56;
            const c=tile.getContext('2d');
            c.fillStyle='#fff';c.fillRect(0,0,56,56);
            c.drawImage(pixels(item.mask,true),0,0,w,h,28-w*scale/2,28-h*scale/2,w*scale,h*scale);
            tag(b,'span','',item.kind==='FRAC_BAR'?t('Bar','分数线'):token(item));b.title=token(item)+' · '+w+' × '+h;b.onclick=()=>pick(item);
          }
        }
        let active=null;
        Array.from(strip.children).forEach((b,i)=>{
          const item=shown[i],on=item===selected;
          b.setAttribute('aria-pressed',on);
          b.classList.toggle('lt-hit',!selected&&e.kind==='region'&&e.boxes.some(box=>box.every((n,j)=>item.box[j]===n)));
          if(on)active=b;
        });
        if(active)strip.scrollLeft=active.offsetLeft+active.offsetWidth/2-strip.clientWidth/2;
      }
      function draw(e){
        copy.hidden=true;copy.textContent=t('Copy','复制');ink.hidden=!e;
        phase.textContent=e?lines[e.pos-1][1]:t('Reading crop…','读取图片中…');info.textContent=e?.value||'';
        label.textContent=text.textContent='';ink.classList.toggle('lt-active',!!e?.symbols);
        if(!e?.symbols){strip.replaceChildren();shown=null}
        if(!e)return;
        formula(ink,e,selected);
        if(e.symbols)tokens(e);
        if(selected){
          phase.textContent=t('Inspect symbol','查看符号');info.textContent=selected.box.slice(2).join(' × ')+' px';
          label.textContent=token(selected)+' · '+(selected.scores.length?t('Local scores','局部得分'):t('Layout mark','版面结构'));
          text.textContent=scores(selected.scores)||selected.kind;
          const actions=tag(text,'small');
          const returnBtn=tag(actions,'button','',t('Back','返回'));
          returnBtn.onclick=()=>pick(selected);
          if(e.features?.has(selected.box.join())){
            const descriptor=tag(actions,'button','',t('Show descriptor','查看特征'));
            descriptor.onclick=()=>a.findVisit(x=>x.kind==='feature'&&x.box.join()===selected.box.join());
          }
          return;
        }
        if(e.kind==='feature'){
          const canvas=tag(strip,'canvas','lt-feature');
          canvas.width=938;canvas.height=84;features(canvas,e);
          label.textContent=t('Tile   ·   8 edge directions   ·   Ink density','字形图块   ·   八方向边缘   ·   笔画密度');
          text.textContent='28 × 28     →     7 × 7 × 8   +   11 × 11';
        }else if(e.kind==='scores'){
          label.textContent=t('First glyph in batch · local scores','该批首个字形 · 局部得分');
          const note=tag(strip,'span','lt-bank');
          tag(note,'strong','','4,849 × 513');
          tag(note,'small','',t('Prototypes × features','原型 × 特征'));
          const link=tag(strip,'a','lt-bank-file','math.npz ↗');
          link.href=url('./original/math.npz');link.download='math.npz';
          text.textContent=scores(e.scores);
        }else if(e.kind==='region'||e.last){
          label.textContent=e.last?'LaTeX':(role[e.role]||e.role)+' · '+t('Depth ','递归深度 ')+e.depth;
          text.textContent=e.tex;copy.hidden=!e.last;
        }else if(e.kind==='symbols'){
          label.textContent=t('Left to right · select a symbol','从左到右 · 点选符号');
          text.textContent=e.symbols.map(token).join('  ');
        }else{
          label.textContent=e.kind==='input'?t('Grayscale','灰度图'):e.kind==='mask'?t('Foreground mask','前景掩码'):t('Connected ink','连通笔画');
          if(e.kind==='components'){
            const source=pixels(e.image,true);
            for(const [x,y,w,h] of e.boxes){
              const canvas=tag(strip,'canvas','lt-cc');
              canvas.width=canvas.height=50;
              const g=canvas.getContext('2d'),scale=42/Math.max(w,h);
              g.fillStyle='#fff';g.fillRect(0,0,50,50);
              g.drawImage(source,x,y,w,h,25-scale*w/2,25-scale*h/2,scale*w,scale*h);
            }
          }
          text.textContent=e.kind==='input'?t('The program receives pixels only.','程序只读取像素。'):e.kind==='mask'?t('Dark pixels mark the foreground.','深色表示提取的前景。'):t('One symbol can occupy several boxes.','同一个符号可能包含多个方框。');
        }
      }
      return {
        files(data){return sources=data.files},
        ready(){choose.disabled=open.disabled=false;return {key:choose.value}},
        program(){previous=current=selected=null;return {size:'332 '+t('classes','类'),file:'latex_ocr.py',lines}},
        sourceLine:pos=>rows[pos-1][1],
        statement:(pos,path)=>sources[path].text.split('\n')[rows[pos-1][1]-1].trim(),
        byLine:()=>true,
        value(e){
          if(e.image)return e.image.slice(0,2).join(' × ')+' px';
          if(e.kind==='components')return e.boxes.length+' '+t('boxes','框');
          if(e.kind==='feature')return e.box.slice(2).join(' × ')+' → '+e.vector.length;
          if(e.kind==='scores')return e.count+' × '+e.classes;
          if(e.kind==='symbols')return e.symbols.length+' '+t('symbols','符号');
          if(e.kind==='region')return (role[e.role]||e.role)+' · '+e.depth;
          return e.tex.length+' '+t('chars','字符');
        },
        received(e){
          e.image??=previous?.image;e.symbols??=previous?.symbols;
          e.features=previous?.features||new Set();
          if(e.kind==='feature')e.features.add(e.box.join());
          previous=e;
        },
        paint(e){if(e!==current)selected=null;current=e;draw(e)},
        reject(reason,c){
          if(!c?.png)return false;
          failure(reason.includes('ValueError: empty')?t('No symbols found. Try a higher contrast crop.','没有找到符号，请提高对比度。'):
            t('Could not parse this image. Crop tightly around a single formula.','无法解析，请裁取单个公式。'));
          return true;
        }
      };
    }
  });
}
