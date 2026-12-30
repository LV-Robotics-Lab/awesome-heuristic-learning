import {nested} from '../calls.js';
import {inputs} from './inputs.js?v=list';
import {classify,bytes} from './model.js?v=branch';
import {plot} from './plots.js';
import {verified} from '../upstream.js';

const lines=[
  "x = pcm16.astype(float) / 32768",
  "p = 10  # default for flat audio",
  "if x.size and x.min() < x.max():",
  "    x = pad_or_crop(x, 16000).reshape(50, 320)",
  "    a = pool_18(abs(rfft(x * hann(320))))",
  "    e = normalize(a.sum(axis=1) + .01)",
  "    h = warp(e) @ log(a + .003)",
  "    f = append_peak_features(center(h), e)",
  "    key = bytes.fromhex(packed)",
  "    W = int64_powers(key, range(11, 23))",
  "    scores = W @ f",
  "    p = argmax(scores)",
  "return p"
];
export function decode(buf,limit=16000){
  const data=new DataView(buf),u=i=>data.getUint32(i,true),w=i=>data.getUint16(i,true);
  if(buf.byteLength>=44&&u(0)===0x46464952&&u(8)===0x45564157){
    let mono=false;
    for(let i=12;i+8<=buf.byteLength;){
      const tag=u(i),n=u(i+4);i+=8;
      if(i+n>buf.byteLength)break;
      if(tag===0x20746d66&&n>=16)mono=w(i)===1&&w(i+2)===1&&u(i+4)===16000&&w(i+14)===16;
      if(tag===0x61746164&&mono&&n>0&&!(n%2))return new Int16Array(buf,i,Math.min(n/2,limit));
      i+=n+(n%2);
    }
  }
  throw Error('PCM16');
}
export async function load({view,zh,signal,restart,seekTo}){
  const t=(en,cn)=>zh?cn:en;
  const name=i=>i===10?t('Silence','静音'):i===11?t('Other','其他词'):inputs.labels[i];
  const params=new URL(location.href).searchParams;
  let i=Math.max(0,inputs.labels.indexOf(params.get('word'))),miss=params.get('set')==='miss';
  const box=document.createElement('div');box.className='sc-player';
  box.innerHTML=`<div class="sc-sets"><button>${t('Correct','识别正确')}</button><button>${t('Mistakes','识别错误')}</button>
    <button class="sc-upload">${t('Open WAV','选择 WAV')}</button><input hidden type="file" accept=".wav,audio/wav"></div>
    <div class="sc-deck"><div><small>${t('Recording','录音')}</small><strong></strong></div>
      <audio preload="auto" controls></audio>
      <div><small>${t('Prediction','预测')}</small><strong></strong></div></div>
    <div class="sc-signal">
      <div><select aria-label="${t('Inspect an array','检查中间数组')}"></select><output></output></div>
      <canvas tabindex="0" role="img"></canvas>
    </div>
    <div class="sc-wordset"></div>
    <div class="sc-note"><a target="_blank" rel="noopener" href="https://huggingface.co/datasets/google/speech_commands">Speech Commands v0.01 · CC BY 4.0 ↗</a>
       <button>${t('Finish','算到最后')}</button></div>`;
  const q=x=>box.querySelector(x),audio=q('audio'),label=q('.sc-deck strong'),guess=q('.sc-deck div:last-child strong');
  const chart=plot(q('.sc-signal'),t,name);
  const buttons=Array.from(box.querySelectorAll('.sc-sets button')).slice(0,2);
  const words=inputs.labels.map((_,j)=>{
    const b=document.createElement('button');b.textContent=name(j);b.lang=zh&&j>=10?'zh':'en';
    b.onclick=()=>show(j,wantedSet);q('.sc-wordset').append(b);return b;
  });
  let pcm,handle,request=0,s={},wantedIndex=i,wantedSet=miss;
  const finish=q('.sc-note button');
  function loading(busy){
    box.setAttribute('aria-busy',busy);
    finish.disabled=busy;
    finish.textContent=busy?t('Loading…','载入中…'):t('Finish','算到最后');
  }
  function clear(){audio.pause();if(handle)URL.revokeObjectURL(handle);handle=null}
  function update(data,index,set,caption,title,local=false){
    pcm=decode(data);clear();i=index;miss=set;
    wantedIndex=i;wantedSet=miss;
    loading(false);
    box.dataset.speechWord=inputs.labels[i]||'';
    box.dataset.speechSet=miss?'miss':'';
    label.textContent=caption;label.title=title;
    audio.src=handle=URL.createObjectURL(new Blob([data],{type:'audio/wav'}));
    audio.ariaLabel=caption;
    words.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',!local&&j===Number(miss)));
    task.reset();
    restart({preservePause:true});
  }
  async function show(index,set){
    const token=++request;
    wantedIndex=index;wantedSet=set;
    loading(true);audio.pause();
    const example=inputs.examples[index+(set?12:0)];
    try{
      const res=await fetch(new URL(inputs.labels[index]+(set?'-miss':'')+'.wav?v='+example.sha.slice(0,12),import.meta.url),{signal});
      if(!res.ok)throw Error('WAV '+res.status);
      const data=await verified(await res.arrayBuffer(),example.sha);
      if(signal.aborted||request!==token)return;
      update(data,index,set,index===11?example.file.split('/')[0]:name(index),example.file);
    }catch(error){
      if(signal.aborted||request!==token)return;
      if(!pcm)throw error;
      loading(false);
      wantedIndex=i;wantedSet=miss;
      finish.textContent=t('Clip unavailable','录音加载失败');
    }
  }
  buttons.forEach((b,k)=>b.onclick=()=>show(Math.max(wantedIndex,0),!!k));
  q('.sc-upload').onclick=()=>q('input').click();
  q('input').onchange=async ev=>{
    const f=ev.target.files[0];if(!f)return;
    ev.target.value='';const token=++request;
    try{
      if(f.size>4e6)throw Error('Size');
      const data=await f.arrayBuffer();
      if(signal.aborted||token!==request)return;
      update(data,-1,false,t('My WAV','我的录音'),f.name,true);
      q('.sc-upload').textContent=t('Open WAV','选择 WAV');
    }catch{if(token!==request||signal.aborted)return;loading(false);wantedIndex=i;wantedSet=miss;q('.sc-upload').textContent=t('16 kHz mono','16 kHz 单声道')}
  };
  q('.sc-note button').onclick=()=>seekTo(()=>false,true);
  const note=t('Keep the first second of 16 kHz mono PCM16. Local files stay on this device.','取 16 kHz 单声道 PCM16 的第一秒。自选文件留在本机。');
  q('.sc-upload').title=note;
  const task={lines,dt:3.25,source:'https://x.com/LotusDecoder/status/2137430865584238683',
    raw:'',language:'NumPy',guide:{
      title:t('Which word did you hear?','你听到了哪个词？'),
      summary:t('The program hears one second of audio and picks the best of 12 answers. Try Mistakes to hear what trips it up. The word clips come from the author’s test list. The two silence examples come from a separate public test set.','输入一秒声音，程序从 12 个答案中选一个。点「识别错误」可以听它在哪些词上出错。单词录音来自作者指定的测试名单，两条静音示例取自另一份公开测试包。'),
      notes:[note+' '+t('The original formula and Chrome agree on all 6,835 spoken clips.','在全部 6,835 条单词录音上，原始公式与浏览器逐条预测一致。'),
        t('Class 10 is silence. An empty or constant signal skips the feature calculation.','下标 10 是静音。遇到空白或恒定信号，跳过特征计算。'),
        t('Compare the smallest and largest samples before adding zeros. A flat clip goes directly to the default result.','在末尾补零前比较最大与最小采样值。两者相等时直接返回默认类别。'),
        t('50 non-overlapping frames of 320 samples cover one second. Pad short clips with zeros.','分成 50 帧，每帧 320 个采样点，长度不足补零。'),
        t('A Hann window tapers each frame. Add the magnitudes of the Fourier coefficients in 18 bands, starting at bin 3.','逐帧乘汉宁窗做傅里叶变换，从第 3 个频点开始，将幅度汇成 18 段。'),
        t('e is the sum of magnitudes plus 0.01 per frame, divided by its mean over time.','e 是每帧幅度和加 0.01，再除以全段均值。'),
        t('Ten windows are placed along cumulative sound energy. This gives louder parts of the word more space.','沿累计能量放置十个窗口。发音响亮的片段在表示中占更多空间。'),
        t('Subtract the mean in each row and half the column mean. Append 6, peak energy and 9 divided by that peak.','减去每行均值，再减去列均值的一半，拼上 6、最大能量和 9 除以最大能量。'),
        t('The original stores 183 bytes as printable characters. Select Key to inspect them. Click the plot or use the arrow keys to move.','原版用可见字符存储 183 个字节。选择「字节」，点击图形或使用方向键逐项查看。'),
        t('Each class uses a different exponent. Select Weights to see the signed 64-bit result after overflow. Blue means negative, green means positive.','每类使用不同的指数。选择「权重」查看溢出后的有符号 64 位整数。蓝色为负，绿色为正。'),
        t('The feature vector has 183 entries. Each row of W gives one class score.','特征有 183 项。W 每行与其点乘，得到一个类别的分数。'),
        t('Choose the highest of 12 scores. On the 2,567 commands, that gives 1,883 correct. Limiting the choice to the ten words gives 1,918 correct (74.7%).','从 12 类得分中取最大项。在 2,567 条口令中答对 1,883 条。如果限定在十个口令中选，答对 1,918 条（74.7%）。'),
        t('Return the class. A constant signal never visits the score or argmax lines.','返回类别。恒定信号会跳过评分和取最大值这两行。')
      ]
    },
    reset(){s={}},
    tick(){return nested('classify',classify(pcm,s))},
    draw(){
      chart.update(s,pcm);
      guess.textContent=s.result==null?'…':name(s.result);
      guess.dataset.hit=s.result==null||i<0?'':String(i===s.result);
    },
    time(){return (pcm.length/16000).toFixed(2)+' s'},
    readout(){return [[t('Samples','采样点'),pcm.length],[t('Weights','参数'),bytes.length+' B'],[t('Class','类别'),s.result??'—']]},
    destroy(){chart.close();clear()}
  };
  const literal=String.fromCharCode(...bytes);
  const program=['from numpy import*',"x=array(X,'d')",'p=10','if x.size and-1e99<x.min()<x.max()<1e99:',
    ' x.resize(50,320,refcheck=0)',' a=add.reduceat(abs(fft.rfft(x*hanning(320))),r_[3:21]**2//3,1)',
    ' e=a.sum(1)+.01',' e/=e.mean()',' h=exp(-((c_[2:50:5]+e/2-e.cumsum())/5)**2)*e**.6@log(a+.003)',
    ' h-=h.mean(1)[:,None]',' h-=h.mean(0)/2',' s=[*b"'+literal+'"]**int64(c_[11:23])@r_[h.flat,6,(m:=e.max()),9/m]',' p=int(s.argmax())',''].join('\n');
  await verified(new TextEncoder().encode(program),'f78aed45b91d89e6889e9780d03350eb7359f580127bde2e482eecea4af9f972');
  task.raw=program;
  await show(i,miss);
  view.append(box);
  return task;
}
