import math,numpy as np
H,A,M,W=math.hypot,math.atan2,math.pi,np.where
def P(r,c,z):k=(.88-z)*1.13331;return(c-63.5)/64*k,(63.5-r)/64*k
def C(m,r=63.5,c=63.5,d=999):
 y,x=W(m)
 if d<900 and y.size:
  k=(y-r)**2+(x-c)**2<d*d
  if k.any():y,x=y[k],x[k]
 return(y.mean(),x.mean())if y.size else(r,c)
def G(m,z,*a):return P(*C(m,*a),z)
def Q(y,x):return float(np.angle(-(((x-x.mean())+1j*(y.mean()-y))**4).mean())/(4*M))if x.size>15 else 0.
def act(I,t,s):
 if t==0:
  r,g,b=I.transpose(2,0,1).astype(int)
  m=(r>145)&(b>155)&(r-g>50)&(b-g>55);w=(r>185)&(g>190)&(b>195)
  if m.sum()>100:
   y,x=W((g>165)&(b<80)&(g-r>30)&(g-b>75));o=P(y.mean(),x.mean(),.015)
   s[0]=[4,G(m,.002),o,o[0],o[1],Q(y,x),o,0,0,999]
  elif w.sum()>150:
   X,Y=G((b>170)&(r<80)&(b-r>110)&(b-g>30),.032,46,85);a=(g>155)&(r<95)&(g-r>80)&(g-b>25)
   u,v=G(a,.07);c=A(X-u,v-Y)if a.any()else 0
   p,q=C((r>190)&(g>155)&(b<115)&(r-b>95),82,42);e,f=P(p,q,.053)
   i,j=C((r>175)&(g>180)&(b>185),p,q,18);x,y=P(i,j,.04)
   h=A(x-e,f-y)if(i!=p or j!=q)else 0
   s[0]=[3,e+.04545*math.sin(h),f-.04545*math.cos(h),h/M,X,Y,c/M]
  else:
   d=(r>195)&(g<105)&(b<135)&(r-g>95)
   if d.sum()<8:
    a=(r>180)&(g>180)&(b<100);p,q=C(a);n=(r>140)&(b>120)&(r-g>65)
    x,y=G(a|n|w,.0275,p,q,12);u,v=G(n,.0285,p,q,12);e=(g>185)&(b>145)&(r<65)&(g-b>12)
    X,Y=G(e,.0042);i,j=W(e|((b>150)&(g>110)&(r<130)&(b-r>55)));j,i=j-j.mean(),i.mean()-i
    s[0]=[0,x,y,A(x-u,v-y)/M,X,Y,.5*A(2*(j*i).mean(),(j*j-i*i).mean())/M]
   else:
    l=(r>165)&(g>130)&(b<90);p,q=C(d);u,v=C(l)
    if H(p-u,q-v)<18:
     n=(b>195)&(g>140)&(r<85)&(b-g>25);x,y=G(d|l|n,.0622,u,v,12)
     e,f=G(d,.0622,u,v,12);X,Y=G(n,.0622,u,v,12);h=(A(X-e,f-Y)+.25*M)%(.5*M)-.25*M
     s[0]=[1,x,y,h/M,x,y,h/M+.512]
    else:
     e,f=P(p,q,.068);x,y=G((r<45)&(g>160)&(b>190),.034);h=(A(x-e,f-y)+.5*M)%M-.5*M
     i,j=W((r>135)&(g>95)&(b<90));k=(i-u)**2+(j-v)**2<225
     if k.any():i,j=i[k],j[k]
     X,Y=P(*((.5*(i.min()+i.max()),.5*(j.min()+j.max()))if i.size else(u,v)),.045)
     s[0]=[2,.55*e+.45*x,.55*f+.45*y,h/M,X,Y,h/M]
 d=s[0];u=t
 if d[0]==4:
  _,(X,Y),o,x,y,a,q,h,l,g=d
  if t<g+5 or(t-g==40 and t<100):
   R,K,B=I.transpose(2,0,1).astype(int);m=(K>165)&(B<80)&(K-R>30)&(K-B>75);n=int(m.sum())
   if n>=10:
    i,j=W(m);e,f=P(i.mean(),j.mean(),.015);w=Q(i,j)
    if t<g:
     v=H(e-q[0],f-q[1]);q=(e,f)
     if H(e-o[0],f-o[1])>.1136:h=1
     if(48<=n<=96)or(t>=48 and n>=20):
      x,y,a=e,f,w;l=l+1 if((h or t>=39)and v<.0073 and n<=96)else 0
      if l>=3 or t>=50:g=t
     else:l=0
    elif t<g+5 and 48<=n<=96:x,y,a=e,f,w
    elif t-g==40 and 48<=n<=96 and H(e-x,f-y)<.159 and H(e-X,f-Y)>.205:x,y,a,g=e,f,w,t
   elif t<g:l=0
   d[3:]=[x,y,a,q,h,l,g]
  if t<g:return[q[0],q[1]-.2182,-.3636,a,-1]
  k,x,y,a,X,Y,c,u=4,x,y,a,X,Y,0,t-g
 else:k,x,y,a,X,Y,c=d
 for m,i,z,j,p in(
  ((24,0,.25,0,-1),(42,0,-.92,0,-1),(56,0,-.92,0,1),(76,0,.25,1,1),(106,1,.25,1,1),(126,1,-.82,1,1),(138,1,-.82,1,-1),(999,1,.25,1,-1)),
  ((24,0,.25,0,-1),(44,0,-.5,0,-1),(60,0,-.5,0,1),(108,1,-.5,1,1),(122,1,-.5,1,-1),(999,1,.25,1,-1)),
  ((26,0,.35,0,-1),(46,0,-.55,0,-1),(62,0,-.55,0,1),(84,0,.9,0,1),(114,1,.9,1,1),(134,1,-.24,1,1),(145,1,-.24,1,-1),(999,1,.85,1,-1)),
  ((18,0,-.0273,0,-1),(31,0,-.6727,0,-1),(42,0,-.6727,0,1),(58,0,.3364,0,1),(90,1,.3364,1,1),(110,1,-.5636,1,1),(122,1,-.5636,1,-.4),(999,1,.1545,1,-.55)),
  ((5,0,-.5455,0,-1),(12,0,-.9273,0,-1),(22,0,-.9273,0,1),(31,0,.1545,0,1),(54,1,.1545,1,1),(66,1,-.8455,1,1),(75,1,-.8455,1,-1),(999,1,-.0727,1,-1)),
 )[k]:
  if u<m:return[X if i else x,Y if i else y,z,c if j else a,p]
