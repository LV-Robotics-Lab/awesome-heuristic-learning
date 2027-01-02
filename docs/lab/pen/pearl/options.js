export const firstSeed=73103000;
export const arms=['phi','base','ordinary','box','withdraw'];
export const defaultGrip='pearl-wide';

export function encode({src,wide,arm}){
  return 'pearl'+(src==='self'?'-self':'')+(wide?'-wide':'')+(arm==='phi'?'':'-'+arm);
}
export function parse(grip){
  const match=/^pearl(-self)?(-wide)?(?:-(base|ordinary|box|withdraw))?$/.exec(grip);
  if(!match)return null;
  const src=match[1]?'self':'demo',wide=Boolean(match[2]),arm=match[3]||'phi';
  const name=arm==='base'?src==='demo'?'365b':'handoff':src+'_'+arm;
  return {src,wide,arm,grip,name,period:src==='demo'?48:50};
}
export function release(seed){
  const n=Number(seed);
  return Number.isInteger(n)&&n>=firstSeed&&n<firstSeed+16?n:firstSeed+11;
}

export function steps(cfg){
  const {src,arm,period}=cfg;
  const lines=['eye = observe(pen, palm, noise)'];
  if(arm==='base'&&src==='demo'){
    lines.push(
      'v = complex(eye[3], eye[4]) ** 1e-6',
      'a = -15278875*v.imag - 139.94*eye[2] + 18.299',
      'intro, loop = decode(packed, a, ticks=48)'
    );
  }else{
    lines.push(
      'y, z = (atanh(4*t)/4 for t in eye[1:3])',
      'h = .09455411 - .17364818*y + .98480775*z',
      'θ = atan2(eye[3], -.98480775*eye[4] - .17364818*eye[5])',
      'flight = 50*sqrt(2*max(0, h-.145)/9.81)',
      'phase = -θ*'+period+'/pi - flight'
    );
    if(arm==='base'){
      lines.push('shift = round(phase + model.offset) % 50',
        'intro = repeat_rows(model.entry, 5, model.laps)[shift:]',
        'loop = repeat_rows(model.cycle, 5, 1)');
    }else{
      lines.push('shift = round(phase - zero) % '+period,
        'intro, loop = model.intro[shift:], model.loop');
    }
  }
  lines.push(
    'if tick < len(intro):',
    '    target = intro[tick]',
    'else:',
    '    target = loop[(tick - len(intro)) % len(loop)]',
    'd.ctrl[::2] = target',
    'for j in range(4):',
    '    set_friction(d.qvel[:22])',
    '    mj_step(m, d)',
    '    record_contact_and_pose(d)',
    'if tick == 2999: score()'
  );
  return lines;
}
