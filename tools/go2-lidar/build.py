"""Build the controller with taps at executed source locations. Use WASI SDK 35."""
import argparse
import gzip
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

from source import HERE, LAB, config, read

parser = argparse.ArgumentParser()
parser.add_argument('src', type=Path)
parser.add_argument('sdk', type=Path)
args = parser.parse_args()
data = read(args.src)
cfg = config(args.src, data)
# Unique display positions are offsets + 1-based original line numbers.
# Keep the original input, policy conditionals and commands unchanged.
taps = {
    'real/arena_long.cpp': (0,{
        76:'hit(76,yaw);',
        78:'points(hits.data(),hits.size(),yaw); hit(78,hits.size());',
        79:'hit(79,nav.chosen_delta,int(nav.state),nav.desired_heading);',
        81:'hit(81,nav.heading,nav.drive,int(nav.state));',
        84:'hit(84,history[i%16].q[0],history[i%16].q[1],history[i%16].q[2]);',
        88:'if(j==0)hit(88,goal,d->ctrl[j]);',
    }),
    'real/avoid_long.hpp': (100,{
        27:'hit(127,int(reason));',
        43:'hit(143,front_d,emg_d);',
        46:'hit(146,emg_now);',
        111:'hit(211,deg,free_d,score);',
        121:'hit(221,blocked_frames);',
        136:'hit(236,desired_heading);',
        143:'hit(243,desired_heading,lead_add);',
        157:'hit(257,heading,desired_heading);',
        161:'hit(261,drive);',163:'hit(263,drive);',
    }),
    'policy.hpp': (300,{
        18:'hit(318,yawError);',
        25:'hit(325,lean,alert);',
        31:'if(leg==0)hit(331,u,stance);',
        38:'if(leg==0)hit(338,dx,h,knee);',
        43:'if(leg==0)hit(343,out.q[0],out.q[1],out.q[2]);',
    }),
}

def tapped(path, lines=None):
    src=data[path].splitlines()
    _,hooks=taps[path]
    numbers=lines or range(1,len(src)+1)
    return '\n'.join(src[n-1]+' '+hooks.get(n,'') for n in numbers)+'\n'

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    (root/'real').mkdir()
    for f in ['policy.hpp','real/avoid_long.hpp']:
        (root/f).write_text(tapped(f))
    arena='real/arena_long.cpp'
    (root/'sensor.inc').write_text(tapped(arena,range(10,44)))
    (root/'loop.inc').write_text(tapped(arena,[*range(74,82),*range(84,90)]))
    binary=root/'avoid.wasm'
    subprocess.run([args.sdk/'bin/clang++','-O3','-std=c++17','-ffp-contract=off','-fno-exceptions',
        '-fno-rtti','-mexec-model=reactor','-Wl,--strip-all',*[f'-Wl,--export={f}' for f in
        ['reset','act','io','physics','limits']],'-I',root,HERE/'bridge.cpp','-o',binary],check=True)
    raw=binary.read_bytes()
    (LAB/'avoid.bin').write_bytes(raw)
    cfg['binary']=hashlib.sha256(raw).hexdigest()

bundle=json.dumps(cfg,separators=(',',':')).encode()
(LAB/'arena.bin').write_bytes(gzip.compress(bundle,mtime=0))
(LAB/'pin.js').write_text("export const digest='"+hashlib.sha256(bundle).hexdigest()+"';\n")
