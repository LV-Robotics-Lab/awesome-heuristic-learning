"""Preserve the Rust decision code, change the OS transport and add read-only probes."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

from source import HERE, PIN, RUST, SITE, sha

# Insertions only inside the reviewed policy body. A before-probe suspends
# on an actual branch or call. An after-probe reports a computed value.
BEFORE = {
    130:'r0 r1 c0 c1',
    171:'t r3 i3',
    186:'a x y z yw o',
    210:'a d',
    237:'arm grip hold',
    279:'a x y z yw grip o hold',
    284:'a hold',
    301:'a x y z zh yw g0 g1 o',
    309:'a x y grip',
    354:'',
    360:'norm[0] norm[1] norm[2]',
    377:'yp.len() x0 x1',
    412:'dp.len() dw.len()',
    434:'wl.len() wr_.len()',
    451:'bx by dr',
    462:'ex ey z g',
    465:'v z g',
    483:'rl',
    510:'rl',
    530:'pts.len()',
    533:'ex ey',
    549:'ph.len() st',
    575:'gp[0].len() gp[1].len() gp[2].len() gp[3].len()',
    585:'i tries[i] e_ ac',
    592:'st',
    616:'a step',
    624:'i pt.len()',
    626:'step q_.0 q_.1 p0.0 p0.1',
    630:'i ok',
    664:'i',
    674:'i gp.len()',
    682:'i he ha',
    694:'i pt.len()',
    697:'i wx wy wa gx gy',
    735:'g0 gr_.len() mp[0].len() mp[1].len()',
    750:'i wp.len() mp[i].len()',
    761:'i',
    773:'d z g h',
}
AFTER = {
    91:'n',
    115:'c m[c]',
    160:'mx my',
    169:'r2 i2 t',
    172:'t',
    176:'u',
    187:'r',
    191:'l',
    196:'q1 q2 q3 q5 q6',
    244:'min rate gw',
    249:'arm n dm hold',
    251:'k n u',
    252:'f',
    256:'c[0] c[6] c[7] c[13]',
    262:'hold',
    311:'r bk zh oo',
    325:'cr cz an',
    348:'v.len()',
    401:'l.len() r.len()',
    402:'bp.0 bp.1 cp.0 cp.1',
    427:'a cx cy bs.0',
    435:'em sx sy',
    438:'sx sy',
    460:'ex ey',
    480:'cx cy a',
    485:'cx cy',
    492:'bx by zh',
    503:'t cr[5]',
    513:'nx ny',
    523:'tgx tgy',
    559:'self.perturbed',
    586:'i x y',
    604:'i a tries[i] gx gy',
    610:'tx_ ty_',
    631:'bx by ba',
    635:'px py qx qy',
    662:'was_fast',
    701:'px py qx qy',
    736:'cx cy',
    739:'i mx my',
    754:'gx gy dr tx_ ty_',
}
# Each mark is placed in the accepting Rust branch, after push(). The resulting
# bitmap cannot affect the sensor byte vector or the point clouds.
MARKS = {
    346:('v.push(project_to_plane(HEAD_CAMERA, c, r, 57.));', 'c,r,5'),
    374:('x1 = x1.max(x);','c,r,6'),
    399:('l.push(q);','x,y,1'),
    409:('dp.push(q);','c,r,3'),
    410:('dw.push(project_to_plane(cm, c, r, 30.));','c,r,2'),
    447:('pt.push(q);','c,r,1'),
    572:('gp[i].push(q);','c,r,i+1'),
    621:('pt.push(q);','c,r,i+1'),
    671:('gp.push(q);','c,r,i+1'),
    691:('pt.push(q);','c,r,i+1'),
    726:('gr_.push((r, q));','c,r,2'),
    729:('mp[0].push(q);','c,r,6'),
    732:('mp[1].push(q);','c,r,3'),
    747:('wp.push(q);','c,r,if i==0 {6} else {3}'),
}


def probe(line, values):
    args = ','.join(f'({s}) as u8 as f64' if s in {'rl','was_fast','ok','self.perturbed'}
                    else f'({s}) as f64' for s in values.split())
    return f'probe({line}, &[{args}]);'


def instrument(raw):
    assert sha(raw) == PIN['src/lib.rs']
    lines = raw.decode().splitlines()
    output, names, labels = [], {}, {}
    for n, text in enumerate(lines, 1):
        if n > 779:
            break
        if 20 <= n <= 23:
            continue
        matched = re.match(r'\s*fn (\w+)\(', text)
        if matched:
            names[n] = matched[1]
        if n in MARKS:
            needle, value = MARKS[n]
            assert text.count(needle) == 1
            text = text.replace(needle, needle+' draw('+value+');')
            if n == 399:
                text = text.replace('r.push(q);','r.push(q); draw(x,y,2);')
        if n in (257,264,273,390):
            output.append(f'from_line({n});')
        if n in BEFORE:
            labels[n] = BEFORE[n]
            output.append(probe(n, BEFORE[n]))
        if n == 550:
            text = text.replace('&& ph.chunks_exact', '&& changes(ph.chunks_exact')
        if n == 554:
            text = text.replace('.count() >', '.count()) >')
            labels[554] = 'changed'
        if n in (302,303,304):
            # Keep lazy short-circuit evaluation of the three grasp calls.
            text = text.replace('&& self.move_ik(', '&& { probe('+str(n)+', &[]); self.move_ik(')+' }'
        if n >= 353 and n not in BEFORE and n not in (354,390) and (
                'self.move_' in text or 'self.park_arm(' in text or 'self.grasp(' in text or
                'self.request_frame(' in text or 'self.task_' in text or 'self.wrist_camera_matrix(' in text):
            if n != 649:  # else-if is reached only when the wrist test failed
                output.append(probe(n, ''))
            else:
                text = text.replace('!self.park_arm(a, 160)', '{probe(649,&[]); !self.park_arm(a,160)}')
        output.append(text)
        if n in (85,99,143):
            output.append(f'let _frame = tally({(85,99,143).index(n)}, {n});')
        elif n == 129:
            output.append('let _frame = Frame::new(121); reset_mask();')
        elif n in names and n != 121:
            assert text.endswith('{'), n
            output.append(f'let _frame = Frame::new({n});')
        if n == 139:
            output.append('done_mask(r0,r1,c0,c1); probe(133, &[]);')
        if n in AFTER:
            # Some statements span several lines. Point to the expression, not
            # the closing bracket where the post-probe is inserted.
            anchor = {256:255, 348:349, 401:396, 610:606, 754:751}.get(n,n)
            assert anchor not in labels
            labels[anchor] = AFTER[n]
            output.append(probe(anchor, AFTER[n]))
    return '\n'.join(output)+'\n'+(HERE/'transport.rs').read_text(), names, labels


def build(opt):
    raw = (SITE/'lib.rs.txt').read_bytes()
    text, names, labels = instrument(raw)
    with tempfile.TemporaryDirectory() as temp:
        folder = Path(temp)
        (folder/'bridge.rs').write_text(text)
        options = [os.environ.get('RUSTC', 'rustc'), *RUST, '--target', 'wasm32-unknown-unknown',
                   '-Cpanic=abort', '--remap-path-prefix', str(folder)+'=/src',
                   '--remap-path-prefix', str(HERE)+'=/env']
        subprocess.run([*options, 'bridge.rs', '-o', 'raw.wasm'], cwd=folder, check=True)
        subprocess.run([opt, 'raw.wasm', '--all-features', '--asyncify',
                        '--pass-arg=asyncify-imports@env.pause', '-o', SITE/'controller.wasm'],
                       cwd=folder, check=True)
        subprocess.run([*options, HERE/'noise.rs', '-o', SITE/'noise.wasm'], cwd=folder, check=True)
    for filename in ('controller.wasm','noise.wasm'):
        (SITE/filename).chmod(0o644)
    sums = {key:sha((SITE/key).read_bytes()) for key in ('lib.rs.txt','controller.wasm','noise.wasm')}
    sites = sorted({int(n) for n in re.findall(r'\b(?:probe|from_line)\((\d+)',text)})
    (SITE/'probes.js').write_text('// Generated by tools/pochen-jepa/build.py\n'+''.join(
        'export const '+k+'='+json.dumps(v,separators=(',', ':'))+';\n'
        for k,v in [('functions',names),('sites',sites),('variables',labels),('sums',sums)]))
    print(sums)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--wasm-opt', default='wasm-opt')
    build(ap.parse_args().wasm_opt)
