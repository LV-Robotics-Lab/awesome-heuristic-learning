"""Record original driver's camera samples, controls and hull for the independent verifier."""
import argparse, csv, hashlib, json, os, sys, time
from pathlib import Path
import gymnasium as gym, numpy as np, pygame, Box2D

def checked(p,digest):
    assert hashlib.sha256(p.read_bytes()).hexdigest()==digest,p

class Recorder:
    def __init__(self,env):self.env=env
    def reset(self,**kwargs):
        self.raw=bytearray()
        self.im,info=self.env.reset(**kwargs)
        return self.im,info
    def step(self,a):
        rgb=self.im
        self.raw+=rgb[54,:,:2].tobytes()+rgb[64:3:-1,46:50,:2].tobytes()+rgb[85:95,12:15,0].tobytes()
        self.raw+=np.asarray(a,dtype='<f8').tobytes()
        env=self.env.unwrapped
        result=self.env.step(a)
        self.im=result[0]
        h=env.car.hull
        self.raw+=np.asarray([*h.position,h.angle,*h.linearVelocity,h.angularVelocity],dtype='<f4').tobytes()
        return result

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('source',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--limit',type=int)
    args=ap.parse_args()
    src=args.source.resolve()
    checked(src/'driver.py','d1a6b485d4e0346d1b31468d8ab0e34f73ce9749b5d5a4ff32488ca5cc8e3450')
    checked(src/'run.py','6c9cad1acf4b35649e43a5006363295c4a7dea4d50352e8569e34e6fca8507a3')
    checked(src/'scores.csv','e8f258a5566d14defa8220ba768baf76390643ace136caa33da1e549052be268')
    args.out.mkdir(exist_ok=True)
    sys.path.insert(0,str(src))
    from run import episode
    print(gym.__version__,np.__version__,pygame.version.ver,pygame.transform.get_smoothscale_backend(),Box2D.__version__)
    rec=Recorder(gym.make('CarRacing-v3'))
    with (src/'scores.csv').open() as handle:
        for row in list(csv.DictReader(handle))[:args.limit]:
            seed,v=map(int,[row['seed'],row['version']])
            stem=args.out/f'{seed}-{v}'
            if stem.with_suffix('.json').exists():continue
            start=time.monotonic()
            result=episode(rec,seed,v)
            assert len(rec.raw)==758*result['steps']
            record={**result,'published':row,'sha256':hashlib.sha256(rec.raw).hexdigest()}
            stem.with_suffix('.bin').write_bytes(rec.raw)
            stem.with_suffix('.json').write_text(json.dumps(record))
            print(result,'published',row['score'],row['steps'],round(time.monotonic()-start,2),flush=True)
    rec.env.close()
