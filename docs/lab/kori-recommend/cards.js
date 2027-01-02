// Illustrations for the three category IDs. Only the ID enters the experiment.
const scenes=[
  ['#87c5ce','<circle cx="124" cy="28" r="16" fill="#fff4bd"/><path fill="#528aa2" d="M0 60Q14 56 31 60T61 60T91 60T121 60T160 60V96H0"/><path fill="#236179" d="M0 73Q15 69 33 73T66 73T99 73T132 73T165 73V96H0"/><path fill="#173947" d="M42 61h74l-14 11H55zM76 61V10h2v51z"/><path fill="#fff8dc" d="M73 13L48 57H73z"/><path fill="#ec5a30" d="M81 17L108 57H81z"/><path stroke="#93d4cc" stroke-width="2" d="M30 78H67m7 0h21M60 84h45"/>'],
  ['#edbe7c','<circle cx="47" cy="35" r="21" fill="#fff2b7"/><path fill="#bd6243" d="M0 70L40 45L74 57L109 19L160 61V96H0"/><path fill="#fff2ca" d="M86 44L109 19L138 43L114 34L109 40L103 35z"/><path fill="#7d4942" d="M0 57L43 22L103 73L160 45V96H0"/><path fill="#f6dac4" d="M21 40L43 22L69 44L46 36L40 43L33 36z"/><path fill="#443536" d="M0 63L54 75L120 55L160 76V96H0"/><path fill="none" stroke="#e4a060" stroke-width="4" d="M98 98Q72 90 98 85T88 76T102 68"/>'],
  ['#badab7','<circle cx="108" cy="30" r="18" fill="#fff6c0"/><path fill="#69978c" d="M0 39L18 45L41 34L88 56L122 39L160 49V96H0"/><path fill="#3b7663" d="M0 67L38 49L60 56L105 62L145 43L160 52V96H0"/><path fill="#8ccad1" d="M0 96L43 61H119L160 96"/><path fill="#1d463d" d="M0 69H62L46 76L69 85L62 96H0M160 64H127L99 80L119 85L93 96H160M37 76V63H22L32 49H26L41 21L55 49H49L60 63H44V76M113 69V56H102L116 31L130 56H119V69"/><path stroke="#f1f1ba" stroke-width="2" d="M82 73H99M76 80H87"/>']
];
export function cards(t){
  return scenes.map(([sky,shapes],i)=>'<div class="kr-card"><div class="kr-pic"><svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="background:'+sky+'">'+shapes+'</svg><span></span></div>'+
    '<b>'+'ABC'[i]+' · '+[t('Sailing','帆船'),t('Hiking','徒步'),t('Lakes','湖泊')][i]+'</b>'+
    '<div>'+t('Estimate','模型估计')+' <output></output></div><div>'+t('Actual','真实概率')+' <output></output></div></div>').join('');
}
