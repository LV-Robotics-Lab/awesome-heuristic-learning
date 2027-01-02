from numpy import*
w=hanning(480)
def vad(x,s):
 x=log(380+abs(fft.rfft(frombuffer(x,'h')*w)))
 y=x[3:25]
 j=x[20:95]
 r=r_[x[5:18].mean(),y.mean(),x[155:230].mean(),abs(diff(y)).mean(),y,exp(j-j.max())]
 s[:]=(s or[r]*12)[-12:]+[r]
 a=array(s).T
 p,m,h,g=a[:4]
 v=a[4:26]-m
 return max(p[-4:])+ptp(m-h)+2.5*ptp(g)+2*g.mean()+6*abs(v[:,3:]-v[:,:-3]).mean()-3*abs(diff(v)).mean()-2.5*a[4:26].std(1).mean()-13*a[26:].mean(1).std()-13.4
