import {verified} from '../../upstream.js';
import {commit,byteCount,weightDigest,wasmDigest,unpack,machine} from './core.js';

const repo='Trinkle23897/beating-neural-nets';
const folder='cifar100/no-imports/';
const base='https://github.com/'+repo+'/blob/'+commit+'/'+folder;
export const source=base+'native/rules.c';
export const vision=base+'native/vision.c';
export const matrix=base+'native/matrix.s';
export const modelLink=base+'weights/rules';
export const sourceSpec={repo,sha:commit,path:folder+'native/rules.c',file:'cifar-rules.c.txt',
  digest:'2d2e3ae99726b954773a5e4771105cb1fcbb045410f48f06e3b811e71e330067'};
export const samples=36;
const examplesDigest='b806b301544c3a0cbc589c1c7046c6f11380ab1a9dffcc232b44616a5bdcc635';
const english='apple aquarium_fish baby bear beaver bed bee beetle bicycle bottle bowl boy bridge bus butterfly camel can castle caterpillar cattle chair chimpanzee clock cloud cockroach couch crab crocodile cup dinosaur dolphin elephant flatfish forest fox girl hamster house kangaroo keyboard lamp lawn_mower leopard lion lizard lobster man maple_tree motorcycle mountain mouse mushroom oak_tree orange orchid otter palm_tree pear pickup_truck pine_tree plain plate poppy porcupine possum rabbit raccoon ray road rocket rose sea seal shark shrew skunk skyscraper snail snake spider squirrel streetcar sunflower sweet_pepper table tank telephone television tiger tractor train trout tulip turtle wardrobe whale willow_tree wolf woman worm'.split(' ');
const chinese='苹果 观赏鱼 婴儿 熊 河狸 床 蜜蜂 甲虫 自行车 瓶子 碗 男孩 桥 公交车 蝴蝶 骆驼 罐头 城堡 毛毛虫 牛 椅子 黑猩猩 时钟 云 蟑螂 沙发 螃蟹 鳄鱼 杯子 恐龙 海豚 大象 比目鱼 森林 狐狸 女孩 仓鼠 房屋 袋鼠 键盘 灯 割草机 花豹 狮子 蜥蜴 龙虾 男子 枫树 摩托车 山 鼠 蘑菇 橡树 橙子 兰花 水獭 棕榈树 梨 皮卡车 松树 平原 盘子 罂粟花 豪猪 负鼠 兔子 浣熊 鳐鱼 道路 火箭 玫瑰 海洋 海豹 鲨鱼 鼩鼱 臭鼬 摩天楼 蜗牛 蛇 蜘蛛 松鼠 有轨电车 向日葵 甜椒 桌子 坦克 电话 电视 老虎 拖拉机 火车 鳟鱼 郁金香 海龟 衣柜 鲸 柳树 狼 女子 蠕虫'.split(' ');
export function labels(zh){return zh?chinese:english.map(s=>s.replaceAll('_',' '))}

// Read into an exact-size buffer. Content-Length can describe a compressed
// transfer, so always enforce the length on the decoded stream itself.
export async function readModel(response,progress=()=>{}){
  if(!response.ok||!response.body)throw Error('Missing model');
  const reader=response.body.getReader(),bytes=new Uint8Array(byteCount);
  try{
    let used=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(value.byteLength>byteCount-used)throw Error('Oversize model');
      bytes.set(value,used);used+=value.byteLength;
      progress(used);
    }
    if(used!==byteCount)throw Error('Truncated model');
    return new Uint8Array(await verified(bytes.buffer,weightDigest));
  }catch(e){
    await reader.cancel().catch(()=>{});
    throw e;
  }finally{reader.releaseLock()}
}

async function publishedWeights(signal,progress){
  const path=folder+'weights/rules';
  const sources=['https://raw.githubusercontent.com/'+repo+'/'+commit+'/'+path,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+commit+'/'+path];
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    sources.unshift(new URL('../../../media/sources/cifar-rules.bin',import.meta.url));
  let error;
  for(const url of sources){
    signal.throwIfAborted();
    try{
      const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([signal,AbortSignal.timeout(14000)])});
      return await readModel(r,progress);
    }catch(e){error=e}
  }
  throw error;
}

async function asset(path,digest,signal){
  const r=await fetch(new URL(path,import.meta.url),{signal});
  if(!r.ok)throw Error('Missing '+path);
  return verified(await r.arrayBuffer(),digest);
}
export async function prepare(signal,progress){
  const [examples,wasm,weights]=await Promise.all([
    asset('examples.bin',examplesDigest,signal),asset('vision.wasm',wasmDigest,signal),
    publishedWeights(signal,progress)]);
  signal.throwIfAborted();
  return {images:new Uint8Array(examples),m:await machine(wasm,unpack(weights))};
}
