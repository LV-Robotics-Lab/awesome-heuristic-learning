export const route='myo-reach';
export const base=15970000;
export const extra=20271269;
export function preset(mode,seed){
  const v=Number(seed);
  seed=seed!=null&&seed!==''&&Number.isSafeInteger(v)&&v>=0&&v<=4294967295?v:base;
  return mode==='fixed'?{mode,seed:base}:{mode:'random',seed};
}
export const colors=['#ffb357','#63dcfa','#cbabff','#ff8195','#82e7ad'];
