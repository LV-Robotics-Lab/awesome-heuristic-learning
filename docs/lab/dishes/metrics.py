"""Read-only online measurements. No prop state, force or controller write access."""
import numpy as np
import full_clean as clean

class Ledger:
    def __init__(self, m, d, author):
        self.fr = author
        self.I = author.groups(m)
        self.starts = {}
        self.plate = self.I.plate
        self.agent = np.isin(self.I.groups,[4,8,16,32])
        self.n = author.COUNT_PLATES
        self.soil = clean.texture()
        self.mass = self.soil.sum()
        self.dose = np.zeros((self.n, *self.soil.shape))
        self.strikes = [0]*self.n
        self.visible = [None]*self.n
        self.removal = [None]*self.n
        self.changed = set(range(self.n))
        self.live = np.zeros((self.n, 5))
        self.contacts = []
        self.rows = [dict(plate=i+1,grip=None,release=None,later=None,opposed=0,
                          maxForce=0.,peak=author.TOPZ,rearY=float(d.qpos[70+7*i])) for i in range(self.n)]
        self.gaps = [0]*self.n

    def start(self, j, d, t):
        if 0<=j<self.fr.DISHES:
            self.starts[j]=(float(d.qpos[71+7*j]),t)

    def update(self, m, d, pre, v, t):
        # MuJoCo still has the just-solved contact manifold and transforms at
        # the beginning of the step here. qpos and qvel have already advanced.
        i=self.I
        g=d.contact.geom
        address=d.contact.efc_address
        n=np.where(address>=0,d.efc_force[np.maximum(address,0)],0.) if len(g) else np.empty(0)
        p=self.plate[g]
        sums=self.live
        sums.fill(0.)
        for side in (0,1):
            ok=p[:,side]>=0
            sums[:,0]+=np.bincount(p[ok,side],n[ok],minlength=self.n)
        self.contacts=[]
        seen=set()
        for side in (0,1):
            keep=(p[:,side]>=0)&self.agent[g[:,1-side]]
            for k in np.flatnonzero(keep):
                x,y=g[k,side],g[k,1-side]
                j=int(self.plate[x])
                seen.add(j)
                force=float(n[k])
                contact=d.contact.pos[k]
                hand=i.groups[y]
                if hand==4:
                    sums[j,1]+=force
                    if i.face[x]:
                        b=m.geom_bodyid[x]
                        height=d.xmat[b,[2,5,8]]@(contact-d.xpos[b])
                        if i.thumb[y] and height<-.0015:
                            sums[j,2]+=force
                        if i.finger[y] and height>.0015:
                            sums[j,3]+=force
                elif hand==16:
                    sums[j,4]+=force
                    if i.face[x] and i.pad[y] and force>.006:
                        event=clean.pad_hit(m,d,t,x,y,j,contact,force,d.contact.dist[k],v)
                        if event is not None:
                            if self.rows[j]["release"] is None:
                                self.strikes[j]+=1
                            clean.application(self.dose[j], self.fr.DT, *event[1:])
                            self.changed.add(j)
                if force>.006:
                    self.contacts.append([j,int(hand),force,*contact.tolist()])
        for j,(base,start) in self.starts.items():
            r=self.rows[j]
            total,left,thumb,finger,pad=sums[j]
            if thumb>.10 and finger>.10:
                r["opposed"]+=1
                if r["grip"] is None and total-left<1e-6 and pre[71+7*j]>base+.003:
                    r["grip"]=t
            if r["release"] is not None:
                if j in seen:r["later"]+=1
            elif r["grip"] is not None:
                self.gaps[j]=0 if j in seen else self.gaps[j]+1
                if self.gaps[j]==10:
                    r["release"],r["later"]=t-9,0
                    residue=self.residue(j)
                    self.visible[j]=int((residue*255>=.5).sum())
                    self.removal[j]=float(100*(1-residue.sum()/self.mass))
        for j in (0,):
            r=self.rows[j]
            r["maxForce"]=max(r["maxForce"],float(sums[j,1]))
            r["peak"]=max(r["peak"],float(d.qpos[71]))
            r["rearY"]=max(r["rearY"],float(d.qpos[70]))

    def residue(self,j):
        return self.soil*np.exp(-self.dose[j]/12.)

    def surface(self,j):
        self.changed.discard(j)
        return np.rint(np.clip(self.residue(j)*255,0,255)).astype(np.uint8)

    def counter(self):
        r=self.rows[0]
        return dict(peak_mm=1000*(r["peak"]-self.fr.TOPZ),rear_mm=1000*r["rearY"],
                    sliding_contacts=self.strikes[0],max_hand_N=r["maxForce"],opposed_ms=1000*r["opposed"]*self.fr.DT)

    def measured(self,d):
        output=[]
        for j,r in enumerate(self.rows[:self.fr.DISHES]):
            x,y,z=d.qpos[69+j*7:72+j*7]
            inside=bool(.139<=x<=.597 and .182<=y<=.451 and self.fr.TUB-.012<=z<.85)
            output.append(dict(plate=j+1,grip=r["grip"],release=r["release"],later=r["later"],
                               rear=inside,visible=self.visible[j],strikes=self.strikes[j],removal=self.removal[j],last=[float(x),float(y),float(z)]))
        return output
