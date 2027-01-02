import {view,tag} from '../program-view/view.js?v=line2';
import {verified} from '../upstream.js';
import {guide} from './guide.js';

const id='strokesum',url=name=>new URL(name,import.meta.url);
const source='https://github.com/bookworm1000-cyber/strokesum-13/blob/b7736f395b73ed25fa8f8292ab2c375cd4a5409f/';
const scribble='https://github.com/Karaoki15/scribble/blob/bea8ebf20f82124901677fe88523ce38270a720e/scribble.c';
const engine='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/strokesum/engine.mjs';

function tile(node,pixels,n=28,peak=255,axes){
  const canvas=tag(node,'canvas');
  canvas.width=canvas.height=n;
  const g=canvas.getContext('2d'),img=g.createImageData(n,n);
  for(let i=0;i<n*n;i++){
    const a=Math.min(1,pixels[i]/peak);
    img.data.set([a*(peak===255?255:126),a*255,a*(peak===255?255:197),255],4*i);
  }
  g.putImageData(img,0,0);
  if(axes){
    const {x,y,skew}=axes;
    g.translate(x+.5,y+.5);g.fillStyle='#ff824b';
    g.transform(1,0,skew,1,0,0);
    g.fillRect(-30,-.5,60,1);g.fillRect(-.5,-30,1,60);
  }
}
function project(node,e){
  node.replaceChildren();node.className='ss-stage';
  if(!e)return;
  if(e.words||e.ids){
    const data=e.words||e.ids;
    node.classList.add('ss-words');
    data.forEach((n,k)=>tag(node,'span',!e.words&&k%5===4?'ss-hot':'',String(n)));
  }else if(e.sketches){
    node.classList.add('ss-tiles');
    for(const p of e.sketches)tile(node,p);
  }else if(e.p)tile(node,e.p,28,255,e.f);
  else if(e.ink)tile(node,e.ink,24,1);
  else if(e.h||e.a||e.b){
    const n=e.h?24:e.a?5:2,count=e.b?8:5;
    const data=e.a||e.b;
    const maps=e.h?.maps||Array.from({length:count},(_,j)=>Array.from({length:n*n},(_,i)=>data[i*count+j]));
    const peak=Math.max(1e-12,...maps.flatMap(m=>Array.from(m)));
    node.classList.add('ss-tiles');
    for(const p of maps)tile(node,p,n,peak);
  }else if(e.scores){
    const rank=e.scores.map((_,i)=>i).sort((a,b)=>e.scores[b]-e.scores[a]).slice(0,5);
    const peak=Math.max(...e.scores.map(Math.abs))||1;
    node.classList.add('ss-bars');
    for(const k of rank){
      const row=tag(node,'div',k===e.digit?'ss-hot':'');
      tag(row,'b','',k);
      const line=tag(tag(row,'div'),'i'),score=e.scores[k]/peak;
      line.style.left=50+Math.min(0,50*score)+'%';line.style.width=Math.abs(50*score)+'%';
      tag(row,'output','',e.scores[k].toFixed(1));
    }
  }
}

export function mount(context){
  const {tr:t,signal,digitPicker}=context;
  const help=guide(t),desired=Number(new URLSearchParams(location.search).get('strokeIndex'));
  let index=Number.isInteger(desired)&&desired>=0&&desired<20?desired:0;
  const top='<a href="'+source+'strokesum.py" target="_blank" rel="noopener noreferrer">StrokeSum v2 ↗</a>'+
    '<a href="'+scribble+'" target="_blank" rel="noopener noreferrer">Scribble ↗</a>';
  const html='<div class="ss"><div class="ss-head"><b></b><button class="ss-data"></button></div>'+
    '<div class="ss-body"><div class="ss-input"><div></div><strong></strong></div>'+
    '<div class="ss-stage"></div><div class="ss-bank"></div></div>'+
    '<div class="ss-caption" aria-live="polite"></div><div class="ss-strip"></div></div>';
  view(context,{id,top,html,worker:url('worker.js'),style:url('style.css'),link:source+'digits.ss2',
    loading:t('Calibrating Scribble on synthetic pen strokes…','正在用合成笔迹初始化 Scribble…'),
    traceNote:t('Calls shows direct operations in the browser port’s run loop. The one-time calibration runs before the trace.','调用显示浏览器移植版 run 循环的直接操作。初始化在追踪开始前执行一次。'),
    note:t('13 B counts eight stroke IDs. Scribble generates the classifier. Test images #0–19 include two mistakes.','13 字节存放八个笔画编号，Scribble 生成分类器。测试集前 20 张中有两张误判。'),
    bind({$,all,start,detail}){
      const strip=$('.ss-strip'),input=$('.ss-input div'),bank=$('.ss-bank'),stage=$('.ss-stage');
      const title=$('.ss-head b'),caption=$('.ss-caption'),bytes=$('.ss-data');
      $('.stage-head a').before(digitPicker(id));
      const labels=fetch(url('labels.json'),{signal}).then(r=>r.arrayBuffer())
        .then(b=>verified(b,'671146b1193e981ecb39bbcd5a555620e6a716a960cc68c26df262f39534ebb4'))
        .then(b=>JSON.parse(new TextDecoder().decode(b))).catch(()=>null);
      let images,lines,active,files;
      const weights=k=>'prototype-'+k+'.json';
      const sample=i=>images.subarray(784*i,784*(i+1));
      function change(i){
        const u=new URL(location.href);u.searchParams.set('strokeIndex',i);history.replaceState(null,'',u);
        index=i;start({i});
      }
      return {
        files({source:src,code}){
          bytes.textContent=code+' ↗';bytes.onclick=()=>detail('digits.ss2');
          return files={'engine.mjs':{text:src,title:t('Browser port','浏览器移植版'),link:engine},
            'digits.ss2':{text:code.match(/../g).join(' '),title:'digits.ss2 · hex',archive:true,link:source+'digits.ss2'}};
        },
        ready(info){
          images=info.images;lines=info.lines;
          for(let i=0;i<20;i++){
            const b=tag(strip,'button');b.ariaLabel='MNIST #'+i;b.onclick=()=>change(i);
            tile(b,sample(i));
          }
          return {i:index};
        },
        program({i}){
          input.replaceChildren();tile(input,sample(i));$('.ss-input strong').textContent='MNIST #'+i;
          const buttons=all('.ss-strip button');
          buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
          strip.scrollLeft=buttons[i].offsetLeft-strip.clientWidth/2+buttons[i].clientWidth/2;
          return {size:'13 B',file:'engine.mjs',lines:Object.entries(help).map(([key,row])=>[lines[key],...row])};
        },
        received(e){
          if(!e.model)return;
          const k=e.inks.length,file=weights(k),title=t('Weights','权重')+' · '+k;
          if(files[file])return;
          const text=JSON.stringify({digit:k,id:e.id,bias:e.model.bias,w:[...e.model.w]},null,2);
          files[file]={text,title,link:engine+'#L'+lines.proto,archive:true};
          $('.rv-raw select').add(new Option(title,file));
        },
        value(e){
          if(e.last)return 'p = '+e.digit;
          if(e.sketches)return '#'+e.id+(e.model?' · bias '+e.model.bias.toFixed(2):' · 6 × 28 × 28');
          if(e.f)return 'skew '+e.f.skew.toFixed(3);
          if(e.h)return '5 × 4';
          if(e.p)return '28 × 28';
          if(e.ink)return '24 × 24';
          if(e.a)return '5 × 5 × 5';
          if(e.b)return '2 × 2 × 8';
          if(e.scores)return 'max '+Math.max(...e.scores).toFixed(3);
          return (e.words||e.ids).join(' ');
        },
        paint(e,{i}){
          active=e;
          title.textContent=e?help[e.tag][0]:t('Input','输入');
          project(stage,e);bank.replaceChildren();
          for(let k=0;k<10;k++){
            const now=k===e?.inks.length&&e?.sketches;
            const show=k<e?.inks.length||(now&&e.model);
            const item=tag(bank,show?'button':'div',now||k===e?.digit?'ss-active':'');
            if(show){
              item.ariaLabel=item.title=t('View weights for digit ','查看权重 · ')+k;
              item.onclick=()=>detail(weights(k));
            }
            const ink=now?e.sketches[0]:e?.inks[k];
            if(ink)tile(item,ink);
            tag(item,'b','',k);
          }
          caption.classList.toggle('ss-final',!!e?.last);
          if(e?.last){
            const text=t('Prediction','预测')+' '+e.digit;caption.textContent=text;
            labels.then(truth=>{if(truth&&active===e&&!signal.aborted)caption.textContent=text+'   ·   '+t('True digit','真实数字')+' '+truth[i]+(truth[i]===e.digit?'  ✓':'  ×')});
          }else if(e?.sketches)caption.textContent=t('Digit','数字')+' '+e.inks.length+'   ·   ID '+e.id+'   ·   '+(e.model?t('177 weights + bias','177 个权重 + 偏置'):t('6 pen paths','6 条笔迹'));
          else caption.textContent=({
            words:t('8 × 13 bits, least significant first','8 × 13 位，从低位读起'),
            ids:t('Orange IDs come from checksums','橙色编号由校验和推导'),
            fine:t('Five orientations × 25 cells','五种方向 × 25 格'),
            coarse:t('Eight directions × 4 cells','八个方向 × 4 格'),
            hollows:t('Closed · open left, right, up, down','封闭 · 向左、右、上、下开口'),
            scores:t('Top five · highest score wins','前五名 · 得分最高者胜出')
          })[e?.tag]||t('Select a stroke to see its weights.','点击笔迹查看权重。');
        }
      };
    }
  });
}
