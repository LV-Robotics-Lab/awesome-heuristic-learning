from math import*
from cmath import exp,phase as ph
import cv2 as V,numpy as N
P=pi;H=P/2;B=(-.25+.26j,.25+.26j);C=lambda v,l,u:max(l,min(u,v));W=lambda a:(a+P)%(2*P)-P
TM={c:N.array([v>>i&1 for i in range(16)]).reshape(4,4)for c,v in zip('JEPA',(64712,61759,6143,40806))}
def ik(a,p,z,q,g):u=p-B[a];r=max(abs(u),.04);d=z-.01;l=C(acos(c:=C(min(r*r+d*d,.3481)/.18-1,-1,1)),.15,2.95);k=C(atan2(r,d)-atan2(.3*sin(l),.3+.3*c),-.6,1.65);return[ph(u),k,l,C(P-k-l,-.5,2.8),0,C(q,-3.14,3.14),C(g,.004,.036)]
def pq(a,t,p,y,b=(),l=0):j,k=ph(t-B[a]),ph(p-B[a]);c=[(l and not s,abs(m)+abs(q),m,q,s)for x in(0,1)if x not in b for i in(-1,0,1)if max(abs(m:=W(j+P-y-x*H)+i*P),abs(q:=m+k-j+y))<3.1 for s in(abs(sin(k-q))>=.707,)];return min(c)[2:]if c else pq(a,t,p,y,(),l)if b else 0
def det(I,c0=0,z0=0j,ea=0,m=.001875):
 I,oy,ux,vy=(I[:,10:54],0,21.5,31.5)if c0 else(I[16:],16,159.5,119.5);r,g,b=(I/1).transpose(2,0,1);O={}
 for c,mk in zip('JEPA',((b-g>85)&(b-r>75),(g-r>40)&(g-b>25),(r-g>70)&(b-g>-25),(r-b>85)&(g-b>65)&(r-g<85))):
  if c0 in(0,c)and len(t:=N.argwhere(mk))>(139 if c0 else 179)and(y:=V.minAreaRect(t.astype('f')))[1][0]*y[1][1]>(259 if c0 else 359)and max(y[1])<=1.22*min(y[1]):
   (y,x),(h,d),an=y;n=(an+45)%90-45;A=V.getRotationMatrix2D((x,y),-n,18/min(h,d));A[:,2]+=8.5-x,8.5-y;p=V.warpAffine(I,A,(18,18),None,1,1)[2:-2,2:-2];w=(p.max(2)<120 if c=='A'else p.min(2)>135).view('B');a,e,u,v=V.boundingRect(w)
   if w.sum()>9:s=V.resize(w[e:e+v,a:a+u]/1,(4,4),None,0,0,3);O[c]=z0+m*(x-ux-1j*(y+oy-vy))*exp(1j*ea),W(n*P/180+max(range(4),key=lambda k:(N.rot90(s,-k)*TM[c]).sum())*H+ea)
 return O
class M:
 def __init__(s):s.reset()
 def reset(s,w='JEPA'):s.w=w.upper();s.T={};s.k,s.g,s.p,s.n=[0,0],[0,0],[0,0],0;s.q=N.array(ik(0,B[0]-.07j,.2,0,.034)+ik(1,B[1]-.07j,.2,0,.034))
 def act(s,o):
  q,T,K,S,R=s.q,s.T,s.k,s.g,[];s.n+=1;E=[(B[a]+.3*(sin(k:=q[(j:=a*7)+1])+sin(k+q[j+2]))*exp(1j*q[j]),.01+.3*(cos(k)+cos(k+q[j+2])),W(q[j]+P-q[j+5]))for a in(0,1)]
  if s.n%2 or not any(K):
   for c,v in det(o.overhead).items():
    if all(c!=t[0]or not 0<t[5]<7 for t in K if t)and all(abs(e.real)>.3 or abs((p:=v[0]-B[a])-C((p/(u:=e-B[a])).real,0,1)*u)>.068 for a,(e,_,_)in enumerate(E)):T[c]=v
  for a in 0,1:
   g,f,(ep,ez,ea),c6,wi=1-2*a,K[1-a],E[a],q[a*7+5],(o.wrist_l,o.wrist_r)[a];wa=wi/1;wd=99 if s.n<2 else abs(wa-s.p[a]).mean();s.p[a]=wa
   G=lambda p,z,Q,j,D:S.__setitem__(a,[ep,ez,c6,q[a*7+6],p,z,Q,j,0,D]);cl=lambda p,d:not f or max(g*p.real,g*d.real)+.115<=min(g*f[1].real,g*f[2].real,g*E[1-a][0].real)
   op=lambda c:max((x+j*1j for x in(g*.05,-g*.05,0)for j in(.03,.09,-.03)),key=lambda h:min([abs(h-T[u][0])for u in T if u!=c]+[abs(h-f[2])if f else 1]))
   def pl(c,p,d,y):b={x for x in(0,1)for u in T if u!=c and.02<abs((v:=(T[u][0]-p)*exp(-1j*(y+x*H))).real)<.056 and abs(v.imag)<.028};l=d.imag<-.12;q=pq(a,p,d,y,b,l);return(e,*pq(a,p,e,y,b)[:2])if q and l and not q[2]and(e:=op(c))else(d,*q[:2])if q else 0
   if not K[a]and ez>.055:
    for i in(0,3,1,2)[:len(s.w)]:
     if(c:=s.w[i])in T and c!=(f and f[0])and(abs(T[c][0]-(sl:=.052*i-.078-.155j))>.011 or abs(W(T[c][1]))>.18):
      p,y=T[c];ow=sl.real>0;d=abs(p-B[a])<=.5 and(sl if ow==a and all(u==c or abs(T[u][0]-sl)>=.042 for u in T)else op(c)if ow==a or abs(p-B[ow])>.49 else 0)
      if d and cl(p,d)and(x:=pl(c,p,d,y))and cl(p,x[0]):K[a]=[c,p,*x,0,0,0,0,0];G(p,.09,x[1],.034,int(abs(p-ep)/.036)+2);break
   if t:=K[a]:
    c,p,d,h,Q,n,wt,pt,sd,rc=t;t[7]+=1;ab=pt>150
    if not ab and S[a][8]>=S[a][9]:
     t[6]=wt=wt+1;t[8]=sd=(sd+1)*(wd<1.3)
     if 2<n<5 and ez>.05 and(N.ptp(wi[16:48,16:48],2)>65).mean()<.2:ab=1
     elif not n and(sd>1<wt or wt>12):
      if(z:=det(wi,c,ep,ea,(ez+.023)*.01391).get(c))and(x:=pl(c,z[0],d,z[1])):T[c]=z;r=abs(z[0]-p)>.0025 and not rc;t[1:]=[z[0],*x,1-r,0,pt,0,rc or r];G(z[0],.09 if r else.0105,x[1],.034,int(abs(z[0]-ep)/.018)+3 if r else 9)
      else:ab=1
     elif n and(sd>1<wt or wt>10 if n==4 else wt>(n in(1,5))):
      t[5:9]=n+1,0,pt+1,0;n+=1
      if n>7:T[c]=d,0;ab=2
      else:G(d if n>3 else p,.082 if n in(3,4,7)else.0105,Q if n>3 else h,.015 if n<6 else.0285 if d.imag<-.12 else.034,max(9,ceil(max(abs(d-p)/.032,abs(Q-c6)/.22)))if n==4 else int('09789957'[n]))
    if ab:ab<2 and T.pop(c,0);K[a]=S[a]=0
   if not K[a]and(p:=B[a]-g*.18-.04j)and(not S[a]or S[a][4]-p):G(p,.22,0,.034,int(abs(p-ep)/.036)+9)
   sg=S[a];sg[8]+=1;u=min(1,sg[8]/sg[9]);m=u*u*(3-2*u);R+=ik(a,*[sg[i]+(sg[i+4]-sg[i])*m for i in range(4)])
  s.q=N.array(R);return s.q
load_policy=M
