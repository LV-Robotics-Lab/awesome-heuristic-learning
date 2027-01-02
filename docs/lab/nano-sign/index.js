import {view,tag} from '../program-view/view.js';
import {code,program,name} from './steps.js';
import {link} from './engine.js';

const id='nano-sign';
async function photo(file){
  if(file.size>12*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('photo');
  const image=await createImageBitmap(file);
  try{
    if(image.width*image.height>25000000)throw Error('photo');
    const s=Math.min(1,1024/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    const w=canvas.width=Math.round(image.width*s),h=canvas.height=Math.round(image.height*s);
    if(Math.min(w,h)<8)throw Error('photo');
    const g=canvas.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(image,0,0,w,h);
    const rgba=g.getImageData(0,0,w,h).data,rgb=new Uint8Array(w*h*3);
    for(let j=0,k=0;j<rgba.length;j+=4){rgb[k++]=rgba[j];rgb[k++]=rgba[j+1];rgb[k++]=rgba[j+2]}
    return {rgb,w,h};
  }finally{image.close()}
}
function input(canvas,{w,h,rgb}){
  canvas.width=w;canvas.height=h;
  const g=canvas.getContext('2d'),pic=g.createImageData(w,h);
  for(let j=0,k=0;j<pic.data.length;j+=4){
    pic.data[j]=rgb[k++];pic.data[j+1]=rgb[k++];pic.data[j+2]=rgb[k++];pic.data[j+3]=255;
  }
  g.putImageData(pic,0,0);
}
const fields=[[32,1,1],[32,1,1],[8,10,5],[6,24,6],[4,12,4]];
function maps(canvas,stage,data,read,t){
  const [w,n,columns]=fields[stage],stride=w+(n===1?0:1);
  canvas.width=columns*stride-(stride-w);canvas.height=Math.ceil(n/columns)*stride-(stride-w);
  canvas.style.setProperty("--ns-ratio",canvas.width/canvas.height);
  const g=canvas.getContext('2d'),max=Math.max(1,...data);
  for(let j=0;j<data.length;j++){
    const i=Math.floor(j/n),k=j%n,x=i%w+(k%columns)*stride,y=Math.floor(i/w)+Math.floor(k/columns)*stride;
    const v=data[j],d=(v-128)*1.8,q=v/max;
    const color=!stage?[207+Math.min(0,d),207-Math.abs(d),207-Math.max(0,d)]:
      stage===1?[v,v,v]:[29+224*q*q,57+180*q,64+86*q];
    g.fillStyle='rgb('+color.join(',')+')';g.fillRect(x,y,1,1);
  }
  canvas.onpointermove=canvas.onpointerdown=ev=>{
    const r=canvas.getBoundingClientRect();
    const x=Math.floor((ev.clientX-r.left)/r.width*canvas.width),y=Math.floor((ev.clientY-r.top)/r.height*canvas.height);
    const k=Math.floor(y/stride)*columns+Math.floor(x/stride),u=x%stride,v=y%stride;
    if(k>=n||u>=w||v>=w)return;
    read.textContent=(n>1?t('Map ','通道 ')+(k+1)+' · ':'')+'('+u+', '+v+') = '+data[(v*w+u)*n+k];
  };
}
function unpack(row,j){return ((row.weights[j>>1]>>((j&1)*4))&15)-8}
export function mount(c){
  const {tr:t,svg}=c;
  const top='<span class="ns-picker">Nano Sign Reader</span><button class="ns-prev" disabled aria-label="'+t('Previous','上一张')+'">'+svg('left')+'</button>'+
    '<select class="ns-sample" disabled aria-label="'+t('Sample index','样本序号')+'"></select><button class="ns-next" disabled aria-label="'+t('Next','下一张')+'">'+svg('right')+'</button>'+
    '<button class="ns-upload" disabled>'+t('My photo','选照片')+'</button><input hidden type="file" accept="image/jpeg,image/png,image/webp" class="ns-file">';
  const html='<div class="ns-grid"><div class="ns-card"><small class="ns-photo"></small><div class="ns-image"><canvas></canvas></div><output class="ns-dims"></output></div>'+
    '<div class="ns-card"><small class="ns-status"></small><div class="ns-output"><canvas></canvas><div class="ns-ranks"></div></div><output class="ns-reading"></output></div></div>'+
    '<div class="ns-strip"></div><div class="ns-result"><div></div><button class="ns-check" disabled>'+t('Weights','权重')+'</button></div>'+
    '<dialog class="ns-dialog"><form method="dialog"><button>'+t('Close','关闭')+' ×</button><strong>'+t('Class score','类别打分')+'</strong></form>'+
    '<select aria-label="'+t('Class','类别')+'"></select><p></p><pre></pre></dialog>';
  const note=t('Sai Kham Hein · 966 of the 1,000 published demo photos matched their labels. Try a close crop of one sign. Your picture stays on this device.',
    'Sai Kham Hein · 在作者公开的 1,000 张演示图里认对了 966 张。可上传只含一个路标的裁图，照片仅在本机处理。');
  const headings=[t('Red and blue','红蓝对比'),t('Brightness','亮度'),t('Patterns','局部结构'),t('Filter 1','滤波 1'),t('Filter 2','滤波 2'),t('Scores','打分')];
  view(c,{id,top,html,link,note,cycles:true,chunk:64,showInitial:true,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Checking the Nano Sign Reader demo and 1,000 photos…','正在核验 Nano Sign Reader 和 1,000 张照片…'),
    traceNote:t('The unchanged Wasm returns the label. The trace uses readable notation for buffers and 43 scores recorded in a second, checked run. Original shows selected binary offsets and the web worker. The first two maps share a loop.',
      '原版 Wasm 输出标签。轨迹用可读写法展示另一次核对执行记录的缓冲区和 43 项分数。“原始代码”提供二进制位置节选和网页工作线程。前两幅图来自同一个循环。'),
    bind(a){
      const {$,signal}=a,sample=$('.ns-sample'),file=$('.ns-file'),up=$('.ns-upload'),prev=$('.ns-prev'),next=$('.ns-next');
      const dialog=$('.ns-dialog'),check=$('.ns-check'),weightChoice=$('.ns-dialog select');
      const preview=$('.ns-image canvas'),field=$('.ns-output canvas'),ranks=$('.ns-ranks'),status=$('.ns-status'),read=$('.ns-reading'),answer=$('.ns-result div');
      if(c.imagePicker)$('.ns-picker').replaceWith(c.imagePicker(id));
      const buttons=headings.map((s,j)=>{
        const b=tag($('.ns-strip'),'button','',s);b.disabled=true;
        b.onclick=()=>a.seekTo(e=>e.pos===j+2);return b;
      });
      let labels,meta,frame,channels,rows,seen;
      const describe=i=>name(t,labels,i);
      const lock=v=>{for(const el of [prev,next,sample,up])el.disabled=v};
      function start(index,local){
        sample.value=local?'local':String(index);
        const url=new URL(location.href);
        if(index)url.searchParams.set('signIndex',index);else url.searchParams.delete('signIndex');
        history.replaceState(null,'',url);a.note(note);a.start(local?{photo:local}:{index});
      }
      sample.onchange=()=>start(+sample.value);
      prev.onclick=()=>start(sample.value==='local'?meta.length-1:(+sample.value+meta.length-1)%meta.length);
      next.onclick=()=>start(sample.value==='local'?0:(+sample.value+1)%meta.length);
      up.onclick=()=>file.click();
      file.onchange=async()=>{
        const f=file.files[0];file.value='';if(!f)return;
        lock(true);a.pause();
        try{const image=await photo(f);if(!signal.aborted)start(0,image)}
        catch{a.note(t('Use a JPEG, PNG or WebP sign crop up to 12 MB.','请选择不超过 12 MB 的 JPEG、PNG 或 WebP 路标裁图。'))}
        finally{lock(false)}
      };
      function dump(){
        const row=rows[+weightChoice.value];
        $('.ns-dialog p').textContent=t('Bias ','偏置 ')+row.bias+' + Σ (x × w) = '+row.score;
        const hex=Array.from(row.weights,v=>v.toString(16).padStart(2,'0')).join(' ');
        const lines=Array.from(channels[4],(x,j)=>{
          const w=unpack(row,j);return [j,x,w,x*w].map(v=>String(v).padStart(6)).join('');
        });
        $('.ns-dialog pre').textContent=t('Packed bytes · low nibble first','打包字节 · 低四位在前')+'\n'+hex+'\n\n     j     x     w   x*w\n'+lines.join('\n');
      }
      weightChoice.onchange=dump;
      check.onclick=()=>{
        a.pause();weightChoice.replaceChildren();
        for(const r of rows.slice(0,seen).sort((u,v)=>v.score-u.score))weightChoice.add(new Option(describe(r.c)+'  ·  '+r.score,r.c));
        dump();dialog.showModal();
      };
      function display(e){
        const pos=e?.pos||0;
        seen=pos===8?43:pos===7?e.c+1:0;
        const j=Math.min(pos-2,5);
        buttons.forEach((b,k)=>{b.disabled=k>j;b.classList.toggle('active',k===j)});
        check.disabled=!seen;
        field.hidden=j<0||j===5;ranks.hidden=!seen;
        if(!frame){preview.width=1;preview.height=1;$('.ns-photo').textContent=$('.ns-dims').textContent=''}
        if(pos===1){
          input(preview,frame);
          $('.ns-photo').textContent=frame.name?'GTSRB · '+frame.name:t('My photo','本地照片');
          $('.ns-dims').textContent=frame.w+' × '+frame.h+' RGB';
        }
        status.textContent=j<0?t('Reading pixels','读取像素'):j<5?headings[j]:t('Top scores','最高分')+' · '+seen+'/43';
        read.textContent='';answer.textContent=t('Classifying…','正在识别…');
        if(j>=0&&j<5){
          maps(field,j,channels[j],read,t);
          read.textContent=e.value;
          answer.textContent=t('Point at a cell to inspect its value.','点选一格查看数值。');
        }else if(seen){
          const best=rows.slice(0,seen).sort((a,b)=>b.score-a.score).slice(0,4);
          ranks.replaceChildren();
          for(const [k,row] of best.entries()){
            const r=tag(ranks,'div','');tag(r,'span','',describe(row.c));tag(r,'output','',String(row.score));
            if(!k)r.classList.add('leader');
          }
          read.textContent=pos===8?t('Final ranking','最终排名'):'#'+e.c+' · '+describe(e.c);
          if(pos===8){
            answer.textContent=t('Prediction','预测')+'  ';
            const known=frame.label!=null;
            tag(answer,'strong',known&&frame.label!==e.label?'miss':'',describe(e.label));
            if(known)tag(answer,'span','',frame.label===e.label?t(' ✓ Correct',' ✓ 正确'):t(' · Label  ',' · 标签  ')+describe(frame.label));
          }else answer.textContent=t('Scoring class ','正在计算类别 ')+seen+' / 43';
        }
      }
      return {
        files(info){
          info.files['index.html'].title=t('index.html · worker excerpt','index.html · 线程节选');
          info.files['predict.wasm'].title=t('Wasm · instruction excerpts','Wasm · 指令节选');
          return info.files;
        },
        ready(info){
          ({labels,meta}=info);
          for(let j=0;j<meta.length;j++)sample.add(new Option('#'+j,j));
          const opt=new Option(t('Local','本地'),'local');opt.hidden=true;sample.add(opt);lock(false);
          const query=new URLSearchParams(location.search).get('signIndex');
          const index=/^\d{1,3}$/.test(query)?+query:0;
          sample.value=String(index);return {index};
        },
        program(){channels=[];rows=[];frame=null;return program(t)},
        statement:pos=>code[pos-1],byLine:()=>true,
        value(e){
          if(e.image)return e.image.w+' × '+e.image.h;
          if(e.field){const [w,n]=fields[e.pos-2];return w+' × '+w+' × '+n}
          return e.last?describe(e.label):'#'+e.c+' · '+e.score;
        },
        received(e){if(e.image)frame=e.image;if(e.field)channels[e.pos-2]=e.field;if(e.weights)rows[e.c]=e},
        paint:display
      };
    }
  });
}
