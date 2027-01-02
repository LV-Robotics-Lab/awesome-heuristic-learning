from numpy import*
X=pad(X,2)
f=fft.fftn
d=gradient
a,b=sign(f(X)[[0,1],[1,0]])
j,i=mgrid[-2:3,:3]
p=argmax([*b'HUaU-Um7/UWBj [#Rm8#p8g!xJQr7FQ*fux>Y>f6<n? &f;L?EEM[3t~RIRu_om.YU[5-}Yy!t6J*)3JNzBYDHCHu8FG:%;#WxSlZN5vJxt#<LiY8tU8;Q;Q-rD8vfR]ZLwH3&U&OmmrGro[VtE[Bd;O$Qs!ud6Y33aQHpf:Z}tS^DFq~#oT']**c_[11:21]@(f(X*d(d(X)))[:,:,j,i]/a**i/b**j).ravel().view('d'))