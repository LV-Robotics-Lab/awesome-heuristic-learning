import {view} from '../program-view/view.js';
import {program} from './steps.js';
import {monitor} from './monitor.js';

export function mount(context){speech(context,false)}
export function speech(context,small){
  const {tr:t}=context,id=small?'tts993':'tinytts';
  const tree=small?'https://github.com/Riverotime/tts-993b-zh/tree/817235e6baf164be45260621b0aa202611e2f7cb':
    'https://github.com/nanguoyu/tinyTTS/tree/9d36446d894eedd3def872fd847f3a336da7c134';
  const examples=small?['ni3 hao3 shi4 jie4','ma1 ma2 ma3 ma4','ni3 hao3 ma5 ?','qing3 wen4 tu2 shu1 guan3 zen3 me5 zou3 ?']:
    ['你好世界','你好，Hello','Hello world!','今天星期几？','妈妈买米'];
  const top='<select class="sp-engine" aria-label="'+t('Speech engine','合成器')+'">'+
    '<option value="tinytts">tinyTTS · '+t('Bilingual','中英双语')+'</option>'+
    '<option value="tts993">993 B · '+t('Pinyin','拼音')+'</option></select>'+
    '<select class="sp-examples" aria-label="'+t('Examples','示例')+'" disabled><option value="">'+t('Examples','示例')+'</option>'+
    examples.map(x=>'<option>'+x+'</option>').join('')+'</select>';
  const label=small?t('Pinyin 1–5 · max 12 syllables','数字 1–5 标调的拼音，最多 12 个音节'):
    t('Chinese or English · up to 24 characters','中文或英文，最多 24 个字符');
  const html='<div class="sp-studio"><form class="sp-form">'+
    '<label><span>'+label+'</span><input disabled autocomplete="off" spellcheck="false" maxlength="'+(small?96:24)+'"></label>'+
    '<button disabled>'+t('Synthesize','合成')+'</button></form>'+
    '<div class="sp-stage"><div class="sp-metrics"><span class="sp-unit"></span><output></output></div>'+
    '<div class="sp-tiles"></div></div><div class="sp-signal"><canvas aria-label="'+t('Waveform','波形')+'"></canvas></div>'+
    '<div class="sp-bottom"><div><strong class="sp-message" role="status"></strong><div class="sp-clock"></div></div>'+
    '<button class="sp-play" disabled></button></div></div>';
  view(context,{
    id,top,html,link:tree,style:new URL('./style.css',import.meta.url),
    worker:new URL('./worker.js',import.meta.url),boot:{id},cycles:true,showInitial:true,delay:180,followFiles:true,
    loading:small?t('Loading Python and NumPy…','正在加载 Python 和 NumPy…'):t('Loading Python…','正在加载 Python…'),
    note:small?t('Riverotime · The 993 bytes cover the acoustic engine. A separate script converts pinyin. Noise seed 12.','Riverotime · 993 字节只计声学引擎。拼音转换使用单独脚本。噪声种子为 12。'):
      t('nanguoyu · Mandarin uses syllables and English uses phone IDs. T6 marks a short third tone. Unrecognized characters may be skipped.','nanguoyu · 中文按音节展示，英文按音素编号展示。T6 表示半三声。未识别的字符可能被跳过。'),
    traceNote:t('The worker runs the original Python, then replays sampled statements with their actual values. Counts cover Python calls inside the source files between stops.','后台线程运行 Python 原程序，随后按真实数值回放选定的语句。次数统计两个停点间源文件内的 Python 函数调用。'),
    bind(a){
      const {$}=a;
      const engine=$('.sp-engine'),input=$('.sp-form input'),submit=$('.sp-form button'),examplesMenu=$('.sp-examples');
      engine.value=id;
      engine.onchange=()=>{location.hash=engine.value};
      input.value=examples[0];
      const player=monitor(a);
      let parts=[],samples=0;
      function start(){
        if(!input.value.trim()){input.focus();return}
        a.start({text:input.value.trim()});
      }
      $('.sp-form').onsubmit=e=>{e.preventDefault();start()};
      input.oninput=()=>{a.edit();submit.disabled=!input.value.trim()};
      examplesMenu.onchange=()=>{
        if(!examplesMenu.value)return;
        input.value=examplesMenu.value;examplesMenu.value='';submit.disabled=false;start();
      };
      return {
        files(info){
          return Object.fromEntries(Object.entries(info).map(([name,text])=>[name,{text,link:tree.replace('/tree/','/blob/')+'/'+name}]));
        },
        ready(){
          examplesMenu.disabled=input.disabled=submit.disabled=false;
          return {text:input.value};
        },
        program(){parts=[];samples=0;return program(t,small)},
        byLine:()=>true,
        value:e=>e.value,
        received(e){
          if(e.add)parts=[...parts,e.add];
          if(e.index!=null||e.curves){
            parts=parts.map((p,i)=>e.curves?{...p,pitch:e.curves[i]}:i===e.index?{...p,...(e.pitch?{pitch:e.pitch}:{signal:e.signal})}:p);
          }
          if(e.samples)samples=e.samples;
          e.parts=parts;e.samples=samples;
          if(e.pcm){
            const data=Uint8Array.from(atob(e.pcm),c=>c.charCodeAt(0));
            e.audio=new Int16Array(data.buffer);delete e.pcm;
          }
        },
        reject(why){
          if(!['empty','pinyin'].includes(why))return false;
          player.error(small?t('Try numbered syllables, e.g. ni3 hao3.','请用数字标调，例如 ni3 hao3。'):
            t('Try a Chinese or English phrase.','请输入常用中文或英文短句。'));
          return true;
        },
        paint:player.paint
      };
    }
  });
}
