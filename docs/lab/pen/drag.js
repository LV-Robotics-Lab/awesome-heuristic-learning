// Counts on 128 paired starts, in tools/pen/drag/pairs.csv. The worker
// receives only the multiplier. It always evaluates the current release.
const pairs={
  10:[111,111],9:[114,114],8:[112,112],7:[110,110],6:[99,102],
  5:[87,90],4:[73,71],3:[48,53],2:[40,41]
};
const label=i=>(i/10).toFixed(1);

export function jointDrag(search){
  const grip=search.get('grip');
  if(grip!=='drag'&&(grip||!search.has('jointDrag')))return;
  const value=Number(search.get('jointDrag'))*10;
  return Object.hasOwn(pairs,value)?value:6;
}

export function dragMenu(drag,t){
  if(!drag)return '';
  const name=t('Joint friction multiplier','关节摩擦倍率');
  return '<label class="drag-factor"><select aria-label="'+name+'" title="'+name+'">'+
    Object.keys(pairs).reverse().map(i=>'<option value="'+label(i)+'"'+(+i===drag?' selected':'')+'>× '+label(i)+'</option>').join('')+
    '</select></label>';
}

export function dragNote(drag,tick,t){
  const [native,web]=pairs[drag];
  const factor=label(drag);
  if(tick!=null)return t(
    'Fixed tick '+tick+' with joint friction × '+factor+'. Choose Read pen once to see the paired results.',
    '固定第 '+tick+' 拍，关节摩擦为原来的 '+factor+' 倍。切回「观测一次」可查看成组结果。');
  return t(
    'Joint friction × '+factor+'. Same 128 releases, unchanged pen surface. Native '+native+'/128, Chrome '+web+'/128.',
    '关节摩擦 × '+factor+'，笔表面不变。同一批 128 次释放，原生通过 '+native+'/128，Chrome 通过 '+web+'/128。');
}
