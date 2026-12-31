import {variants,tree} from './source.js';
import {fmt} from './plots.js';

// The verified C function occupies one physical line. These half-open byte
// ranges split it without rewriting a single token. The original is separate.
const cuts={stroke:[0,478,576,808,905,929,941],jointspin:[0,436,550,775,878,913,925]};
const live='blocks.c',raw='classifier.c';
function guide(spin,t){
  return [
    [1,t('Open a view','读取视角'),spin?t('Pad the 28 × 28 input with two pixels per side. The C loop reads a fresh 32 × 32 plane for each of four clockwise directions. F is a descending loop macro.',
      '28 × 28 原图四边补两像素。C 循环依次读取 4 个顺时针方向的 32 × 32 像素。F 是倒序循环宏。'):
      t('The original f reads 784 unsigned bytes directly. Its embedded string contains 384 parameter bytes. F is a descending loop macro.',
        '原始 f 直接读取 784 个无符号字节。内嵌字符串包含 384 个参数字节。F 是倒序循环宏。')],
    [2,t('Center and shear','重心和倾斜'),t('The dot marks (X/m, Y/m) in the current plane. The orange line shows the slope a relative to vertical. The function adjusts coordinates and gradients as it works.',
      '圆点是当前图像内的 (X/m, Y/m)，橙线显示相对竖直方向的斜率 a。程序在计算中调整坐标和梯度。')],
    [3,t('Build 128 features','累加 128 项特征'),t('At each pixel, gradients vote for eight directions at 16 spatial cells. The vertical term also depends on the intensity scanned so far. Each stop shows a completed row and the current feature buffer.',
      '每个像素的梯度向 16 个空间位置、每个位置 8 个方向分配响应。纵向权重还取决于已扫描的灰度总量。每读完一行，显示此刻特征缓冲区。')],
    [4,t('Read bytes and add scores','读取参数并累加得分'),(spin?
      t('Each group uses two bytes, or three when the index is divisible by six. ','通常读 2 字节，下标能被 6 整除时读 3 字节。'):
      t('Each group uses three bytes. ','每组读取 3 字节。'))+
      t('From feature 127 down to 0, a 32-bit recurrence gives ten signed factors. Bytes shows each factor and the changes actually measured in the ten accumulators.',
        '从特征 127 倒推到 0，32 位递推得到 10 个有符号系数。“参数”可查看每个系数和 10 个累加器实测变化。')],
    [5,t('Compare ten scores','比较十项得分'),spin?
      t('The function keeps the highest raw score across all visited views. The bars show only the current view. A higher score means stronger evidence, with no probability calibration.',
        '函数保留所有已访问视角中的最高原始分。条形图只显示当前视角，分数越高支持越强，未做概率校准。'):
      t('The single-view program compares the raw score slots. It uses its own comparison order for ties. The bars mark the largest scores.',
        '单视角程序按原函数中的比较顺序处理并列分数。条形图标出原始得分最高的类别。')],
    [6,t('Return a digit','返回数字'),t('Slot 9 represents digit 0 and slot 0 represents 9. The displayed answer comes directly from f. Only pixels enter the classifier. The source label stays outside.',
      '第 9 号槽代表数字 0，第 0 号槽代表数字 9。显示值直接取自 f 的返回值。分类器只读取像素，原图标签在外部对照。')]
  ];
}

export function listing(api,pretty){
  const {t,$,all,bench}=api,files={};
  let parts,model,link,source,requested=0;
  function build(config){
    model=config.model;parts=cuts[model.id];link=tree+model.id+'/classifier.c';
    source=model.text.split('\n')[2];
    if(source.length!==parts.at(-1))throw Error('Source ranges');
    const sections=parts.slice(0,6).map((x,i)=>source.slice(x,parts[i+1]));
    files[raw]={text:model.text,link};
    files[live]={text:sections.join('\n'),link};
    requested=0;
    const lines=guide(model.id==='jointspin',t);
    queueMicrotask(()=>{
      if(api.signal.aborted)return;
      $('.rv-raw select').hidden=true;
      all('.rv-guide section').forEach((s,i)=>{
        s.firstChild.textContent='§'+(i+1)+' · '+lines[i][1];
        const a=s.querySelector('a');a.href=link+'#L3';
        a.textContent='↗ classifier.c · L3 · '+(parts[i]+1)+'–'+parts[i+1];
      });
      all('.rv-row').forEach((row,i)=>{
        row.querySelector('b').textContent='§'+(i+1);
        row.querySelector('button').addEventListener('click',()=>{requested=i+1},{capture:true});
      });
    });
    return {file:live,size:variants[model.id].size+' B',lines};
  }
  function sync(e){
    const pos=requested||e?.pos||0;
    requested=0;
    queueMicrotask(()=>{
      if(api.signal.aborted||!model)return;
      const first=$('.rv-row[data-pos="1"] code');
      const repeated=model.id==='jointspin'&&e?.view>0;
      if(first&&first.dataset.cycle!==String(repeated)){
        const slice=source.slice(repeated?84:0,parts[1]);
        first.replaceChildren(pretty(slice));first.title=slice;
        first.dataset.cycle=String(repeated);
      }
      const rawMode=bench.dataset.mode==='raw';
      if(!rawMode&&e)$('.rv-location').textContent='§'+e.pos;
      if(!rawMode)return;
      if($('.rv-raw select').value!==raw)api.detail(raw,3);
      const rows=all('.rv-srcrow');
      const line=rows[2]?.querySelector('code');
      if(!line)return;
      const a=$('.rv-raw a');
      a.href=link+'#L3';
      const extra=pos===1&&model.id==='jointspin'&&e?.view?84:0;
      const start=pos?parts[pos-1]+extra:0,end=pos?parts[pos]:0;
      const byte=pos===4&&e?.pos===4?source.indexOf('"')+1+e.offset:-1;
      const key=start+'/'+end+'/'+byte;
      if(line.dataset.span===key)return;
      line.dataset.span=key;
      if(byte>=0){
        const pack=document.createElement('strong');
        pack.className='ft-live-byte';pack.textContent=source.slice(byte,byte+e.bytes.length);
        line.replaceChildren(source.slice(0,byte),pack,source.slice(byte+e.bytes.length,start));
      }else line.textContent=source.slice(0,start);
      if(pos){
        const mark=document.createElement('mark');mark.textContent=source.slice(start,end);
        line.append(mark);
      }
      line.append(source.slice(end));
      const mark=line.querySelector('mark');
      if(mark){
        const p=$('.scrollcode'),r=mark.getBoundingClientRect(),b=p.getBoundingClientRect();
        if(r.top<b.top+42||r.bottom>b.bottom)p.scrollTop+=r.top-b.top-66;
      }
    });
  }
  return {files,build,sync};
}
export function summary(e,t){
  e.delay=[0,480,490,75,23,520,0][e.pos];
  if(e.pos===1)return (e.view*90)+'° · '+e.plane.length+' px';
  if(e.pos===2)return 'x '+e.cx.toFixed(2)+' · y '+e.cy.toFixed(2)+' · a '+e.skew.toFixed(3);
  if(e.pos===3)return 'i '+e.from+' → '+e.to+' · max '+fmt(Math.max(...e.bins));
  if(e.pos===4)return 'b['+e.ix+'] · '+Array.from(e.bytes).join(' ')+' · '+fmt(Math.max(...e.scores));
  if(e.pos===5)return t('Best ','领先 ')+e.best.digit+' · '+fmt(e.best.value);
  return 'f → '+e.label;
}
