import {tracePanel} from '../trace-panel.js?v=survey4';
import {coefficientLayout} from './courses.js';
import {pins} from './pins.js';
import {guide,calls,dot} from './guide.js';

const home='https://github.com/'+pins.source+'/blob/'+pins.revision+'/';
const binary='docs/assets/feedback.bin';
function add(el,k,cls='',content=''){
  const node=document.createElement(k);
  if(cls)node.className=cls;
  if(content)node.textContent=content;
  el.append(node);return node;
}
const link=(a,path,pos=0)=>{
  a.rel='noopener noreferrer';a.target='_blank';
  a.href=home+path+(pos?'#L'+pos:'');
};
const update=(el,s)=>{if(el.textContent!==s)el.textContent=s};
const fmtByte=v=>Array.from(v,n=>n.toString(16).padStart(2,'0')).join(' ');

function weights(container,t,binaryData){
  const data=new Float32Array(binaryData),layout=[];
  let off=0;
  for(const [name,n,k] of coefficientLayout){
    layout.push({name,n,k,off});off+=n*k;
  }
  if(off!==data.length)throw Error('Coefficient layout');
  add(container,'h4','',t('Float32 feedback table','Float32 反馈系数表'));
  add(container,'p','',t('1,477,088 bytes · 369,272 little-endian numbers. Row and column indices start at zero.',
    '1,477,088 字节，共 369,272 个小端数值。行列编号从零开始。'));
  const form=add(container,'div','o1-address');
  function field(label,tag){
    const name=add(form,'label','',label);
    const input=add(name,tag);
    if(tag==='input'){input.type='number';input.step='1';input.min='0'}
    return input;
  }
  const block=field(t('Array','数组'),'select'),row=field(t('Row','行'),'input'),col=field(t('Column','列'),'input');
  const table=add(container,'table'),pos=add(container,'div','o1-byte'),physical=add(container,'p','o1-dot');
  const parts=add(container,'p','o1-contribution');
  add(container,'code','o1-sha','SHA-256 · '+pins.files[binary][1]);
  const title=add(container,'a','',t('How it is packed','查看打包逻辑')+' ↗');
  link(title,'tools/pack.py');
  for(const el of layout)block.add(new Option(el.name+' · '+el.n+'×'+el.k,el.name));
  let sample=null,chosen=null;
  function detail(){
    const {part,r,c,i}=chosen;
    const v=data[i];
    pos.textContent=part.name+'['+r+(part.k>1?', '+c:'')+'] = '+v+' · '+t('byte ','字节 ')+(4*i)+' · '+fmtByte(new Uint8Array(binaryData,4*i,4));
    physical.textContent=part.name!=='weight'?t('Read directly from the verified file.','以上值直接读取自校验通过的原文件。'):
      sample?.feature?t('One term before clipping','限幅前单项贡献')+' · '+dot(sample.feature[r])+' × '+dot(v)+' = '+dot(Math.fround(v*sample.feature[r]))+
        t('. The model sums all 11,048 terms for this joint.', '。该关节的输出来自全部 11,048 项的累加。'):
        t('Run the policy to see this coefficient multiplied by its input.','执行策略后可查看此项系数乘以输入的结果。');
    parts.hidden=true;
    if(part.name==='weight'&&sample?.feature){
      // Read-only accounting of one normalized output. No value is returned to the simulation.
      const w=part.off,a=sample.feature;
      let sum=0,base=0;
      for(let q=0;q<a.length;q++){
        sum=Math.fround(sum+Math.fround(data[w+part.k*q+c]*a[q]));
        if(q===571)base=sum;
      }
      const lo=data[layout.find(l=>l.name==='low').off+c],hi=data[layout.find(l=>l.name==='high').off+c];
      const bounded=Math.max(lo,Math.min(hi,sum));
      parts.hidden=false;
      parts.textContent=t('Read-only sum','只读核算')+' · '+t('base ','基础 ')+dot(base)+' · '+t('with centers ','含中心 ')+dot(sum)+
        ' · '+t('clipped ','限幅 ')+dot(bounded)+' · '+t('WASM output ','WASM 输出 ')+dot(sample.action[c])+
        ' · '+t('after lift adjustment Δ ','抬腿修正后 Δ ')+dot(sample.action[c]-bounded);
    }
  }
  function show(){
    const part=layout.find(l=>l.name===block.value);
    row.max=part.n-1;col.max=part.k-1;
    row.value=Math.min(part.n-1,Math.max(0,Math.trunc(+row.value||0)));
    col.value=Math.min(part.k-1,Math.max(0,Math.trunc(+col.value||0)));
    const r=+row.value,c=+col.value;
    chosen={r,c,part,i:part.off+r*part.k+c};
    const start=Math.max(0,Math.min(part.n-7,r-3)),left=Math.max(0,Math.min(part.k-3,c-1));
    table.replaceChildren();
    for(let j=start-1;j<Math.min(start+7,part.n);j++){
      const tr=add(table,'tr');
      add(tr,'th','',j<start?'#':String(j));
      for(let p=left;p<Math.min(left+3,part.k);p++){
        if(j<start){add(tr,'th','',String(p));continue}
        const cell=add(tr,'td',j===r&&p===c?'o1-pick':'');
        const b=add(cell,'button','',dot(data[part.off+j*part.k+p]));
        b.onclick=()=>{row.value=j;col.value=p;show()};
      }
    }
    detail();
  }
  block.onchange=()=>{row.value=col.value=0;show()};row.onchange=col.onchange=show;
  return {
    inspect(j,gate){
      block.value='weight';row.value=gate==null?0:572+97*gate;col.value=j;show();
    },
    update(e){sample=e;if(chosen)detail()}
  };
}

export function editor({panel,signal,tr:t,pretty},data,{inspect,pause,joint}){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const scroll=$('.scrollcode'),listing=$('.listing'),raw=$('.rv-raw'),intro=$('.rv-guide'),
    picker=$('.rv-rawbar select'),rawAnchor=$('.rv-rawbar a'),pre=$('.rv-raw pre'),matrix=$('.o1-matrix');
  const store=weights(matrix,t,data.coefficients);
  const definitions=guide(t),elements=[],source={},modes=all('[data-version]');
  let mode='trace',selectedFile='',current=null,records=[],at=-1,complete=false;
  let sections=[],lastHot,lines=[],focusGate;
  const caller=tracePanel(scroll,t,(_,i)=>inspect(i),{signal,activeCall:true,
    note:t('Select a call to see its robot pose and output. The four visits to the servo and the physics engine are distinct. The exponential calls are grouped at the first and the last one.',
    '点击一次调用，可回看它对应的机体姿态和输出。每拍的四次伺服与物理调用单独记录。指数函数按首个与其余调用分组。')});
  $('.exec-button').addEventListener('click',pause,{capture:true,signal});
  function reveal(row,isRaw=false){
    if(!row||scroll.hidden)return;
    const a=scroll.getBoundingClientRect(),b=row.getBoundingClientRect();
    if(b.top<a.top+(isRaw?45:2)||b.bottom>a.bottom-3)
      scroll.scrollTop+=b.top-a.top-scroll.clientHeight*.34;
  }
  for(const [name,contents] of Object.entries(data.sources)){
    source[name]=contents.split('\n');
    picker.add(new Option(name,name));
  }
  picker.add(new Option(binary,binary));
  const about=add(intro,'section','o1-summary');
  add(about,'h4','',t('Supervised imitation · inference only','有监督模仿 · 只展示推理'));
  add(about,'p','',t('The author fits gains to labeled joint targets. The demonstration trajectories were not published. Here the released table drives a running simulation. There is no online training or verified program search.',
    '作者使用带关节动作标签的示范数据拟合反馈系数，原始示范轨迹未公开。这里用已发布的系数驱动实时仿真，不进行训练，也没有可核验的程序搜索过程。'));
  add(about,'p','',t('The trace stops at JavaScript calls and WASM boundaries. Compiled C positions identify where each observation became available.',
    '逐行模式在 JavaScript 调用与 WASM 边界停顿。C 语言行号指向当前读数的来源。'));
  add(about,'p','',t('Test window uses the author’s fixed duration. Course edge uses the web demo’s position limits. Our two extra checks use a flat-ground reversal and a speed change on 18 cm stairs at μ = 0.55.',
    '测试时窗沿用作者的固定时长。场地边界沿用作者网页的位置限制。另设平地变速倒走、18 厘米楼梯变速两项对照，后者摩擦系数为 0.55。'));
  if(!data.jspi)add(about,'p','',t('This browser cannot suspend inside WASM. The two exponential readings are inspectable on return.',
    '当前浏览器无法在 WASM 内暂停，可在返回后查看两组指数调用读数。'));
  for(const key of ['hl/refit.py','hl/schedule.py']){
    link(add(about,'a','',key+' ↗'),key);about.append('   ');
  }
  for(const [i,def] of definitions.entries()){
    const text=source[def.file][def.line-1].trim();
    const row=add(listing,'div','rv-row');row.dataset.source=def.file;row.dataset.pos=def.line;row.dataset.tag=def.key;
    const button=add(row,'button','statement');
    add(button,'b','',String(def.line));
    const cell=add(button,'span','rv-statement');
    const small=add(cell,'small','',def.title),value=add(small,'output');
    const code=add(cell,'code');code.append(pretty(text));code.title=def.file+' · '+text;
    row.value=value;elements.push(row);
    const section=add(intro,'section');sections.push(section);
    add(section,'h4','',def.title);add(section,'p','',def.description);
    link(add(section,'a','',def.file+' L'+def.line+' ↗'),def.file,def.line);
    button.onclick=()=>{
      const visit=records.findLastIndex(e=>e.tag===def.key);
      if(visit>=0)inspect(visit);else show('raw',def.file,def.line);
    };
  }
  function file(name,line){
    const changed=name!==selectedFile;
    const isTable=name===binary;
    selectedFile=picker.value=name;
    pre.hidden=isTable;matrix.hidden=!isTable;
    link(rawAnchor,name,line);
    if(isTable){
      store.inspect(joint(),focusGate);
      store.update(records[at]);
      scroll.scrollTop=0;return;
    }
    if(changed){
      lines=[];pre.replaceChildren();
      for(const [i,text] of source[name].entries()){
        const row=add(pre,'span','rv-srcrow');lines[i+1]=row;
        add(row,'i','',String(i+1));add(row,'code','',text||' ');
      }
    }
    lastHot?.classList.remove('rv-hot');
    lastHot=lines[line];
    if(!lastHot){scroll.scrollTop=0;return}
    lastHot.classList.add('rv-hot');reveal(lastHot,true);
  }
  function show(which,name,line){
    pause();
    mode=which;caller.close();
    $('.bench').dataset.mode=mode;
    for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.version===mode));
    raw.hidden=mode!=='raw';listing.hidden=mode!=='trace';intro.hidden=mode!=='guide';
    scroll.scrollTop=0;
    if(records.length)paint(records,at,complete);
    if(mode==='raw')file(name||current?.file||'docs/simulation.js',line??current?.line);
    if(mode==='trace')reveal(elements[definitions.indexOf(current)]);
  }
  function paint(frames,index,done){
    records=frames;at=index;complete=done;
    const currentFrame=records[index],j=joint(),m=data.robot.joints[j];
    const values=[],seq=currentFrame.cycle,visited=[];
    const ops=records.map((frame,k)=>{
      const i=definitions.findIndex(def=>def.key===frame.tag),d=definitions[i];
      const value=d.output(frame,j,m);
      if(k<=index){values[i]=value;visited[i]=seq}
      return {line:i,sourceLine:d.line,owner:d.owner,calls:calls(frame),value};
    });
    const line=ops[index].line;
    current=definitions[line];
    const flag=index<frames.length-1?line:-1;
    const trace={seq,visited,ops,complete:done,label:t('Tick ','控制拍 ')+seq};
    caller.paint({trace,line,values},mode==='trace',elements,flag);
    for(const [i,row] of elements.entries()){
      row.classList.toggle('on',i===line);
      sections[i].classList.toggle('rv-hot',i===line);
      update(row.value,values[i]||'');
    }
    $('.watch span').textContent=current.title;
    const out=$('.watch output');out.textContent=out.title=ops[index].value;
    const loc=$('.rv-location');
    loc.textContent=mode==='raw'?t('Trace','跟踪'):current.file.split('/').at(-1)+' · '+current.line;
    loc.title=mode==='raw'?t('Return to live trace','返回执行跟踪'):t('View source','查看源码');
    $('.bench').dataset.file=current.file;
    $('.bench').dataset.line=current.line;
    if(mode==='trace'&&!caller.expanded)reveal(elements[line]);
    if(mode==='raw'){
      if(selectedFile===binary)store.update(currentFrame);
      else if(selectedFile===current.file)file(selectedFile,current.line);
    }
  }
  for(const b of modes)b.onclick=()=>show(b.dataset.version);
  picker.onchange=()=>{pause();file(picker.value,0)};
  $('.rv-location').onclick=()=>show(mode==='raw'?'trace':'raw');
  show('trace');
  return {paint,inspectWeights(index){focusGate=index;show('raw',binary,0)}};
}
