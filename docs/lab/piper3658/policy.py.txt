from math import acos,atan2,cos,pi,sin,sqrt,tan
from cmath import phase,rect

# PiPER closed-form IK. Complex XY in metres. Positive inset means side entry.
def ik(base,xy,z,yaw,inset=0):
  x,y,height,angle=base
  w=(xy-complex(x,y))*rect(1,-angle)
  z-=height+.123
  if inset:w-=rect(.22603-inset,yaw)
  else:z+=.22603
  r=abs(w)
  pan=phase(w)-.0014165/r
  d=r*r+z*z
  shoulder=3.04064-atan2(z,r)-acos((d+.017883)/(.570062*sqrt(d)))
  elbow=.27567-acos((.14460265-d)/.1434926)
  pitch=shoulder+elbow-.08725
  a=yaw-pan
  arm=[pan,shoulder,elbow]
  if not inset:return arm+[0,pi/2-pitch,-a]
  return arm+[atan2(-tan(a),sin(pitch)),-acos(cos(pitch)*cos(a)),atan2(sin(a),tan(pitch))]

class Policy:
  phase=''
  i=0
  plan=None
  def __init__(s,task,b,g):
    s.b,s.g=b,g
    s.letters=task.startswith('jepa')
    s.cube=task=='rubiks_turn'
    s.pen=task=='marker_insert'
    s.home=[[a*s.letters,1.6,-1.4,0,.9,0] for a in (-1,1)]

  def step(s,q,v,p,R):
    s.p,s.R=p,R
    Q=q[:16].reshape(2,8)[:,:7]
    V=v[:16].reshape(2,8)[:,:7]
    if s.plan is None:
      s.ref=Q.copy()
      s.plan=s.run()
    t=next(s.plan,s.ref)
    return (Q+(t-Q)*[22,22,20,16,90,75,1]-V*[.21,.22,.09,.035,.35,.27,0]).ravel()

  def run(s):
    def go(t,n=0,hold=0,label='move'):
      s.phase=label
      end=s.ref.copy()
      end[arm]=t
      delta=end-s.ref
      for k in range(1,n+1):
        yield s.ref+delta*(.5-.5*cos(pi*k/n))
      s.ref=end
      yield from [end]*hold

    wide=.035
    if s.cube:
      arm=slice(None)
      def pair(gap,roll=0,back=0):
        q=[ik(b,x+back*(2*i-1),.17,0,.006)+[gap]
           for i,(b,x) in enumerate(zip(s.b,[-.004,.022]))]
        q[1][5]=roll
        return q
      yield from go(pair(wide),680,80)
      yield from go(pair(0),0,180,'grasp')
      yield from go(pair(0,-1.58),900,120,'turn')
      yield from go(pair(wide,-1.58),0,300,'release')
      yield from go(pair(wide,-1.58,.1),400,120)
    else:
      J,M=s.letters,s.pen
      # A second pass regrips any previously placed letter displaced by a push.
      for i in list(range(len(s.g)))*(1+J):
        x,y,z,*g=s.g[i]
        if J and abs(s.p[i,1]-y)<.01:continue
        s.i=i
        arm=int(x>0) if J else i
        b=s.b[arm]
        side=1-2*arm
        h=.025*M
        offset=complex(*g[:2]) if J else h*side
        yaw=side*pi/2 if J and not g[2] else 0
        def pos():return complex(*s.p[i,:2])
        def pick(z,gap):
          a=phase(complex(s.R[i,0],s.R[i,3])*(side if M else 1))
          return ik(b,pos()+offset*rect(1,a),z,yaw+a)+[gap]
        gap=.011
        start=pos()
        yield from go(pick(.092,gap),460,60,'approach')
        if abs(start-pos())>.01:
          yield from go(pick(.092,gap),240,60,'recover')
        low=pick(.002,gap)
        up=pick(.092,0)
        yield from go(pick(.026,gap),190)
        yield from go(low,145,80)
        yield from go(low[:6]+[0],0,155,'grasp')
        yield from go(up,320,50,'lift')
        goal=aim=complex(x,y)
        def put(t,w):
          if J:return ik(b,aim+offset,.002+t,yaw)+[w]
          return ik(b,aim,z+h+t,0 if M else g[0],.0057 if M else .0049)+[w]
        top=.09 if J or M else .065
        if not J:yield from go(put(top+.08,0),560,60)
        yield from go(put(top,0),560 if J else 250,70)
        # Compensate slip measured at hover and marker roll on release.
        aim+=goal-pos()-.00017*M*side
        yield from go(put(.016,0),210)
        yield from go(put(.0004,0),160,130,'place')
        yield from go(put(.0004,gap),0,130,'release')
        yield from go(put(top,gap),300,50)
        yield from go(s.home[arm]+[wide],420,120,'retract')
    s.phase='done'
