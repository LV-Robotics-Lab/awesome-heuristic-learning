import {view} from '../program-view/view.js';
import {sample,tree} from './source.js';
import {decode} from './photo.js';
import {program,reading,modeNames,label} from './steps.js';
import {display} from './display.js';

export async function mount(c){
  const {signal,tr:t}=c;
  const key=new URL(location.href).searchParams.get('boxSample')==='cat'?'cat':'cyclist';
  let decoded=await decode(await sample(key,signal));
  if(signal.aborted)return;
  const top='<span class="sb-picker">SwiftBox</span>'+
    '<select class="sb-sample" disabled aria-label="'+t('Input','输入')+'"><option value="cyclist">'+t('Cyclist','骑行')+'</option>'+
    '<option value="cat">'+t('Cat','猫')+'</option><option value="local" hidden>'+t('Local','本地')+'</option></select>'+
    '<button class="sb-pick" type="button" disabled>'+t('My photo','选照片')+'</button>'+
    '<input class="sb-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>';
  const html='<div class="sb-picture"><canvas aria-label="'+t('Detected objects','检测框')+'"></canvas>'+
    '<output class="sb-info"></output><output class="sb-coords"></output></div>'+
    '<div class="sb-summary"><div class="sb-matches"></div><output class="sb-total"></output></div>'+
    '<div class="sb-views"><output></output><div class="sb-strip"></div></div>'+
    '<div class="sb-options"><select class="sb-mode" disabled aria-label="'+t('Preset','检测档位')+'">'+
    modeNames(t).map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select>'+
    '<label>'+t('Cutoff','阈值')+'<input class="sb-cut" type="range" min="1" max="100" value="40"></label><output>0.40</output></div>';
  const note=t('NJU-SOARLAB · Select a box to see its corners. Dashed boxes fall below the cutoff. The strip compares view sizes returned after detection. Your photo stays on this device.',
    'NJU-SOARLAB · 点选框查看坐标。虚线表示正在读取的低分框，缩略图对比检测完成后返回的各视图尺寸。照片只在本机处理。');
  view(c,{
    id:'swiftbox',top,html,link:tree,note,cycles:true,showInitial:true,chunk:256,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Checking the SwiftBox detector and parameters…','正在校验 SwiftBox 检测程序和参数…'),
    traceNote:t('The original JavaScript bridge pauses at each call into the detector. The label lookups share one row. sb_run completes all views inside WebAssembly before any boxes are read.',
      '原版 JavaScript 接口在各次调用后暂停，类别查询合并为一行。sb_run 在 WebAssembly 内一次算完所有视图，随后接口才开始读框。'),
    bind(a){
      const {$}=a,mode=$('.sb-mode'),choose=$('.sb-sample'),file=$('.sb-file'),pick=$('.sb-pick');
      if(c.imagePicker)$('.sb-picker').replaceWith(c.imagePicker('swiftbox'));
      choose.value=key;mode.value='3';
      let boxes,rasters,labels,total,time,active=key;
      const scene=display(a,i=>label(t,labels,i));
      const config=()=>({mode:+mode.value,rgba:decoded.rgba,w:decoded.w,h:decoded.h});
      function lock(locked){for(const el of [mode,choose,pick])el.disabled=locked}
      async function load(next,blob){
        a.pause();lock(true);
        try{
          const img=await decode(blob||await sample(next,signal));
          if(signal.aborted)return;
          decoded=img;active=next;choose.value=next;
          const url=new URL(location.href);
          if(next==='cat')url.searchParams.set('boxSample',next);else url.searchParams.delete('boxSample');
          history.replaceState(null,'',url);
          a.note(note);a.start(config());
        }catch{
          if(!signal.aborted){
            choose.value=active;
            a.note(t('Unable to read this picture. Try a PNG, JPEG or WebP file.','无法读取图片，请尝试 PNG、JPEG 或 WebP 文件。'));
          }
        }finally{lock(false)}
      }
      choose.onchange=()=>load(choose.value);
      pick.onclick=()=>file.click();
      file.onchange=()=>{
        const f=file.files[0];file.value='';
        if(f)load('local',f);
      };
      mode.onchange=()=>{a.note(note);a.start(config())};
      return {
        files:info=>info.files,
        ready(){lock(false);return config()},
        program(){labels=[];boxes=[];rasters=[];total=time=null;scene.reset(decoded.photo,boxes,rasters);return program(t)},
        byLine:()=>true,
        value:e=>reading(t,e,labels),
        received(e){
          if(e.labels)labels=e.labels;
          if(e.box)boxes.push(e.box);
          if(e.raster)rasters.push(e.raster);
          if(e.ms!=null){total=e.n;time=e.ms}
          Object.assign(e,{nb:boxes.length,nr:rasters.length,total,time});
        },
        paint(e){scene.paint(e)},
        reject(why){
          scene.reset(decoded.photo,[],[]);scene.paint(null);
          a.note(t('Detection failed. Try another photo or preset. ','检测失败，请更换照片或档位。')+why);
          return true;
        }
      };
    }
  });
}
