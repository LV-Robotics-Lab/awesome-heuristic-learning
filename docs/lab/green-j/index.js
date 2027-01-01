import {physics} from '../jepa2265/simulation.js';
import {driveArm} from '../jepa2265/run.js';
import {Scene} from '../jepa2265/scene.js';
import {outline as baseOutline} from '../jepa2265/index.js';
import {settings,paints} from './inputs.js';
import {controller} from './controller.js';

const manifest='e7fd91f7d61638ca63ee3177f0f7c6c252a950c40bd10f1232756e7ec1cc80b7';
const letters='JEPA';

// Use the original colors from the model. Each block has several collision
// boxes. The fixed cameras and the external view share the same tint.
function paintModel(sim,paint){
  const {meta,model}=sim;
  if(!paints.includes(paint))throw Error('Unexpected palette');
  const colors=Array.from(letters,body=>meta.shapes.find(o=>o.body===body).color.slice());
  for(const shape of meta.shapes){
    const k=letters.indexOf(shape.body);
    if(k<0||shape.body.length!==1)continue;
    const rgba=colors[letters.indexOf(paint[k])];
    shape.color=rgba;
    model.geom_rgba.set(rgba,shape.i*4);
  }
}

function outline(options,t){
  const {revision}=options;
  const {indices,lines,guide}=baseOutline(options,t);
  const wrist=['304','308'].includes(revision);
  const method=revision==='301'||revision==='306'?
    t('The head camera separates colored regions, then scores their strokes against four templates.',
      '头部相机先分出色块，再用四个笔画模板给每块打分。'):
    wrist?t('The arm approaches by color or region. A wrist image determines the destination letter.',
      '机械臂先靠近色块或区域，再用腕部图像判断该放入哪个字母槽。'):
    revision==='yq'?t('YQ always uses the blue mask for J.','YQ 始终用蓝色掩码定位 J。'):
    t('This edit picks J from two masks by comparing blue and red pixel counts. It never assigns the green mask to J.',
      '这份改稿比较蓝色和红色的像素数来找 J，绿色掩码从不入选。');
  guide.title=t('What if J turns green?','把 J 涂成绿色会怎样？');
  guide.summary=method+t(
    ' Switch the program or paint to reuse one YQ start. Only noisy RGB enters the program. These 12 starts come from a separate manifest.',
    ' 切换程序或配色即可复用同一 YQ 开局。程序只接收带噪 RGB 图像。这 12 个开局来自独立清单。');
  const insert=indices.action;
  for(const kind in indices)if(indices[kind]>=insert)indices[kind]+=2;
  indices.head=insert;
  indices.wrist=insert+1;
  lines.splice(insert,0,'target = policy.send(head_rgb)','target = policy.send(wrist_rgb)');
  guide.notes.splice(insert,0,method+t(
    ' Q returns the masks used in this call. The counts and any template costs come from that call. L marks the actual yield of its first 14-value command.',
    ' Q 返回这次调用的掩码。计数和模板代价均来自本次调用，L 指向产出首个 14 维指令的实际暂停行。'),
    t('The wrist refines the approach from a close view. The display reads existing Python variables at the first command after the image. Some edits can skip a pick.',
      '腕部相机通过近景修正抓取。显示的是收到图像后第一条指令暂停时已有的 Python 变量。部分程序会跳过某次抓取。'));
  return {guide,lines,indices};
}

function describe(value,u,t){
  const counts=u.counts;
  const glyph=u.destination??u.c;
  const color=u.mapping?.[glyph];
  const target=u.destination!=null?t('slot ','槽位 ')+letters[glyph]:
    color!=null&&color>=0&&!u.adapted?letters[glyph]+' ← '+t(['blue','green','red','yellow'][color],['蓝','绿','红','黄'][color]):
    t('blue / red ','蓝 / 红 ')+counts[0]+' / '+counts[2];
  return value.split(' · ')[0]+' · '+target;
}

export async function load({mj,zh=false,options=settings(),signal=new AbortController().signal,interpreter}={}){
  const t=(en,cn)=>zh?cn:en;
  const [sim,code]=await Promise.all([
    physics(mj,import.meta.url,options.layout,manifest,signal),controller(options,signal,interpreter)
  ]);
  if(sim.meta.task!==options.task||sim.model.opt.timestep!==.002)throw Error('Start mismatch');
  paintModel(sim,options.paint);
  const scene=new Scene(sim,code),run=driveArm(sim,code,scene,t);
  const {indices,guide,lines}=outline(options,t);
  const shapes=sim.visual.shapes.filter(o=>!o.name.startsWith('wall_'));
  let stage='',checkpoint=false;
  const inspectWrist=['304','308'].includes(options.revision);
  return {
    mj:sim.renderer,model:sim.model,data:sim.data,visual:{shapes,meshes:sim.visual.meshes},
    camera:{eye:[.075,-.74,.97],target:[0,-.025,.11],fit:1.10,fov:41},dt:.002,
    trigger:sim.meta.trigger,source:code.source,raw:code.code,language:'Python',lines,guide,indices,
    *tick(){
      for(const {kind,value} of run.tick()){
        // A camera reply and the first resulting command are one send() call.
        const u=kind==='action'?code.used:null;
        stage=u?(u.eye===0?'head':'wrist'):kind;
        if(stage===(inspectWrist?'wrist':'head'))checkpoint=true;
        yield {line:indices[stage],value:u?describe(value,u,t):value};
      }
      return scene.verdict!==null;
    },
    reset(){stage='';checkpoint=false;run.reset()},
    checkpoint:()=>checkpoint,
    detail(){
      const {paired}=run.detail();
      paired.stage=stage;
      return {paired,green:{...code.detail(),ctrl:sim.data.ctrl.slice(),lift:{...scene.lift}}};
    },
    readout:run.readout,dispose:run.dispose,
    result:()=>scene.verdict
  };
}
