from numpy import*
X=pad(X,2)
f=fft.fftn
d=gradient
a,b=sign(f(X)[[0,1],[1,0]])
j,i=mgrid[-2:3,:4]
p=argmax([*b'vy*Cwoed-T}$tJ6Xkt(Jzy0ud(<o;fBQ?HOHjYa@F7]1[#iBZBKORv9O5iZWyO#0<b;4fZ3#!8;Q8oQ{DrN80x&tE?ILwo/B+&p}!`}<$%Fr}[DA*t#t%|waOKoq~G$!MK]q]V%zZct!fIy}#2t}^KsCFao#~%s6']**c_[11:21]@(f(X*d(d(X)))[1:,:,j,i]/a**i/b**j).ravel().view('d'))