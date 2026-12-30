"""Optional local validation subset from a public NeRF Synthetic mirror. Never bundled."""
import argparse,hashlib,json,subprocess,zipfile
from pathlib import Path
REV='10a9d8222ca8e1ca632937f501f74331e10a9b28'
REPO='XiaokaiDu/homework_NeRF_data_lego'
def get(url):
    return subprocess.check_output(['curl','-fsSL','--max-time','45','--retry','3',url])
def fetch(dest,archive=None):
    z=zipfile.ZipFile(archive) if archive else None
    dest.mkdir(exist_ok=True); (dest/'val').mkdir(exist_ok=True)
    manifest=dest/'reference.json'
    if not manifest.exists():
        manifest.write_bytes(get(f'https://api.github.com/repos/{REPO}/git/trees/{REV}?recursive=1'))
    m=json.loads(manifest.read_bytes())
    assert m['sha']==REV
    refs={r['path']:r['sha'] for r in m['tree']}
    for i,path in enumerate(['transforms_val.json','val/r_13.png',*[f'val/r_{i}.png' for i in range(100) if i!=13]]):
        out=dest/path
        data=out.read_bytes() if out.exists() else z.read(f'homework_NeRF_data_lego-{REV}/{path}') if z else get(f'https://raw.githubusercontent.com/{REPO}/{REV}/{path}')
        assert hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()==refs[path],path
        if i==0:
            t=json.loads(data)
            assert len(t['frames'])==100 and t['camera_angle_x']==.6911112070083618
            assert t['frames'][13]['transform_matrix'][0][3]==2.775505304336548
            assert all(r['file_path']==f'./val/r_{j}' for j,r in enumerate(t['frames']))
        else:
            assert data[:8]==b'\x89PNG\r\n\x1a\n' and data[16:26]==bytes([0,0,3,32,0,0,3,32,8,6])
        if not out.exists():out.write_bytes(data)
        if i%10==0 or i==1: print('Verified',i,path,flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('dest',type=Path,nargs='?',default=Path('reference'))
    p.add_argument('--archive',type=Path)
    a=p.parse_args()
    fetch(a.dest,a.archive)
