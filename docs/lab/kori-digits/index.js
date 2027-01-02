import {view,tag} from '../program-view/view.js';
import {dataset} from '../mnist/test-set.js';
import {centerURL} from './runtime.js';
import {guide,sourceLine,statement} from './steps.js';
import {graphic,sketch} from './draw.js';

const sides=['up','down','left','right'],icons=['↑','↓','←','→'],sizes=[147,154];
const id='kori-digits';
const fmt=n=>n>0?'+'+n:String(n);
const offset=(dx,dy)=>'('+fmt(dx)+', '+fmt(dy)+')';
export function mount(c){
  const {tr:t,svg,signal}=c;
  const params=new URLSearchParams(location.search);
  const query=params.get('shiftIndex'),initial=/^\d{1,4}$/.test(query)?+query:167;
  let side=sides.indexOf(params.get('shiftDir'));if(side<0)side=3;
  const names=[t('Up','上'),t('Down','下'),t('Left','左'),t('Right','右')];
  const top='<span class="kd-picker"></span><button disabled class="kd-prev" aria-label="'+t('Previous','上一张')+'">'+svg('left')+'</button>'+
    '<label class="kd-index">#<input type="number" inputmode="numeric" aria-label="'+t('MNIST index','测试图编号')+'" min="0" max="9999" value="'+initial+'" disabled></label>'+
    '<button disabled class="kd-next" aria-label="'+t('Next','下一张')+'">'+svg('right')+'</button>'+
    '<button disabled class="kd-draw">'+t('Draw','手写')+'</button>';
  const html='<div class="kd-images">'+[t('Input','输入'),t('Shifted','平移后'),t('Centered','居中后')].map((s,i)=>
    '<div><small>'+s+'</small><div><canvas aria-label="'+(i?s:t('Draw a digit','在此手写一个数字'))+'"></canvas></div><output></output></div>').join('')+'</div>'+
    '<div class="kd-status"></div><div class="kd-models"></div><div class="kd-strip"></div>'+
    '<dialog class="kd-dialog"><form method="dialog"><button>'+t('Close','关闭')+' ×</button><strong></strong></form>'+
    '<p>'+t('The smallest score wins. The key below generates ten rows of weights.','分数最小的类别胜出。下方字节串生成十行权重。')+'</p>'+
    '<code></code><table><thead><tr><th>'+t('Digit','数字')+'</th><th>'+t('Shifted','平移后')+'</th><th>'+t('Centered','居中后')+'</th></tr></thead>'+
    '<tbody></tbody></table></dialog>';
  const note=t('Kori · Draw on the first tile or choose a test index. The orange dot marks the ink center and the cross marks pixel (14, 14). Read each direction as 147 B and 154 B before → after. Tap a model for scores and its key.',
    'Kori · 在首格手写，或选择测试图编号。橙点是墨迹质心，十字标出像素 (14, 14)。方向格中每对预测依次是 147 B、154 B，箭头指向居中后的结果。点按模型可看得分和完整密钥。');
  const pending=dataset(signal).catch(()=>null);
  view(c,{id,top,html,note,link:centerURL,showInitial:true,cycles:true,followFiles:true,chunk:40,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Loading NumPy and the two classifiers…','正在加载 NumPy 和两个分类器…'),
    traceNote:t('Each cycle is one direction. The trace groups each original classifier call on its scoring line. NumPy uses 64-bit powers to match the native program. Centering adds code beyond both byte counts.',
      '每轮对应一个偏移方向。分类过程合并显示在原程序打分行，幂运算使用和原生程序一致的 64 位整数。居中逻辑不计入这两个字节数。'),
    bind(a){
      const {$,all}=a;
      $('.kd-picker').replaceWith(c.digitPicker(id));
      const number=$('.kd-index input'),draw=$('.kd-draw'),prev=$('.kd-prev'),next=$('.kd-next');
      const canvases=all('.kd-images canvas'),texts=all('.kd-images output'),status=$('.kd-status'),dialog=$('.kd-dialog');
      let test,index=initial,loaded=false,hand=false,input,active,keys,table,visited,center;
      const programs=sizes.map((n,j)=>{
        const btn=tag($('.kd-models'),'button','');
        tag(btn,'span','',n+' B');const out=tag(btn,'div','');
        btn.onclick=()=>{
          a.pause();
          const d=table[active],first=d[2+j],fixed=d[8+j];
          $('.kd-dialog strong').textContent=n+' B · '+names[active];
          $('.kd-dialog code').textContent=keys[j];
          const tbody=$('.kd-dialog tbody');tbody.replaceChildren();
          for(let k=0;k<10;k++){
            const row=tag(tbody,'tr');tag(row,'td','',k);
            for(const e of [first,fixed])tag(row,'td',e?.p===k?'kd-best':'',e?e.scores[k].toExponential(4):'—');
          }
          dialog.showModal();
        };
        return {btn,out};
      });
      const directions=names.map((name,i)=>{
        const btn=tag($('.kd-strip'),'button','');
        tag(btn,'span','',icons[i]+' '+name);
        const stat=tag(btn,'output','');
        btn.onclick=()=>{
          if(!input)return;
          side=i;address();
          a.seekTo(e=>e.d===i&&(e.pos===9||e.empty));
        };
        return {btn,stat};
      });
      function address(){
        const url=new URL(location.href);
        if(hand)url.searchParams.delete('shiftIndex');else url.searchParams.set('shiftIndex',index);
        url.searchParams.set('shiftDir',sides[side]);history.replaceState(null,'',url);
      }
      const pencil=sketch(canvases[0],()=>{
        hand=true;draw.textContent=t('Clear','清空');number.value='';input=null;
        a.edit();address();a.note(note);
      },pixels=>a.start({pixels,side}));
      draw.onclick=()=>{pencil.clear()};
      function testCase(i){
        index=i;number.value=i;
        const start=i*784;
        return {pixels:test.images.slice(start,start+784),label:test.labels[i],side};
      }
      function change(i){
        if(!test)return;
        pencil.stop();hand=false;draw.textContent=t('Draw','手写');
        a.start(testCase((i+10000)%10000));address();a.note(note);
      }
      prev.onclick=()=>change(index-1);next.onclick=()=>change(index+1);
      number.onchange=()=>{
        if(/^\d{1,4}$/.test(number.value))change(+number.value);
        else number.value=hand?'':index;
      };
      number.onkeydown=e=>{if(e.key==='Enter')number.blur()};
      function allow(){next.disabled=prev.disabled=number.disabled=!test||!loaded}
      pending.then(data=>{
        if(signal.aborted)return;
        test=data;allow();
        if(!test)a.note(t('Test images unavailable. Draw on the first tile to classify locally.','无法加载测试图。可以在首格手写进行本地识别。'));
        if(test&&loaded&&!hand)a.start(testCase(initial));
      });
      function display(e,config){
        const label=config?.label;
        const current=e?.d??0;active=current;
        const row=table?.[current]||{};
        const get=k=>row[k]?.step<=e?.step?row[k]:null;
        if(config&&(!e||e.pos===1))graphic(canvases[0],config.pixels);
        if(!config&&!hand)graphic(canvases[0]);
        const from=graphic(canvases[1],get(1)?.shifted,true),after=graphic(canvases[2],get(7)?.fixed,true);
        texts[0].textContent=hand?t('Write here','在此手写'):label==null?'MNIST':t('Label ','标签 ')+label;
        texts[1].textContent=e?icons[current]+' 2 px':'—';
        texts[2].textContent=get(6)?offset(get(6).dx,get(5).dy):get(5)?'(…, '+fmt(get(5).dy)+')':'—';
        let desc=hand?t('Draw one digit on the left.','请在左侧画一个数字。'):t('Loading test images…','正在读取测试图…');
        if(e){
          desc=names[current]+' · '+t('Ink center ','墨迹质心 ')+(from?'('+from.map(n=>n.toFixed(1)).join(', ')+')':'—');
          if(get(4))desc+=' · '+t('Mass ','总量 ')+get(4).mass;
          if(after)desc=desc.split(' · ')[1]+' → ('+after.map(n=>n.toFixed(1)).join(', ')+')';
          if(e.empty)desc=t('No ink left to center.','偏移后无墨迹，无法居中。');
        }
        status.textContent=desc;
        for(const [j,{btn,out}] of programs.entries()){
          btn.disabled=!get(2+j);
          btn.classList.toggle('kd-active',e?.pos===2+j||e?.pos===8+j);
          out.replaceChildren();
          for(const k of [2+j,8+j]){
            if(k===8+j)tag(out,'span','','→');
            const p=get(k)?.p;
            tag(out,'b',p==null||label==null?'':p===label?'kd-best':'kd-miss',p??'–');
          }
          btn.title=t('Inspect the scores','查看分数');
        }
        directions.forEach(({btn,stat},d)=>{
          const r=table?.[d]||{};
          btn.disabled=!config;btn.classList.toggle('kd-current',e?.d===d);
          const preds=k=>[k,k+1].map(j=>r[j]?.step<=e?.step?r[j].p:'·').join(' ');
          stat.textContent=preds(2)+' → '+preds(8);
          btn.title=t('147 B and 154 B, shifted → centered','147 B 和 154 B，偏移 → 居中');
        });
      }
      return {
        files:info=>info.files,
        ready({files}){
          center=files['center.py'].text.split('\n');
          keys=sizes.map(n=>files[n+'.py'].text.match(/b"[^"]+"/)[0]);
          draw.disabled=false;loaded=true;allow();canvases[0].style.pointerEvents='auto';
          if(test)return testCase(initial);
          display(null,null);return null;
        },
        program(config){table=sides.map(()=>({}));input=config;visited=0;return guide(t)},
        statement:pos=>statement(pos)??center[sourceLine(pos)-1].trim(),sourceLine,byLine:()=>true,
        value(e){
          if(e.n)return 'p = '+e.p;
          if(e.mass)return String(e.mass);
          if(e.pos===1)return offset(e.dx,e.dy);
          if(e.pos===7)return '28 × 28';
          return e.pos===5?'iy = '+fmt(e.dy):'ix = '+fmt(e.dx);
        },
        received(e){e.step=++visited;table[e.d][e.pos]=e},
        paint:display
      };
    }
  });
}
