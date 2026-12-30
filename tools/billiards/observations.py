"""Read an exact RGB observation saved by sensors.py."""
import hashlib
import json
import zlib
import numpy as np


class Camera:
    def __init__(self, folder):
        self.index=json.loads((folder / "rgb.json").read_text())
        self.raw=(folder / 'rgb.bin').read_bytes()
        assert hashlib.sha256(self.raw).hexdigest()==self.index['digest']
        self.background=np.frombuffer(zlib.decompress(self.raw[:self.index['base']]),'u1').reshape(-1,3)

    def frame(self, group, seed):
        g=self.index['groups'].index(group)
        i=seed-self.index['first']
        if not 0<=i<len(self.index['rows']):
            raise ValueError('Seed outside the observations')
        start,length,*checks=self.index['rows'][i]
        p=zlib.decompress(self.raw[start:start+length])
        offset=0
        out=self.background.copy()
        for j in range(g+1):
            n=int.from_bytes(p[offset:offset+4],'little')
            offset+=4
            if j==0 or j==g:
                idx=np.frombuffer(p,dtype='<u4',count=n,offset=offset).cumsum()
                values=np.frombuffer(p,'u1',count=n*3,offset=offset+4*n)
                out[idx]^=values.reshape(-1,3)
            offset+=7*n
        assert hashlib.sha256(out).hexdigest()==checks[g]
        return out.reshape(500,1000,3)
