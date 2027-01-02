import {view,tag} from '../program-view/view.js';
import {root,sha,photos,days,lines} from './catalog.js';
import {steps} from './steps.js';
import {rgb,heat,signed,shadeGrid} from './draw.js';

const url=path=>new URL(path,import.meta.url);
const id='photo-gate',versions=['v05','v06'],defaultPet=5;
async function decode(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('photo');
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas');
    canvas.width=bitmap.width;canvas.height=bitmap.height;
    if(canvas.width*canvas.height>20e6)throw Error('large');
    const g=canvas.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height);
    g.drawImage(bitmap,0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }finally{bitmap.close()}
}
export function mount(context){
  const t=context.tr;
  const top='<select class="pg-light" disabled aria-label="'+t('Camera condition','相机条件')+'"></select>'+
    '<button class="pg-own" disabled>'+t('My photo','选图')+'</button><input class="pg-upload" type="file" accept="image/png,image/jpeg,image/webp" hidden>';
  const html='<div class="pg-body"><div class="pg-pair">'+
    '<div class="pg-pane"><strong class="pg-view"></strong><div class="pg-box">'+
    '<canvas class="pg-input" aria-label="'+t('Input pixels','输入像素')+'"></canvas><i class="pg-frame" hidden></i><i class="pg-frame pg-reflected" hidden></i></div></div>'+
    '<div class="pg-pane"><strong class="pg-metric"></strong><div class="pg-box">'+
    '<canvas class="pg-heat" aria-label="'+t('Patch response map','图块响应图')+'"></canvas><div class="pg-grid" hidden></div></div></div>'+
    '<div class="pg-out"></div></div><div class="pg-detail"><span></span><output></output></div>'+
    '<div class="pg-roll"><button class="pg-prev" aria-label="'+t('Previous photo','上一张')+'">‹</button>'+
    '<div class="pg-strip"></div><button class="pg-next" aria-label="'+t('Next photo','下一张')+'">›</button>'+
    '<label>#<input class="pg-number" type="number" inputmode="numeric" min="0" max="239" disabled aria-label="'+t('Practice photo index, 0–239','练习图编号 0 至 239')+'"></label></div>'+
    '<div class="pg-footer"><span class="pg-truth"></span><button class="pg-files">'+t('Weights','权重')+'</button>'+
    '<a href="'+root+'/blob/'+sha+'/'+photos+'README.md#photos" target="_blank" rel="noopener noreferrer">Oxford-IIIT Pet · CC BY-SA 4.0 ↗</a></div></div>'+
    '<dialog class="pg-dialog"><button>'+t('Close','关闭')+'</button><h3>'+t('Fitted parameters','拟合参数')+'</h3>'+
    '<p>'+t('Each classifier uses 400 filters and 7,200 weights fitted from clear photos. Download the original NumPy files to inspect all values.',
    '两个分类器分别使用 400 个滤波器和 7,200 个权重，拟合数据来自明亮环境。可下载原版 NumPy 文件查看全部数值。')+'</p>'+
    '<div></div><pre></pre></dialog>';
  view(context,{id,top,html,style:url('style.css'),worker:url('worker.js'),link:root+'/tree/'+sha+'/'+photos,
    cycles:true,showInitial:true,followFiles:true,chunk:40,
    loading:t('Checking the two classifiers and 240 practice photos…','正在核验两版分类器和 240 张练习照片…'),
    note:t('shohuku · On the same 240 practice photos in clear light, v06 fixed 12 errors and made 8 new ones. Try #5 and #2, or choose a photo from your device. It stays in your browser.',
      'shohuku · 同一批 240 张明亮条件练习图中，v06 改对了 12 张，也新增 8 个错误。可试 #5 和 #2，或选一张本地照片。图片仅在本机处理。'),
    traceNote:t('The worker runs both original Python policies on the same image. Step through recorded arrays, including both views in v06. The grid groups the final weighted terms into nine sums. The original gate and v11 use different data.',
      '两个原版 Python 程序接收同一张图片。轨迹回看实际计算的数组，含 v06 的正反两次处理。九宫格把最终加权项按区域求和。正式验收和 v11 的数据与本演示有别。'),
    bind(a){
      const {$,signal}=a,day=$('.pg-light'),own=$('.pg-own'),file=$('.pg-upload'),number=$('.pg-number'),
        strip=$('.pg-strip'),input=$('.pg-input'),secondary=$('.pg-heat'),grid=$('.pg-grid'),frame=$('.pg-frame'),reflected=$('.pg-reflected'),
        pane=$('.pg-view'),metric=$('.pg-metric'),caption=$('.pg-detail span'),readout=$('.pg-detail output'),
        truth=$('.pg-truth'),dialog=$('.pg-dialog'),out=$('.pg-out');
      const params=new URLSearchParams(location.search),requested=params.get('pet');
      let i=/^\d{1,3}$/.test(requested)&&+requested<240?+requested:defaultPet;
      let sources,config,prev,active,rows,selected=-1,request=0,complete=false;
      const petName=cat=>cat?t('Cat','猫'):t('Dog','狗');
      $('.stage-head').prepend(context.imagePicker(id));
      for(const [key,names] of Object.entries(days))day.add(new Option(t(...names),key));
      const query=params.get('light');
      if(Object.hasOwn(days,query))day.value=query;
      function sample(index){
        request++;
        const u=new URL(location.href);i=(index+240)%240;
        u.searchParams.set('pet',i);
        history.replaceState(null,'',u);
        a.start({i,day:day.value});
      }
      function move(delta){sample(i<0?0:i+delta)}
      $('.pg-prev').onclick=()=>move(-1);$('.pg-next').onclick=()=>move(1);
      number.onchange=()=>{if(number.value!==''&&number.validity.valid)sample(number.valueAsNumber);else number.value=i<0?'':i};
      number.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();number.blur()}};
      day.onchange=()=>{
        const u=new URL(location.href);u.searchParams.set('light',day.value);
        history.replaceState(null,'',u);a.start({...config,day:day.value});
      };
      own.onclick=()=>{a.pause();file.click()};
      file.onchange=async()=>{
        const pic=file.files[0];file.value='';if(!pic)return;
        const n=++request;
        let png;
        try{png=await decode(pic)}catch{
          if(n===request&&!signal.aborted)caption.textContent=t('Select a PNG, JPEG or WebP up to 12 MiB and 20 MP.','请选不超过 12 MiB 和 2,000 万像素的 PNG、JPEG 或 WebP。');
          return;
        }
        if(n!==request||signal.aborted)return;
        const u=new URL(location.href);u.searchParams.delete('pet');history.replaceState(null,'',u);
        i=-1;a.start({i,day:day.value,png});
      };
      const buttons=Array.from({length:9},(_,k)=>{
        const b=tag(grid,'button');
        b.onclick=()=>{if(!active?.cells)return;a.pause();selected=selected===k?-1:k;paint(active)};
        return b;
      });
      const cards=versions.map(version=>{
        const b=tag(out,'button','pg-card');
        tag(b,'span','',version);tag(b,'strong');tag(b,'output');
        b.onclick=()=>{
          const matches=e=>e.kind==='answer'&&e.version===version;
          if(!a.findVisit(matches)&&complete)a.forwardTo(matches);
        };
        return b;
      });
      const weights=['c4095cf4e137be45','91a9516f38943249'];
      versions.forEach((version,k)=>{
        const path=weights[k]+'.npz',link=tag($('.pg-dialog div'),'a','',version+' · '+path);
        link.href=url('original/sample/numbers/'+path);link.download=path;
      });
      $('.pg-files').onclick=()=>{
        a.pause();
        const info=['average  [108]','words    [108, 400]','middle   [7200]','spread   [7200]','weights  [7200]'];
        if(active?.cells&&selected>=0){
          const c=active.cells[selected],j=selected*800+c.index;
          info.push('','i = '+j+'  ('+active.version+')','described[i] = '+c.value,'middle[i] = '+c.mean,
            'spread[i] = '+c.spread,'weights[i] = '+c.weight,'z[i] = '+c.z,'z[i] × weights[i] = '+c.term);
        }
        $('.pg-dialog pre').textContent=info.join('\n');dialog.showModal();
      };
      $('.pg-dialog button').onclick=()=>dialog.close();

      function selectThumb(){
        number.value=i<0?'':i;
        for(const b of strip.children)b.setAttribute('aria-pressed','false');
        if(i<0)return;
        const thumb=strip.children[i];
        thumb.setAttribute('aria-pressed','true');
        strip.scrollLeft=thumb.offsetLeft+thumb.offsetWidth/2-strip.clientWidth/2;
      }
      const resize=new ResizeObserver(()=>{if(strip.children.length&&document.activeElement!==number)selectThumb()});
      resize.observe(strip);signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
      const currentPhoto=()=>{
        const v=i<0?t('Local photo','本地照片'):t('Practice #','练习图 #')+i;
        return v+(i>=0&&active?.last?' · '+petName(i<120):'');
      };
      function paint(e){
        active=e;
        truth.textContent=currentPhoto();
        cards.forEach((card,k)=>{
          const version=versions[k],answer=e?.answers[version];
          card.disabled=!answer&&!complete;card.classList.toggle('pg-current',e?.version===version);
          card.dataset.cat=answer?String(answer.cat):'';
          card.children[1].textContent=answer?petName(answer.cat):complete?'→':'—';
          card.children[2].textContent=answer?signed(answer.score):e?.version===version?t('Working','计算中'):'';
        });
        grid.hidden=!e?.cells&&!e?.pooled;secondary.hidden=!grid.hidden;frame.hidden=reflected.hidden=true;
        frame.classList.toggle('pg-cell',!!e?.cells);
        if(!e){
          pane.textContent=t('Reading…','读取中…');metric.textContent=caption.textContent=readout.textContent='';
          input.width=secondary.width=1;return;
        }
        const mirror=e.side===2&&(e.heat||e.kind==='pool');
        rgb(input,e.photo,64);
        pane.textContent=mirror?t('Mirrored','镜像输入'):t('Camera','相机')+' · '+t(...days[day.value]);
        let detail='',num='';
        if(e.kind==='camera'){
          rgb(secondary,e.raw,64);metric.textContent=t('Original','原图');
          detail=t('Both classifiers see the same pixels','两个分类器看到相同像素');
          num=t('Mean ','均值 ')+e.brightness.toFixed(1)+' / 255';
        }else if(e.heat){
          heat(secondary,e.heat);
          const k=e.hot??e.heat.indexOf(Math.max(...e.heat));
          frame.style.left=(k%30)*100/32+'%';frame.style.top=Math.floor(k/30)*100/32+'%';frame.hidden=false;
          if(e.kind==='patches'){
            metric.textContent=t('Local contrast','局部对比度');
            detail=t('900 overlapping 6 × 6 patches','900 个重叠的 6 × 6 图块');num=t('Stride 2 px','步长 2 像素');
          }else if(e.kind==='match'){
            metric.textContent=t('Peak response','最强响应');
            detail=t('Strongest match · filter #','最强匹配 · 滤波器 #')+e.key;num=signed(e.peak);
          }else{
            metric.textContent=t('Active channels','激活通道数');
            detail=t('Keep responses with |x| > 0.5','保留 |x| > 0.5 的响应');num=e.count.toLocaleString()+' / 720,000';
          }
        }else{
          shadeGrid(buttons,e,selected,t('Cell','格'));
          if(e.pooled){
            metric.textContent=t('Pooled features','分区特征');
            detail=e.kind==='combine'?t('Add the two views by feature index','两幅图按特征索引相加'):t('Pool 100 windows in each cell','每格汇总 100 个窗口');
            num='9 × 800';
          }else{
            metric.textContent=t('Score by cell','各格贡献');
            if(selected>=0){
              const c=e.cells[selected];
              // Each cell pools a 10 × 10 grid of 6 px windows with stride two.
              const x=selected%3,y=Math.floor(selected/3);
              frame.style.left=100*x*20/64+'%';frame.style.top=100*y*20/64+'%';frame.hidden=false;
              if(e.version==='v06'&&x!==1){
                reflected.style.left=100*(2-x)*20/64+'%';reflected.style.top=frame.style.top;reflected.hidden=false;
              }
              detail=t('Cell ','格 ')+(selected+1)+(e.version==='v06'?t(' · original + mirror',' · 原图与镜像'):t(' · original',' · 原图'))+t(' · top term',' · 最大贡献项');
              num=c.z.toFixed(3)+' × '+c.weight.toPrecision(3)+' = '+signed(c.term);
            }else{
              detail=t('Select a cell to inspect its weights','点选格子查看权重');
              num=t('Cat > 0 · Dog ≤ 0','猫 > 0 · 狗 ≤ 0');
            }
          }
        }
        caption.textContent=detail;readout.textContent=num;
      }
      return {
        files(data){return sources=data.files},
        ready({thumbs}){
          thumbs.forEach((photo,index)=>{
            const b=tag(strip,'button');
            b.title='#'+index;b.setAttribute('aria-label',t('Photo #','照片 #')+index);
            rgb(tag(b,'canvas'),photo,16);b.onclick=()=>sample(index);
          });
          day.disabled=own.disabled=number.disabled=false;
          return {i,day:day.value};
        },
        program(c){
          config=c;rows=lines(c.day);prev=null;complete=false;selectThumb();
          return {size:'v05 ↔ v06',file:'v06/policy.py',lines:steps(t,c.day)};
        },
        sourceLine:pos=>rows[pos-1][1],
        statement:(pos,path)=>sources[path].text.split('\n')[rows[pos-1][1]-1].trim(),
        byLine:()=>true,
        value(e){
          if(e.kind==='camera')return e.brightness.toFixed(1)+' / 255';
          const prefix=e.side===2&&e.heat?'↔ ':'';
          if(e.kind==='patches')return prefix+'900 × 108';
          if(e.kind==='match')return prefix+signed(e.peak);
          if(e.kind==='active')return prefix+e.count.toLocaleString();
          if(e.pooled)return '7,200';
          return signed(e.score)+' · '+petName(e.cat);
        },
        received(e){
          e.version=e.file.split('/')[0];
          e.main=prev?.main||e.photo;
          e.photo??=e.cells||e.kind==='combine'?e.main:prev.photo;
          if(e.last)complete=true;
          e.answers={...prev?.answers};
          if(e.cells)e.answers[e.version]={score:e.score,cat:e.cat};
          prev=e;
        },
        paint(e){if(active!==e)selected=-1;paint(e)}
      };
    }
  });
}
