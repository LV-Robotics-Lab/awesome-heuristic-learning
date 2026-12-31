"""Test sensor bytes on identical integer draw calls. No benchmark scores here."""
import argparse
import gzip
from hashlib import sha256
from importlib.metadata import version
import json
import os
from pathlib import Path

for key in ("OPENBLAS_NUM_THREADS","VECLIB_MAXIMUM_THREADS","OMP_NUM_THREADS","OPENCV_FOR_THREADS_NUM"):
    os.environ[key]="1"
os.environ.update(SDL_VIDEODRIVER="dummy",SDL_AUDIODRIVER="dummy",PYGAME_HIDE_SUPPORT_PROMPT="1")

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference",type=Path)
    parser.add_argument("out",type=Path)
    args=parser.parse_args()
    import pygame
    from pymunk.space_debug_draw_options import SpaceDebugColor
    from gym_pusht.envs.pymunk_override import DrawOptions
    from gym_pusht.envs.pusht import PushTEnv
    import cv2
    cv2.setNumThreads(1)
    import numpy as np
    screen=pygame.Surface((512,512))
    draw=DrawOptions(screen)
    blue,wall,block=(SpaceDebugColor(*pygame.Color(what)) for what in ('RoyalBlue','LightGray','LightSlateGray'))
    def paint(ops):
        screen.fill((255,255,255))
        for tag,*p in ops:
            points=list(zip(p[0::2],p[1::2]))
            if tag==1:
                pygame.draw.polygon(screen,pygame.Color('LightGreen'),points+[points[0]])
            elif tag==2:
                draw.draw_polygon(points,0,block,block)
            elif tag==3:
                draw.draw_circle(points[0],0,15,blue,blue)
            elif tag==4:
                draw.draw_fat_segment(*points,2,wall,wall)
            elif tag==5:
                draw.draw_segment(*points,draw.collision_point_color)
            else:
                raise ValueError('Unexpected drawing primitive')
        picture=PushTEnv._get_img(None,screen,96,96)
        mask=np.uint8(picture.max(2)<185)
        return [sha256(picture.tobytes()).hexdigest(),sha256(mask.tobytes()).hexdigest()]
    result=dict(versions={k:version(k) for k in ('pygame','pymunk','gym-pusht','opencv-python')},
                frames=0,groups={},before=dict(rgb=[],mask=[]),after=dict(rgb=[],mask=[]))
    with gzip.open(args.reference/'shapes.gz','rt') as fp:
        result['before']['sha'],result['after']['sha']=json.loads(next(fp))
        for line in fp:
            seed,index,ops,before,after=json.loads(line)
            native=paint(ops)
            key=str(seed//100000*100000)
            group=result['groups'].setdefault(key,{'frames':0,'oldRgb':0,'oldMask':0,'newRgb':0,'newMask':0})
            group['frames']+=1
            for kind,got in [('old',before),('new',after)]:
                group[kind+'Rgb']+=int(got[0]!=native[0])
                group[kind+'Mask']+=int(got[1]!=native[1])
            result['frames']+=1
            for name,got in (('before',before),('after',after)):
                if got[0]!=native[0]: result[name]['rgb'].append([seed,index])
                if got[1]!=native[1]: result[name]['mask'].append([seed,index])
            if result['frames']%5000==0:
                print(result['frames'],'frames',len(result['before']['rgb']),len(result['after']['rgb']),flush=True)
    args.out.mkdir(parents=True,exist_ok=True)
    (args.out/'raster.json').write_text(json.dumps(result,indent=2)+'\n')
    print('All frames',result['frames'])
    for group in ('before','after'):
        print(group,'RGB differences',len(result[group]['rgb']),'mask differences',len(result[group]['mask']))

if __name__=='__main__':
    main()
