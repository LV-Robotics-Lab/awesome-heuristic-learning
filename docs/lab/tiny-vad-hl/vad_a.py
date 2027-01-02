from math import*
def vad(x,s):
 x=memoryview(x).cast('h')
 y=[sum(x[j:j+5])*j*(480-j)for j in range(0,480,5)]
 v=[]
 for i in range(4,22):
  z,t=(-1)**(i/48),0
  for j in y:t=t*z+j
  v+=log(6e7+abs(t)),
 m=sum(v)/18
 D=lambda x:[i-j for i,j in zip(x,x[1:])]
 A=lambda x:sum(map(abs,x))
 d=D(x)
 h,p=[log(5e3+A(z))for z in(d,D(d))]
 s[:]=s[-13:]+[(3*m-h,m-p,h-p,*[a-m for a in v])]
 a,b,c,*t=zip(*s)
 R=lambda v:max(v)-min(v)
 return max(a[-4:])/2+R(b)+R(c)+sum(R(v)/3-A(D(v))/34 for v in t)-36.9
