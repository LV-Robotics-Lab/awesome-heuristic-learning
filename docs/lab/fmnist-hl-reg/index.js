import {view,tag} from '../program-view/view.js?v=line2';
import {original,verified} from '../upstream.js';
import {batch,indices,locations} from './engine.js';
import {labels,notes,project,revision,path,upstream} from './guide.js';

const id='fmnist-hl-reg';
const root='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/'+id+'/';
const url=n=>new URL(n,import.meta.url);

const hashes={4:'021edda6ef6400dd14029e4b4de7ece059030996503e251bbd1090427f98db8d',
  5:'dced70bfde8d65aa1eb626d8d7a1b8a26dfa2106e73687df9839c8de5555ffe7'};
const read=(k,max,fallback)=>{
  const raw=new URLSearchParams(location.search).get(k);
  return raw!==null&&/^\d+$/.test(raw)&&Number(raw)<max?Number(raw):fallback;
};
function raster(c,a,pos,scale){
  const g=c.getContext('2d');
  if(pos===9){
    c.width=c.height=224;g.lineCap='round';
    for(let i=0;i<a.length;i++){
      const p=i>>3,angle=i%8*Math.PI/8,ratio=a[i]/scale;
      const x=16+32*(p%7),y=16+32*(p/7|0),dx=Math.cos(angle)*ratio*15,dy=Math.sin(angle)*ratio*15;
      g.strokeStyle='hsl('+i%8*45+' 80% 72%)';g.lineWidth=ratio*2.6+.5;
      g.beginPath();g.moveTo(x-dx,y-dy);g.lineTo(x+dx,y+dy);g.stroke();
    }
    return;
  }
  const size=pos===1?124:pos>=11?39:pos===10?14:28;
  c.width=c.height=size;
  for(let i=0;i<size*size&&i<a.length;i++){
    let v=a[i],h=158;
    if(pos===8){
      const bins=a.subarray(16*i,16*i+16);
      v=Math.max(...bins);h=360*bins.indexOf(v)/16;
    }
    if(!Number.isFinite(v))continue;
    const k=Math.min(1,Math.abs(v)/scale);
    if(pos===0||pos===2||pos===3)g.fillStyle='hsl(0 0% '+k*100+'%)';
    else g.fillStyle='hsl('+(v<0?18:h)+' 76% '+(4+72*Math.sqrt(k))+'%)';
    g.fillRect(i%size,i/size|0,1,1);
  }
}
function verdict(node,x,list,label,t,extent){
  node.replaceChildren();
  if(!x.every(Number.isFinite)){
    tag(node,'strong','',t('Invalid scores','得分无效'));
    tag(node,'small','',t('NaN · argmax returns 0','NaN · argmax 返回 0'));return;
  }
  const order=Array.from(x.keys()).sort((i,j)=>x[j]-x[i]);
  tag(node,'strong','',label===undefined?t('Scores','原始得分'):list[label]);
  const lo=Math.min(0,...extent),hi=Math.max(...extent);
  for(const i of order.slice(0,3)){
    const row=tag(node,'div','fm-rank');
    tag(row,'span','',list[i]);tag(row,'b','',x[i].toFixed(3));
    const bar=tag(tag(row,'div','fm-track'),'i');
    bar.style.marginLeft=100*(Math.min(0,x[i])-lo)/(hi-lo)+'%';
    bar.style.width=100*Math.abs(x[i])/(hi-lo)+'%';
  }
}
export function mount(context){
  const {tr:t,signal,imagePicker}=context;
  const list=labels(t);
  const setting={i:read('fashionIndex',2000,12),offset:read('fashionOffset',2000,0),round:read('fashionRound',6,4)===5?5:4};
  const button=(name,text)=>'<button class="fm-'+name+'">'+text+'</button>';
  const map=title=>'<section><h4>'+title+'</h4><canvas></canvas><div class="fm-result" hidden></div></section>';
  const top='<select class="fm-round" aria-label="'+t('Revision','程序版本')+'"><option value="4">'+t('Round 4 · Sobel','第 4 轮 · Sobel')+'</option><option value="5">'+t('Round 5 · Spatial','第 5 轮 · 空间梯度')+'</option></select>';
  const html='<div class="fm-frame"><div class="fm-input"><div class="fm-select">'+button('prev','‹')+
    '<input type="number" min="0" max="1999" aria-label="'+t('Locked set index 0–1999','锁定集序号 0–1999')+'">'+button('next','›')+'</div>'+
    '<div class="fm-trio"><canvas></canvas><canvas></canvas><canvas></canvas></div>'+
    '<div class="fm-swap">'+button('shuffle',t('Swap neighbors','换邻图'))+button('undo',t('Original order','原始顺序'))+'</div></div>'+
    '<div class="fm-line"><span></span><output></output></div><div class="fm-compare">'+map(t('Alone','单张分类'))+map(t('With neighbors','与邻图一起分类'))+'</div>'+
    '<div class="fm-status" aria-live="polite"></div></div>';
  view(context,{id,top,html,worker:url('worker.js'),style:url('style.css'),link:upstream(setting.round),
    loading:t('Reading Fashion-MNIST pixels…','正在读取 Fashion-MNIST 像素…'),
    note:t('Hold the middle image fixed. Swap its neighbors, then switch to round 5. Both classifiers were fitted on 500 images.','固定中间图片，换掉邻图，再切换到第 5 轮。两轮程序分别用 500 张图拟合。'),
    bind({$,all,start}){
      const chooser=$('.fm-round'),field=$('.fm-select input'),trio=all('.fm-trio canvas'),panes=all('.fm-compare canvas');
      const result=all('.fm-result'),status=$('.fm-status'),raw=$('.rv-rawbar'),files={};
      chooser.before(imagePicker(id));chooser.value=setting.round;
      field.value=setting.i;
      $('.fm-prev').ariaLabel=t('Previous garment','上一张衣物');
      $('.fm-next').ariaLabel=t('Next garment','下一张衣物');
      const py=tag(raw,'button','fm-python','Python ↗');
      let images,truth,guide,loading=false,sourceMap;
      const file='engine.js';
      const key=r=>'round_0'+r+'.py';
      const labelsReady=fetch(url('labels.bin'),{signal}).then(r=>r.arrayBuffer()).then(a=>verified(a,'6bb82da85a710f545df4cdd89cceb463ce87f0c33491fdb92f9dcd0250d13893')).then(b=>truth=new Uint8Array(b)).catch(()=>null);
      py.onclick=async()=>{
        if(loading)return;
        const r=setting.round,name=key(r),select=$('.rv-raw select');
        if(!files[name]){
          loading=true;py.textContent='…';
          try{
            const src=await original({repo:project,sha:revision,path:path(r),file:name,signal,digest:hashes[r],timeout:3500});
            files[name]={link:upstream(r),text:new TextDecoder().decode(src)};
          }catch{
            if(signal.aborted)return;
            files[name]={link:upstream(r),text:t('Use Open source to read the pinned Python file on GitHub.','点「打开源码」在 GitHub 阅读固定版本的 Python 文件。')};
          }finally{loading=false;py.textContent='Python ↗'}
        }
        if(signal.aborted||setting.round!==r)return;
        sourceMap[name]=files[name];
        if(![...select.options].some(o=>o.value===name))select.add(new Option(name,name));
        select.value=name;select.dispatchEvent(new Event('change'));
      };
      const update=patch=>{
        if(!images)return;
        Object.assign(setting,patch);
        const u=new URL(location.href);
        for(const [k,v] of Object.entries({fashionIndex:setting.i,fashionOffset:setting.offset,fashionRound:setting.round}))u.searchParams.set(k,v);
        history.replaceState(null,'',u);
        start({...setting});
      };
      chooser.onchange=()=>update({round:+chooser.value});
      field.onchange=()=>update({i:Math.min(1999,Math.max(0,Math.round(+field.value)))});
      field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
      $('.fm-prev').onclick=()=>update({i:(setting.i+1999)%2000});
      $('.fm-next').onclick=()=>update({i:(setting.i+1)%2000});
      $('.fm-shuffle').onclick=()=>update({offset:(setting.offset+317)%2000});
      $('.fm-undo').onclick=()=>update({offset:0});
      const subtitle=e=>{
        if(!e)return t('Choose a garment','选择一张图片');
        return [null,'15,160 × int8','28 × 28','P16','z','σ = 0.7',t('Horizontal derivative','水平导数'),'|∇|','16 '+t('directions','方向'),'7 × 7 × 8','14 × 14','1,516','1,516','10 '+t('scores','得分'),t('Top 3','前三名')][e.pos];
      };
      return {
        files(info){
          for(const r of [4,5]){
            const {Wq,sc,b}=info.models[r],name='r'+r+'.bin';
            const text=['class 0…9','sc = '+sc.join(', '),'b = '+b.join(', '),'Wq [1516 × 10]'];
            for(let j=0;j<Wq.length;j+=10)text.push(Wq.subarray(j,j+10).join(' '));
            files[name]={title:t('Weights','权重')+' · R'+r,text:text.join('\n'),link:root+name,archive:true};
          }
          files[file]={text:info.code,link:root+file,title:t('Browser · engine.js','浏览器 · engine.js')};sourceMap={[file]:files[file],...files};return sourceMap},
        ready(info){images=info.images;field.value=setting.i;return {...setting}},
        program({round,i,offset}){
          guide=notes(t,round);
          const ids=indices(i,offset);
          batch(images,i,offset).forEach((img,j)=>{raster(trio[j],img,0,255);trio[j].title='#'+ids[j]});
          $('.fm-undo').disabled=!offset;
          field.value=i;
          $('.original-link').href=upstream(round)+'#L44';
          return {file,size:'R'+round,lines:guide.map(([title,note],k)=>[locations[k],title,note])};
        },
        statement(pos){return files[file].text.split('\n')[pos-1].trim()},
        value(e){
          const p=e.step;
          if(p===14)return e.data[0].every(Number.isFinite)?e.labels.map(i=>list[i]).join(' / '):'NaN';
          if(p===1)return subtitle({pos:p});
          const peak=e.data.map(a=>Math.max(...a).toFixed(4));
          return subtitle({pos:p})+' · max '+peak.join(' / ');
        },
        paint(e,{round,i}){
          const p=e?.step||0;
          const score=p>=13;
          const src=e?.data||[trio[1],trio[1]];
          const small=p===1?[src[0],src[0]]:src;
          const cap=p>0&&!score?Math.max(1e-9,...small.map(a=>a.reduce((m,v)=>Number.isFinite(v)?Math.max(m,Math.abs(v)):m,0))):255;
          $('.fm-line span').textContent=p?guide[p-1][0]:t('Input','输入');
          $('.fm-line output').textContent=(e&&e.dx!=null?'Δ ('+e.dx+', '+e.dy+') · ':'')+subtitle(e?{pos:p}:null);
          panes.forEach((c,k)=>{
            c.hidden=score;result[k].hidden=!score;
            if(score)verdict(result[k],src[k],list,e.labels?.[k],t,[...src[0],...src[1]]);
            else raster(c,p?small[k]:images.subarray(i*784,(i+1)*784),p,cap);
          });
          status.dataset.step=p;
          if(e?.last){
            const changed=e.labels[0]!==e.labels[1], valid=e.data.every(a=>a.every(Number.isFinite));
            const note=!valid?t('Nonfinite score','分数无效'):changed?t('Label changed','预测改变'):t('Same label','预测相同');
            status.textContent=note;
            labelsReady.then(()=>{if(!signal.aborted&&truth&&status.dataset.step==='14'&&setting.i===i)status.textContent=note+' · '+t('True label','真实标签')+'  '+list[truth[i]]});
          }else status.textContent=!p||p<6?t('Both runs use the middle image.','两次分类都针对中间图片。'):round===4?t('Sobel mixes edges from all three images.','Sobel 混入前后两张图的边缘。'):t('Only the middle image contributes edges.','只有中间图片贡献边缘。');
        }
      };
    }
  });
}
