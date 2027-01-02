# -*- coding: utf-8 -*-
"""zh_tts.py - Single-file zero-import pure-Python Bilingual Mandarin+English TTS (<=96 KiB)."""
_SR=16000;_N=256;_H=128;_O=18;_NF=15;_EF=8;_AL=0.42
_A92=[chr(c) for c in range(32,127) if c not in(34,39,92)]
_M92={c:i for i,c in enumerate(_A92)}
_BL=55950;_BLS=[3819,128,4104,128,4105,128,5749,128,1790,128,4489,201,1190,3,3626,128,195,124,41,4924,128,149,128,6091,37,64,9937,70,192,3909,117];_MC=[4373,401,41,2560,256,4608,256,4608,256,6015,256,6015,256,2613,401,4373,5,4373,256,6015,247,401,256,5904,256,328,74,8481,139,11893,234,5217]
_B92='P};+J-8Z7wirm!jWYb4)OL4Y=<4Az$5]ejsGh)YHv0TiE2U$I3 OQs?d@]}iBJ9:,MwwW<tA|MZ)Z7a;;9QC$NQm5F3h#.+P/%(3aq@nr}?YV0RAI2huB~~QE(-O%$P:f0^}*uiK*`pF3a#W913)yHi-al}@Fgcj<I^|bK&,h_IRR0Pz9+|M.MlL4l6}%RLm>sv)V3p!g{d8@M40c&BxMvX[j,^{Y3C8K[E?)03J)u>vz.|K@5|-{K@zj,c=|_p>2-eJMvCf(Bmwd=H:f^J{v(lISe(}b!O 2[;G#]mpVd d[h88!ic`!ZEoifFO`qNd[2wzg;qp^=IA>Swl$psq*qAu1LN2z^sW(5Q*DEx38<dEx{#3K<{B N5KD/:c1L<_(u}+Jn5-E(G-ApgJS ptzW=[*nzOd$Xn])wA}9%fw0@p`(g/`)0L(By*==BI5~I5<AeY1l)M)^,mkKdK>GmoDc41*Q%OAJT1MrV;kn<KBWsn[KQkN=TYm(),YN;_b#zPOhYREdY:/)>tkgHTfMFn^UzMZ!<F,2}hGhY9nidsqr!q=cnGOKrnJ;&KnC;X$3_h mP`$(:J|ibUZ~kcg}=QQ4U7o7o>l$w0J ToT0+_yWU8HY*/OV4M^ HHZVt 4CTtY+D-sn5g:Lbpb}rN[vza.Gh3_[?7,,V]?J.A%viB(3Jxy4Dx$+2x<t1NzHU)cnL4@E)G`cP{OxMFFOAb[UxN^>:NQH$,-%|qFVVPP#!16n *E^Df+ LXMl7Syj]G&D-Y$agP<5AA}oYsM9s$Mu1QlUg~9uVnZ/3K3>p.^yA`bDgH/Wi>bUO+gHT:K/qVjzoY5>AaJ9n?=Q DaB:n1|{NeR<<`!D0qL:vMTR~n^sj{xo|=_7Y8})P[z!zjU>V}xahXD2&?:0,P{P-xB<PS{5F7l$U=TR`UwRfU.cfZTM;Cjs&3DoL%niJFS!y*s2v0{X))O0GDFy[S%+P6<|<:q/@,<)h-$td(];p>D>Nl<la8rYIMark=o({IwqqnaZ|>SMB+1Yi|Xj{bLr{d: 7eP$I]0NUQT8ZpAPO8A!kB/E;!1:P}(SOde/RzchP]RY1peo0fuxv|@$xoC9|R{Z%);g`0b(abLOKz$kf^m_j4=*I:hDI0udh=a@bD X0Ms_j*gQ|]Pg$akqExR{;Y2ic-{(#m9+aGw{KKgsr,%Fv7oe%K}^<qX-38|qX7wwl;TG<O/>._L=!`3{,su9fFalgOX18bJ*He](RNKC39v7t=<kVevJ/IstsUF1V2GE|I!|po+T09OJN%[ZRA=c/p--{EE5cpV ]TWFK1~Rv,(&P{I(BH^WA{2`c=9.98^[**M)Q;NCL`5U>H-ZhJ?$)0:i>0*Ns[N*P4zkux>AnO;GXXS.q7LrEV@a.N/xKB:E)N2PPfy(X;&~%(/]|*TQTc=MWgk8#X6zeIIBiGl+q+*JrpLR]#XU}F$@`PytGTR=+9?pj/J|?_8]S^b6BR?ohlP~M1z,:%<p(Z`_[_r5BNlaeItZ#BY8M`@zvWFX[8Yb>*yxfzo[o,{7<{o}AJKV6DSoO>6R/>Epnwd!xI`CrRF^G@)-r|+^gj^jee-g6LvLig.]ZNR)~P@I/jdNQNKA^0/P4.1dzZk%6#}mGFJ(I4V*=k^yu14(R%xV:hVi,(}@l7&bq(],.;#ImQKcPfDmwTpIQbcBw<EKJaCfd8EP{Bs)O~j!vN=1&TEr7 O0|/wL<peZa}1w|-v5sp#xyaX.:n}/IGI`XqA9xb5A$sUz>XyIaQ|sy`cVxcn?YHM];fp?4/}WnoI*v-cxK+FGbO-Y,JCANJ-.njb.~Wqw0WMo)DqHXr9su4*VM~VI!FH.9Zw%H8kZ!$j[s,g1w~<~XVsun!Fs5e[9-SoI_;7WsThzc>VJ$q;QX6;AJJkD[EDo8;|/meEQB17RXUe7cK-#t0-o3!^Y[FxUR(!&|DdI]%$b{B4VWrb-d^VU hdq/AIG(nE=qi*<Fcll->Errert5z5l0/usMH,W@VsLo[ui=uoBzLpASuf)y}jvJ-ACE4rc{:^?ADyr}>BW>>$E#5x!N#[J9LB[qB2r^qPr;]it,{^mt0I4:2K>]A1J/Pm$m@@V.$PPgC2G%k%|GdijqR%!B,(8oj%QZ_VXYRB/lcY/;vy; 3FSNu580P|c]]kz:)KuK/6^U+8f{%i0x84A6) *EWuNn@& 7@.LnZ|N-Y^EY).8gAW3CMiZ8-!WVx%Z~M)))@mGNLIc&hr2O! Gj0K*L9_?U4qbw&PUq<t^YDGjU[h_(QxYd25>^7>xt7f?raX1a9A^UMKtFjy1:UB[vVxTE?gG^}=EQhd6@9G)|)Z.i/t^^fERXuHGuK^S%G|Bh:{?=?pRSik8p@yZf?gVvJDH!wYRR0LXMQwLzzc@~sftsYbt~@wUlMf<Djv8|S4s1)6s<w?hv$Raj9dprgK}`WU%E.t@E`(*(#mK6|..lAAz*g{W>5<&o4+|Ed!f8n=>+i<gO%ciaz3AVWGkv*XE{,f[Cl<c#:<hw0JDS&0[U _;jBHK*<:,&HZG~1f9:D2n9HZ6FX/PEAR42Aa&(Z %v3jq@.SsHE[^JMQHJK[XP~&&H@lO/$i>FQZSzub_de#mO[>hrZ`a|(JJ 58IdFWxaG.B*.6}RNlnp7iGqN0+6~{^9Kir=>?k$[(@0;@lWWBd-XSgh>^SVV r<W1-aOWl!_:Jy,6F!vHR_gW3vGm_e30o=;ZRVI4^oeh17/iA7[@C9?v#Y@R #r0~x0:&v[wUUXepdYs,;9BCj#^tOa1K]97xR,R#sd!1lB*Km5~;f7,;)Q/9@8#x- 2I=G?T4T[~1/CTEl6/kN]nGbPaE)t|95w+i43L JjWW/fljeD_xgDd?-wa5[J[mZNb<P$}pTkCo.[k5@uT,BT}kWBVt%*[C$ArOt*j0dO.s$3Xdn5yV}masEf{/sghj&.T^,L*(;r@/&<%J?+L f5dV-Ub}zs>2/f[+[@5ch%v`v&AVKe%htv0g1&Sp4} THeH(q$p$5M>lBzl<[eEx-J0%^tnQId0LiztD}br4]ry#Gc%2(HL{6SZAWUDy-*^>VvQ}nWo]!I/<!d4CO}_2#D8,7];#&,xxy-A~0d|>X}+IVHH,2$e1vg=ALf:o8rq2TNk~>e,[gBC{!wmU<{ruI(6A:6u4ow(lc!H96_W#!!HtNxlpu)**Q<lHb8 /k>c6lCj2j!:x!EBqE@hnsH@u}|:q wJ{DSBC@nW9{;BtPGIQD/,mQz:<X#]Perh6I|bcC<Q%6v8q-R;ra+|_^@<Tpf2L2lrKusuGan7cS|uf8LDI>4IItrQl|8IGZLO!mG62^jxnaSOJX[}e@El)ojdWxU~CBWbgt9kmv#}q@wX/,{,JBeY&H=5*Luo >ia$nOl!SwX7R$8j2YOugaFE|w6%HYk<,hbvdcEpWd`bq2|kcVz%w@_t&|C[`?)#Lufep-HGyQz1X_KE4~y5,`OP!iB=<mCMhyK~3Vb`kmlnH.RwKeyp&Nn6gB 1Lp~PM@yV&r(%t]F/K0~K5 oRFBCggyBBYFwV1;:/lZ-D=jns)7w*=%43WaT`[?ZsZ@slBA[M2Z_NoMUdR/u9ew|8OBWWl?pTQ0J@2>ECvLX*| h&jV+U.d6(ov[7Lv8X4*rAYP|gK4c_J^6qg>[<;{E#([-&@-./&6}EV;Iy-3Djam@~)|gFi>W.4g7!Jlff>Q?3 I~ :#xt;7/e`+~QhGm=DRvhcJ>+=_R;AtwioJU1CL%HXFV1X&tNPEp;;.,fC#SM#KE_b)s^fqGE*y>kb%b)ALn{jC+,+<cLVRA<;4^H+Vti$/5vcJ1G@Cy5B+L=Sw}rJNQ=YaOU!rAFeRIsacht6[QhJ }<p-S>I!-8anCKTt@Mj%qXZmxm>Lj4K*.sH{XTYUHnY<m8Wz|v56s!7BI,cjQ`6Vn=ZB_]BSsX0kBVs:h9_ADdB=[[O;gG|$ fM7CXCkzSo[~T`yOhVce&LHw`StSd~vIyhkt}:dV.,[zsmKjo{yQU<0ZVpZ)kAaM~.[]nDreq-]Q]o]M[)-?z.a?N|{?aX3,G10b_IF*&~fCN{2.FwNT}/F#v5BGFo_rvpNm/1H6AZLVVb2R{]/#D;B@uSv(l!bvnT8eOIWEkip,rE]hY{ z/:mbr^EBrk8MR+br`%/?SK2q>rL`F?1C}2E@M.W(f,v8hgTbG_XfdIzgFQ]twtrMjXm5L<[q%z|c{6:b=1A_(^s`&|k:x.|E~Q90%+:rAx1oJ(pFh<H1kDz{k%.cc#5Fsd.j>S_n3{ODU`FwiFN>]qV&|B.T$4EYTIIID|SasG#[L7 TbC!~>ms9`O|gO![#K8IvH/{),l,#(*I]C_Q0pJv/7k,PLE}SY4/U9L&$StV8<]/sydK21v52jWR%NC,MP/m*=2#P~)HWh-*Q<.dJM9ix^{zalEHB/[1p<)MND#*rRpKu-crCd1H$F7>p!u7ksMyN3-|Xyu)^.gAYI3I<9hwdn3&2 )*F0RX~X;|ock68L8~2}4avvc!~OWa8UW@81Jd@i:PYIJ_P,YOCQ+=R]t%(?dV)y=&6Mh~vtbx9|h>wFAY6/<`}=R-fs,0Fu`^KpB^t0/yUu9S=7H2~?60dLwbj!AXD0}orr?<RT5?z3LvDTS+[JQczb=r@&>6N2P7rr4etn(7TBDXS,koX,g4u[Gn!0^Snl!gC^`eEt_eFq300-39,![W:c2nrnnpbUSCaa>&X_:7hL8!q-q}DRL5H|<;l@)N;~_T44P|7QFyYYU~nBO%Yj  )<j116?2N;*?k~ZLy:@n!tK3)ZiJKgZKg$` Df0+?9)%fZW/Ol(/o@IGLgioV=UzY(TkI?SP{*I)_{Gk(Z <@}z%7QBUIe>A%xS@r5w-S}h&=^(-8#Qsst)DS3[H[z[=:jzL&f 0~M}4C/,p^ }83!nIY*4X|v<58HQ>ie!{Q%0wU8#mDUU8vU3<{-+sb|LiIkrO:D.Me |$yBH=^V([va[h[! _{}:!;4!-3VKh9b y=[6Xs9Z0.&[.6hZQSl?SWP!*H3?)CWO6H%Re+fD;q@~{cS_:X#i`!_!l8n.3+M-.38!F:dj_B21;k^4t(u1r8ylc}1xT`U~:tR60O&e{30-YZBZ` G@0n8zfp%Tp8[5rg_dv2o*RG(hV!EaF38hL?z1uNPGH=x4Ge6@&a;H/64;;+SPDV;fVVKe;l5/psCR@r#Vjd2H tKS>N)}K,|A|IMnMt l6a}AkZ4%`$gFXM`cUK @g]FO!j~^70_Z7}Z[b.YCv/%}5,;{v1[IJe+L2I*hf#?M1gld,C:Btd(eCqN%RcINCj,QGmGEtJ@=DoYQCn|icld[(.1u=,L!fbZesJFEs#(GE,#9v@t3P.@Sq7fKn@S`hn~_Qze|c@/MT=h84e`_fkCFduD]ABu[EH_eB1xVp]&P(-1h3N.Dwjq5Q*M{rTN,7Wm>fK:g+]3WA2lFqZ[(i7Wp( 4;E,OT!{/]RK[4IN^unrbW)[.I)uR0cY}]^+0p&F=aC*Xm2Yy},d{gNzS`j88Efr-icR(#9$hbO9}G;qif!$[=mnDH.Jfz&Y7tX;ic(C:6BZgqqyo2`Yx/r}mXWN)GxiVcK*Y_N:s?2+ELok3e]|6+cAuP$]N@5/j&m*NY_3m`VcQbn)uab^+r]TXW7)rrWrCp6@b2=87#FA%}5pOr>,wI!Ad=w:Am4ofY}<BT=+zg&^Ght7_2]D+ qRmhc@1~=GQ;:)H:SPEH2_~AymzA[E$As)2R7OIkXIWoNu_PYu0/2:8`:{;zB0+?~8jA6pb8dwBJWBF_hRjH}cLQ3sQ97Y2z0+$_#7V)[_E7wMcWO)lKg.z3w+tqV,+#wJy[va[>@BZK7@t1eIN1L%c*K4yv/s@rTicKK;?p=YY~L`/wc%dKtVa,Y!1+poQ]DHLhys9fQUv)fY?SiVhO/!B3`RICRu%OcZ14TgEo^r!|RMWd (1I<J[ZdJB^rxCv[;gVy5]S]aM}HtD>NICbL.%{Ns%yE!_3QPre+V*}oAZ;Afy6^!hN`t;F`.O-jT?-=@?dz(o1u#+Y ](iuoD^ GGu_4jk}mQL6c`dm8a/i~RmaR6RtzoFd=d)-j1B``(&mrGN<6y;]1.(lTqojsnA8MNUk:X:6_+N0md[Ww12*cq1WI{wJAe;Cuq8i=p;B35?? Ic >fH<HZ{Lk7J99)i3-DfQZ->XJyx`Ds)6+/:dE*LCsdKufs85eoH6{.RYzPPqw~:LLFd[;mHf/|W)^L@:[(Gj1A57o[9S37O!UH_3/_MM7]f|? PZpGcO1pB2RU5/E_7TUH{{DGl:Poj$fe?/HSB@|8o/l2<Y& d 6~FdtF2hgva{%@L&)].)z~n~OqMV?a^2{1xSi8fk<4IaAs4VDw3O/+[WvlK]%qeB~&S(^9D2p~Mob2dX@DDG!>lV4/CJRXD[WK;%l@0Q/bkES;gAH+,)TVuDGE~o/a=uPOSDa7<=GR}`STC7){okQD,};TJ5 o[#7uq-G])]CiK.;v8k,}Y 7!WRWj:!&5S%Z,t-W6l%G}vS3-<XWj2E}[!6n^]}W)cuf<e%M>v(]~1.QQ[zNL`,gY|c?w[YCA:VLSs%Sk Huo8_MXC]#%l>Vt~v&}0rdmN74OG+wR KBf[G|$etyE#.#@,enH{H!t(Hxp0mB<^-10B(}4#5mazWS>yA?A!CN+O{@%2 ~_o|TTYL{dZADLHoX35w:]vEShhoE]3~#0$4?LF8Q-3Wg(|CwQT7qhAzfDGLakQc5RCVLGK}?b!CHZ;I[fJYyKk[=4[>)*.%]G%E6y^:3Xdf@@A ax;J!YJ^B3E39(txFXIs4[_OZ[^!:#fJSQ2z n}V?2Tv%5P4%>hWd3.KJ4F?|7E1c-!)slZ9;66v59=Dd=duD:O|Qs9f0rsn[HjQp0VygCRA`p`&dmOXisczy@Sl48k,Yr*:mQgk@W9;Ie Hnj^1$ImpsJ;nty>)g7]JB5>1}Cb0a|{Zf{k9-,CHQHJaXENg]3Boy+^V!z_JH#f-AEMi5%fUB<W)[u]b6~}-jj[u]>;Et&OdMTLbkGX~XY,3{>U%f+pVc)]y,^My,<6-2CTc]VYkgvL/Up<)U3[ztog~(-Ju0J@_H~`!v+!1<(6CI[ii/PUM#$DRMv4 p}I2h LjW}):ZV;8R%k-~tsmW,(dYxS6d&+]%rdOhLQ0JKc4}rAnWqd2+1F(d7@<_*#KC*-f)pnU~t)%<]rD/iHaDlf34Rc6&U].f*bwm$Sx),X%)s_|isiRBo9X5{)CN-:r<dR{O&zaM~H}A HNiy39ZYiQXB%A%RkNp?OJy6c.CGADOr,$LhR2C1>r+Q9`>rU$MDVUfBi#,AUSQ4!e^f}nTtX5S=K&JLA21C:DZQFYrgT9lh`w).Tww[+u}%imDG+9ML__iWq|cqU9V|M;J9e~mdU5C?Q$BklL]>&`9NVcSvAo ~X(k3HVjrz=8NKkT!FM3(&`a.U^nvIyM$V^G}!Bo&iP,uZsC=$ZFElD&JxdA8Olfy5u(4;^-*}LVIG#Y;Z:I7(beH]iuDh)fE *V2y]m{,c:,&*4*NV!X$pg6pgS@;@eOV):~;2Vwi=KD!9*_cSA&j^v>NM[53?I49etkOZ5tbi:c`E~,C*WKCwD;;mj-5NHw0b|f!`f+d) ChR^i)ODZz,yw& ,T(LP]bWTh}Xu$/c/ed:ssr0!E(qjee`&w;VzQvt`7z,!X{e!mcJnR`C]|52$SG``[S1:Rj4MS3?`-2:Wx!9deQ} l/rLd@Js:;pp)P?T$e1yYA6gS=XMmXbViA]X^THg6/[Ls0!Yo{i2O@mOj*tDCFnb:/gD+V= `DwZ2Z-DWJM@)RaW:J95>@]a![.#fg>I#h%6#*eu!Me8?ZNI!VX%0I{x8|_72*uE:RVmz=95QqG^4&jDJ=X|kA2!ZobW+qUU>J)%,vIjbqB+P5jOQA**Tli82h>.><ECAg@|G>-UKwO#5N3tZJS[ :E`waH:1=!b|.<mAxF,VxcoB3iKI_F@%]TY-VIFU_}v%2PH/Ebl?3-?KtSFDGCW%M(h34j0Lj{y/K]P6Cy+{)7yGXw236VGK)L WHFg{E$x2bOMotnTV av#LF9FeP*8Y{@rI9jt^/x/dkm/r*#YCfv]rdAjJ1usF,pBwWI$z5mf-8}-6mDjqtcZXI%.XPXnWu$h3Ko^HE0@D1B)z2Ko0o6^-_u~$1?E&N[;PmkRu|/wW9hO9x!KSYiMapIbHcG9M;/.dw06t%+K%CP-pC:<$:wEUf$<1j[,9;>#C:MWFu7]Pq8w{^d-15d0AKr,VgT80GYJZFjEh!0d_p7x[0Q(?4kz}k]|76Y:dZ+{@b8cX}Lp8*;56}io uxLB@?pJcwsQlZuQm3M%oE#!OY-eD=)x`GV}T@x%>o4BmSukgbru7ov[aQJ4M|anInjV0-]N_H^pmb_.*s1CV(-KAx=)Le]uh6B:N#y;9H,B0)0dMh>,sd86XHU(87 (iI_8aT|i%W%|9Nq5;8w(+D::G17B65]RR3Km[8DYw62,kX%k$C]qYV>_yb+?I9c_Gzl{RIb8<o_K.gp20E$$(~cZ>tcDo<o]1wl7e|R#8mE(5f<.P(#mO=M>PhtB+H>04_G*nK-DvDE# =w&q <A1,I06tm;rJLm$KjI75WPhT6$.@Lah!GZTgEA{?WXGs/akK [^%7c25g0I+z#;E;a%^,NJ!c.uhzl{gc`SuVVcq`z<J}:9>4IO-OUs_v+%7X1>)Glr,{1_i*.cOweUl.Y?Ws9lT1~`:A~O,uVZRU41(WZ9D#g+pNk=(l98;Kj1! 40>}$@Cg-w*}*AILaX:-+{B+Q<{GJ?(Ymh#<xN1gBb7}4<E8s`F?W7ZTKdSRJ_*T!I)WZHeDKQkD{<oj}be)kahDW%`1_@.$VX`d_M!j20%Q!BYfE?5DrQb<AEl9%&E_ojqh@&P;X+69fnhJq|u+-Jn8TKw}3r!nW*6~HH#Eg5Acx{N|-{,0/bkUhbfBs|idV,x;nxgbN:HJtB%zn[d=cq=1<J?9k*u(2c]aC#r^_w=W=lZYj3i(}g<VZ)cY]1u4 F!oL)^Wb>0q#8*gOP^m8$@E[xpJq{btW>7:0NcYYhAeu~*q,.|$vj<h%ny!?.(BH1d}L D[>)hCgQpEVy4c>/|y ec^iJ_-l&fw#+EBUAzuqydJm=eK>S@@awrG5H[SbG^IPMGq?W:5w,#io^T|OP{Tc3]HxD[n^&6RxDsI`UPmypv$IVp$!S_(%|:@|R`r4c._ue2zS:h2YRumJ|*}_uwl=SB;[8V#0,ycQ:u,T%.V9BGH<M$%P*[X*0Zjbh8b^;PY<e#q4ZO]imMqnaUcf;`$&/fm1-%B##@L%Pd(GF:1Snl%xT[br4q|1|R*5|#^u;EV6KFuZdF)Z@xV9Ch.eI%G7BhZ.6HCPL4B(X~:eS* {H,fF6[-NXqa,Dq SVzE!e;Z4/UJR{M6[69?#0<V-=Z$b;OsEqA0_X>65= ,)~Znvw)G{JGc(=<8AXL:~(82EMF;C;esU!WPB4pF$c1crdI%!XnJ~]p9oE=Y/0o0?|Nd2<]pe!.g:pug(`tT~l(xB,tmm7(BcM3&Bnd7?. 0XYTBIkiv.xL?#vH%by(b]m;VGB#x$J.%[CQN7;yQK;z%)J-g}^{D8uTS2{;fng]}Af`xhEC+Kvgj-c7M^Ed1B7tz)Met7!)eQN7g=KEV2^#@/.yY2}/B)HW>Z9![moRN61UJbB,=91FQgL{9GBQ_-)4RBzj {qy$0&bJ[/+,s)6^1<!oCl>P8(NTu:cZQDTt?=u%KNIeIkUvm4<vau8^4rYhilb_+k(-$.GF6y#VGy0[cg/:-pDGI[!?NoOMkif{@6S %=+|x!8 e!nUll9Ph2ie[A3J`~>!T>`4ii:qx)uoUvH9IQ~Rgbu/l~<pqjV:N}R<9Q,4 ;FasE![?J>p,SpE0%-{9GuR(t;&hm)Y7{sws~<ypcxMC&UkH&r; *92[Wd=H&[~gA#v&SMz][rILp!5xI82/;^K}i5{$R<b0j)j$nFhwq]kW.7(*3OU]+7zv;Hv$90-;d=u_Vz^:Gr*Uy $N)x!94)#7smcH)6F#UhZ:!)M~uTAC&Uh,D[O51)+stcy>A,FzSx?j(a1mUTC5&#0zH24Rh{@)ke/JT+?}>40iS2yG1@?07G&y-Z0^ fXvJXV=lF4wHAj:#.@?hq(77-P|2.U-0?PZ^lLDP$-~eujDOg;1Kym,6di+&uan}$!xrJI&@#9}n6*xO@cu~etBs/uXW(iHy=&DP_2I[{xa;be(%VYn:<A)T|^Q@0r2^fb>?twHpus7lN2SqZk]fPB`,-#agxeGq1e_?MF>Ccu<sC[AnNw}Y(jY#;0.l~5hljUMP,@&y.^{y!T>C XVbLD+V ff{iMwa)s~ER]2b(wzVs_s;}u@:[MF.GLcdi.; `.T5u`J=}w1P~&9~{&@WGhTXf:l+;{4d+`2:IFKAZ,l-a{{Q~a+z14J|;uOtNP:y0*sw_<DFNPGz91yf1O&?dt2[[&5rtO5k`p[(^e*_#wdI0:.poneJ^wD_WY5NFRH}W(b-m8Wku7%esf!;zdwr1L/e,<iig$tE:t|4[`U%~VK<}ptHs1JOMtD9CNlE6ag.ZiH&dTey>&pdBE7_CR)^6@K$.c>xvd@vm3o>ae1~m~baOMET>zlb:TX5kyE^cVkBOBl(qU-%E.t-A*_c,?|F-i!*G]$Cv<c)OX^u;P1lZJlIv]?A j1 06er>){)bnu%itmPC >[>Otq4H1sB({kD8`, UYAh*zV6E.~n8a=LMYSD6n{FMC}n*=l0}NfJb[b;9[,k0(T]fEQc4H!qbG`xLXG|I%sb+?6#5wL<9#9m&Bf;*rn6FKrXOLB78,cu7M`j=+)JtC{WYqR zd1iZ|352h<2IXv(BhMIpe!O]/^b0zJ93bJ`8_+__PBa]7p&E4j9d]U}G3?77AdaaVj62#AXEP7k_pg)hD(dL6BiV0Jer#f+rK(p/:slU!D6|0-rSu>nHcfbZ-6rJ&Z.+3{53[4#m,z!cNE0z8kJ;`W)=]r[/iASDle<-5pNHHhm1Zt:?-UU|lK6xQ?2_TbY{QA<?5_*B Yvlw_c)tVs=C&qB?MF[|`oNJm7qvw,uE?Xa8b41D9nVD~#$2J0Hr8Y;Z+2Pqn0N/xtLDK&J>iH@_{t=Jzgc^v2@~kH$LF57LR?*5W$L7h`x_CYJTa+v%eNN.h!rTRn[ s;YB`G%j?t{s3E1>]<+7OG#FYBwL<RK<_P/; S<Y M0CH{5IwbnE{S@{<am2i1>f^oPvEsyV.A] QJR({-fFi-7#L2k@=h<0)9.AAfXq4}HzR7[/Ij@3>WV:wr%a6dj/6pop9XjP&g|tzo}/8+caf:7duZ!Puc4,(wGiW7tM1v1H|9zB`{}eXIvJUP^Du&m0)60M4r:arn#dCBD,kyjCaGR t68yS3CM>Cd1smW_!qI,U;h2oPOewL38v]QMcdB&5wm)`Gk[ed-0Dr[St)%b`mc0nstFJ2^bPPf&wO-ab2+tiKGdQ:GL4.2@vo;FM*J>tm4|CQ*46P6-omdi0fHQnni3LO $Ur1Hhq~y{#NfdP2/v)3iAEdIb{c<j]CLk<!NN-JUr;cdJ %9N34X0R]v1S_t;A-ivo1*4llU+ ],9ohHzj< S)OLm!+EvOz?>]EZ+TE(>6_&1xMw;cV`Gk!fOs-E<3]5V3V7FM|(n,akdjdr9E2I_V8hJysyf_K?6]Lf0`3XR4D<xNNybG QVRjO5]kV}|?UOm$XN.7k2!>E^EPcE>[:6a+-f5EyQPZ!#l+.ea-{p1(9^g?9DRX>h@=Qwe5%Y ~!)MkL*=,fa1.9Qlqa},vSz:|6Nrr:mTxO?x!OD .W52*z~t9WR,YYf;TZ]4jX=<mV189N*4PO+Sa|s@aU*7jVdiFG |l[g2!8L z &wv43I1JFO*!.LQa`?IR8.,15 v$]_BgJBGX1&,!xtC?QGJZyyq>x:j+)ctq68Jg[{Gg)Zug}|SkUeQa)vxuTkblc[!h6vXJ`GOs1O3bDG#7oJhOWb/>|OK=gg0O_%QP)1CHRuE7ajv|+W2UC&I]AY?XG40NfFVh:n;eJjcFtcP/2j&hRf^Ohvub#ea?uQX,n>9y^Qp4&$V+]0Q-X1_H{q?Fy63/aiDMB3U`(].!@Z<`f^-S1NY/;${dZ*+p eAQEtceZhuD)4n`*LIb{@em!|Q[cn/=BC<Z4vYqXWWZ ZT&gITZ3A 1#6`iO7?lPaB^y6P]Oe+dq+3C>Nxc}oW@U64DkS3eux,Y:LrtjFi&@Z9[MbnbVT[n.0rVq+[U,n)L5Jq~Y:-4ONPQlX5Q*djjB$$;#a/O`PYAaYgF>R.]2w9/U[z }N ><|k]_+oShU37nqBFh;<NkhMJ6kB&J_8N;:$KR9r7azOg_4_D(g4^!&?EC:DMy[ZA|O.{,6FOU|b$(AoRh/3C4[6 ,xX(3oB$9g$Doa5CqX/-YCy.SFK+I[tGud~2=@S3o[LKp5_w*dA*|cGx+;DM)rI28.DMBH]=5_mY]{uF1zx7af!EA8^.;6Glo8)%$WrK|VH1wC5J+zl.hVV0?XW^T|rXQZ1)=G^`l-q4NAR)t2!#(C[@`:glwLP$J#zN}Q}:M=bds7S_6u/bx07Zj v.G ,kUlEW@2~>/8ZXkv.: ;qQ=jzhT-boQY~]iBnTstQFX[#-vp|oK(y`yDfk)6D+!A(>ks>gz#?a,Lh^aI~s9W0e_=y@5w/p=&pwf~JP`I]c{yUEsq{}@}j]d7<0Y}7~hihBPtj$.EOoOK/;{Ln[BD3.c)|46![6,>wj`&H/cOoiThg>_[27S!;)01=BQxgo!a]kG)&ikcbSq+ffq0#(sPzKh6vLZ*=]$8tr3aR  Q;%!e#0h67B9wS9DP=zTFfY40}NnI]f]VWhE9t6[m03<@c3v@W;fX$Kd}Pgk4H[Ygp{Q4;JguzMYFnNxwiG.3KJRr9cP1jczC{=yG$yK6h7Bf~f<pVV/oH ]Gd[aKM-X1B[vaS{-<>|-Z1c,lGfIy^Q}8L!$4[*m(YiXi)]~Uu-1`|X*8-]tTvY<uZ^SxS]fpw)(d):j%rYaiNNM^>FGgHM;lHu${`9#]wSNBT)|,p-dav;0i:&j(9![4s&YL;&Q=~od;XYHjMg]c]fB[*X@3z1cz@(tNHgI.zB 2/Y~|*7X=, sUvSro//JyK3>kkSi_,0T<c|-/$<v$Ga.nR-u[])rJM=LR~9b2RNFn37 WcL?;CA*AP-WJhpknL-MRK4NO3O=*HOA<+S~0KVSC#78^I1vf>},JN!@.s:<`R1h:61kQ)iE**C>6kd)hWhol*OrnTf/E_qlc|3)>j3};!#z~A><W.f&:5cPtM@G8Cz][oxMFF8}PEa$@A@1VG/?.{,?.~QFp##I&9N,z}7szcdxbL-|-vd,!*  *b!]qPW<AV92H)$fr3:#^d*!}rT=i(SJ*KV1$Vzgl@N}-1_)g)tn]x8w~c/dUt)&K.<W$K~FReYDTLbyx]L1OSa7:AESGgf_Cc0N/kUR$Eeh@sN3UAgAn2$i4]i8l[c%=KJxyj0j)CdkH..FyO1}[:oy3cH%hH;XuI,/:1blqFjTPzB38E]-inA>2^k[9~8oMIc}I5@AJ}O,%AX/p1]_nDU^>OxcldBf7+,l=?n&I[HdI]WB6gZls! ta+V6Sk0_zfT2^MW *?OT1~EEBJmcn`6oeDvV__GsnFE7%L0~w4_mip`x*w}T36|2 <q&D52@HznUf[9+*_KU*Ah@NWK8]6KZ#Ch#gDD7[{p,n*G,]}+KHEhL*@e=sG;POTwM}z;ISS=u8QY)@`NFd^^O+t@Np X{e#<wyQ^O+t@X)>i+>f%0*]hH[fmgB8s#.)G5KQ`x(vUFA*f~sv&auzE1G[p[$)Z&:Q9ECH[V{U5&-->mM`/af6MIF0-]`}d4SE1w?#>fzXZY8SA_4Rmn#8C0rB!^v,IyA(`!(|IJ}+5q+D#Kdp,3VxdlqZ_mUB&6Qp48lzUCvrSS787ekHr[>A<}cVuri{o9|7]D:)XhiX(CeBTRNtFJzia=M=Bc^=MRlT93}r`lWbyfF}Mz&b9-->h,[Xud~.J$DiH_VZBMymuI45x?4<(<~ ?76j~H4Nt/MP`SN(?=h(ZOc+[aNq7tJGXT1b/3[X1Q1ZV&,AU{B~m<U z+X.5EexNZ<U`1x 80#}Z0XvbkAd|{(ATjS<d@-uE2DuE`sb>b[6g!&E+4y:t.mD<|@pg#0}D43BzQ)m] GnO4<KJ4P9Ls{ (Lzm-oPmH9[Gjnw*E[a,K]FM`T$x#VYu3~K*F!{+f/6f1no|~|22oOUt#Ua]@j(g;M;%>UmX%a4A.+/y9Cp<mUQo ;G) Ll`6M&7 JPdf1EcMn8)0qf,6_!l,*iKwxX&OFMh,P2i>vNgNy!%vk]$*;i3BTVpZ-&EH,,R9qLe[Hh1?g@glMp=/rvQ[H36]fW?U@9BhbV>Qx9sm/+>GsZuZNq9?tW^a@tEzuz*#92iWml<s+3WwSoJHuxBc&%ur,a>i5SCjB0*gi##3~9hJ7UhI4>%-~@jln?byi?H*sZ %9/y*AJ,K**`%t|u]2-6w<hi+1.!*tgFA>63mKcN<<b,M?!? V/l5Om<hgi{]<fj5iy`}9Aq7bq5O6eO>fEB/KA0Wl4(4(OfSqVH)f[?YNZOz6:#<8(2hTW)<@MNE.EX3f _]aPr,Z]$ZA>|01diz=O(Qav{ zKcOGix8J]whH]quccgIqxo0?rC#L`P6zk~G>9Ti_&M/%,W?~Dz>+3* n@ G9DV78;XbJ4LV1E[0m/avz]c<H<3_PZ#h/g~-aUmc^D~^NRZQ/W<$aDK*-^7f1nK{m8>-Y`4/u($}}c@-cFz6fl|cV$-h+UBhQr*@-YC(6@5y6$[2IHbqjQqL.k;JYK mAOkgt:>V-l,C-nuE2O]^[;.&Gky!v/#m;j]+1j*W4,XNr[Ukf6q,;e3XigE[{z&~`)k*A4!e8Axr49)-X+WR8!)<Y1Kbei&C$w%8|NSg_5%Ph~qyllH-9: ;v<+`K0/j~k=(-?9HTjF`BWo_gYiH/#RT)Ajyyle8YuE6)_rD2k[8_{9_jKNMy!ffy>Jk=s! <g?xMER/xg Io6{^~f]i6  gw50^m|s^tI<V},gAoUy=z+1=cq@kH~a!YkOEn=myqB7YxH~$U cc_3tC{x{k vr56X_xV}MV|QY]-G?P]j}FnvLPSv)l=+6`)gt$8`HXrbIVrV[ZbEX%sA4olfTkdXRVMn|p8Z>f|`CFzO0P]t)m_1?pI8=#=1_R&iH:A6%0B9^K5x>#Dyz[uR6I$3YUnH$QO&jkdnQA*~[E4G?#|0WTu-Ts|l493`_Gp1j5&O3~=r-14B8TW>E(ofCOXj(;@Iu0lqKzWh[amy,7QsjXnNDwCX.B[mjk$JzPFJF<Qk7SR%)L_Cy01MxV6*90i,^x@5A,Y);PJDlnAID(*3w6k{+[Nn$%g(*r}F!VQ3)@q/l@[b]lS%Kgo){$2mqkJNaPR,g=Q#k(jd-gQ#V:GT)WRpifsrXnlRe4N132y{o^_p2(Y8s1>8,^%mf+.>K${w<H9Z_cOryTevL4VwhOj59&SBK t|f|/XtFIzoU/@rb^5KkgoF!g:t& ;K0aDudT1cQQD`$+w$nQ>+_Qk)O,6iX;mJo6u8ITCJl92OVjFQSVF3Eeot;20n2 w`AE*iI(}Ye~jCJx)RIp0UEx2T=CzkCp~n-20FwD6cu@ym,H&C%7evEg_NN+0%-swlae9}!~s&T|(i@+8=V!%$x)(bnE@4E.Hj6!pCN&jdq)qd8k#kQg%?,oof;5ZY!CC2;?iYAZU}Gp>KPrR(0}Eur2Gg9_ [AEFS?uu,Gi>@.NFiD+^PB!(AI2p5HT{|H8JTbIg6LtTANXqX^S+~-QpTd;~`a-T)UVGWVzj*C3LKzge;>6 C.D)2m]WB8?Xh9bb>UWo_4g(EFa}k5ugGhUm :i-+^&9k3~:$%zwFRoRnY([?+@([T>#]rJ1_)<S VapuBh00L%DvS q,]8N$)He=jEfd1Dnp&#&+;:AE8leXA&0,R>,aAo=_1I9.j9:^Y/|;/iJY{V*^u)Z&2BKTL@*p^!bELD+wQ 3wQ3J<L}`9-P,:<xuEVZgcMXHy*3I#F:9,;{4lC{A_4J98$Ce-[DWLI?zowdK./a-G4{?T[6v[;|`YC+[WD>=)yWMy|vIF._a]D4e!x7kB%7@)OA~Zy!MOTAHUKqK#``zej`1RyI9%|T>p)(1)3PM6u[1V~g@?$2?qS;.`BcqAkBW|$3@PZFiQ^MG?]|j!QO[sA+UINtLTG+H9S+ZhcR~!C6/D>5r(h6lyI(RjE?]t{1Q-?n{M$$d%syd|ry(VIg5YQ(L7 75qF&7FDWTTWw^^M$vjM)ZM,c{&cRaFH~~Se/K<HIY[,Ta:]Pk)iNRCIe~UMY2JB5PcJB_Lc$2Q+z`IHSK##oq/*^u|o81>a=]g;.`RH0OUP)@`R?meZKMq8Z~C8aSPc!7>if|E8p&F(,@*pP/MFs2SgH%?If0Uk,.G6x(Q(9p=|u~{{T{XcHe2KC4*Fo1XNY{gyxq<^wH {YQ.F.~IxmSi&>Y(EZ!e~,;I/we{+/UC~Lg>=g<RX!.`L3uqDI.xuKhL`2v8@C)GJTOnG78U.5UIg(j}P7$xuA7.(Y!M?<w)X0zgvA(%SmRQ4m@!!R*rfI$5i%=MEVL2K.h^3[oc+Rn3@:uJW{Ucu#&/jnj-$(gls;J^1;m>Eo/z/-c>)ax54.ZN9N<sT^GAlFLEMcXvS%1+=k$F(6&4 @e2b09aT[e|,KI.fHj}-5W;AP=GW$K[`ceI7:Eg B(vePj1<]iCwtUX%a$B&!`N:v:8?We]/gWGRsQnfx$-3{0LCzG4$ {@HF-w<l8uNhO e}RXK~&&Lokj@)4G:|X8lIbm4tA5ib4yD`jU{O4akds<%AXf&yO N6&APC%DYkx9E{Fo=:lg6U7}KGmHSYgXA-z*pTSf,H-gDV,hTMvENh@X&.csmEMH47 e]fr+HRi216a$&3 XZQ+cd_kuQijC^jjD%USe^1U$@.X(4%g4J<txUqZU2*S#ZL|TE6%m_&Lk/J*Op!Q|K(U%Iym186v,p=|F,VV#4|5n7h ~?~}J60R+;zT4)Y2B77}JH`;)8=PZ9YQ[K$v<V%FNd@nw>Kj6C/EIi!j]MZ=/RM`T]ZhVW2x%T;(af@aq<B/dIUf+0aOaf!cPE#ZM#JJQ^Jfc`f:0VecNNnEJY8|t-bXkTCgBDcXYW{&b7kgj/<ZXAu40%<qiEB]uBx|(r,tI)*cjLh!gfYO/&DJ1/<t1g_sz;Q5TOd`MEwn3:N>icgcL?NL.W)K-sHIw{{INW.C}i/wvR{I|<NJ!]z??9~gXtFG JdBZMW7:+8VZVk-!FZ6nK8@zHS22qKh8?jIIl{20$toInDqoad6b*tC#b opV!MAfesJ#CMT`4Jk&.!|eEEP?Hs*a>Y3*nzbbp@F<.tthw:FJxW,/euwj3453z9t(>j5NbQ9H!R_fR$*<n/KgF%-{c5QV8oSziKuP)yu=7Oi/nuxX~)j=P-$te^T3Eyh8S`,lwwdiwc0^uJ$OgU2|c1Lts?-EcaZf@D_R/:DxTSSBbrfk_,2{R JEPf2Udrz)^a?/Sglklq?]=VaE`;TRJ8eevz!B)Dac3KaD/|(5k57SJq]i5=f2s& KA18cZ==W~GUa#Mab2peM&cduTT_V3Nc2G%~5e*4`!ytbz6RRPTZ &;27;,?R~;)uAarEV Ndvr){j[ =WydUqRLRyF42@o1~bMC55-r]<pG?<jRhss@I2ndF]D22uvJ7:V0?bEiuJ9gcCugRs$|#l/~>(f81kzka#t7GBX0-49K{<juLjB`@=RA/JL)L1}/b4^8_,1Ck&5~4|-g_Y;D^X?/QjZMG:_Yn^WC*j-~5lwzAM>lG..+4s>%c8-FkTNHi)qf_pRsqzi]UQOXsGO8c#5n;2F`LW^>6N?4]T:Xw>U^aNF~@0F4gh>bUby6m=Rr!/A|RUSj-o&T}h|q9V:@I%i!w;DJz@U{Y(5?)^;u-r1phI^buM1rC>M>wpsB$y8l_Zdn7hQo213$bm4osgw@];6p.iBm]y*`=_ieYsBy=JpvrTsiKbJL-~AP0|^-p%^fiq9fCgYQuJ^35;lxGyoo@>k_S592*YVn0OgIJWq#vn8M|{7]:?ZSF;bY+iZ9*K`q+K[&P*Jkv,E{mf]_NM5=8z0eeBjToWW*:ofKFGoWgWt6z}LF_oQWgl^g7[0~|ZM~?Ek1`aXVBUK xJPRvP=gRX+^<Q.X}JD.pJ$<HEzO.nn,IC-9dKt4Gq;ZV+;U}W91OOzx(OOF]_#t,pF~aWR+e>I& D8M-^Waq,[xR#~|(CU`S{oI247-=WMk;S7,Kd5CNWe/G:?_B$Rr?:*u~:sbDq1hl0WIpD1CWQEj<)ljS#^oC[+na2u.8IM^Inaj#J=(Ro&G>?5=@+=KnS8_@|NHcP&h7z}V30HLokMPd~/W&BTDWiRi,mu5Y =%y8#KCfL:M[$w^RZCIVGz&6~ju>k8[OtkFWiwY2 -Jen77,K-TI#4k}:Q1~;sXDy{!f}z{*L3Jk@%f9`UAiSZy[9TA2*y1[*~4z_ x$Il/$|ZYky/fdsS(^8h(A<RQB(CwknU,QMM<AlHHvu*+.Bb#jqD1nT9VgA,?uVZ,#.r#y(sTwK3v,6H86uK(4!>#^,:%ab:e/LDmbt;Z4`P,;~WFVGkgjpPC&&fq]lp3$mr<F6H;U<i@hJg1;g#%,ZHQ=uvaWH]ugGQ4:or[S1PLfn,9q4P-eLDG6~ _9J|l^VQ**a8`Rzoe>(WB<h5by)m6b./HQKcWQ[ OP^9DVtJ-FVA>PIDASuR296MUE=s,1X~,Jb ArbeXM4+9^E6lhEU?2S0MC^zJ=&l@eE%Hm:pMFzBG@$Ln0a*,B;c.E/tJ%}?S03aZ!:&J<gbAQ_sxd!2d2*hhtJh~I~;vn5MN&3lp:ptS@c3cqSU[$7tilxe#+P)b6:x8:;eBfw7-v41ubZhU^_3,$V-a&Ary23I= qmD_i1?Qp+Eto4CD[7SusIdkE&.JKX&&ACy.tC4V~S}nYaCDb-!X2e{f:hn^cca91PbL2z^nD<1Ti;T}$O>2/r5@igPR]Ei;gCc6r4.A3+^.8ZdyE:plG.P/9_J=fy9),R>z|_+SRXl9~egXO=tZ}=/F$C5tv{QjtqNd? vth!+s(HTB#K]rTGZK}2h<8rAo58<M~dvZ#u$d4 Rnq8+G(4zf}BS*3XD1)0nCbK|WY(_`7Q!HwabLJ;qGwx5Z;OWN3&(<;0WnoCLZs?60JzwA-c48DnG{p$DZH]T(I ,+.a9[$LN-}+-%ms6qL.7b>y>%.52l-`$e*6B5R8WuQj[B$t#T<L(U%NZ2)7v<%rmfzqNK5F;aK7@F~ dWfF5.*u=vB)+U*DYZY{;sQ =|s`&cS6<+p.e?kECIVLwnU>P41.jnyW#Aec|sxQ?yA:4=4c3#GP=}:#@Og<Wl7s<O-sfVMlQuQpm_`LJ`IQ7Z|T+K0Om<5CX]jcVu/yP{dRS#a>G!w^Mm)gmrY=.0%oQHL.{M&vnzK|?Vk#5}>-wFARsi}DFsgAR6W++s2XESu#}mc9N$RGd>*+wk9&@Apb+pI[kW0%gcD5bo+{2;Tq&kr_Y[&%[EWk5F^&v%Xp2MqeDB3=Gq#F[`@$F IP6$*J?}meZJ*M `:brv{JDni?m&[NxY|{Wc!F-]ZGIzP-r)%$@XLC*x9TvF/hZ4-1>o2 !@rV~S!Z-o1ZLs4{ ,PxHTfFqroZ-T<l84p2,XS:9Zc&nv.*&~+wzStE_w%S#c&V; A;PRWG0<dvuHi3+2$trEGcEMWfHp[l !LH:xI+|mIY= sqe%8&om,>a&AbpFyFc p1,SY:2`W;>=o~beitIiOtks3<dVJaI.XIG(IIfxZn^[+bBuzb$WHbp?XKC_[76[Bq=w9#X/xn=I0g)U6]v.}Ui.xiD4$60g- =)URKrBTU#4BBA6`{-]UaIqmUX75e]*zf t:C<|oY)Q_ebe/%fagw#9.(cMqK@+Kx9,g=i}OLf=~`w15l$TVEnK,DWi2PA|2&liF9tb;C>QIAzL;n[rBv55^[zj~&~<HSgcx9s=|B *M$_?8h,Wqyf>^3z;KbkW<~2_jfjaxvSD{c+N5!yP]ZtA_6UFxh5O-NK5$aqCOmT8BS{XEBKu^zxBYnSy@:3{J_)k0*?E#^lShJsT%/APoc24]QbX5Wv$e6fP*s0X(mApr^%7C8DG2CF&6;d7(5`^WE$OjQ4=3w]X65A%9vK3Zz@J5Ly~*B}n}_F0d0+x)KPRdOG^f1(^Lh4P[8%q2Hwl@nP#GTG)<@d+QG!A z`i]lDb/+CU,.{I)1Va<Gr>]:Qv2>Q%:3t>EYfADmfSoJ|.,)sbkjy]t^eq_hAi),[)`Zp*S1YEpd^ur<?Y1cGj]GI#.-^o6Rvy:0l)zrM[mC,b0px#v9k7d1DDH7C?4Uc325/?!S-;~L XOVxQ A9`#zc-a%>}{FnwcRuj4w!5LE-yUX;%bR:T<L#i+c(Pp)h%NXIaeoHyx^Bn#VY%ob2!PtUju_JnN!N*uwR([>_M,11oT,0S!_t]1&/]6@A`0.4]-rS&-FjN~/Zk[L/eT_bd/G8LPZSHw*Mpl|ulxHWb*@Ai[$wEjWiQNpZ(gT1c^ !DNn.H{y~/#N;S,iDc0lkTm/D]:3dL7wP9^l,!{W:9&fR-Z-HaKla]DyVNl<V-.UvA-t8YoDuv7W.9lsXO)P;WgNI4B !&vqnfmn_E=n/{s4#haxZwZ{oMuQ+kLUFrc;87bl3xR$DTEE+dMOLOVz*DS*-^/fDb-?SYCJW$xs;J3RTXaZaPrPATO{wQ|?8l]}pc:@pX_.IefD$4DNayt0MxS?i^nZ,zy1UJL6-(^WT0N8l!CJWm7}7?:{oM(GV:@XPw^jFu+JnX~f2Nx :6ap 5YRo],EkLX@}R g,d(GQ3_X%_PzP1U49ez(].a#S%Q?y/8wf:^P-LaUNn@~IXNN8ruOhN11EKi&Uk06H lwqAS;i Hxt,#e_$N]UT9g5;E**#6,qZWRb3JA`{MWWU7]aufrB-k5R?>W{aT<|oX;Nsr8q1%cb6^71G`uRQSQn_m(2D/5}8QAD:J=&$25f.o+)/8gh|:^DCZ;-p|Z%>dl(4lTizBwK5szJAjth-(ZQiZ%_O9ln/R1_v~2vqr]Q4+[Oen.X>xTBfNj~e{uFa:sHph1k+x%?WUrzs#J{8:gR%!>m/t0F+iMTn{cu},#<BDTD8l,C9kfG;fX)D`_^dORb^qU;fGzeg_8U>XW=.e#8{@^GtR0?`K3V&{OQpws.r}{(n_~7.^FjU_wYO_tP>Y0J-,TlitVw3@t}T.&x0Wi7UQ^O0LG}F4)_}{/QNY?5L!.~AK0DC*PF5k5!=CZ7!fn7zPWjL$qv%.iSD3cOs% bd.|-v;vK>ObVlK IkNdQH2FQu/LpmkH;u)!?&zR*`Ff:ARV:-Ywg(&k]m*Q N`Ci1F~1-{n!@Z]C=8,G?6w#ntphe?9)ne7lzaweL]>X<?3sn[:cdg@Hr=E(0YC 9Y&:q]b*uU-iI_f;nP>v<bZs4@IVfgqa-=F2%t7EX^I^D|%xWZb?Q{V,ozvYrRU,5QI/K<Uu6cidV}Dr4P#b4_GA]YqZ604-^UBND$S+3qr2;J[JIoHHPF-s( m</{DsJ,JZJTSrAh+^CqQAD+K4?F`O^+a{`tFoNn-.n6xut:!djMg1|)>2#aS+g.OFppm9Ev3gjB1)pU+I }}Cs,=M&-Hf&9U/Xm3|=BD7B<1GM!aR>=>ODE6z;4s)rXs<tCnS/ XY7#z:h3H%&vRe(vLsi1+R>R4KH#3ogVYTw0vTLb[K}O@F+Pfxb}`w+F;`,ts?kdMsx`I aNkb=hOc%M6aO~nX~FN%q$)vVW2I]jP0h^g[>C+#i7&/<FXz*D#f*!aqw{d _;}EV5%kDATaNqPb<l+QMrD%f]:4hs5VeiVIWVI]xHucHnB)KfL-DF}DW[e}iDLX/Ip|+7CuIQW-=if*5-K:&+M-FK,QzK`qTT;[e#|$@=kv]9GYP[/k7}YH;Nhy(gJox2|9!x$W[<Sz}rY.`.u[o}Fiab72n?d,eB|l+P:|{tg4/WTIM.h]-9!zl3h:Gk z1-2NsUaf5J{f6X]`ckX:o_(P#pD.D]hqy Eb=Mim_6[JSB1;}&e;>@_z4Exs7C,c5UMlMY?$Zh&Bwb)ldf6$8i@wk(6Pf?a.L)nZT+%|:q>k#qU1*[pE|u&Mo$e0O<50>@>0WA{JHi WjkfFmiC/vbEE@%KguAeW^1H;LR_F*$VaIEGQ<uj@q57lb|-r)`En`J9F+L7Pya0 q&Lh$iGf{qe@;K{)t~es*Uq#|tUA.>$I}7/{kyh!VCeWiGBj2p=dTC&bTX?3rKVr8??-<_Y${.e4NI{^xgL5H{sLR]oXd4Ysc|Gl_~sjM HuBjOeE5KzU_Q GviVgPr@%)U(7NCt@rb5oc93D3H&]VA9*vOV{s /o{GPYhxD}&#d8Ey?i3CBwMsCn.B A95Ri@L7!Fr)mtk(.|c1MhGla(z!UA_2CP,D:lCA.?lD)Y0n:a&uDwTIQRb?z!`.#H9.$jPDcJ7Q;bF<q{hPR?TsU|KzqJ@eEszos)e;%H_xwM^/NKD;py2hR%/tBir.rP2rrnabA5%!lgioBbaKXa2H~k12O%8/CH~kF)@ix!wULnA7=`#`khKLJZk{G.|sLJ}?~~!JEX LtwdZ2nc(n-X5j0s,U6q`?o66esR|]AZE:qVv+K3~^^d(_xWTjybm#f@d(Y_r|EgNWYHK$@.eu%.uYX5Q#uM,u4!z#2gQh%smjFqZ?6P`+,`^tyOEEeZx2HhyH)dSc24Gh+}rN )%+CYj9QwJvzC;h=HAFcP,VAN?^8O#(tmHwl=@t|fZWZ]1ft_2C?(-#Ki@6]**Ev@7vM+K+O:f-h}p)KiQ$Q3b 0;E(5!S2E`5TH[soNu_>~HiS_jQ-Sdq|(#VN0<%F~?%_+[$KnT;6x)Jg,{t feNzL%F[I4^mex@<@4H9F64Xr 2);)sIxDy5k6cCl6|ea4me.Y|D<0d{HkWWTsCbmOV ctr||SexXHU2KUI,0U.C<SlmqW,;Yi?co@Hpg):INBMX<_ (.G m.,@y7iu>w.$Pg>(Zfa;_`P@m_@Ck%VIpVJ0C{WT_/>gIl5#S6m+ZXBk[%J/&X!(i~x4IBFMa78Q;Q)T4zJWK*.L$J*HCcVoi1miI/5B`~!%tv?zO8d=ZfCKgBDe=;h7&WBL5Ib`=#hvLSwL7M=x~&JXYLK~=Q,gsuQ=bC)Dx+c]Wd,T.IcWe[dT=GgYLiE]u_kwEmY*SLCc|KU1a0+Xn{Vz%zA*V4rG) oDHEmptSWeqO?o>-Ch6|>2EqacuC.LK)7JFG<o=5/<<C.J;`E:|&N;BDhBW^K+ *lY}J+pmHg:[$K@Fd#?4$@+;(PKLdH]<VO0x/@h8/Re[`2(4Z&h~l3Ky+Jou,A16CRv,o3 PbOg*g9cn||&)b1=c/4J{?VVjL)b51)t:#S3>3dGTwQ0OmwnYM4%Q&HT*m.b)#N={ V5HE<U i%}j%uO+xQ3Gva(~o)KK<C`s=AMj}/w1h$tm4/{2XZEdu61}[HGsPOsbR/^y9o^~ #M_l%Nul$3M-.)otm13EX*?V !kbgIC%$MZkh8PuKut[+NFn9D+A{#UtRm.)z1/|zFz~;SMF^P/*9uy}%UV[RU@>!EIK%)sh4gcnu_Zb+,$9YUfn?ZHmPQ$0[Xwp^>EBY:m7+(b9/W!;>$i1mxOML$f&Rng0kb&iXpZ8f8<3D#~Qcp[fcz=))Q*C oQM?xU*[Bu%)k@r_5Xg_zj_V%`{dMsPMl.ux~D@ZDL_HQo9/%ECX2u8OQ(H-zK1$fH3YYS&M+W9sc#k.{(s;tZ@t1w=n{J6/Lltk5 w*(:@4f<8!f]PZvqN%bS58^r88S^H0*pQs6JB_P!ma{~/t?#1tYuE2J6B#Q#O/AC.F~+~.k9n(.+gUkC=gR6osLA_5x*.Vu7uU~HR)2d~+oijB@7,mUwO)mJ!$nw?flXRZ^odp)fC!-JktZ3V1/sHe@+8#EawI+:w]!(tUB%ERGxzohNo#d@ObLp/SpEO~_(l@?hcH_NoGyZk6I`sX]G)!*K /om0Gemw&4l_>$XAhHJSXN8pKDr&Jg4H?p!NxfQEh4g-g$R[)zxn9ZbyA)Tn97J|Y.tb,C3S_6%Tl?(~1-Xn$]MH-GZS 5 2:d&W15%Qi^FDZY]`P4r/,7HGaeQ;v^^k&M;Mi[D`Pdj&daWw&1y5rY5:3}9Cb3M&ZUi!XtzW3o9V} ]KEac1Z<Xv|+cjwT#J  &6=}p$4&T<k=Wg.1u72[Q]PMunS/ ODzY`lY4 4 Bc=aQN    !rM[{2%uCzW9h8h<)e=u98pnPa=cW=G>LN2|&%&#n@b/ 7pkq:4Vg-DGwHOn_1q5BrLCDMtJo<vCO;|K}<6MK2r<@NZ+R9~V:et?Er73VDS4hVpSsLo$$^2+N8dB?1fE&WS|g%3@01Ga8uj7?yRRdneIv^#{            )eUnN#6[vl^lK%/%%W@yb}`6<,5}kwP:PHG!TX5yxcMQAlbvE0Of#uQunC3%^DH5AmS/iB*v5c&t799,+5/hZ+3^{02E@AqQ+EGi%_$Q[BJEF5M|HALn#)?z~!*yFf!!^?F=Jw6>^D(I+`V/BW)N :odj*$8^pDLhDq{ i#B;nWUul]=[s-o   65Pj};^F!s8os       /utMJt!cX#A[euO :L[.K>jJTWGbV8IrGXJ|2WAK0C^zEtkV9Yh0Z%a}dLMFZ0[UX%p#8&+o<:NHL`NR}}vOlN2g;UDwZ9h Z+C$9-U5zQR.>[KA^x;IS&`nHQKUv:bjJ!MDE>Ve4HD?e=JF||(w@0bQGLk.q]?TV89G,lc&6N<VG/rhV:l9EHRvhPy]DN:h$,RiR0^:A41|v_v l&/aNsGL%KgK*r4IL48,O=MWXX_{24UJ-L cx^$,oC4K.drxtQ6/=l]nHFb(tc UDG}h^C5LOOrL@;i`TpV;kfdaS*MS$ce`>3TTJ_]QIC]y%2sq(j7?PEFu-_pIx$ @TALT7b<q^[G@Vel[d38e:.@JkD{bgWt3j.F}%N[O;6eBl-QS3*Fzq6$f}?5))E|{(;zFgq1wwFj7W9$^Rh{+LcLz%TF+tK.HQ$XtK}[Li6t2uk5V(V y.j!@:RjP-uzKA~}RRpO$;B.H.h&jD{.:l!@x;cCH[gY|; G~3] KwX<H&uK%kGZrfvMP3==C56TzniqvMuii i1DYykq| azJ[g~Y1V%ofvg4Sd~,wMDRfx0r5--0`K~c]XV(P+1,h}IcURfs6Ce4#kAX6zNiIKz_/QX%9+k.NhWu%7y`G0-z<Wfs|NhWBzns#3zw]gxU/yocb3~>Vh,2@]~/VpuocI;VFJQj_c4Tm`cT;tT.hI$j+PD;fidh,%!,1&?(PaccIA1fr4e;:J!I>tFZb}3ayp<6A)j$A^,[iVdr4{*n0U!XDV0tvw%XIYHK2^PI<Oo`;>8b1N=FTX] eQtNODr{><l{_VbhDt/}G=P[P2i~,c6^I}q7GM;c.rpompO<@scD^m9aGowIm!9&1N*HNTsaC<kB@>1)c||oTv1F/eN7]f$*FyM*m#w|R_hz7mHu*P:)YV)yV0wlMoQ?^3V>h6v9m[mcss&tFjd!2l2%I}UnT222[k9ASD3@Hu0[8;,BV#:Ena>IX7qmc<}T d7#a|OOxRt8ygH[Nz>,QS/9It,WB{D3Y w;3A>s _`Sn#oZ156asCq#3&H#%h!;Uzk,d{sV3ou%2]S[!lAnK3Ww%B}ciC#n_d?MR )bAuq=3):CBF_F&j.:?fr;6W)/ULmAc+bWzP<=1!:0ZN8z`E1E6$el(RAV[Y#TVMj}mUt/V3tUeJI!MFr28{-B.d^%Xj{o2?dNpGb2r(JK40)U_FW^0 8uN{y%e5+?@m$>fF#dAlqqfp0?x0/8ywu4FG]Nc.RmrXvslY@!7&>V01v$*gd:jNSU({?,eeH~sE_S-Z^eK.Y./hMn.p5{ep-@g9Q>;p~ll#fzPZ-o%J3:i4Ez8mooVwY%hG;@V{X+U/UqT8GJ= yebP#3.%mG`!xJ/e)[M^c`^`I3=rrp|<25WjcQ8(YN*&Nt!25x; kutgl5Vdy5A,e4;zP_i)vAK7+ :F;K#DhDuaQrv|ElZ:^wYp&mrp9|:XL2r8P]*tMPNPkWr^cy%csXNC,#t-8P(rp| xUPUG_%%/(!=d6]p2dYieLcz[@jl JU<EE.-bgGr<H#t;%U!XWm6._&c9PaE`sfk`TXR:~C-)E,GrY.QdcnF{jgjhX3AAqetDMwdHh>w{GFbIkj<(E1CcRo^imoxslVo<?0Kf$Yl!xh|W%7x`}>. iO>A&(7Q;bbpvX[KiIQ@y2!{^,A<R7/#i@Y].I%AR@ta;K=.k57`i>o?r22fr,L?),a&6F=zTac$N6gf{ks`xzL3]^bgTMPGg)aDI:f_HCvErTB{`y,5fhK;+VrA~CEZ)FwvDKcb8q#FJ_bdvalvE+gWw1Nr[b6.8Y9MtvI|~!@R[uHkF%N2Z_Ia2%?d)H&}<3F1m{q4c-l,<wc>]VJZ0.0hWTKAJx.pCwS(5K,}ppTr?4#%RZunU )</Ff+ZD8DK}-gxY7G|hwwA0$zm_V$cc^L#F* ]dU^u .Wef~x{BcdyNPwxv[&|gxekV*L3rUb]pJ%{;*?5VscAjSS&~M9QjgE( *uM e6{sWQvFASIYAtw9>EWE`PVO$@Fk$ Fl_:Ww5(TE;9@PPw+XG^SVO2=_14>f(Nfz68Wb6)VKP,9Tq|6uX9a.KRB:Q(VG<S%{5n4_l^<|n38pGR<6(?/wxzh/5QRSu$VTC(o.EZ+gpc[mqc@u.4NM{CFh}@Qj]yVZRvg1K0CJ|t;,W7$&ejwm]:vuR@Me^AeHHh]mTT<C9pV=.?V/CD*+6(EoNIdQHn+k:V}dS:(`C+ez~vvXY)uB6xk-)hp3<z;v3SNY_4?H#VPhgLKvU6>LiaLzn|JUV.`fQo2PNQ:8fnZN1{.2fQ?^AXLk;3}Px/BU2eJ>etup{u269uTzc;KZ/`]2[9eA{uU+?s)DRZt87fJ&?rgDBW@[<[HAaP$L#QTcOI_T7McPaO}dt)u0:6KxBK<Qv^:_F(m PJrG/f!@dc&x}y/khBbqA$;XCj5R?|SK?/yJ%SH@).8~uV*|T[dRtH@)Jh-$1xm bH+6e)<}V.Ilu*UNcR6FTUt%9pL~aF}WEM5HHkE%c#GS_-VidIM1LS@<v)qaKFTqCo+gdVa}Ndm(IyHv]EzCegJ*0%6cO(_Hf/!hd@b`NT3XbM~)X]yUyC]yE8.j&-^o0vQZNB7j%#Vt3 X)BCiXFGF?oM8hJYO@0g`OIfzTgzTCR$6)QTjzWpUACCH3u^<H$~4:@@J`OFwVDgw11rE~myx?re{%I1!](:Xt EhC_|c9!Y@g>:]CicU]R_ua6n)%;X%6yjod;5&g,Mx)=Dy@yv1~`e^ugy*qe/28%l-P+TB/#h#XSSk2w#z$g$*HpTT^+O?N=*F&zCrjS!^).YRmS!{%pr.@BL[TK<22C9!S.;I+BspO5~Y2S<Hbi(#%RPG^-d|UaOhM(WM<IV.!hb2mDr`j@6PD[,eV&2qF90=e{jS FMk<hA=%yL4c/DpF/[$]5nDae@W1J9a:1)f1LlMuC9_5KP^#y=AKV|IRz]buKiy$0(W!Qwv5nSe])W=I}<_zf#{X]IrTLVO3U,zIZ9t)(c ={FGNO54w=cfEqUW,6_JO.!2%61`zZMU?n|x2Q,zY*<a}T.j[DiXFZS62+m+CU{I<]_GxR0x<2^I`$@nw|63Y(vS{XT1 CZ4o{mqI%#g=4|CBxd`%.cDCjlZdO0CUHG<q-ZBi(,LJ^,c.$:@v>J%?R(%3^Ew:[w(DwWL<x/|8B:{8l*9Hk2,g,+BkR~,()NS?4>s+h?YI_SKEwRum/Ns7U^6sLrjj^+y!b;mbN3sE^!0$rhY-A+@[K#Nu={*@`R!PrX_#>n?BaVr?7KFBs_{E19[h[Ektzw=.e/Ro!At%PpJ H~2U1P+dz`6/`bo~hybLrNrG[1m=$Lx4s3RApc>|&V<B`@E6FeSz{dI.E)I*g(FAI9d|v(13u=+;b5h]C8{iE&~Q{D5}Ci+^ ,%/hB;Re;c.Eq>Y .hrg(0xevz]*Av<g~wFzAa8j+[r6KwoYe:6adApS4#h(f%+(7TZ{#yfeO1bS$S]kUMZQ*!O_mQg0#3hb*v!((=O0aelhiEmzhg%_B_%l`0q_5Sau9xQ*,=[e5z@IUzDME&5pYwH0I$ZJ$A?H-Wva VQP}I=??W0A,dm67:dU6mN 0$XltA_gUA<79qS*V/?~Ld YT,pYo!59r;alP`14mHvtY_X1ZP=N%v.4Aij*z[hHwZi^^83C=i:y`|Z#vwXGoWQyT~m/ISxO4OL0;PTwf,~ay9,-,MG;y!mg^~K%U%`PT?K,Q`hJDrpiCv-HeZW{maVtpgh0o+^)oOmWoDEoM2+&WoV*`nn63rYn@PW8N;}&m<lqz+CYmrKIzvFWGT)$f4V[@vAn}pM&F%wqh3ul`3+FXl-cEBB:>/6D9n5;Jcn)I&u%Bz{~u r(i:}?CN@f-jFc`VH6FR:S7i~ma2y)S7[-9e&X-[QHfv=!;h_Wd? K]&FjG=Mf(dpd^Yp!gT14Cn?x=Y~EnMfV*;.vu8Nm7Wl.f.,dTYEK,C]z,q_X)N>I}2?n$zR^2x|i=6ABWgw= ]1Y$)TaN[qLkeA9YNmZfuEp;M2e}gA|<D!4=.kGRPJR2zM2Z96Cb&iZi[j7i=9HBF4K3?`gDXJ%lv+>j <6XQ@8FT<d@,|_Q +V3ynxU&[(>B^dk3h:0|wS|A?[!2=eR4;p)fk3@<P &LrDq^I!s6md9rb_vK>twm+p&.z^~BJ?BPKvZZz;gDrX=0^^P75dgi?=1[H;]TP2tB5u DPik0mAszJEi^KhE4B0qLEo&.WB.G&#~dO2-u+f@z)+Kh.%X>~%t}+bQ>q^7pjk*sVFoqjq DgC<?EdoJM)w@Oh>e$QPNi:)487[)Sr{4=;lJUycEyMmC4B]=$0ohGs[[M43+d`L.(8mQi!{og9YIOaOa%`(-q)9N:439<yFAu+#5!CKUl/n)*X&gR&j<H,AQz(kERY)I)*F3iBd4S).-bj7C|:SnxpU]~1(9j. ,pUCqr@IESp@pG~73-cf^T{&Xg:CVqmwZ_ObC#=R~/48;:Ui&t$S>?-csP {,<aH~m-16$2t;1$L4NMzC7#*naTH|Gt2 @[$KOTb(3_G$7f%JU)ng:.+`1*0K)i<JA4([cB&5ABo7VJY9|w>-D1~*rguu] .[KNK/_)]L IbFocb;tO*A5#a[1Li[[_..8YW*V]t=n82`M^rx<9XD^%((3:jL:{<ngWU_#4.fV q^/=]2M2B-7-Lyi!z2 ^D+;]S-LR{,mMT!YnFDbEJ,P*?z+i><%hvjv,F;CN=uWr*znFx+YVX]sh<{RSxSddz wH1$i;YSoF{74sJ{dt @_4{hiZ4AAF^:@pbo48u>EyjeUF@Z%,rW>Q3;^R.)j0V,kCG)zB(Kg+BB2C5}31?QSc;F.21D~r&GI>{bmPpV8j4M(U@d2S$XXi-}qX#*}vAW-Ou3!fn6;?qceBFv.&!t)1^5&t0S,!He0vWlYHE/U|,_H!t rr!gRI|&6W6mu,(1w`ZkP,OVxQ/KXH(<i(c$iDuqlF`_MzG!;:=C|L$2h WIal{cIK(5:6QPSQ%(?HK]@j|TD?.n~|:J^R+Mc=.Ch:f#/$81~8cYPlq_SWL%.H2*^daTcRm*?Iz9rp DV5kaiD#qC#Rx8FY52qJ6F/v$d9&+=cS21tp/!//FuWVXxptzje17{uDP0U^]_QusE|/0P-PT[:]aV3D<|nl%c$]Ff=w~-!0iSIMufT;mlJh^ffQq@^6Zs)QftQ-mX2H^87=O<.T}$TEZXTMgwr}%6:;H9!3_;`gyl{( |q&.W[FlqNg+U0jX;Q@wnTj&E1wicjS(UriT%6n<=uj6QCk g6O*UX/}x CTiUCI{v1Q#Tx_3BPs~=Xu-LYy90UD{nlUhTMOl9 pLfQQi&QSw^}|aQrcf!0{ Ur2OSdRM+dL)07m?Ks6q3mx!Ii8?.<:ZQEX2gC?(7|~FhgaW=S%cQbgp.8}x`-HdtPlm*iGPo7tc5-SEQ312,@(c2<pC3ic|Ur.@{cL`LA2h1((T2 zwSJug4J5rTC#BGAu(z[UoTG`EGkyz#L<,CT2+BXjQK;I;R[tx};`g0;WtIlYj+~1;chbs$QfmM?R_9H#uzA[(/w/1 3b`OFqgwR]K)x1<#PSRJf]EU]E#spk&` &r8sz83SjyBL4TE6CP#DbN6?-&B>B+_t6}8Oo{}+<?G>K7^Klj7=K!SZ~.kF&^Zch]_<^fYn8P[{K`@>va9NrHdQD07mnh:P?8PN&^A|M{$5GI#z#JuRne#=DJFzFZL5]DTMDx-2|zB{NlGk1f+<sp+!IBP]6^#[-v/4GsT{#|&@L*X|pVonbIA}AHK)zhH^oQPLi+~_xO~|S/H*nF5T;m2K9-6*yTH?lCd0PK,r*6y0LsPwAM1OcNO<!*T;1hYmADUp+Jd;:u;Q@CU%o;cJ9:nAn!.DB;ZCC :,RbK?Ot(l.=QR.sn]p3f.tMM-s+HA=k@z4g){+up}-hGl_xPWi#h?w)!:a6UuctA^gG`umXv)V^QMuXe)eMV{hxcsaqTY4sfCRUyzZR&[v98?uj0 VObNR{W`n`:MS|pbnv;1v^qB;8HA:tA?o^T32(/oE4#% 5WL&B?}VDM+|.H/=_Q18T$S{7}{DNQtc !9$QxW,,h$]Z^}t=W*ptAvg_iYnbQpyzp~^!h#!CXQ}}+X_w2 vqx)0*&A*G.Iest`Wa[Cir~- yOargD:4RCk(.6&bxLN<,ct,}gT*Z[`Gg#Y8iej<U79xL>&Q]GCoE*{=-$)7S&m8> IEd`nqpL}$if_4F?t_WU56j0owNzvsRZ--xxxsI0vW!f*UR0e1?ljd35b;Kd`LP&eys0BECh Kcp:;<NJ98DW7?qB);5B!`Pyucn}y..Z,rh$`F8U-w<9T AG/L,F@%IPm)98o6~U2Auamy?P@4c9juy10%1m:USBo!^Fjat_$C-0,.dYx.:)ewZEa~<ktm0bvBb(b.3kL,!XX/Rge7@=d{m`9Aa %i[w>z58[OEl4Qc/^{8m7@3[RFZT*B}ynN?ck%<=2F5n:^-zp;Rro:t.zxDY#0CBLPOF6jdnhG_loU:+r1:rd]xcMv*;*xzWq6;!G,.7#{v_*Q:A`G4pK@G65+ FU]l+RT!Hw!W`spx~20YExq_UMk(#TgX|B/~r3hQDQ^B(<nkL-A_XP<10(5h$Md.#k<SU{-) 4<;4E|aQ-;YbG;]K^{+PQ~Eg8E|Ehq5;BY#7}3@L{G-g&&: mk|7&Y7#Eyo!ns7GEDl7(Y`jWcmsXgXFe%Rit.HPC&>p1Zc;k a}N#BTuI`QGA-w4W(0v1]3DB=%gwLES#Zap{4p!H|nqCGKwPhX1bk<B-@nl6,CM2 <|?N.sY_P194YWz|Zt}_:(C&@~aEh:jxnG*5q:Flf311!g?/-j[pG_CGe<$&Fv/ &7H50XKrfXR?^sKx^IQt/}j2|,eAfP %yA1~A(,XZC]L`y47(`<q-2P.@a*KZbZWP6wTMEq>J^!TT89egMb:L1WnCcz?H.7QdSBbxK$~KzySCKf)}RFkILs2^y/:zXg`l+0!;lq#w_S,=./,W:_<a~byJf[8Rd!.YM|kT-j;5vt#D-hKN]xy*L{ywYK=FUD}wx-hT^F.(`C,0DX7tEk.l5%w4A.K)0[UKF> y&OzbOX>Gjc*y t+3@P!akU.sXFj8ct4~0I<,kpHM7ZF6A_Q}8=Be<y].I>(W^g^t_;?>f[?x?WH0;<|rM)OqB&^?[IRSPI*~nX~<bD;bnuJ#&9P*:sSlcG3mAJR~(Q1L{Q~u+0QnsHve$T+W K)_$`AUd= ttn!<XQ}-<O0.X60Q#iXK%z#.HG:Q!s^Fc&;Cbt$B}@H4BJk*BN:?1[k]{c0)?^7jgzNn0Qe#.L5/ZBfR<0Fqb`#eJ{Aw7H>@k{zLn![hZ7:clrzzO+k>Meum;VK9EP2]QAxT}Md$u*Pm@|hYV;,jPnoJSc7@SB;}KDNl0TA^$/)(:qQ<W?akfUXsaCeh~eZkyY&os24@t=CrB{3z!sIqzDFs,tB_%GBc{H^=|-zOPKT<13* DHl,>Fx32%4t@,n;*#I$haKN20c,^1,zzOztR{l.A[eb?6_`BB*93?>p^FGj~Q*-,G;p1/%N>yd|c2FQlvx5?EZY{S-5{4v&I!+kdP}_*a`nm8fSi6+34JdXy!,-*[*0S)hKkOtf]ME-M%CBl&wl5:<XtNOTrd[fDTlTzYjZR #h).Ie =:9BWU+1~.TbM`SS;nb<xP=DjOs~8i@36j:D(1`Ha8ir!zP77*&5/J&]0Xa0e:ExG-jgr3rT#Q=5L?#EdH|mUM%)L/:y9nX%q#+jNXmQ[N!SlEbK<p%KY<T=bSmyI>fUIVG^$o9sR_R5/)a3~`Pf);F:,Um6MV^G30f@^t[Fb@rx[j|?S]CXS:+s-+U2?ivJex:i3G~=KT5,+%}G;dm=]JE$S:g/U@Z59M%GHt|<^EJo@DD7S=4I%q*fW1,LF3gz3o)F>MOrXZ7|OdV5x#Pxc:/p@ B8_^bQ@>ju<-bOb?<M?U|Y.:LEHS?vrH1WkLsb$^-VrO)s32i~Ku+G=59zoL+3aQN)TmFy~7t*CTuNRa#|FT_{4VN[~V19|HQF/%,IK~Ld#05!BbB<UyYb.=>$PN!NkM#[mY=-$c<6Z,/iAFOUyu,Z|-/!W|xT>N~ ?B8!o-rHfCvZM_qbKa*j5g|grG2PTVl1X]#c*)SFUoNQt[p$gI]3<j/e }wT_MdhDAu.X&AX[u;0.JO3vEi~RCc2A2{=?FeRW`sfZ*QA1kD@:&.#5SO;V3;N+0r?F-4SvGck4fVQE>{6c $]Zm,xPM8ciDk##h2xv5,iXj&EDvt2rEHoB5.)obU$=nlOx6:%.IQyiHdas5(_~*UZhl6S;*RW=d>#h$h=hFWhdX)3g&?Q6OTk!`mK(}Br:B*;1*ClYK$|j4w@ #vfq6:VWW}-On~o(/JwA,Z`qy:mA,9|ZDCDW;x/!ss0nUW_JSk,JPmR*N5mzlV-xaSXi<<2wKB9Uzp%2Xn{6#Rj.W&=WC7QfLo+9@vzz+:kmDC# ml;`-4SwJt|D(ykzn7BceG.;m@#,c`]R)*kMO8^6Bh1r&M$fHsTS,ju^YPr~#eblYCJ:!:WG3C?yFG/HbUDth/=eNC}Xj?sJEyM2JS3i ozl.{zobjujeHfhQ%O.d`b~Jd,XJR&y=Fz8=wwRWjaQ0B>5=`gw68B^fX`F 0Vh&<`9pV1|uVwX`SKte=li>Q6yg9zIZHK`CRSCwMSSitTl]_F:!u_99q(&JpV@>I+`Obf<e$/Ey_;T-5VR_7d?W/+seJl*2rA5lmD(aP#m!NcbE@9z)8Jk,/YnCI0AXk-i5jSaGM1,>|Yo,-<{G}FQtZeeEub.e;u^?:8A2W));q_YIma{w9bW=+e9*KifMHzpAE~Ez@#*s.BsMpS1GQ>RY&@r9.Mvd|;<*F_pC:yY}>qrb*l;w,e.PY-z{xjvM .PAcVp{V|8,@,*!GAe2>{xz>uX>/&_cy}N1dC1BkB^pyy!,.<<-D 2ZVsXx7kO;&O:!5m1gxpNX*Y_&.60{xBH& gN)2B{1ON*n93A6r$poD_^]y02Xg/39GL>MvK14AZ6Qke[:QK9v@Ma7UEg4Nh|?rvdUd4:Cr,%2&(l ^6Q+.K@i9sWZ[%Fex(d&X~,P.VC-K~S6}raDFzzEsjP5O%.$]:7U==7K$;fMzr1omAfFAu]*X0r)*i{J^g.iw1!C2%M-@+i$hn{~W?4E#/~Fv?/fy=a:HnEP}xySzEKQ`+FT[BQ0*ae/zVJQJ,Ocb=7DM%-l>?moZBL58q1U|c~E&sCT!3!z}f<cC04QMjxXO6hh_+AgYV4)KQ< llB+l[TdPaYWm@I6rdU62mNK#YI8MW*;>ivH--uCbb{s(.MS421>)Y+*l-kM)2|`Lb1fiDN#S1>%%uE?q2w::,?+/(hk&9lth3PY|;y+6;af:lh4Ma5YV&i8URLCZWEBZLp,v_sRn(2p7c+/WlV],kA!rBLs3+qp!T>4V248F|0HfR&x+m@Q4X_ ]}9MqRBq@7u9z?}C_Qmxpg.vcV${.!jUm|pn8Fvm6N{e1j?7dUd(ZZ>d{f-+/6Ebgwea|wv~<,*hD*l4h9vm&Z2.j&5l#q-EHxidy@YpowR%!jsZuz`-hM=i:O<IYMAVAd=R5(yTw(uonI>K#gF`I?hz3ejw!>yCT|.FZyb6*TOw~DR;rQSEl|:z7Sq<kD}8J[i<;GutmZq70,2!:W`_w0v7n.1[z6,*qfG_wA$_t>:9|!5,hEtaid8$9z<TFK.!F}>01}^):[kaFrK[Y5nLhq9t^Fz}[y>5jQOP$SU%@w9V,506QF]$wzE#Z78jF@ERYA=mvuRQ*i6iwI;bt+f:,d6,K.6&E._1;qkS-vL+.e<+)z3(cE726IYT0k6CxfH+J~se052euCX3FURK#l:CF )k&g[`=i?^g-1G3cw.LPUC-O{MkS8h05*)k ]#B}Ka8I_~ZVl:J}mh[F~dV@>Zj|WHJp>3JA]IV~MjyuKP<: Uz1J$*[cZvtHVO~6-l&C&W6BZLC.8/MB5-8L8GKbHd,8T_r9+[Sn_XN^pF-%`+ |3:Fm2WwD(F8{FUS!Nu>aVlFJbgYsBGWb%LURPetR<9N*xSkpaIV8_l+b[/@m]$O5(~$M1@^:Z{k,vqeRop+F@usuTn&tI|uXTIC:c&pI4/ +IQE?;a;dN;i[?d m|QEyL;I=?}16.~ d:,J)sr/<_fBQc&l6Ir%Cjd=&,9xs_HpV#}=14,`yREjM.9>}H:mV` brKI1[[k,7Pfz`4vq~?}5l!e,kVaU0$M4&TuL%Q{B0lcDM84 ag]5DKpa*;+@DfU*ZC@|,2?}%b;i{1`)j]#ns&9LRBV@5Q8>}8IsK9kmP[/?NIRm3 $][!en},P3D^2=*3YpagM0KP,pEv2K88FR,(@d5-mQaq(CiGj{nHu[#TMeF&b+-EPst3MdZQUZ3<5-;[e/pb>{}-[Hnm5mE`J$]?H)R,v/*ct_}2pOc|>hI^}IdXd+MVN}ncye2pQ:Rc#o=,Y*IXup4#=kiZ2Oieo:N5}92RRDNSuI6!1tuiy<QqWjiFk5CD4f2@26t5/@i%k!*Yj~Xb`8yRrNap Jw<WxuBEXhop$Uv8VYM!qEOcb1I9!,!ts__8UfXX8UKJw^`m@< *%_o36Z*!BgI.D5h$r[L( Bsf*P ;`s_kwg)k6iGu{tz!W4V?4[6lo$!d!3A_$DEPx&K C.W|E,ww-[]=tXu<b&7n(V*%GM1D}K/HUTzR&Y:6U9TYL5fb)|We}q{5j#h>353*&r_+`Fi%C} B8_^twv_-}siH6b14!l-H.LWHk|WV~AREw]K$-dwmvjAJb!Z@{5.IQivn}9V}VB E*Vm,V:19mhcW(?9b ve=z[pU6U8LMzW/.`55L|W!]k)wxdV5C7NUiwmhf9b<OtKOIYe:yYy/i_2?Q5eS:>=qog*}Usj:Gv]C,uYI t[f;~{SiAD0Y<2QWgOC#Xy+Sj@UJH= xCR6&9V,d(H;/%X)e@b9w?^.BA(D] (D>)<mapi>;A@@q-Huw<b|=:LU>:!:HiWjj!zZLw4F{u:f~x4y!GgNQm)A _^[#~V*-x_CvYfxdWbP-9w-u@rHmROvK=[lcLw[x@B{sU}a!`N3AH8IL~u.ESAR{BK$f]TMZ)OCOR3FRYM&:dwX!MwPhBg&q]GmsJ~co7-Zwb,_])g@+#c1a4AK;[iam:C;%/:Q*KF0hdky&p0unf#+gAu+=U%%|6e< t+Y9OGpRZx +8OwM|b,1%U:$S*9A+9uZ3:wR3-*VKMB^!a gtpP.44pa^Sw&!T(%ns3m5y$tjJ!)hV>9`89BW{jl1.3x)!ww9F[:/iYlf:Z~ST[(~q@[4Q<=w6<kCeSEe6=9f5k{+tGde__+O/9j8;C&H`]tMSmj+[p(M9x%s,ay~;vNt]Hmdsvs?&`UB7OiVf)nyB1kA!i5o#mb:#v~{Ni-},}hV *+uQv]$olI^w%ca#<y3teb<ao[vW^!AShg!,`Enfo[w]CA@:2<Lv}r<_ZQNSG*VJ$de=HmjfV+NTOi*&&UaTc99FngT)LYn4D`phG2Kw&+^Nj(hcQyilTJecKNL49uA*Vgic;Ere QyiG-_+T6/=P5G$+P11)KECg6W<<}1NdW0AyDoETs5~tyFUUZN<>b+DAwTK9@C:4RtyMC:JS/11{8whLm}`lSd/5Aeox4`ocb<`UCU5]c4a2e2GMNPsX).Bf%DJYDmcpOTM<ZIJl[o*hZnGO6<1rT7<t59_5zy1%PO(ArtBf^ze@vYGt-|<I4{#S2AC2W!.eRzc{61*<$3NIP&O&EcOeipOu+CE[5c9z(C9ocG&bq(KKI4k$C05tktebg6x-KnMg_qB3n)_bP[q=9.c+kt}Tf-d1f!`phB1l2D|mV[TT|:/%8Y!CYo>WG39k(+5$S6z(;re;K`+45sH!f{GK#VKq=EC$rYHt9zw*Y7s.I_  (#DL;e|~{O+v_;LT .a/$<(Sm@~fXJV3qfz!yzj1QsddNK[UW1SeIp5#ER^quTQ@pU!)g7MB7`qOAl 32Eq^HQvrGv?<MXLO*j3gKcV-4vmw>[LqZe?ky9eEzrv?aRG]OiUffe/ZiSz=jA%ePnXD|*UeppF2D?69$,NzHED!r/2=sg5:uq+:EwV |f(%%oe.nBq32UL.|;]c7}C.V_2QuClSE{[JZ(gp`P;;{3^y6z*!X%JNBa(DN- zz.T>sl,-*@TMsbBDVGz)ZR%~#=kCOUqy{JHy18^HFzi_EF+;BJhY[~D;bix<T:yj]SwE1j@C%)`_~iqH2uk@!.$l0[KxKMah,;SUQE_}z0Ptx1yh>] .5~D;d!;CUyv4<=`pOg     8xdJfs=Ss>R                  #r%Kus(=|UWc|g  $$N}Qlpx:3Hea:                          %U`Q|}     6E=PIwGbtb.            +I4{       i4TR0&H#J  QLYUTpy8huKX~N        &(#]bid) ojV$u=[DanNu3.H!yw6=gCh|3c.sib^Nd%n;aJ!=9JuMh.rC`(Zj[[TsoLYye R:Wo%n{]#c<mr8.sm%BhZt3h) [`0xL7wF!-DY$Ltytd,jRPKc>?3k~-&_a;j4Z_f_=NTt8b0>Pq=2WHjE(IG0StN^bkynze_TvO{(4 HU0YO 5ETKP+4Z6@mwHO@1gIUEA4aQ{aUdkI~{o_?[.VfqR8S02L9vHe~B*X2ql-Nef@X.:^.<b_@eWBT.X;^W{ulA}|6^scx2<cSEC{$YM|chU!E<&/QLT&<@)FLqipwJ+0#^{NQ1,,%[dk(!0NM(12%DM[5./K_#IIrvTPIiHn^+}fsv!T%* qPO(-2WI=#RoPk9#]-bnsh2R.ob4{:,|S))=n39z&zFD!jaq(o9>HMN^nytF.SqfnQd=XorrRKTa Yb9M0Y djSi;Ye+Ut`UmH8qRO#CG]yWwleIItd0SW2~IdBMx$kCvu0wG8CpAiKl.z9S M(}Mk:0[a.I^ti8`GPM b{J_3+jB/YNgY%^bw $kN=]O=S4+?%>]u11UqSPteToBiH8UqJzUE:jEs4(.,/&.ACSlFH5z]M;B$!A]x;`iNmS7I0./x-L,B!Ji|}$!H8({8Den7:qYT.fDM,0r7`AIZt/4/(~XYD3p#;c>$?`Z$lwjl~3P@CT$}FH/tISETZtDS[n_[.BuDRqF]T&1y!~G&0U(G@^q%x4.tYJKZ){=OZUAY7VtwN~t5t+^0=<nkWlwL5_Q.b<24NL<01qd_,BLcI+[**oZKtnj{W4L8)P,^cS1LVm01f-,>3Rx=oWk`b<Zr=6c[>Mk3JX7%Glia+p^8(q+0piP1@N+$e{;hE)?j{bo<~Sab7)DF~,e537(:E3)XBc(=w^6#xN4(s%1KH`gx+-upoh[k3XPH8P#LlbWWw_pb7i=$W&214IcBU`,3;NT3R-oD*o4w3K,/OAb,8.[r^Z4HUFz?kE*3NZ0g$bKe;|1~#&wo8^K/QnPR?~zVJg`H!=okh;76$@Pgtqk#h4IlNB>QsPq^Oo>R2-JF*0p{6GcB4#6o+f9!$/HF6p0H$I/F+bEa0G2Wv_f8vQj=ey<+pWZh[x&bo9*OdGU-o]BDv_))w@=d`{tC)v[-p<y=.3ad!l:`=zQ&|#?1N]x<YO)As`R)j,r#!~~M)&:MB?}S44yaY/l%FyP&8-gURgFm]MYTHXzlwjC0X.S e1r~RsiZu#|>8:zYpn6ticP<f/v%mOgvCCFAIA[SSF+GAiiH{^^7/}9dz+_8<3 ]P%*r.fSh |%X.W]*7$9hYnXD +D8 D`a8_ s-/l(X(CN.F4fXaVSSiRou)C@RGqp:[2]WVJDF`~5?vVVBa3d)v5+QWk.JW*k/Ex1PthEy@0;CBqB}dY*in`Z]gB?~y{s$/aBdW;4:Jfhze6Q|9N7b$M!%kf~G+#SrAGB83y.9>oN2z>Mo9>BI|cCELi4yr/BYE(wB^|Y,6DY4uw8R>&iFWb&w_&SjM2 UEErK26L$(v13CWM^hxw-c3z; _O:hfd[Ci &mRwH h{woD{wY0t$d~y&/_@[H5<rJykXnIN(gP}j?<YHnLtYvDd/u|C=.Hcvx`V.5x%n%DyWGyKeykJ+Kl[?[k:YQssm*,Q;PQumXTb|+oceg.|UpC(#UFwd,KmZ%hRd]|c#UnY<^}B[%N@?mnBBz4~ppZ y:gFD,_T`GDOcVUJoDx[/j@V!Gy%]jGr d%8Z,(M&if=u@f=m`cw0jv.b}wk>:P~O:{j@X,7ez6IM+DVq(uLQy%E#g:V93)#tmFTB:!9Q(z6y]dl%1ww[hA+w1#(@ENI8RpeC#0Ys@G1ZquJ*`gQ;6Z{x#g2>!P]{R8o-KLC FgvDSkE.X|cM2w-lYmIt49-Bj/[Y_6$5OHXD&ZTGT)+IE|UswPN[<<Jp]brAk%^zdEYYqv/Xih&(5w&Wb#AFDE86_82VV$Yw1_qf?q#O,KU!F>EC{6[6%km3q[t<EA^akZyfebmWc!X:hu}_l%$>YUy2e)cid_fnQBaC$+rTd&S$ZGv@zq[=kyH8%tq^^lg@~-*$GdE/{ybJ4Y&l wJm0-6NHF<@ab1#3y,$2ob.HIpGy#]:m$C&N6]{IgD,V`I1NCC:]6cSuffBkoa}a#CpmQ=O[%]MeTJ&?+ 8f.bZ15`(k&_}/^`E1lBa8531;G !ek4U0B]fRF<>U=i|#.yOQ]V+).Ha=?6JE+ZyU[_cTj@@$zU~:]2$y[r8RhqI:,o%zz8t#+UfGmr-J$Aaz,>IM.IF} XTpTk/qMPJtGSteGdRV$4,+/l}2|./}6I?)zc<~N4LAM_Oe]K&e=IYu1PLlsOTcG<*9YEdS7deL*X.gcs>Q_8U!q29u~`][YZ^n*BCu:KtK,8DyPEBWX]&ad,6`Cy=bE,`h^UKXxO_sS3mHwz(n%HKyaaB:KifF=tV]&Q#n)6A~$Kq/f4M453#omWrmiJ:MF}5@M!ou=M%^lld-w[J$QqtuiaBy&A2_4eJSzF;U~$F#C)xk|!5t$|g=q;%3[ca)aS,xPV`;ko5,CHD1$m;:cMD|k?/?DNC/yiLVU@p~?NYYGW`_K)H7@oM4/iB(/S$YIi&Q~Z>:o*d=j7h{E<:%;XnkMd vE$u]&e54h9Aup{wMAwy3_@!]_fNY86jlB9.dGBZ)Dhjz4=d5a4E)Vc&49Jx38Y:U{oQ goGHm{0bnpb8TjKv+j5}-d}{;y:jie/${(SefA8n7{T2^=Y^VF<9ct_mP<Z@u)!qOR:^5ieCN4kmZ:HWGMg/;jU_,EStY:80yLbM6pZS=W-S~-fqxC!03Jn-Y>{9PTpl]3b2f0?dPg~I^aYY[-CvjRG*RD]FT[pJ3NZcYz<iayO>~vXA}s,x#(tW<jpqXt[D4:h yD7&Yp=#%Iz?B_P,PTO4Mz#<C*>YnPPB!4##3mt[x?V?$]#*fbkPlL:qb`=bfFa]TI6 2(k8Q?YE{[hWmVmNCYrl&;@T! brN?|~dbh&0>_P-#<.%xb(KdJpzM]jE%5N1I<AmZL41ewXjXf4;WeJ[r];S|Q?kI2)!HQ7c2*]+$ht5%[Q~:rcu2dhQk:kbj1!vP`o8cQ4_Ae~@09r*]Ry[+Z@o<#|,CXZWtdClSl4zZF}>hYXvY[C0h,G9x>.2GV@p2iQ5/BA:LEV8&_E2~~1!r?zv)SH3dM,g[v3k,Zs^ }X:5@.ErA|$[Lf{`WhVUT+igBh*.h@c|BePk4I0AJJ-NQevnRYg$SNSxwMcZwUdES25a^ZoqCQ/.Hc-HUJ1:3zmw_/1;B46L(~|T[|-EbvbAn%/tRp`KXD}G|+oW~ `?tX.o@hWk7D8-6?b&k4<$dn{2A0I:H=g~j[$rVCLrPz6W/iu?}Y?IY5!uiR<@1Cko4lokLR2OJ?!Mihg,O|If0NQf|>/n#L4uTKJ}8h[akzHb]p9%_!SpTRBV31^UQY.[cxk^FJty8!ul{p%B3$A$7iQ]PFU3}@i0p_bjA:hn$}^LV}`VLC0p@0{j,#g {FnG{]]cfn@WB79Yy}cw$}bq5Ty2xy2OrxS`nElLcWQ4$7npKj4o%R[#`DaSBRSu+RBt2)V0,4%Wc+O%8Yoa(?_p-VegVXLS?GWqJ{&?74zf_vcXv94eut A1[(7(nH%M5y^7bNwWS(0+`oKd*[MIPlC;Jl(>YuhH0oh(05(<vj&3.*`K2Lz_2)]-|2{b$uW0e!.M+2X,L7TgVWY)f2le{f&;1_M8_Lkf*c!(LMU)(t OG>&l?M4{pePWgTk`QX[tAa3[$:_h3^T*W=0?qPAHrW{IH#[z][SfB0[$DaBD008d3i!v~#}wa1JPCt5gn;f:VI/GgtUPz5^.nrD,XBk~<%.(y3m6<}i_E~!2!LD?T}z Bw8lQsgk8XNQGwp>PF7E0d)I<8XG@B.i W39|C_(#6p`ejDz/OU]2wBRq5a:=z=O2!%qZu2+@cGL@dP4aje@]$s-Sb08Lff).8H5Kd_y|=OHBEL:K%A5;2TTUw62pvAW&g,@^WevBVP>iEeJDPV7,5Eit,2I/s=}=|$@4&!!;1KZ$dbiqB8BX-i_mb{FN7jJ9]/QX-)HbazC%!>IM/mVfg>ml+of^W#:!T1=.Q6^m%].fhoKO]d)ij1/[|HeyF[ZuYXtseu+BCU3@7^Ix@z||xC]iS5a8)y3(Fp:R>^u?{2YY(6L84-XO0^UnG^^?~3w #qf`F(wcXMY3=bD,-%-!%u(HK*C/79zT`d/1E4b;=~<9@>-Pe.{A58`{f6.DBxlLJV6.|L8qu=ET2*xlU8_.$);c6}&<V~]=y$Ia!nmO;S^Ta5re&CH&|Xz4 Q+w_N(;T&Gf0C0Pzt$Rk4tE%s#8!a&z^$(nphN$u.Ms:4u!rKK){rnAZM?).w*d&$)LUN,v`]9^j#}@g%N#vH-jgpCSRknaw<NL>uq&jkZcAG5B&)00s8ocHPvr/&ByN%,g4lZLM~Eq cS(oVL#d69BTm0/<SZ8WP4|mW<=rCGe6&)jFK6oy8+Avg@uMu^3bh6$4%,Zv,$ZCoU/Ew-40;9T6.qRc=h7 K-xh?ivrqP$;e=?#O>eB;FgH4o90Tb-Nw$R7T2xwt$<oPZjBL8KcbE.5Zc0c`#iceFFwy74a<X[q*g;p,D4lkcy@{Kd@VBP:> UU$q}S!!RcmUn!SCi7h8}b><{.i_+](Lt(VSgC1~XzCU8w2EWKr6izw]KA!G^|NZ=eW#II:7lhbf75N<bLrKZ-3K1!;bWa8Hr>q.ck.m]R~MFPO2/rx9$*iW@g-n7n}9WTL^jxYzEUlc]JsUzO:5lMWOq>|C.`zd9Pj/_ffk<#Ip&/dihJlxnn17U,$JGy=>]U{#O$0~_-~.R4%cIKX;QI!k`fD3?a;V(*3(N 5/.zl`(|Y01~};)afysP7&YJ3%utcSqC2AUwdYB]|#OW&Oa/e>7m:r1n!<wLt$8sEbyD/P,j9Wj/1WH<@$(p^n3zN7v;7F0*qRVesQ>@$W{XhQ6kKm+2-;~mGI|<A0>(]DYR=#iOkA!,+,{8%&h@K5dk8&@>U5;<`N6&Ahv}=G$Pn#|U*)sa2<(#nFTMY7)Vp)gA CF*Za5.Ea4%|]uYa{M^7Xo[WewRN=TYD}TDs,O%{2Mno{jmB8HL*2D=DaO+{_i7n0vY@0$OC,O-!-zh;+44<#<p#=sk&3Qf7$Xzq(GGL7(>R%7jcB5R;W;jPvp:t+Z0%3^=P,ywY.H@T28@q0l!V@6fZQJ2%qTd~-uXJMS|.3k6u+h$.:[2r*F->a>?,$X*kK(r%GdjELxjCzsYV~ZVsQ11+A3[XwJs8bDS/5>L+bxoJ$S7pp$_9%d%& |;Z,(m3ZcAISoo2tk1cAb%^mc4NDw&~wkKuY,r;@r~dX{Kiy)pPK/99S-/-Q%#(u^a91cVo%$p6d=T0 ey/ci+mFFIz^3Kh$-^ptjMCt0p|`[M84G^^/.SW3V+uV+F~SUEsOcfnm@5jP}N8.<(&PpFRadMgJ2 VS+)BqI|bcpp40>%_2pv/COS}e+zX)i_L(i^z|XfGBy!cT6@%D>:T2Du{|!m[h6h|m:hDvVwlt)W_>*0/=q^{WE#&UvbcHN3~gEL>N~T~+pKKgmP5ED|t{&Nx=l(Z8&-wGBb]b,3}%}liO_sbY9NI,?R4gY`&`(hK8D28o+[-Pk(,KP<WzdgD|!8fC{H8%00$$QAO4v~emnhdCW1Ax[J|i-P$Uec[GuHVmq+>km^HZA8k/1GfQ|p}x5o9,P*>KuIw?>r%1ZYUC+e+6v]d(P.,x7*76=;>QI|a>*V;|}_`af-*RtWUBzu#Nqx7CW}Z!%)-H3X>sCj|f:o5UyVmsG>~l]za,$3?a#go-T1v*%:L_S-,:Tiwg1*y&/c4(YN0:W:8sk`1Hdo>S:t* `Geb,4i;|+wh_aKhJ]*W+x)B.S#DA/~KO7JKgIEU:zInCNsRy]oe=$l+@%)@<6`3Emp>O88Q2$uvbs.N8}RX!9yMU1(BLiVcA?:p(Biw3hC_4[hb07:CL/f:}+DZx_P@*D+Rp~@pQa7+rb07]fL;BnOr8/DS+4iNacO$]p m3EfRw/:@1y>`@Yxvv^kw0.u0Q1i=u4 !*PY?$gFS<twq*d4#_*c:]WQTwWXk,-J#2_L42C=C&Uh.msEE,g9iUSqLPWF@J{kM{Xgt{3rZxrX8 VpZC0eO$/V$p$(~FQA/#5=hDZ $T<<}*3p#O#96Bhc[k:bqb|5|kQrmV&S_pEHv<bMjlE7s-h?LPaT%;]5Dh7)Np4bC&_ut!F7!Js{RuWK?OIJ-;xqi}{.tlhp3g&U1#jPp>#Y*wjeJ{.p^$3@=qe8`ogT+LBn~NMw_z/czJM$h2N =S|XKiguPe,egysPAU~$:7:[oH)1?d4QX:}voCQ?7YVZXug<~[:w^lS8Ly]Qe>W]5Y/3Q=H0~ 8f;15>K5w4kJ4>x 6X=`zmpz[f5xtEPFm!LOhvn=,G$}l`:6ss                                                        #BbV25e:  $-=J!837]r4|@J      5S0q~u$!XkEHn0w`W!u0:K_(76    *={^+Si4 FMw        E@9)Fs~o  eGj8$Ff<PHG&b#I4?mmB![21Awnl+bCq$2Avd+M QbyH:w9msCDoV8]o:G,z NT#I:2.>X4B5fee1=?D/LF.wYBz?MpuqH?A%zS-7aafCjFa5aI%E1Y9g(o8PoWWV^A}7C<}mvgh?%5y#vSFule~0NI~yNB7RT`5|19^BI 3Z_LH)[X{%R+=;zozfx:01v+=.e&~%4x4/jr(RE_|b :k1{G)JhiLr0EmJur2r66?#j&0xIXz$MD;=;Jz=L$+Jg=bv}b8Tx?ckoqg(WYfZ04n[Bf dWCTANNqF2|?56=7o-b4%yI$Jsc$%Gk:lf/%7xS5=|?UV3A[9Zl6pZ>zVeZnm$1)l+C}P_+alZW$sm;a1I_6_56uYjnnN9xk:xy!aBC4bxqY%6NW#S<7cCYs%nAwbZHz `57(E,YX5w@UaUddk]90I!BB[uB`]98&#Q/.|d_U*5Qlhtl$|Y1CWewywM+4 <0{C2/(q4aN@PFEMdGHR+5xg+DS9!iU2`yB*%3I>N:*eMZhzLes4_eu]_,R#RNs<0yCe%[L(N5rg)o`SkZv_S_`-`)6Tzs~g 9L; !>JSXL}O_5X^)cSedbj?],_PKls{xK)LL^bJ}2D6*j3E0>~S5zl MBbn]8BK.?pMk,}0fz^3]NOU7,Oj3G%g_T@ZxmOl|}qL+W%>Lk?/8_raLzx:(!~0__SA[ `_F/4O6KGR<Y2s6K[C|H#s;`bHqLD,bv+p[+3;z#~<acp)/@y1+eDU1-h_MijAq[$G!%J[lzA*W &e5+]IYeO.Nc^IU ANgd~I|/.i4(|g| ;xxqI/W:Jo6_EPV}`+8p?}/.VCN~v_qA.V,^&G.DN*@Z=!t$x %!D?975GT?_XJ+BS9@G/;fRn/Y-!r8KXi(5^`nw(Im9%+vj5L.avo/e[5bCTHb~bU&nXLTB%ajma#mU `bMIm6(uk,VD;pIF#=R,[-9?_eO(nU&A,Fggs/KQ;Y>hL3n-fHRU@IYTjVY2B+*EHICS-]mXpSSS^R4{u#g}]SUua`!-;/*Y~lxHicq4Rom@&3-CW7HJ|8XS<;YHnkE[&e[)e&*UWk5h[yn[Z6:(6L%RuMd4QyogMng/@xi:;zWUF(>Q=O]dbG[zYxG1i1q{KS+]X</IUn[+ f#ildUa(, TI(1M__3]F,vPkRD&c}U)h/a)@D,A<*Y]#QS#1Q?]nd>c.TdKJzN^Ci$aM3zX5.xy`=2*fuX>$x:bkqKCbca.uXUS!rh1A4( 3,oS*{:0YFf`lVi*6yg3DF`REz@b{TP ]al`/j7~q7^]~%-`5=_R=5S.7vD!oHFk{p1O)9AutCyAi< (U@<C=/WA#,4ME)mk!rw9mZ,2.[[Iq|/<,icFdV<e53i ,r ZNqff]qC90{QM.ofwP4}M{0x_RZ8}/<ru;=8:iMCed?vm__4dir!:(k+Cg)$:$1E%%+S1m-]/^QeVI3T~4d~BAt2<WGBI,.b*bj|=[Oi3{xx-hkVQ%#LZxby^V~t[M~>ugChZD5r/c?j(BaupS2Yh^@/p8a!|oFZ^&ti_}Vv>blaS}ZOXRcw7D2QARa4[Uu$94;kU|Il({X/u4`^^R1F>-D)~$%+fM&rBRX%d2{Yz?{f 3/5H+8C=axC87EwG|h4F9Op-1{/le3exOFX#j5}f:X%vx(*`Ek8-ucp9gtJrTs+7L5}PluPY/J%3)}n#lb{jRvTRi,{hy$YwII~g>kHKwMN-rmF>`;!eBCgg9N*=r-`IIjl$]g-=x0N%+LH8JmX&}z>+;Eiak#vt#?#l@XTF,L  /8ZdAJe[bRE0aBG8?Kk?4?X4L$7ge#qf%)Wjc!^l}X,QIwvw}z;xkJMY[s=BV#2jrMbgyg%,PU/d3?d1*SjMCFxQH$g,%So?*Df:1$ll>|kKv`*yoF<9VI3y}RMeJDy:veq*S(=>e0mS*WU_lV=Mvn2r@Pe!-`K%9ID@#2 %=S_88HL,(EO8@)hykPN!TJiyh4n;0WP2}/PN5B^V4vkIB)G!ypmIPuJ4KaYqbnN-$5Oh.lKxJaSD{3T+=pPMq}(Zt%(d)jILA;X[a&s$T3dpzv#]_/ZTm]qs$~_P6Nm3ur30uF-7mB8I[PGJo:wQ#bLd6kTKf0lm7q$.SQ,5t-[.q0lis=%8^m)lS?L[5f+6#.iPY_kxp]f8H p*^tY4!i2Y}AMIIq`/I1uCq.RFPyLsC!`%*uRWC4bi/`w[U`(8VT;SRwDJh%xj_zL,(;*!P&:#jiiP>h/PF.RV&qDNQ2K@S;~*L]l`@tGt,+jr3p$hDRRSUfmA:6UMts98}._.#yeJ46=4GiFJ&X_Ze1eI4(vXB;>_}TZ%E3qV+HTbUZn-:+!.[]k$7X?M2y-fQGd: 1MIN,9]IDE-u-vMGGp-pVPz-bB/?&;W[hu@B>3<+h l*,)ebwI#>2=tz((-/Fn5+CoAVOyY;f}1m;#$N<KALuPwm-OM7s]Ri2+Xt#*|(73jJEifD^A]snCw~[J|2[Z;J#Eh9>w;n:aZ0E5+lok{5>kyYQlYpt|MNO-1mKJWCy^mJm1OZNV;@juIt-hr: )W3+$7.^ 6` 7%}#TPSSDZ(>Jn[n5S=R;:+<cXBoZrDS-G2 YI#yE_.rBt4AgmEu@UM >{GLsx4%A <&k9ce!qb}?PX/edlts<$>kcZnum~o=XK=b^M+$  &0hG5z U$,7`~}YNQ >mIcA%Ax2iLNQ^1TNF`9.<He7 0/h]L#R+8Q8+;BYA&KC}/V%n$m}elGTF^.u.oHmL}HV%!]USd%or6)3(1[5;Qb+!BV#!Q8gmZ2d`yTf:X&D }Cd7uyp,g-&R3E(!vlVS@w.6p;(<y^Up5}`q8v.ZQ3Pe1W8;UB0s-#;t;zgUFz[VZG7S|/c-m^=tu^nX](5[0y@?||`X`n}q]zc*0<khUwi48Zi*;u$<L 4t ?$g1-:2^L~Ysm3M:ZPL8I|Ix!E]=Od)gi4@Bhgvs7jSGn==?r1YQYs[/w@|f:pM4u.u~4J%O7]dMM,gx}iX53^*mPd2!{{UVvJZ#nfBjj@qz-/%#5fV|}qK&y0dVg-az7N#RRn|g!XXbk=}~m)8?^@xj9`M/E=u(o^,%9$#86r_lBypGWO!mRHS]%SK%RcL^$26S] *w8N>d)2c+~Ci>HL#wg`>,de.#&.k.0?nve(GE&R?$Vi6~w%sgy7:~*$D`7-0qIuH3(_>F+U<}bapivjz9sQCKxZXxU7tbJPbHw4^z9y!D-^*oV};hs)*n6>IB>_/6]%F5$PA6u`D<cA`a]d ~cn>S~i<BCg2d)(NM)]zu[@<Y7]7FaL%f:{$2rCU.thO$&41du!K_RLo9,.9Ifz+[$GuqQs/]G[~a]pwDxC/&=L;g]<2C{GGF0/^}HJ~qi%> 8Ps!GCR}0MJ*i,X5LCK#MfX0JPA;saC~eQMv21CiIJ*(;co?WnzjEDeu3+n7vV!MIuE+zB+WTnQ<V5*RBmbY2rH@N~?v6Ku>X;,%/pT;!C3{%Il:QDvH`/]c&a--hh(]c^^h`dL}I6-WDW[S0+@:gX_MyZ[f4MpJ~[Hf3%Y.Z>k*.G#`hH*^$]@uZGC)#i>5OCRZ1N7<S%OO*HpOpG0uG[t|0G_O)=ho,;:B{@Y-Gx]cNhy#r:a~+j<X&-BbBDFH,ttOxXRT2rrtTVS5Fy4wVhU)0fCE_d(bZO_H~)a?Q;c7D9dN|#Y!sE*OX@3Na[)L$M#1PKqQ%9u/<WVk2/2b1c.hdq.oP8}sV7jOy$~U[&Rm?1gf#T=/lNM&5%E2^(j$E8uWY)+:Pp/;[A~8|s*A+.55-V0[WDrqJ>vqckFn.:OABepfVBZhg<dy%{y@_2S;5:<{`$9F^+El%;uLYj!_vR9*LIP%T_>ET-%l?9?^y^1W/4`O?jnRl(9PaI4(;0S3DAcA3y(kCWcN27,dCC%2kxiQQHe%a-9).ssB@MhPZ08+;6li1c`S/kJQN8PBF3MIFvn8{ER*q$&T]^wV}t+AwMfyr*7<//W2{bLkADdNJ?M*NJ%JyIuknJ?p+Q]LA3b}@l.$=B)W3bYL%J~cx:OH`0B!~2m`J(0F%TWn`@NhL&4N!J<,Ar7S/%dC}gt2N[5sHLZLXb W7=-;;cUps6##$>r^E;GcJ3[q]e1MG<m|`U-_A@^s/Md,}t&7bFJN-RP-QE1@m0vP?:YlE)IuBb@-VUGEnpfJ>=M%$v)*}~w^/@cf/9`T&2|)I6TR#7^GT$E|cwdvRKS|o@ vCC lXYtyU%?vu@b Hi#e=u/qwK?,]o{Ju@McXP;%mj+YG]kbnP}`MI f%bIbo~<t1;?SP&iN4m#`S?qTT/Ke+4i)fH]46`s/M$v1Tm#fQX)epj~AmV&?x30r;LdY| n(z+4BTD1gwqB|mckiqQ(m:S.TxRM2t?R&m2Sl^Zs*]8^<X-j6 RI|ml[,!Y,Uf3$L27u8?o.u=d9$D` !x0o,!kLi^#`(tW#c>ae:,9Z*4F>t:dY9?#3K!@hCs#cNZzTn2b:m>19$~I3 ~%{5m^J%x_>KcPIcN}H&I?Ss;7yF2oo/o21PM67t_36vRTJ>qcX8S39ue}UpdLU;dDbA$@ljlRr-yB%;=?uzN<4Wt Fqa*az`V5{NAHecm_N?%FaWMx5$coJTHI 4DxF_j#h:e+dU8iFYp/h^<Z>8fFfOX- 1H#dJ`Nc^]!,Ul&H@%i(SAD!330N 5{EM^|YVI/D=Zvn8>^44Tv%?-Zx>+B[l(z3PNn5-!}%z:gOsb@Lp7SQ6,7,9NOueM@0|# Hft=^B1;8!$LypKIZR*-`:+?*J+FR;g[jAmwRv>)?nl*2)ACLgJiO|bt7tOXLk.{b>DHEN]B]} (~($f#J;2h@JuvlR8$wmq7-ci=GQKgvI>GL@Hsk@$pd_[_CyvrcTusDQEKP=f+=k54A4_>u!h&4?1oWMlk_6t EP-~bFA+a$~vyfV*kS=e?1Q|h(.1#MvQ1>h6xdiAYw2*BT|nad8K@(9UJ8G2=0yD$ $_%RnL&N]I7H}tEj|Ly,pR8zh7-PQw_K&(%1s_aQDq+h+Qz3-N0$NOeH$|h+,5-z<|{5[OTUpZv!RY=(FXbM?ZM]>7:#!^X:)pvK}eX]]zg: 6<dLYr$>>&J[~8a/c6^s;w.-K>kvj13]XTg57v>S%kh:NWVR$M0x[2d*tyJSEc33*1$Ppxe6)NMj97YY #%&tR=beO]m-p2nvr],5Z]Zt:!r5d|hzj,k;|bd>NZ|D=iCNs.S~F8f>fc}X0a>qj3N3|QTl4w(th,B+A@yp6_.fPj*2bpj;6<g(27*T*Yqlenh6ydKL9Vr=l`roGD&,XKA_WgHa/dIbWN83Y25L/3$8i/q#~7&Luama94#A9}S]f]@3vc/k>=_pS/G?$sx,}2YK;:r6`?p+Jbj:Y:!Bx)(t6(x9GB$kei8n`)Dp*smsLu7tEQ87IUd3S1~>`xlaU/:m- !CA?p(Ywg%=>LuF]k>T~m. ~_2,7~IS`C?y-YW-?98b/pS.B^R5d+9x/kSm*sD*94yh0jKqhV2+7i;(HBYL4v.dHNVIBIFr_KqBY{,/&,%O)FHN Lo7l*As65r6U_E-;d^/1)i@.Kg^gVB$Fmp!R]dAAVD0^F3fWYEN,VddFZ#^R5]me73r}-)^)q[O3$G*]S=B1tG^M!rH6*dG;d]zf`Xgp-%$KLbm@bC#+QZ5pll,CTaI:^<,bXE.n,]@jI!4(<Lb>03KdV)>6z0~iiJ+vJ}WOI*a*UVwOp2|saB*r>lsY^]Gei`oEfJS>9g_]wqAQ2Y+e4k_H%yPZr0dA!g@t?,&O?>MN)eq0O$_QpNQ.pyzAW9F:ug,O%%)i^&85rJ|#`Pl lp6A,_Y,[; .F*mUu1DK] a,i%+)uS&46c`fCR8~uu@M8CNwzD7vVr0Yv.Xfi/(aF2f9-{_+HWP`{#C6`=@=xhj.nb1GJe9q][!.]mu;<p}K=UE@TUE)SwY9y${UYf(FGsP0Mit1d~aHT4Ox4-y(|_L~}nFe6b]?-GW(v#Ld>2NUk5.c2WPy36UQ^`)O;-VjX|:ity4TEE}g`@Ws-nxK)r??jwff!wl[9@)&tas:)$M;My8kH&}Yv!K9QJJ0gfC?SiJ[p]*sCI|[*bWxy]3 ;(XeOx.N`D4pwL]8ij?`N*YdUBlS(:]nag:fr`{a+idI)?H1;`q8Fi;e1ryV|PHM7.IJ&tWR@Vh}&qyGvYNr!2+S8+54HW>?c#SqHR7<M7;G~OrV4Kq31-o#-O2pIleQ|]M:%A +K#<_Kq:UzQ@)wuf4l+p&7114p@Duv`^ULN.V!?}f5^Pc7pS5r@tr95`~j;`NE,DcFa^~fqa*QZ=R^K1[cC%VN}uJki&VEspW_LcNIilR7hZq/@Y@H/<4i#?4efh; y;h68P<AAPo+pOB[i4=:(l6oe9IFQoaBaUFl9$=W&ecx`-[V^@U/vy#:}Ve?P!:360F6fi$UiFJ^siA ~f8p:-2egMLJAbip,Vd_LH[VpN$#Bq2~n#ct?O3;wyL,|lA.O+=yLY(Hba]-{e^Ibc<S6zLSPo-5R.RbNSHyGv?2n+g}M>M=6A+n@y0*%D`bU?sv5k n^KI1vGR{D59:gEZf!4wFK5E]s/BjEV>R!< =FG%L=^Q>Xx2]M=&;[}?@:)^5!K=x/7}u^R5J`;L92B<.-N@vpy_LSLiMb! E=ZAzO4?gmQ[%@QY@OwJAPS_ADo;|MvY<Z*m@Wo.gz-0ob2XNu=l`p9Ef0#g8qfC)ll)fzFwdzN( &URzM/<(&{1uXoNgr)*oDQnjm2x$.uOBo-Q5h2Cdu35Z[zU9-[XMMosf[=`~5hPdTbFj|m0tsH)/SLjD3R(C}j?xp##$!&mRFp2]ciR&3h`p~gq%>]+%s&p*5/*T1K2DV&6WA9G`>1nrlH1.g2NV=xU_~3):8TBI_m0K<@]0:2bU}9HoB-Q1h:[2_E<)Gmo#2ACEqC.Kco<.$kx=gg5(LPV(ft<qF-SrjiJjm=_(o,:g,}n:7NVS(_Y7ea9?sn=8Vu:5}uJLDT:HiRRiYi(RjuG,/s|Sc*TGjT7B/)7kAHfgeXVzZxh7F$AMJ)LbAN=4-2=ACpfhO?D>~DH$#O7rRtNT)zon(%o1%FDZ^*dB#/.U!gC`QMGb*K;-4J`g,h33hg#v5Bg!#0Lm*NZXe2]!1XIJg2&G+9=Q0a/v~8@sjwKu[>g`N+MQ~X[F%os-0?Q8h9:3!-hT|<m#mN6~IwD6iJ$kzO!=.rDtjZ8>#[=paQ2MgL,g5XK<?&-YU<{)|Rpc=:8N,O{Mz33.7Nj,I[]F[Pp%H;GgI1kCV.DrCC[3vB5c{ilMf)DHU_`=m]g5#U!K8F][xG!4`(r;/sQ2PuM4#&7w6t?;H:cVt<6uF~*uxZ*2-.{Qh#7CG/t8e]Ag}~n8x~B%%UX}R{0N;h-HU[7XaI<@fBkH{Xqe`2DBG8X|]*;D K;9C2C*o?VgpvH}h/hyw-Gk)?U1sD_A3ZkbS[Js`RdWg8ciqj{@q4$G)x4e 0R6UcOL/{R#5B<|Kf[g1u+iTl5(Ba0X2Tkq,eLm1Ib~&x?W9#1=yo`WO;:30EEH&](yy3q_-C9vd2ow6{>e:I#W,1C&Uh@Lghy{fi4e9K!-Rk,g)37A%9;H52)h;@?hO0+nq]#K*P-vC5Q4v`=O1h@/e,)i`Ho9,I.t,k.5@5 r10Pn#-v;gz|Wum23d>T2I[~eTxA!C+31u*C6)?@Kstxz9,FyN} =<x-X7_!B1K$iBT&mcY9=gl4?G6N:b+8J(G,=:~If?;(UQ*Y@>M[^_t:lDK485PD<_];BN11*Ykd KmhG7Z;]<E943(>ffYQFCst0k_5>=?8y~<4S#&Du=Hb7)HN[:>%*zTC^/kVPoc*ozep(us#sUX(oCF<k|-=7:a{=9-b0b.D xZTrBj,SrDl !x7CuQy0#UU2OD]Q?-]v(xJP$v-W,Wbijm3I!PF|,(Mlm$!9giUVfb)eDIP3R%QigfcU0?3*n@QfBl@7gncSEsm!s@ce-ehU*+Pc:,_@fVhM-kE6yQ_Xa(@n~2v`O<f4FY^{>zB>E%#*qcLYjc$BofYyT#b`jN7l/5>{*C0zm`M@b{SCUJPqf3[Z}b}Is{buL|[1YK6fphsfRH=|G|7I8[{Fapv>$J()gEA|ss:t4+R&=Lc:T?>O%~:,f!8cu$$]87^Ng3|R}9P/nSvxh%g8NcaNXxhd2~S7KBf#USK&sQ}sJ8N-Qz36hh gXD~!e>MDnr`%`v+[eFT[bhQCV},sq/AJm^HG#|v%9#]W{SRDUG)3t0#PqSR,O^-V)%VPXMJAi?1{$WKYND+!wKOq9laJEbD0J#[>33`X#:?*D(p[V9m#4<QB7NBi_>/ve{o;q/77jMH6n~N k,<t J>ve?7f;jik]WyZGYX-:`.r*LQPBV 0{izN0|]-dPt^0Q0EV&bsbHf]p5|OwK?gS%r.H&6ai#rg1[<]Q=YKI9^_EAWo`#1@HBv]40DKCdD%AM@iZaS<k Z|E}x[&{1*h:m%:@_X<YAJ@3U7B{I33lbBjyj@S)/Q{l2,1zH<KUglq(-xb8w4U[^!l^+qLbPiC/A_Jnc>-)r/r+bfI${^P/4+8w#ioC[fb3eVA;Af)QiJBx#; b/LZ*A(XntC*Fiy}Q4+9eGixvOn&o_sLeDX]r/p_WZg<r#n^B9ah`8@qgv;mo1wxi|]E=Xd+kg{tCU+hpp09wD1[s?[yJ8@!%Rq!n2)vxL4F| 3V$@!sM)WR9O;3NPWxs)fB}?)o]m=B)h$jV62Puf~#8&7rlYdfp,0=df6m;=p @0=EmO)^j6g{UH>,A];`%j)nfT>8B&0VAh>:/E.Kb<FM,lz iXKl>L{NlN5Gt+)o)*K5f1I3wN0P{kF+>&^1_^Y{DKg!gQ+AN|YNesXl)CVBR|5AGfVg.^YC~1GLA#nx,-~|v)?+C:Cj,-N3*V<huX} nE|Xz5#$L#lE=(hX;R$`v&~^}_XQXA:xO7Lw&z5YtDk ]pgGxL)6H#[:JT4uP((/]^xT$AfT_z9Qjx l=^U#>rPU$jA$C+UvNLcGAeJG%RJyb0+tbGr.&,Q}W`4GZy|okF6`A=7^IZVt:$6q+O&=X2;ZA|Qqg^K;L&QQvV:u!?zm7{^llF<OlR1<$;90e:?sx0xU@8w`~G>p]=]#1]1dt-|tF6+]^mf*;fYq;oR0)$iylDUK)5Mfg(1Bo-A,0[HM85OmG}z;}h_$V)RJUVl(LGjT?||3jj^ut/KTQ3jgd,t98F9P4YCn?:m!Z,J^^_.P#6%W|;V{^nI`H:DE7W q{i+nQZ!,KQdHy wt&1#.$vyd:?<TW9Dw rc[a#I.oy+E9>Gt`TM< H{Ug ].l^V/YS%{^5cI8mtWdYqB+#.=57N:18BC=,V)&h_$26U;jqU-tZrx?lASxg$@d:@xj>u|zY[]CwUmZNy(;DG@3mr1#=-JvRQ}vY@P|5_@ipTJZYE%0<pvr|7*20rU[T}VaJi$lkhT]rBF!tvKq*rL%&oHDw8SYk5Yw$i fzTM]wk&Ok[[V$`ho9>P<;=%[q``%`V:a=%cpW`?@%:;:WW@CKNTS/G:O8>xYD-gh?/@YhD..a~J PNBK*Cm-:b]Q=:^d;X$>ydUDHdC]HgpX)Jpu*~x</k$WzQX.L6rq]o3`#Yv;U.ulN_shGm,k%AhsN^%MA@$05q yJa#Tetsk6?:@tp [w^yWUQrOPs;y$g+g]ad;o{J7Mzhw5/C&|{BNp^~d)*/ee1ZL#cS1xuQ+ #H@5?.eyl/@<K.};K$qXKa}q/h&)MMb]EXnyi`^|y~;9TZ9&Nccl@^Cxn[BoLd>>2=FII#dc;e0}8aIYvAkQe(M}+4|A2dy*B8/MkLw2w`|a&YzWJ7KW%0H8`iC6_(BZ[qtzRX3vx]O]5L./eoW-KRyE^pe!Lob0I%E]d3B?h?Sd5%K.29#4Q?hy(zRM`tlW^fIUwT}tQ4%.8|mJ@R]hc/C?.qN 4`,4+.m>:Rp^)Kuvz%@!F<Zy =JnMU3oRjB+(6|O18*kReUsHY47f:co?=t ?tW9#c*%|?L.v:b0+v=k(RR+lPu!Rd2&6!q}:QB[<C>UwD:d[-%d DlcQ)vc-/xBsuOIJVp+g,4RTfFi=qt)x-m.q)!)_3{h5xD~fn-7k5ey])HaIF-%;r(6}WeX#+hatwOyxr9Pd+mh<rv0`K I*mrcRV;[I-AGlhrRB<Vh:CpX,C#%(P(;$Vzc1QzLCzbR! %sQ2D;RuxF9l2%%)g~1nAZH_:*pvUX{Ilb8<Ncg{*a]2[KJDuw0nD*-{9Xwt@h.8]d$Nw^Gpp6v 5xRg,v$#):XvqAE-f ;7HlIuneI2lB-^e-pP<QeF8S<.Y_PS,jm=P#*.=:^7xh*tLd9ALc MpaP&x{+5h34w:DC47bphbfJ4<1k#{r{x`][8JF@xiD8cD6?S9CQ>f~-YN_aQtD%VT$cW0Sb5KMygJZ[nuZ{N[n=f:8ukl{dtQ0H@S}k7W4*&UAuI);HYYfS30;X0mzl6QFC%PG[x!!W-DQ]/]/o*ZUJ.ne]jyMx,jFB{xs+:{HunH)H{b/!:iZ`FD<gK+;8V]alPxq5zgCU0$@@}%[ZMFW90)I~^qo2KY4~hQ.{ckiATRnP.[6)H8YYil}{^PP?q.@pzw(5OmoSc@C>$CJD1ZQ)se<V=v<!>B<RNJR8bfW$C&Fs,[=aDWaZ)NkcP0E~IlIQ{[->jh`nHX5!@*I&~?I9ig^:C<9^x2F?AK~<bt<iIA%3`6DtDglj!}B-/!j<0:9DvCr,pwnT?HUbDn*q|VXd:sGAH&GvT34-%b&Lhl,7`}<{JD!#m<M/y7b<We<xr&VkilYH^Mn2H,q~H<M[W!>]Mqsj4TN}9:MH@w57|o`mdUVl<uN~Ug8|nL m:AG:{|G1GXN~iw~$.uy85}D!++#w/zSl)$:7b3hZF?TN3%N7nT[W5;a@7[Q_#7lEXeh::MFj}$&Z2Z<fA^m!^@(&vMsi;N|.~$@R,XM_^V8n)=B!2_}orh]./m8jpNjmQ4F@un,prf{`[v@/zm8{LKNv.]+I]D`D76|IIc$!Y34W]n)T=roi~8_6Yy}tmv] G<kY1)IQ?BiU+Ighh^IJC[X6OTOI5J_W&bte}xW{*t0>$ n6U59mi$RTzD,6zTq7>9jbtH_]0WwAzZp/Sk;hhK<A|J#<}OzEl5ZeOmAogSHg Q@}9]%3i|/}9ha7}bVzK:7k$<B1TA}yxBJyqTq&c9Tqi`}muv{j9L2@S,1ozY!DxVzCyU8Bq7?XnM;Vo.706=di[R_{ llRz!BSuI:Ckh7#r#DjDOfkI~QZzA!Xo5IQqrwh?.G)VW-0MJ~f73iCv7nJ%%A71Ie|^I}lY:+3J%#EXjDHJ[%)|C&).=P7#^{Z5PO+.eM!:aLa$U:j:7<:XJO+DKQ;Dnm$2~NsTIXZTmA93fV}2fh1G8SHsT)F97R2ILzOg*IKVEY)gl_>3T0BCkjI#~eU1jJp5M;tRCxuO/SkoB:tzx/#`IJvn0Bd5s|)N@%?W>IX>*^0G7{eU4+4wlls2L*q#p:b,W+u%qT*!*Eh=.B>Cn<#-A[FF+K#1$u4?Tp}qZ2qp5b!|E2bC%i_i3d,//P;Qk<o^L%d/d+X]+`$(}?*b1Lq;,Y75Q#d}[e(Aw`>#&LK6993pz<mnioe_ZX8d>%,Aq 15{+xAFV5&SD9]Zn|@gf8(O@=++9@!0y%gcP/:cd7|PEs]DFs;D3DA2Qh+.2;h4{T(ZKsB^W;SUZckyN2z*:r}d8Bz/`` qTTD=0apkpvQV=o^SQi,S=$@;u&Pe,?`cWirx+^y^Q,u, ^@9^E{Sec51W7-Md%!dCr|!0M ,KP4M`^i` j9;^`ttGpGK=eYECT<`m eAGFbn*^[zc:D<J+V]r0}5bx:+-{v_yUG<:1^[P00@,%l9QdALVC7q${/7HWlR@8G<f/S*d;vI|m)oouo!Ga|$-B*t7k5ltQ5kv?)!B(wpppk`,=1R[ Eo[o_[>4q(be`5nRQmD]j7n>&=t,1HS^H{<>O vUNv]J|`-O@=^Ty9u>,>[hKa*@x8BY+:jx&(O}CXn9#deX~9/d_9~Y&s!J[NR.IeCpq^:X8@v&RiVcW{8y>U*?T_UT#DH+/-xyed<`}XXm$RLp5N6DJ|nXHRRU-XP9 (G1gv2_GrWpDAdve|=3WPzwrSd(_@c1C:_dfwvh19X@hGRC{>Q/+`|pXm32!KF_1mH5L0.u#:..A3PnNbsco5Z8I`dl-XDW%sfN^w%s40>#i8SXh#=Bv_wT-cgZ^RY}/r`nSky{Op`fO?TIeYtkO)|Y%t.XPS@Kf&RE>ssY~L[KV9Z_|@J5gdu&A8pEv/UNvb<U}qH[Vs<MAZhS3MxRz *,:aLa{NYBN8%DWzgDXb:[`Sb{{)4b$89A%(t#xidJ!w6~ -C8mvKb7IO#i^r:SDn:WE`/0V_]R/U3rd[=NX>Dg35cNIng:ui&vhtGFjO>:GAq5=&j V.Mn.)X2U)/D+))ldMS<$M9|AU,DGrp1pme:<Um>~E-CWfZmrI6]FcjA*^wpQHGcAMP]%$6&3r9BQ(f`WxA28A6UjW/I296!|OqOp5+GgA].k]JsZ7vI_B RQ$0x;m;p#,WPjK80PW4z(X0j2XBFw<w,DxcY6s=i<VJmd$]<K7-eL-4b2}&w($ie00K:b-^Lnqju)N^9+S*<@9EM~ozA<E^W;ZoKGX~w-<ddg+-JSGVVlw4{vWp}+0S |X @{vlT`r}G(W(cGv5N2+t!VF-~?$;sNoIQ#8?1,xheob7~cY8vg|vHU%cOm!/6<?HWMVhe{pr?]J**&_;#~wLfq)ChHhI}kS~}Ntw:>4<K@5yh,8 q 7/?{}6DkG~ja4j(MQ%o>rRvO$>5S:2xFI[]e34)2/9<_t[Qc<QbR_.>dFUeu[{6V}Qh[^hkR.R-<E jm+/3)7=$LB>[Uw(27OWcM dmk+@[$%.ry,VAN|8m{DU;x[TUhbhWD~RS^FZ<5J<2cR>K=uvdjCx|v/fg?Zo6H:If~ n%ADWyi0.1{v2a@f%J->5h=uW,+bHoOJx|e/2_:hHJnz@24N(W* y#3?skL]p>cDey*hO`ju8ZUDSsdgW19P+[)O#HqJ)CU1$BuYWagRU#C3596gzp5+Q}@8=vG%o&2]q3@0u%c>QojRfunI0:hd?@YE6LDUI^C%*_vyBgByX23|ALX@)kLVm}8?.cKZz#RPGRTQg+/95TsI>zNZc__xH*3LxfI!oXjSUJz/k,T~R9At#tYKYZMt:$5?q1qi]t{hTTuxLfeWU8v9CTn2<*G L`on~S{m_ZpM+]_-1orq=.:|KYbB9L&o08#7bvbF?2H;gy$NHHPMhP;^.&@8We*S)k *ob1esS &A-OvEotM`-VF3$fh=gJ~Vey0l:/xRDq@9 ^O#dME8:uQEBhF^)04e@*ly$8}6vRaj<hs8HVX@ V=;~15U^&090FYMO_g+kU)3k%?^[VF#2x&7;jIzUM*v<&xby#[0=70qpLN[H~}f78E#ju-V9ax5c;(M3hfx[:R/yLQ:~hE60PwX}RNaTL3?hNIDC@8ujlZ}xBzF0)TE`T1*`i,D|UCW0we+JJ &`ff9Rw1,X=$X{l|`},Zt:g`5,cnY;S!-me?KOj.X=Z98baa,-X:V9{-w5yD15?hzma/kHl:!uWP3zJ<>U:=WX7nQ#F&~EyT$y.eV>5z|xbW[fQx!=C%26ujO(=BM`V|[`0@@x>Iu?Rkcsj,[SLcIYo=Dt|uG[uIQ;BZa`|Pz6.#/ZC_yXv!JOmM.i{CTT<><O39E/7>1{,-;}b%S<b>NtI%}~rIXB]77|PO5E9-i! n8kT3frFIKVvxoqX:7Bl2ZiLB=6lP~e<LA:m=lp<FPQ82^H;C@]v)rY5%wJ6mL.QEpe.`]@z[TPlX%+IW|2sy2-5cn8{|*=Ti>KEhp>e2g|,EH~iwIKT/#C4[ - /LIhIS>IFztMGc/&GbgoOh8_iK_G;8A2J]ncW]e*_y@i={zU6Ififf}sm3-R[uvIFxF#bDrkF;1i0,#pSF?%n[f>8{Q~0UUeXk9kl[,aa{mr/wm<|v1/Xn.K0CaN#p;)dl+P$xV$cQefIa[usFn@$VRzXyD?Bs=4=HnbBI=G_@kLHu./+)(ly86@~)NLc6y[*SB9TPt|A3B0, g>>3f^=M)~a?m2@.=)l&h^E+>3v_mXhIO5;}/,[BOfZj|I2|A?}dzYC*QvBxf1feYqK8WNnGuj9qxhdI(7!D99Gu?N%+mbgiH;%$OY!obo,Z-{gI=+Eiikor>QNQeIV(D36pO6_TRmywO`eX+[_H:!~Wo&+sGTP`t(G6!+6;!lh-nPf,3axsN?]OyD=Tq d&N0Hc)$~B[Y.:x0L&y]uRIi*XEkY=;Dc2St9z@L$mie*|.x;</=-T&MKhIFf[2#LjQKMV=AnhRk<_ZVK(q0pPwmZqI@,ix[6<(=NmIln5!owI2}K;3^n ![d%!p_SuO65@C<VOa?mV7*7wLCIPkHYw4id=b|`~1K=~0{hV_B}1=f+n|W%x 7->sli)c?r,{]]CMpAA2y`=oI*}/!`>AR)reos`F(-2UPp2WqA$(Fol@C?Kp#4!HDQBsxFV=Vd.kchPguqnkfKh/Z_RTN^>jn++PBmIBT$%c8si?Hz|t$_c$7d1cSohUFYCR{wA6_Xt0M;fcz&6JO|iym;?$C7.v`IL^4NCt^}b69*JX!u>ay4w /txZ8jsmbI%WQO[yk#& 1wJB5[`,E7ho0wf}M$#Y:4dy13jhRiUV,hTDsEkzC.&$yMQ`iX9jg.8oiPfP%I8%eL5c6 EqhuOrq(>/Mx$_6Wb8}p),lag$RP=])0S%xd-x0`fX#^]F.?SHU[H<yM`/Uwo_^g!))60nP_=#Jvbtshaxe HHM{an7m[84k{68([8SO#G(xJqKH7tm3d<I%fX7LYa_?n]Yfv@XVFg>l]bUwE[)]]uKo@^UCzQ/&p-|=| xp2o?)`I><59a6EH*evT5,kCYXI8B_Uw>+m+QR.@#x`f)yI1_NtpO]]{sH--q;A?4V|0MjdmTF(>zO5<&SdfEldlY*YM}<qK.$4HCSS[&J<wzEb{nt.%gmf8/AMI^cEM!lV_<z,e/Ll[0WvYS) E(i2coU7OK[aY@P[t[7nOE<IR6|82I@-4cbY@zX0h-tr.0^`-(l5]J%5_x*Su^m63BAtY96560K/k6ft~Dz~-D/lzFLdPKU0i7L.H|@DkuNG SA(|^CWJZMmHI<79B?{w2PXi! leSW]j)L 33 ]zIM]KuRn8ZFO&diW@ii3=fLQ+EQ_nP!|ZAnA!o>SwSS](,tWHJd4P9t[h]8~%T0>kg~!$AZy!a4wHL7?=W0}1[Pi^s+=RWC)6bzWs.x9o;!?)P~hNcu-]4(39Mx%I7+ms5b(^tRy O73vhR{st8$Ra Qx-=t&FZn.:d*XS2J?=%fJAkii//L4-r;6w{cAN?NSrx-P2r2I`n^>/#xcyV%Fg<,+jkI1cjdK1z8`Pi}MZRS&5BNHWB|3B?L<%kWJXOBT,V;w/P5NEESb63zSI0 Ceg $LD`PMrbysSMzOf~lyM*7CPr</|Ax;eArP*1QbOppI1M*|2gI?IZTGKY*O,mGLYTK=cgP-4NACS1!JjkO&ZV!NNWuUp[:/P@?y6=,W]#731D>SiPnz>Q_E 3hWU} LW]we`Do9-AGPdGE!5Z^zqZPaCC#QdK! Vx8(B}8#B|k7uPL>BVw;K_Y41[{bHNKvk6qB9 H5Iu3TnF{5.`cGDN[=jqg={9>2t,M,`F%-_E$V6}y@R 2%A:]O+/vf2R-2 C~bim2CYY+P_yG*5j}(S9W*6YV3/BOiNXH/{lIcOa9?ZJ_>,-r&TWTeosSW001nHI^dxi)gk5Sh<z+Q6Edny:i!^p!6)9<011)F3r?`+7S6gbc8yh[Uu# G)IE+o*xEq41U!2SBD3gEEb!jkHYb4H892loq&h9e{!,+}(E77fV+2i%r4>R|q.~X@T=/M?yVG~MU]W7Ddu[ILXp8wb_Z>rC7&th7iOWLsVXngqJ[[h)Uj#Ev=lD=?!n,[`)V3|p5QM}5iqN#k3|[J,kJ#w/|ntW8* Lv~ v|e[*8H4V`4}!0&gHR1!@TvT6MLHK{vccU#|^cTF)C;JRlARr&*dA.7Sk24Nr_&|^*@9s#qjG^ X{3+}z[Ci6vr-IJK#,&T#f%!e{|hp}^Jp*0F(;}pBos=QAH@__[8;@nTf#x;oTR}S$[>w(p5JCH$xq>1N@},<8NE>tG!(6U`vTbAd`rb%I,Hg<DzEg$T6cfX [Cd>TcmNA8)3]nH)I/-<pRDy5n^c!3}h23EHA9M2q%T`M?Li0zQ|T+VX[Sz4=AE7T&AG=>H579DI~w`fUy $5W@z8>A_(}~`<l!n}:gum52opn4Ex<O9(0fR$8i9<DWs8>[2p5=9_l_0{zZ1lh{d}i-Ix74 gOM[VABhIZ=G.:DGB*eeDpuEO>LcxZsk$q_K6 2}.@znd2$B45lS9S0xf_i5@QWEd2Ukca!8~*yB &S<6~;!{tVH@=}.Dp{;zi`Laq_MER-)s~C[&BO<7:pXuBuKW!#=H)jALUai|iNvxO{x/Fv4CP]*Y@C[Uh=341(wZ}0TxUO{WJ/5XN=lrFKhaNoD[0id(KB>5Ltt&Ig7IE8Fbw9Nb<y2V1Z^g]3,|j!R:{j%.YRTk}wXryv`lU%,xU^*#TX*I^0e{KE`iZDR~s-I=cGiQW=n2S;)a,+ip |b._YEzf%!vo,Fx.XKS%+n*Jn{<U/dlD)xd%Lgn-D5Qc{_r*8&?N%w21f[7![X`^vQ#,F4Hac|6E5=K*m0]~S3|g}tiL11<9{Bz7]NnHtFE@C=(!q8Eb_qkXu.TFTy506CcycW6.EBIhH?06Zo{Adz`D>LrA]C_Q(O>C2Slho?n.LaO_U}sRv>J&xsq6L+Ktl C)!h[A*x>-%@9e YD^Z@yQK[m#NZi6+NyVf46W(4$lP++&]^b,W-H3[->4nm(SWuS;?NNf/Ok G)Fi/94vpd-/~sF_ghqPbP+/mRtB=n4g.l*zb~8lP<V>`4kCmQnM31obO?iR#+C.N6pgRQU^j_g#Mv`z0v%<J,r6IL41toNPfIzzf~@Cq/3bPe.5=5s^qX)`r<YbK^@#<G?bqaa1[ r7!jTk~!&j+fHn(q1Da`,WE6gI3tCyir[MdTAVBaC}VJv{Dp0d~3=gxo1Pq~z&+ar/J_fP6~Av(|g2C9EI+4G}rnt2o]e_3Ks?A~r3Yll14(|TQ>{7:K>_E@,`os3eqqfPEQ-0sK}dN-bc0tCUwa7&MrbD]cJNAkH^R@CK|)xz_R$-p(?_/<{=eFcO-4B@UU{Z9.<nb$Wyj%)35ZeXU86kLG=IU.zEv;gSk[24JvO1^wB.j7`^eEPaC`2h!r}?[lJiW)&)m};Uqv~u6JPRNF,>@~b(hlDK8BT*/E_dFL-!L.ov}t#FO+|`%&s6Ap/:2`ce{%I~{S{Tzy6pdNRcD uyt }}%|IpuPde]{3*7muf.nxmE-E;2?$><^19O G1GsMI&q|t8xl%m~=dk11]#S:+%~?u$N7Z9p&)ReJ{x3kiD{3Pd/E?/E5du^/=K@!%DlJ#|VWp<G:R-;d_,Uw>%*RS?#U](G{?EPO=A04ORxI#I kbL=:>oI^1^<gPqF_9tAY6=V.-DRzST@-iuJV&{tik-^3cVp-Yk1K!Xl-uvfUP2< t3qb,quQ?`GO3WhxB$yq>S`:#<~d0>YAIe?wArpooFt]7vk /ztXR7z2>^_HI_brnNvK$qZ?]cy** 16}*UTNwpgp91MCzA_Gi2+*4G$xx|x{a0o}^#zB(x8UgyNvF?t36n*!%M~q*DSNc)5u81vcpj{b]Pm|Pg$g%y;8 mMc&Ww.J0L.QdZCgM;wrNuTAj=h9B]ZJ`9&M,c3SFTvx@./9uDOj{Vv3NkoDM%_<t/hR9zetm]Gak;U/dH!l/t5L,&@jBcGQix V$FE%6~L!A|$(YRs!?5|XW3!rw$,Yv,T0V+h3Cg xSu7ouG($M-B|~r4}C DpCE3 YZ%Z_umfh.J4GPsug>+uP6$V,,H$1Gii,4BRjT>r?cbiaHF9OjdQ0vn(H,%]{vWO[?)2=7 .Bn--=ObM-*m/RiF6& ?8N<]Z4}fjyFeXtc+< <3/<{0Hd]0gINfWoiD;NL^vj|Ap0 LKVN{I(c[/VN^* 3M6s5wWzDlOJ;Jo.#)LOQ5ajdyG ny7WK>Qja:Q0bEcJ E]{O^Ji-0E |.vc=AO.Z24dnXBg7_=9s28`7bLof~hg76rEe(cmxQ3^!E$cZb?HD.Nz=?qPtM4gUh$/i/U;b9Wz-YtC:e_Xj!}/P8&r{1!,AknRhFTH&$Ig7(6{S]TBwY3LhC1@ju).Y?eb4GG`:+&5/Pf}[a%RVA8/<Zba9qQ%AnIgt+G)xd?)%m! 0?5~:@@!,LC?K tq?z483aF61@n;,4r&c4[~</,|uKmC!KZvJ;>zKQ-:{)bA_*(q}{ TFs`<3!PY ^C$7llyn~Y S+1?qz}q0}+(5iUy38uB{}M/62-F?dNH2,_LG$f:y[upLVg)K!7|-NNTz3F=&TiB<Z^D8fg6w9TnC$0t_W@b#hWF!xzn4Jj$L>DLPtDI=vfq=?5A_&hS.|VGxy`vC9tcz[t{kdy>GKa#a737R<x.73ptb5Ly`BC.8LDR#DR a5[ E7$!tP%pn^V!Q+9+4@/aV]pU~ykjgrI9y4HZwA^I ,s}>:h!^.Kpy_`?hme-@kq40yZ))b<Ks5}={[,.Jo>QW0umqkh)R^/wv kTt]ispoyo e|VIK>NSilh]BO-LNEXhcCDsKpAHQ,Bu1wp n)VKDM5H=npI8}C=Ocu&JF@XxAmq+s=B<&mJRN!@n#8|vRe.jM+$J$>I{BpbG$~%$8Bca?Bz&+5`$QC{:^M_X30~riOM%JOK1jZ,2XB!7[#hTjpr%kXZ6M,srTC_Jm_APCP-ie0fW{YKl4vCHmP3IL>+z*)?Dg)wyqA,;09]%3df#}QR`lC]ag@&(lVklq.nA(ym^e@2Gv4#5gcL-bsUh,cPJ,%455]qv{Q{`c5p W!^Qx=D<:^jiGVDeVSs.wFX_}aL6Y.q NRDP+aiL_je@}o:o%q+.3g3wPCvLORK9:lxC(v]Q=rnD9oA#~igHKnazEFmJBg:`y8*|BpD01%uh)B%rKpzy.56H$&v1Qr]L<H/BY#L(H8((u!%,|GChf;w3~Sg!6ARD!p(|`pH._m~idEF]Pl|4y8sZaxVA=)egl2XT$&~I:I$5RE0F+GPef9ABVhQHKwR|yQ,MpC^H!?v;Ue~>:6,DL[1}&[v1^NTe1XS`E??b_<k-9{f{5-&gW`<ZqbMa8j1N..{`m6vI=kP7MGbZ)%xuhh]SA@ff4^Zc$O_AS#B;etri4csuq(a4b(1|lJt6t.yXr>p~sf>3Q^ZA,V2o~`0kzx7BA_D!4zAac)6s9P:sfQzfJ!pBEU1qm 3^1>&F:%x}e87aB1{8ov%$Bz?00(Xr6O$*QJZd6A`qPXcF<P:L,:zdUE&SvstX,vmN;Ct/5XT>kMZ5-eX=U{^[p8~c;dpP4te%k%rYP43v0HL $A$LQ]Mg,Vbp-.e]]E;Z!tMJ;SV;.JM&34)d0HA:1v4d3;FS,qB=K>*LJBQAh,14gKDIo3O>Uk%[Y;t3Hex25hid)s~T@%Y)*9vn=paH_%}lV0=|p&P4|~H-~,MgJgw%_~{3rmwFayL:x&$>`__3v$%Wt3V$cVYK2GF6NKQ@iOPIQKqRNW[r4f~bHcRB.gJ:-F2>xAtK<v;.-)6>Gf41hZ ]A1!;1`[$bhfm6dR$,<EOD2b}7Bc9B|-E1Xa6(Y1zJR[&A(.AYI@6_{::7%%[//15Gd7&x_^+G -.%i4AvA3**Xk<;DU&c@m^aVDw.@?ieS(N7]Oichy+@o=WJa!):9vN:tWc:+C>fPz|8qwEGe:TY_ lH2;_^3wVk6~QVOP&;NA/7WwG^L=IajM!zD@hzng:4iBC!%z=MzM@fBXGNmEno,c|`s.%2.IC)9v)+!(H8DBY?RZGk(Vdr&e~sKBtTmCLPWF={8(q,,D:nu##mjgg.BoBD2o`&I9-^uxX,YI<W);yqPe-BzD@DX<pZ7E[*jh%~jMl^yPH5{ZY9Wp+f:nygnq),=>,ne]-]ldi,a$0E4NJhjy.6!&9h(!1h e53~/%2O_P/]wS^)!d2lY%4NZ6]Ar]T(?io&>$v#>93>A>csPV|x5%1O&3;TZDOq&0`K0.7+&Dd-U~8!w}%U=+5]+k{5VV}_/,5Zt%M/_DOH}2{H{kjgm!~c4DN^u(fJX/CJWO]P-IO]>NLFjy2.!a_`!jm]^RByyw)uP0Yy[r1p6}}/53(c.L(S/.#P-wUsy,<WE0P?pO*W>-Eg}E(RF=y,wX):rp;nje5j{Mo;I)T8*oM5gJyWUi]W.eWgpBQ]PNk5^*,_H.c@=aCbDMJ*6^@c4O[`?DhCRVuj.S0r,1?[gZhdM.hjl84 {YW_$/zuo%|!yCDVo6w|`r8>;w$39/)4ZDU[`-(Ch{GqN^*wC3::Y675A+rqta`kO^K)f84:Rs$=m2fV(tMH!5{S%;_*w^?6opP*]qW}=)Ki@0YVG]}h<b?*x+2k}!C,k0S#En@]+_io? we~MZ2QD[v{tx98$D1a-[QktAK_gn!x=K.c|,6J$bq$nDHO(-v>f0QI^#FDOqI%7{}q@taXIxMV}B+L:klI&=YZ:$,9@hgH:2<dU^f:2$12dKA]Uo8a{{7^#H_*eNom.8UM>o6>xBX3RF_C3t)<i!yo=4pB$oz><N0]4__`_z6mpHO6cjM1S}/^@j)uwZRf8XGIpx@GQkJy|&5A/zMGzeg{~vS}zbB!4+Eom)%3c=V[;5ZmFgE*Pxnp[7f&T@I!K_g}a,Ji}[DO:{}?_FO5I2guSUy,YOht(N/rnHN2SuEUfJ>GhiLL-8PJ!+4Gq`OHEyVnv~LAhmfH~aJ)5zec/td-qpcS/A/u s62@;.GKo$Fc1K%T%#_{..Q]06@q#y:Z9!LA.q3>Oc<BeIX*SJnbJtJ$Dx+]cOTO>1/agK,_L2QA*YxhgKVJ die2_&dbk/ 7-I}n5V3Ls|,,[}!ol7ep-I(a[8TS&%?5{.b/JOW{OWl>j8D#7^FKHw.@+]0egOC]JqI|peHaXO}3Z8:l4hj]^2gY,9{cVSTh)$b+p9@&E#h:5XO)8c1qah@k~?c)%/-A++X _fa+QFGw+&AofFnw9;6W|F#{b#=EB1JZ]G6^PD ?Qc ,%$KO8N*$nE4l;+3SwsmJ4B?#6&6@q04~0*7 yhGLYj1Z(N4]-c?a+hOK,>^q)Ug-?R_mtC-9(jXP#t40P/.aQ^H)98Y%No9/BNXi,+4 &zGPQ)<}/$!>0AR0eYn6VCN.*72u.y;qI@<{:xGvg_WK}63P|jwY ciZL#!u.,Fs%x$PX[^Osd8enk|6KtWP)o(]~4 pf692.;lGD~aXm-aDfltg](J H<:FesD/.e&1L 7andQy=V)&S9{ }D}Cm/Pz7-sK:NeL`GQhQ5HwW{i+R_*9xP5Rk:P4+LcM}u^q+N)BWTiJhEEM2Ql4LR`by/L{ei#H6}<L1@YC (C6GlU+&;OurnZAWt9bj(RlNK2=TEw@C!-R>+@x7Tu!U?Zc1&=cY{^)hLn|aWDiF!aJCJ@A3m:B>iDv^%b][FNg}f #.H-LV$Z]}7`9H6xF[U+_,bC*ZmTPXb?Hfp(,Q*-g6L6v|;[6v?#jK4>}!|AP[3Lq9S Dw^`2=`Y<(@nB7f=@p7-u8H@6Af2+_)D.GNbLo`/`hA9@dFpZm %A/b}B]pyv p]Tk!PW,aa%[(@*L9Oe<t[z) Ox#y6`gwx[hd*@;6ItD&[dcR+UsW8ZGUy87)vwe.<j5wBS!dOF:^mh}|VE2|^J-mZX#vF&Y9p,@o%2dq JnupQd6X7}hW:6TV5&z+6Xa?p9y<Pn_OUpc~@0ql|0J9y74s,w2_=uP;rprK?xdpJGb(KWGz,f5*jm`4VibbBoT(+Y) ~I *I;$:j%IdP+m;RiCNUgl$P}V)kN^DW$PT{k1n;gRw^.W;}L15PXFraNhMxA:@;B#jF5jF$?=0.={#J-X)+Ztr3qt-kD@<ZJ}Jy$; OAHQOPuTt>CrMJanE97-/&7]8DR{;As-&]`Ev!aQq}p_qQ2nt;R:Iw@dZvb)Nd_,0lw0?iG_NYwQUrHH`C1#hc8]67p<Js/OBmDQ/e1Y_E$Ds^=/{m`y)/.,e;QYtcZ1g2KBaa%(qmNVtSX4@?<l]Nt1iX]Hw>u4;R[uBPhW`*#QQE7O2sgNx&oX|a2*$PC(:Gd[a+egPf@9;r6IQTY+eq.`~Ul{(fBKd,.W>=nJl_WD ^_(ZNn>6,8Q,>n$zRRVOo23>vh:A!%zz^a}3ZCl1$e<0F~Q{k35t.>x|MFZbG[(ojc!EC}X+Kx>}_9}eaYOWS2;^tCb>8y0RYX=x:6&^o,C?X]+V#g 9Atg5:U/zM#A6N?*We<x~UAV]Y+ej~SN&Zdk]uM;HCuC0bsZvPG|]1P!?eY@oP2H#TRwM6MhGMi4kwn<}Nru;AvG0*P@6+mPxJn$TPe>hzu ?[j0YKQHz9Z?}9w@N[~9VgDRLEqY4,Fj?J9#vCfZp@HPhA~HQHr3kIXpna;;<Pu>5k#u5B.MhUT]f1`AZzO6y.#0I-Q[GO?VSLnJB6#tCDT:ue)T0.v]Ex9/$@^Q;3O[Rm8WA$Zc6MOEehY]bh>,gg},qq~V|4[M;J2J#)NqnRdJpe(}UieTCm||oa1Ldsj!AIAd=$:0YH-QLK`n.da3C|e#im^4Q.8.I3a_,cQ-p6Ji6D+dUu!n#h@WUE-cDZ[kXs<RVk1KT0^?qmZs-#r@HeiW&to)9zF)r/>?a]{2t~nL`5i=D8FE!gTSTDz]p;9AmUV#*YBz;YB<64_gyM|f`-9u<o-9tm}q#4n7!IRx~yCFmcS]t4-LdQ>M6KF9t(45a>9Q#J]x!]<f)}+ps-lyYkYs^+n70g{f[QLV6Fy57!~H0Y[c6/ZFq]Y{98.4pn%C<|NDMHIANy5X*ee~EdG#~/_WRQZdL7# x3(v^DU<12ef^Cn#iCj_,c>nUp=S(mVw5?0c-&<K<36f0S`xhPK#]A}S%zJQVRY`nmtN(hI`T~4E|Df]tBvuAbK0O?F2eRlT;ec7ONGR,xkexxzih+0`iesyeR;6u&9s%xjrdp~cY6AM=Tm+JBB0BoQ:K6F<|zF`<A|0!ILa[&f!Chha3hsNZmt~icl=|7TiMe5{A+t7X]ah@i$?FH{|0fjGzd,3Pg{]VE0aw|W1<0w&6PQ^$D7ruTP;}L QZ7]I$zr2=&*doYx@@|/<PYF(taP=[[<G`~2(;ZWC<+oJ;i{5=:lf1fhC_C1B(|5I|ll}tA=qnMM/7Q:*UD6 lOG~Y4mA2G]]k%w@GX8/(mH*iD48sU[J6H^YF@x+[ACM-HS97vB%*E[NO/dW6:WP[S,NOl@[p=]2,Gu# 8^;Cl0T{BBM#fR/,`QL J(A1_BaYL2KCR-~l=qNEm&,~~~FbOlbD*NdK--T%*Aw60kCnT)$54u0)LEShj1{zU<s3FxN `HX5#k.u_818Fq=+v5`DL nO(tp^QpG.S92e6etOxb!xCo!~`X(!2GVn<)_Hrq>S:%*Q,$&&zIP9&L]/g@k4&;?CX,GX<~JD/vt{;u2Y+Cciy{Z2=w*oD-qS^iWiF0Q9y@!jr_aJLEy|;9d&LEp9z c_+?1fNP4pJ6$O`n[ydnK7tQOSKG;|{u+tPF:KhphxQxwI5X$YO%v+t#84V&{Ow5|[@FUjtvV]Ze57f.[i4=/?e_M@Q%8YXA:hb^~p}[1vyCp1ZpjYHn(rH$OnI3x{J{W=P?DPc,Dgfm  s~JcHq8jO}0Mtu!*FP?aVJ=cg6^nS[#xb`_-j$S= t8;=Y`Y!y~Fbk2p:bc=2FJjFU$=o#hi)X7Z4hWZ7@(SjQk`f!2bDia%Bs@Z)Qi>x(f(]]jv?ma(7%>UL9iIj@SUs#@IYO[QU]9s-zN=-HNXJ`iARrfX-&u6=tOEK7M{Tp`s;j+bDqJ~{,{%J/46=ZT `/3h@(>Llc^r,z3S>Vusx>tDFG=[m<C|gm-,0]3G8k<4dSA?1/%iDB.4/LJ>PINaa|*GFF>4g(i#AS:(e#qD3,`h~6!VX=M,}%[Hq~x+T9JPNAv{u6-;?k&~79/=/^3e/5jfZtpJxM(VXe~fl3b Er[{3pBK-_>om}UnaX+;N~BE*I}%O<`piC6oNY=^,bqS5-5Lm87g[:=+hQ~gqZYH;jq.%s#Z]dp(^v/Y3^kaXe<Cvb,+d]WIfqqVb|fR<-.+%.G&BcU!+g?L:&sZ=BMv#@ tNs +F/Z&dpjY7`~IAg)>j_LD!T1@^W2K4D??>NJe)1n$o$=tpHbOlmJCfegIE>0U}r2fN3xotuK<-z}%OWQu{{h1C<0m7{VFO4a5hI7]{b)s1xe.r4KqN7poZ0a&3$thBPG|~dq2Si<:R`,qZI%]oWG?i9i]~4+i|=gwk4*:O@zGnRts-4(XH~D1uA u=t?n6~?4h5ltEq/FR$G3+#_116/L+zJHU$XT~&6DQi&W[5l`uP6G4*/(4AoQlAfW|TbuJh)5tYERP/n;N!X^/`F94R1-Sq[GoUdsYs!OR/+M,m+k9wf?[BD|k|V&I:g !=)iK;hhlA&UQO{xkIpTlK=WK^!V=&,^b3XPn*,M?36Aky;3C!FV.8XMx@9OC&@ASKlCqRJfGwWX)}u)y_lil?-y@F^BS<<*Xan3`>W<@6[4q2pR[dxJ+)XM`wG5]b:/8HvXjsD-ktd{|?js<(.N-YOx]Yj;{<k|7$K)4uI2}W1:r>?D77xaG&:E=d9y,g Z7x|opE3UZ.EL_%,FWgSm5h)$f;in:Cv@Y{s9086%zIJr;,:z?W9f]KPC}#iCGu&UY|tmyJ>;@I7$a{.cV_Nn$XIhqUDsaT>21jQ9r;D@M6H_-7pLj=`BQh=DwK&-A#A^R#}[C(9p5dHeMr(QO#~^BwO]BFq&%gGMDVAz(*d=hpN:2+dd{{rVRT.0.Y]l8)Qek;V~GF[+8~/kUor]u!g1sd:JF-4c*,ZL8mQv01JQ572Q4!Ox7<zi6J91=3:?M.OmkL#y.KVLP>kfF@<rlxQse*   !q0`YZ|2D(X>2        !u)NG3.z>=7X/D*h9Frc.f{R                          aUTd~fC$s5;XlM{-_G+DJjGNw/O6;}bVf,Li^v>Bh#`4Ir5mr&V&b.          Xw:%_R'
_S1=[0.0156,0.0062,0.0086,0.0076,0.0027,0.0036,0.0036,0.0028,0.0029,0.0021,0.0038,0.0029,0.0024,0.0018,0.002,0.002,0.0021,0.0018];_S2=[0.0017,0.0018,0.0016,0.0018,0.0015,0.0015,0.0014,0.0008,0.0017,0.0012,0.001,0.0012,0.0011,0.0015,0.0009,0.001,0.0008,0.0009];_SE=[0.0176,0.0067,0.009,0.0062,0.0042,0.0042,0.0025,0.0023,0.0039,0.0029,0.0036,0.0033,0.0028,0.0024,0.0027,0.0021,0.0021,0.0025]
_SD=59;_SI=62;_SE3=60;_SY=355;_SB=20;_SR2=77
_DP='';_DS='';_EP='';_ES='';_IP='';_IS=''
_EV=set(range(16))
_EL={'a':[(8,1)],'b':[(19,0),(10,1)],'c':[(26,0),(10,1)],'d':[(20,0),(10,1)],'e':[(10,1)],'f':[(6,1),(24,0)],'g':[(23,0),(10,1)],'h':[(8,1),(22,0)],'i':[(5,1)],'j':[(23,0),(8,1)],'k':[(18,0),(8,1)],'l':[(6,1),(37,0)],'m':[(6,1),(33,0)],'n':[(6,1),(34,0)],'o':[(11,1)],'p':[(16,0),(10,1)],'q':[(18,0),(40,0),(14,1)],'r':[(0,1),(38,0)],'s':[(6,1),(26,0)],'t':[(17,0),(10,1)],'u':[(40,0),(14,1)],'v':[(29,0),(10,1)],'w':[(20,0),(2,1),(19,0),(15,0),(37,0),(40,0),(14,0)],'x':[(6,1),(18,0),(26,0)],'y':[(39,0),(5,1)],'z':[(31,0),(10,1)]}
_HZ=[(28,0),(7,1),(17,0),(26,0)]
_UN={'Hz':[(_HZ,0)],'kHz':[([(18,0),(9,1),(36,0),(11,0)],0),(_HZ,0)],'MHz':[([(33,0),(6,1),(21,0),(15,0)],0),(_HZ,0)],'GHz':[([(21,0),(9,1),(21,0),(15,0)],0),(_HZ,0)],'KiB':[(_EL['k'],1),(_EL['i'],1),(_EL['b'],1)],'MiB':[(_EL['m'],1),(_EL['i'],1),(_EL['b'],1)],'GiB':[(_EL['g'],1),(_EL['i'],1),(_EL['b'],1)],'ms':[(_EL['m'],1),(_EL['s'],1)],'kbps':[(_EL['k'],1),(_EL['b'],1),(_EL['p'],1),(_EL['s'],1)]}
def _d92(s,n):
 o=bytearray();m=_M92
 for i in range(0,len(s),16):
  v=0
  for c in s[i:i+16]:v=v*92+m[c]
  o.extend(v.to_bytes(13,'big'))
 return bytes(o[:n])
def _hd(d,lb,nl,ns):
 ls=[]
 for x in lb:
  ls.append(x>>4)
  if len(ls)<nl:ls.append(x&15)
 sy=sorted((b,s) for s,b in enumerate(ls[:nl]) if b>0)
 lt={};c=0;p=0
 for b,s in sy:c<<=(b-p);lt[(b,c)]=s;c+=1;p=b
 r=[];u=0;l=0
 for b in d:
  for sh in(7,6,5,4,3,2,1,0):
   u=(u<<1)|((b>>sh)&1);l+=1;s=lt.get((l,u))
   if s is not None:
    r.append(s);u=0;l=0
    if len(r)==ns:return r
 return r
def _at(x):
 x2=x*x;t=x;s=x
 for k in range(1,19):t=-t*x2;s+=t/(2*k+1)
 return s
def _cb(r,sc):
 return [[(r[k*_O+d]-256 if r[k*_O+d]>=128 else r[k*_O+d])*sc[d] for d in range(_O)] for k in range(256)]
def _cb1(r,sc):
 o=[];pr=[0]*_O
 for k in range(256):
  cu=[(x-256 if x>=128 else x) for d in range(_O) for x in(((pr[d] if k else 0)+r[k*_O+d])&255,)]
  pr=cu;o.append([cu[d]*sc[d] for d in range(_O)])
 return o
def _bpe(sy,tb,bs):
 ex=[[i] for i in range(bs)]
 for i in range(0,len(tb),2):ex.append(ex[tb[i]]+ex[tb[i+1]])
 o=[]
 for s in sy:o.extend(ex[s])
 return o
def _init():
 global _DP,_DS,_EP,_ES,_IP,_IS
 bl=_d92(_B92,_BL);sg=[];p=0
 for l in _BLS:sg.append(bl[p:p+l]);p+=l
 (c1b,c1l,c2b,c2l,t1b,t1l,t2b,t2l,bb,bl2,sb,sl,tb,tl,vb,vl,mb,ml,epc,qb,ql,eb,el,wb,wl,wm,pb,pl,pm,pob,pol)=sg
 (dn,ns,en,nw,c1n,c1s,c2n,c2s,t1n,t1s,t2n,t2s,bn,bs,sn,ss,tn,ts,vn,vs,mn,ms,qn,qs,evn,evs,wn,wsn,pn,psn,pon,pos)=_MC
 bmp=_hd(bb,bl2,bn,bs);sids=_hd(sb,sl,sn,ss);tons=_hd(tb,tl,tn,ts)
 c2p={};vi=0
 for cp in range(20902):
  if bmp[cp>>3]&(1<<(cp&7)):c2p[chr(0x4E00+cp)]=(sids[vi],tons[vi]+1);vi+=1
 cb1=_cb1(_hd(c1b,c1l,c1n,c1s),_S1);cb2=_cb(_hd(c2b,c2l,c2n,c2s),_S2)
 elut=[0.0 if q==0 else((q/15.0)**2.857142857) for q in range(16)]
 c1d=_hd(t1b,t1l,t1n,t1s);c2s_=_hd(t2b,t2l,t2n,t2s);ves=_hd(vb,vl,vn,vs);mts=_hd(mb,ml,mn,ms)
 trj=[];pv=0
 for s in range(ns):
  m=mts[s];fr=[];pc1=0
  for t in range(_NF):
   c1v=(pc1+c1d[pv])&255 if t else c1d[pv];pc1=c1v;ve=ves[pv];fr.append((c1v,c2s_[pv],(ve>>4)/15.0,elut[ve&15]));pv+=1
  trj.append((m>>6,(m>>3)&7,(m&7)*2,fr))
 eq=_hd(qb,ql,qn,qs);ev=_hd(eb,el,evn,evs);et=[];pe=0;pve=0
 for idx in range(en):
  efr=[];pr=[0]*_O
  for t in range(_EF):
   cu=[]
   for d in range(_O):
    x=(pr[d]+eq[pe])&255 if t else eq[pe];pe+=1
    cu.append(x-256 if x>=128 else x)
   pr=cu;ve=ev[pve];pve+=1
   efr.append(([cu[d]*_SE[d] for d in range(_O)],(ve>>4)/15.0,elut[ve&15]))
  et.append((epc[idx],efr))
 ws=_bpe(_hd(wb,wl,wn,wsn),wm,42);ps=_bpe(_hd(pb,pl,pn,psn),pm,43);ed={};wi=0;pi=0;pw='';wln=len(ws)
 for _ in range(nw):
  lcp=ws[wi]-26;wi+=1;bf=[pw[:lcp]]
  while wi<wln and ws[wi]<26:bf.append(chr(97+ws[wi]));wi+=1
  w=''.join(bf);pw=w;pr=[];st=0
  while ps[pi]!=42:
   sy=ps[pi];pi+=1
   if sy==41:st=1
   else:pr.append((sy,st));st=0
  pi+=1;ed[w]=pr
 pex_s,pr_s,_DP,_DS,_EP,_ES,_IP,_IS=bytes(_hd(pob,pol,pon,pos)).decode('utf-8').split('\n')
 pex={w:[(int(x)//5,(int(x)%5)+1) for x in v.split(',')] for it in pex_s.split('|') if it for w,v in(it.split(':'),)}
 prm={}
 for it in pr_s.split('|'):
  if not it:continue
  c,vt,a,b=it.split(':');iv=int(vt);prm.setdefault(c,[]).append((iv//5,(iv%5)+1,a,b))
 pi_=3.141592653589793;t2=0.6366197723675814;ct=[];hw=[1.0]*129;ap=[0.0]*129;gd=[1.0+0j]*256
 for k in range(129):
  w=pi_*k/128.0;z=1j**(w*t2);wt=w+2.0*_at(_AL*z.imag/(1.0-_AL*z.real))
  ct.append([2.0*(1j**(m*wt*t2)).real for m in range(1,_O+1)])
  fk=k*62.5;h_=0.992 if fk<=3000.0 else(0.76 if fk>=7200.0 else 0.992-0.232*(0.5-0.5*(1j**(2.0*(fk-3000.0)/4200.0)).real))
  hw[k]=h_;ap[k]=1.0-h_*h_
  if 0<k<128:u=k/128.0;zd=1j**(1.6*u*u*t2);gd[k]=zd;gd[256-k]=zd.conjugate()
 rv=[0]*256
 for i in range(256):
  r=0;x=i
  for _ in range(8):r=(r<<1)|(x&1);x>>=1
  rv[i]=r
 tf=[];ti=[];sz=2
 while sz<=256:hf=sz>>1;tf.append((sz,hf,[1j**(-4.0*k/sz) for k in range(hf)]));ti.append((sz,hf,[1j**(4.0*k/sz) for k in range(hf)]));sz<<=1
 sw=[(1j**((n+0.5)/128.0)).imag for n in range(256)]
 return c2p,cb1,cb2,trj,et,ed,pex,prm,ct,hw,ap,gd,rv,tf,ti,sw
_ST=None
def _st():
 global _ST
 if _ST is None:_ST=_init()
 return _ST
def _fft(b,rv,tw):
 a=[b[r] for r in rv]
 for sz,hf,w in tw:
  for i in range(0,256,sz):
   for k in range(hf):u=a[i+k];v=a[i+k+hf]*w[k];a[i+k]=u+v;a[i+k+hf]=u-v
 return a
def _ir(b,rv,ti):
 return [x.real/256.0 for x in _fft(b,rv,ti)]
_DG='零一二三四五六七八九';_M1=chr(1)
_ED=('zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen')
_ET=('','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety')
def _iz(s):
 if not s:return ''
 if len(s)>=6 or(len(s)>1 and s[0]=='0'):return ''.join(_DG[ord(c)-48] for c in s)
 n=int(s)
 if n==0:return '零'
 if n<10:return _DG[n]
 if n<20:return '十'+('' if n==10 else _DG[n%10])
 if n<100:return _DG[n//10]+'十'+('' if n%10==0 else _DG[n%10])
 o=[];r=n;zf=0
 for u,sy in((100000000,'亿'),(10000,'万'),(1000,'千'),(100,'百'),(10,'十'),(1,'')):
  d=r//u;r%=u
  if d:
   if zf and o:o.append('零')
   zf=0
   o.append('十' if(u==10 and d==1 and not o) else((_iz(str(d))+sy) if u>=10000 else(_DG[d]+sy)))
  elif o and u>1:zf=1
 return ''.join(o)
def _ie(s):
 if not s:return ''
 if len(s)>=5 or(len(s)>1 and s[0]=='0'):return ' '.join(_ED[ord(c)-48] for c in s)
 n=int(s)
 if n<20:return _ED[n]
 if n<100:return _ET[n//10]+(' '+_ED[n%10] if n%10 else '')
 if n<1000:return _ED[n//100]+' hundred'+(' '+_ie(str(n%100)) if n%100 else '')
 return _ie(str(n//1000))+' thousand'+(' '+_ie(str(n%1000)) if n%1000 else '')
def _nt(t):
 t=''.join(chr(ord(c)-0xFEE0) if(0xFF10<=ord(c)<=0xFF19 or 0xFF21<=ord(c)<=0xFF3A or 0xFF41<=ord(c)<=0xFF5A) else c for c in t)
 en=(not any('\u4e00'<=c<='\u9fff' for c in t)) and any(c.isascii() and c.isalpha() for c in t)
 o=[];i=0;L=len(t)
 while i<L:
  c=t[i];ng=(c=='-' and i+1<L and '0'<=t[i+1]<='9' and(i==0 or not(t[i-1].isascii() and t[i-1].isalnum())))
  if ng or '0'<=c<='9':
   if ng:i+=1
   j=i
   while j<L and '0'<=t[j]<='9':j+=1
   ns=t[i:j];ds=''
   if j+1<L and t[j]=='.' and '0'<=t[j+1]<='9':
    k=j+1
    while k<L and '0'<=t[k]<='9':k+=1
    ds=t[j+1:k];j=k
   if en:
    w=('minus ' if ng else '')+_ie(ns)+(' point '+' '.join(_ED[ord(x)-48] for x in ds) if ds else '')
    if j<L and t[j]=='%':w+=' percent';j+=1
    o.append(' '+w+' ')
   elif j<L and t[j]=='%':o.append(('负' if ng else '')+'百分之'+_iz(ns)+('点'+''.join(_DG[ord(x)-48]+_M1 for x in ds) if ds else ''));j+=1
   elif not ng and not ds and j<L and t[j]=='年' and len(ns)==4 and ns[0] in '12':o.append(''.join(_DG[ord(x)-48]+_M1 for x in ns))
   elif ds:o.append(('负' if ng else '')+_iz(ns)+'点'+''.join(_DG[ord(x)-48]+_M1 for x in ds))
   elif not ng and(len(ns)>=6 or(len(ns)>1 and ns[0]=='0')):o.append(''.join(_DG[ord(x)-48]+_M1 for x in ns))
   else:o.append(('负' if ng else '')+_iz(ns))
   i=j
  else:o.append(c);i+=1
 return ''.join(o)
_UP=('re','de','pre','pro','con','com','dis','mis','ex','en','em','be','un','in','im','sub','per','trans','ab','ad','ob')
_HG=('get','giv','girl','gift','git','gig','gill','gear','gees','gild','girt','gidd')
_SF=(('ation',(8,27,15,34),1),('ition',(9,27,15,34),1),('ution',(14,27,15,34),1),('tion',(27,15,34),1),('sion',(32,15,34),1),('cious',(27,15,26),1),('tious',(27,15,26),1),('ture',(22,7),0),('sure',(32,7),0),('ment',(33,15,34,17),0),('ness',(34,15,26),0),('less',(36,15,26),0),('able',(15,19,15,37),0),('ible',(15,19,15,37),0),('iful',(9,24,15,37),0),('ful',(24,13,37),0),('ous',(15,26),0),('ive',(9,29),0),('ence',(15,34,26),0),('ance',(15,34,26),0),('ent',(15,34,17),0),('ant',(15,34,17),0),('age',(9,23),0),('ing',(9,35),0),('ize',(5,31),0),('ise',(5,31),0),('ism',(9,31,15,33),0),('ist',(9,26,17),0),('ity',(9,17,10),1),('ial',(10,15,37),1),('ian',(10,15,34),1),('ic',(9,18),1),('ly',(36,10),0))
_D2={'sh':(27,),'ch':(22,),'th':(25,),'ph':(24,),'ck':(18,),'ng':(35,),'nk':(35,18),'qu':(18,39),'ee':(10,),'ai':(8,),'ay':(8,),'oi':(12,),'oy':(12,),'ou':(4,),'au':(3,),'aw':(3,),'oa':(11,),'oe':(11,),'ui':(14,),'ue':(14,)}
_CM={'p':16,'t':17,'k':18,'b':19,'d':20,'g':21,'f':24,'v':29,'s':26,'z':31,'m':33,'n':34,'r':38,'w':39,'j':23,'h':28,'q':18}
_VS={'a':1,'e':6,'i':9,'y':9,'o':0,'u':2}
def _ph(wd):
 w=''.join(c for c in wd.lower() if 'a'<=c<='z')
 if not w:return []
 tl=[];pl=[];ps=0;st=w
 if len(st)>=5 and st.endswith(('tions','sions','ments','tures','sures','ables','ibles','isms','ists','ages','ives','ings','ers','ors')):
  b=st[:-1];pl=[26] if b[-1] in 'ptkf' else[31];st=b
 for sf,sp,p_ in _SF:
  if len(st)>len(sf)+(3 if sf in('age','ent','ant') else 2) and st.endswith(sf):
   cd=st[:-len(sf)]
   if any(c in 'aeiouy' for c in cd):
    if sf=='sion' and cd[-1] not in 'aeiouy':sp=(27,15,34)
    if sf=='ing' and len(cd)>=3 and cd[-1] not in 'aeiouywx' and cd[-2] in 'aeiou' and cd[-3] not in 'aeiou':cd+='e'
    st=cd;tl=list(sp);ps=p_;break
 if not tl:
  if len(st)>=5 and st.endswith('ed') and any(c in 'aeiouy' for c in st[:-2]):
   b=st[:-2];tl=[9,20] if b[-1] in 'td' else([17] if(b[-1] in 'pkfsx' or b.endswith(('sh','ch'))) else[20])
   if len(b)>=3 and b[-1] not in 'aeiouywx' and b[-2] in 'aeiou' and b[-3] not in 'aeiou':b+='e'
   st=b
  elif not pl and((len(st)>=4 and st.endswith('es') and st[-3] in 'sxz') or(len(st)>=5 and st.endswith(('shes','ches')))):st=st[:-2];tl=[9,31]
  elif not pl and len(st)>=4 and st.endswith('s') and st[-2] not in 'suiy':b=st[:-1];tl=[26] if(b[-1] in 'ptkf' or b.endswith(('ph','th'))) else[31];st=b
 tl+=pl
 sn=len(st);se=(sn>=3 and st[-1]=='e' and st[-2] not in 'aeiouy' and not(st[-2]=='l' and st[-3] not in 'aeiouyl') and any(c in 'aeiouy' for c in st[:-1]))
 ph=[];i=0
 while i<sn:
  rm=st[i:];c=st[i];n1=st[i+1] if i+1<sn else '';n2=st[i+2] if i+2<sn else '';n3=st[i+3] if i+3<sn else '';pv=st[i-1] if i>0 else '';hv=any(x in 'aeiouy' for x in st[:i])
  if se and i==sn-1:i+=1;continue
  if rm=='le' and i>=2 and pv not in 'aeiouyl':ph.extend((15,37));i+=2;continue
  if rm=='sm' and i>=2 and hv:ph.extend((31,15,33));i+=2;continue
  if rm in('al','el') and i>=3 and hv and(rm=='al' or pv not in 'aeiouy'):ph.extend((15,37));i+=2;continue
  if rm=='on' and i>=3 and hv and pv not in 'aeiouy':ph.extend((15,34));i+=2;continue
  if rm.startswith('ough'):ph.append(3);i+=4;continue
  if rm.startswith('eigh'):ph.append(8);i+=4;continue
  if rm.startswith('igh'):ph.append(5);i+=3;continue
  if rm.startswith('tch'):ph.append(22);i+=3;continue
  if rm.startswith('dge'):ph.append(23);i+=3;continue
  if rm.startswith('sch'):ph.extend((26,18));i+=3;continue
  if rm.startswith('air') or(rm.startswith('are') and i+3==sn):ph.extend((6,38));i+=3;continue
  if(rm.startswith('ear') and i+3==sn) or rm.startswith('eer'):ph.extend((9,38));i+=3;continue
  if rm.startswith('ore') and i+3==sn:ph.extend((3,38));i+=3;continue
  if rm.startswith('ire') and i+3==sn:ph.extend((5,7));i+=3;continue
  if rm.startswith('ure') and i+3==sn:ph.extend((40,13,38) if(pv and pv in 'pbfvmckh') else(13,38));i+=3;continue
  if rm.startswith('all') and(i+3==sn or st[i+3] not in 'aeiouy'):ph.extend((3,37));i+=3;continue
  if rm.startswith('wor') and(i+3==sn or st[i+3] not in 'aeiouy'):ph.extend((39,7));i+=3;continue
  dg=st[i:i+2]
  if dg in _D2:ph.extend(_D2[dg]);i+=2;continue
  if dg=='wh':ph.append(28 if n2=='o' else 39);i+=2;continue
  if dg=='kn' and i==0:ph.append(34);i+=2;continue
  if dg=='wr' and i==0:ph.append(38);i+=2;continue
  if dg=='gn' and(i==0 or i+2==sn):ph.append(34);i+=2;continue
  if dg=='mb' and i+2==sn:ph.append(33);i+=2;continue
  if dg=='gh':
   if i==0:ph.append(21)
   i+=2;continue
  if dg=='sc' and n2 and n2 in 'eiy':ph.append(26);i+=2;continue
  if dg=='dg' and n2 and n2 in 'eiy':ph.append(23);i+=2;continue
  if dg=='ea':
   if n2=='r' and i+3<sn and st[i+3] not in 'aeiouy':ph.append(7);i+=3;continue
   ph.append(6 if(n2=='d' and(i+3==sn or st[i+3] not in 'aeiouy')) else 10);i+=2;continue
  if dg=='oo':ph.append(13 if(n2 and n2 in 'kd') else 14);i+=2;continue
  if dg=='ow':ph.append(11 if(i+2==sn and hv) else 4);i+=2;continue
  if dg=='ie':ph.append(5 if(i+2==sn and sn<=3) else 10);i+=2;continue
  if dg in('ei','ey'):ph.append(10 if(i+2==sn and sn>=4) else 8);i+=2;continue
  if dg in('eu','ew'):ph.extend((40,14) if((pv and pv in 'pbfvmckh') or i==0) else(14,));i+=2;continue
  if dg=='ar':
   ph.extend((6,38) if(i+2<sn and st[i+2] in 'aeiouy' and not(se and i+2==sn-1)) else((3,38) if pv=='w' else(0,38)));i+=2;continue
  if dg=='or':ph.extend((7,) if(i+2==sn and hv) else(3,38));i+=2;continue
  if dg in('er','ir','ur'):
   ph.extend(({'e':6,'i':9,'u':13}[c],38) if(i+2<sn and st[i+2] in 'aeiouy' and not(se and i+2==sn-1)) else(7,));i+=2;continue
  if n1 and c==n1 and c not in 'aeiouy':i+=1;continue
  if c in 'aeiouy':
   if c=='y' and(i==0 or(n1 and n1 in 'aeiou')):ph.append(40);i+=1;continue
   if c in 'yi' and i==sn-1:ph.append(10 if hv else 5);i+=1;continue
   if c=='o' and i==sn-1:ph.append(11);i+=1;continue
   if c=='a' and i==sn-1 and hv:ph.append(15);i+=1;continue
   me=se and i==sn-3 and bool(n1) and n1 not in 'aeiouy'
   op=(bool(n1) and n1 not in 'aeiouy' and n1!='x' and bool(n2) and n2 in 'aeiouy') or(st[i+1:i+3] in('th','sh','ch','ph') and bool(n3) and n3 in 'aeiouy') or i==sn-1
   if c=='a' and n1=='l' and(i+2==sn or(n2 and n2 not in 'aeiouy')):ph.append(3);i+=1;continue
   if c=='a' and pv and pv in 'wu' and not me and not op:ph.append(0);i+=1;continue
   if me or(op and i<=2 and sn<=7):
    if c=='a':ph.append(8)
    elif c=='e':ph.append(10)
    elif c in 'iy':ph.append(5)
    elif c=='o':ph.append(11)
    else:ph.extend((40,14) if((pv and pv in 'pbfvmckh') or i==0) else(14,))
   else:ph.append(_VS[c])
   i+=1;continue
  if c=='c':ph.append(26 if(n1 and n1 in 'eiy') else 18)
  elif c=='g':ph.append(23 if(n1 and n1 in 'eiy' and not(any(st[i:].startswith(h) for h in _HG) or(i>0 and st[i:i+3]=='gin' and pv not in 'aeiouy'))) else 21)
  elif c=='x':ph.extend((31,) if i==0 else(18,26))
  elif c=='l':ph.append(37 if(i+1==sn or(n1 and n1 not in 'aeiouy')) else 36)
  elif c in _CM:ph.append(_CM[c])
  i+=1
 ph.extend(tl);cl=[]
 for p in ph:
  if cl and cl[-1]==p and p not in _EV:continue
  cl.append(p)
 vi=[k for k,p in enumerate(cl) if p in _EV]
 if not vi:return [(p,0) for p in cl]
 ns=len(vi)
 if ns==1:ss=0
 elif ps:ss=max(0,ns-2)
 else:
  ss=0
  for pr in _UP:
   if w.startswith(pr) and len(w)>=len(pr)+3:ss=1;break
  if ss>=ns:ss=0
 o=[];vp=0;nc=len(cl)
 for ic,p in enumerate(cl):
  if p in _EV:
   s=1 if vp==ss else 0;np_=cl[ic+1] if ic+1<nc else -1
   if s==0 and p in(0,1,2,6) and vp>0 and np_ in(-1,26,33,34,36,37,38):p=15
   elif s==1 and p==15:p=2
   o.append((p,s));vp+=1
  else:o.append((p,0))
 return o
def _lm(w,ed):
 if w in ed:return ed[w]
 n=len(w)
 if n>=4 and w.endswith('es'):
  for r in(w[:-2],w[:-1]):
   if r in ed:b=ed[r];l=b[-1][0];return b+([(9,0),(31,0)] if l in(26,31,27,32,22,23) else([(26,0)] if l in(16,17,18,24,25) else[(31,0)]))
 if n>=3 and w.endswith('s') and not w.endswith('ss') and w[:-1] in ed:
  b=ed[w[:-1]];l=b[-1][0];return b+([(9,0),(31,0)] if l in(26,31,27,32,22,23) else([(26,0)] if l in(16,17,18,24,25) else[(31,0)]))
 if n>=5 and w.endswith('ed'):
  cs=[w[:-2],w[:-1]]+([w[:-3]] if(n>=6 and w[-3]==w[-4]) else [])
  for r in cs:
   if r in ed:b=ed[r];l=b[-1][0];return b+([(9,0),(20,0)] if l in(17,20) else([(17,0)] if l in(16,18,24,25,26,27,22) else[(20,0)]))
 if n>=5 and w.endswith('ing'):
  cs=[w[:-3],w[:-3]+'e']+([w[:-4]] if(n>=6 and w[-4]==w[-5]) else [])
  for r in cs:
   if r in ed:return ed[r]+[(9,0),(35,0)]
 if n>=5 and w.endswith('er'):
  cs=[w[:-2],w[:-1]]+([w[:-3]] if(n>=6 and w[-3]==w[-4]) else [])
  for r in cs:
   if r in ed:return ed[r]+[(7,0)]
 if n>=5 and w.endswith('ly') and w[:-2] in ed:return ed[w[:-2]]+[(36,0),(10,0)]
 if n>=7:
  bl='pre pro con com dis mis non sub per for her his the and not but are was has had can did all one two who how why any its our you may own use'.split()
  br='ing ion est ess ers ies ied ish ism ist ity ive ous ful ary ory ate ent ant age able all and are can did for had has her him his its not one our own the was who you'.split()
  bt=None
  for k in range(3,n-2):
   l,r=w[:k],w[k:]
   if l in ed and r in ed and l not in bl and r not in br and not(len(l)==3 and len(r)==3):
    sc=min(len(l),len(r))
    if bt is None or sc>bt[0]:bt=(sc,ed[l]+[(p,0) for p,_ in ed[r]])
  if bt is not None:return bt[1]
 return None
def _eg(tok,ed):
 if tok in _UN:return list(_UN[tok])
 lf=tok.lower()
 if lf in _UN and len(tok)<=4:return list(_UN[lf])
 pts=[];s=0;n=len(tok)
 for i in range(1,n):
  if(tok[i-1].islower() and tok[i].isupper()) or(tok[i-1].isupper() and tok[i].isupper() and i+1<n and tok[i+1].islower()):pts.append(tok[s:i]);s=i
 pts.append(tok[s:]);gs=[]
 for si,sw in enumerate(pts):
  lw=sw.lower();nv=not any(c in 'aeiouy' for c in lw)
  if(sw.isupper() and(len(sw)<=4 or nv)) or nv or(len(sw)==1 and lw!='a'):
   for c in lw:
    if c in _EL:gs.append((_EL[c],1))
  else:
   pr=_lm(lw,ed) or _ph(lw)
   if pr:gs.append((pr,2 if si>0 else 0))
 return gs
def _rz(cs,c2p,pex,prm):
 n=len(cs);rs=''.join(x[0] for x in cs);sq=[None]*n;i=0
 while i<n:
  h=0
  for wl in(4,3,2):
   if i+wl<=n and rs[i:i+wl] in pex:
    vs=pex[rs[i:i+wl]]
    for k in range(wl):sq[i+k]=[vs[k][0],vs[k][1],cs[i+k][0],cs[i+k][1]]
    i+=wl;h=1;break
  if not h:i+=1
 for i in range(n):
  if sq[i] is not None:continue
  c,ns=cs[i];sd,tn=c2p[c];pc=cs[i-1][0] if i>0 else '';nc=cs[i+1][0] if i+1<n else ''
  if c=='地':
   if pc in _DP or nc in _DS:sd,tn=_SI,4
   elif(i>=2 and cs[i-1][0]==cs[i-2][0]) or(i>0 and nc!=''):sd,tn=_SD,5
  elif c=='得':
   if pc in _IP or nc in _IS:sd,tn=_SE3,3
   elif pc in _EP or nc in _ES:sd,tn=_SD,5
  elif c=='儿' and i>0 and pc not in '女少幼孤男小婴胎宠':sd,tn=_SR2,5
  elif c in prm:
   for a,t_,p_,s_ in prm[c]:
    if(pc and pc in p_) or(nc and nc in s_):sd,tn=a,t_;break
  sq[i]=[sd,tn,c,ns]
 for i in range(n):
  sd,tn,c,ns=sq[i]
  if ns:continue
  if c=='一' and sd==_SY and tn==1:
   pc=sq[i-1][2] if i>0 else ''
   if i+1<n and(not pc or pc not in '第初零一二三四五六七八九'):
    nt=sq[i+1][1];nc=sq[i+1][2]
    if nt==4 or nc in '个下会':sq[i][1]=2
    elif nt in(1,2,3):sq[i][1]=4
  elif c=='不' and sd==_SB and tn==4 and i+1<n and sq[i+1][1]==4:sq[i][1]=2
 i=0
 while i<n:
  if sq[i][1]==3:
   j=i
   while j<n and sq[j][1]==3:j+=1
   if j-i>=2:
    for k in range(i,j-1):sq[k][1]=2
   i=j
  else:i+=1
 for i in range(n-1):
  if sq[i][1]==3 and sq[i+1][1]!=3:sq[i][1]=6
 return sq
def _cl(t,c2p,ed,pex,prm):
 nm=_nt(t);cls=[];cu=[];zb=[];i=0;L=len(nm)
 def fz():
  if zb:cu.append(('Z',_rz(zb,c2p,pex,prm)));zb.clear()
 while i<L:
  c=nm[i]
  if c==_M1:i+=1;continue
  ns=(i+1<L and nm[i+1]==_M1)
  if c in '，、；：,:;':
   fz()
   if cu:cls.append((cu,16,0));cu=[]
  elif c in '。！!':
   fz()
   if cu:cls.append((cu,28,0));cu=[]
  elif c in '？?':
   fz()
   if cu:cls.append((cu,28,1));cu=[]
  elif c in c2p:zb.append((c,ns))
  elif c.isascii() and c.isalpha():
   fz();j=i
   while j<L and nm[j].isascii() and nm[j].isalpha():j+=1
   for ph,il in _eg(nm[i:j],ed):
    if ph:cu.append(('E',(ph,il)))
   i=j;continue
  i+=1
 fz()
 if cu:cls.append((cu,0,0))
 return cls
def _f0(t,u,pt):
 if t==1:return 264.0-4.0*u
 if t==2:return 184.0+76.0*(u*u*0.35+u*0.65)
 if t==3:return(192.0-50.0*(u/0.55)) if u<0.55 else(142.0+46.0*((u-0.55)/0.45))
 if t==6:return 182.0-38.0*u
 if t==4:return 276.0-118.0*u
 return(222.0-16.0*u) if pt in(3,6) else((172.0-18.0*u) if pt==4 else 196.0-20.0*u)
def _mp(mc,ct,hw,gd,rv,tf,ti):
 E=2.718281828459045;lh=[0.0]*256
 for k in range(129):
  r=ct[k];s=0.0
  for d in range(_O):s+=mc[d]*r[d]
  s=7.5 if s>7.5 else(-7.5 if s<-7.5 else s);lh[k]=s
  if 0<k<128:lh[256-k]=s
 cp=_ir([complex(x,0.0) for x in lh],rv,ti);cm=[0j]*256;cm[0]=complex(cp[0],0.0);cm[128]=complex(cp[128],0.0)
 for k in range(1,128):cm[k]=complex(2.0*cp[k],0.0)
 C=_fft(cm,rv,tf);t2=0.6366197723675814;H=[0j]*256;mg=[0.0]*129;me=0.0
 for k in range(256):
  z=C[k];r=7.5 if z.real>7.5 else(-7.5 if z.real<-7.5 else z.real);m=E**r;kk=k if k<=128 else 256-k
  if k<=128:mg[k]=m;me+=m*m*(1.0 if(k==0 or k==128) else 2.0)
  H[k]=(m*hw[kk])*(1j**(z.imag*t2))*gd[k]
 h=_ir(H,rv,ti);en=sum(x*x for x in h);iv=1.0/((en**0.5)+1e-9)
 return [x*iv for x in h],mg,(me/65536.0)**0.5
def _wav(s):
 n=len(s);pm=bytearray(n*2);pk=0.0;k=32 if n>64 else n//2
 for i in range(k):w=i/float(k);s[i]*=w;s[n-1-i]*=w
 for x in s:
  ax=-x if x<0.0 else x
  if ax>pk:pk=ax
 sc=(29000.0/pk) if pk>0.9 else 32000.0
 for i,x in enumerate(s):
  v=int(x*sc);v=32767 if v>32767 else(-32768 if v<-32768 else v)
  pm[2*i:2*i+2]=v.to_bytes(2,'little',signed=True)
 ds=len(pm);hd=bytearray(b'RIFF')
 hd.extend((36+ds).to_bytes(4,'little'));hd.extend(b'WAVEfmt ');hd.extend((16).to_bytes(4,'little'))
 hd.extend((1).to_bytes(2,'little'));hd.extend((1).to_bytes(2,'little'));hd.extend(_SR.to_bytes(4,'little'))
 hd.extend((_SR*2).to_bytes(4,'little'));hd.extend((2).to_bytes(2,'little'));hd.extend((16).to_bytes(2,'little'))
 hd.extend(b'data');hd.extend(ds.to_bytes(4,'little'))
 return bytes(hd)+bytes(pm)
def synthesize(text):
 """Synthesize Mandarin Chinese and English bilingual text into 16 kHz 16-bit mono PCM WAV bytes."""
 c2p,cb1,cb2,trj,et,ed,pex,prm,ct,hw,ap,gd,rv,tf,ti,sw=_st()
 if not isinstance(text,str):text=str(text)
 cls=_cl(text,c2p,ed,pex,prm)
 if not cls:return _wav([0.0]*1600)
 vd={1:17,2:18,3:20,6:17,4:15,5:10};fs=[];zm=[0.0]*_O
 for _ in range(5):fs.append((zm,0.0,0.0,220.0))
 for its,pa,iq in cls:
  pz=0;pe=0
  for kd,pl in its:
   if kd=='Z':
    if pe:
     for _ in range(10):fs.append((zm,0.0,0.0,210.0))
    nc_=len(pl);pt=1
    for ix,(sd,tn,c,_) in enumerate(pl):
     cl_,cq,nc,st=trj[sd];ncs=min(10,nc if cq>0 else 0);nv=vd.get(tn,17)
     if tn==5 and ncs>4:ncs=int(ncs*0.7)
     if nc_>1 and ix==nc_-1 and tn!=5:nv=int(nv*1.15)
     dc=1.0 if nc_<=1 else(1.03-0.10*(ix/(nc_-1.0)));ql=1.14 if(iq and ix==nc_-1) else 1.0
     no=max(8,ncs+nv);sf=[]
     for i in range(no):
      if ncs>0 and i<ncs:ps=(i/float(ncs))*cq;uf=0.0
      else:uf=(i-ncs)/max(1.0,nv-1.0);ps=cq+uf*((_NF-1)-cq)
      i0=int(ps)
      if i0>=_NF-1:i0=i1=_NF-1;fr=0.0
      else:i1=i0+1;fr=ps-i0
      a1,a2,v0,e0=st[i0];b1,b2,v1,e1=st[i1];m0a,m0b=cb1[a1],cb2[a2];m1a,m1b=cb1[b1],cb2[b2];w0=1.0-fr
      mc=[(m0a[d]+m0b[d])*w0+(m1a[d]+m1b[d])*fr for d in range(_O)]
      sf.append((mc,v0*w0+v1*fr,(e0*w0+e1*fr)*(0.78 if tn==5 else 1.0),_f0(tn,uf,pt)*dc*(1.0+(ql-1.0)*uf)))
     if pz and len(fs)>=2:
      if cl_==0:pm,pv,pe_,pf=fs[-1];sm,sv,se_,sf_=sf[0];fs[-1]=([0.5*(pm[d]+sm[d]) for d in range(_O)],0.5*(pv+sv),0.5*(pe_+se_),0.5*(pf+sf_))
      elif cl_ in(1,2):fs.append((zm,0.0,0.0,200.0));fs.append((zm,0.0,0.0,200.0))
     fs.extend(sf);pt=tn;pz=1;pe=0
   else:
    ph,il=pl
    if pz:
     for _ in range(10):fs.append((zm,0.0,0.0,210.0))
    elif pe:
     for _ in range(6 if il==1 else(1 if il==2 else 4)):fs.append((zm,0.0,0.0,205.0))
    np_=len(ph);wf=[];pp=-1;pc=-1;fc=et[ph[0][0]][0]
    for ix,(pid,st) in enumerate(ph):
     pcl,efr=et[pid];fn=(ix==np_-1);npi=ph[ix+1][0] if not fn else -1;nst=ph[ix+1][1] if not fn else 0;ncl=et[npi][0] if npi>=0 else -1;dg=0
     if ix>0 and pcl in(1,2,3):
      for _ in range(2 if(pcl!=1 or pp==26) else 4):wf.append((zm,0.0,0.0,200.0))
      dg=1
     if pcl==0:
      no=6 if pid==15 else((20 if st else 12) if pid in(4,5,8,11,12) else((17 if st else 9) if pid in(0,1,3,7,10,14) else(13 if st else 7)))
      if il==1:no=min(no,17)
      elif fn:no+=2
      elif ncl in(2,5,6,7) and ix+1==np_-1:no+=1
     elif pcl==1:no=4 if(pp==26 and ncl==0) else(4 if fn else(((7 if pid==16 else 8) if nst else 5) if ncl==0 else(6 if ncl==7 else 4)))
     elif pcl==2:no=4 if(fn or ncl not in(0,7)) else 5
     elif pcl==3:no=8 if ncl==0 else 7
     elif pcl==4:no=(10 if(fn or ncl==0) else 7) if pid in(26,27) else(6 if pid==28 else 8)
     elif pcl==5:no=8
     elif pcl==6:no=8 if fn else 7
     else:no=6 if(pid==37 and not fn) else(8 if(pid==37 or fn) else 6)
     pf_=[]
     for i in range(no):
      u=i/max(1.0,no-1.0);ps=u*(_EF-1);i0=int(ps)
      if i0>=_EF-1:i0=i1=_EF-1;fr=0.0
      else:i1=i0+1;fr=ps-i0
      m0,v0,e0=efr[i0];m1,v1,e1=efr[i1];w0=1.0-fr
      mc=[m0[d]*w0+m1[d]*fr for d in range(_O)];vv=v0*w0+v1*fr;ee=(e0*w0+e1*fr)*1.06
      if pid in(24,25) and i<2:ee*=(0.45+0.35*i)
      if fn and pcl in(1,2):ee*=(0.88-0.38*u)
      elif fn and pcl in(4,5,6,7) and u>0.7:ee*=(1.0-0.45*(u-0.7)/0.3)
      f0=((224.0+26.0*(4.0*u*(1.0-u))-14.0*u) if st else(192.0-14.0*u)) if pcl==0 else(208.0 if st else 192.0)
      if pcl==0 and fn and iq:f0*=(1.0+0.12*u)
      pf_.append((mc,vv,ee,f0))
     if wf and not dg and len(pf_)>=2:
      pm,pv,pe_,pf0=wf[-1]
      if pc>0 and pcl==0:
       for bi,bw in((0,0.32),(1,0.12)):cm,cv,ce,cf=pf_[bi];iw=1.0-bw;pf_[bi]=([pm[d]*bw+cm[d]*iw for d in range(_O)],cv,ce,cf)
       if pv>0.5:cm,cv,ce,cf=pf_[0];wf[-1]=([0.7*pm[d]+0.3*cm[d] for d in range(_O)],0.7*pv+0.3*cv,0.7*pe_+0.3*ce,0.7*pf0+0.3*cf)
      else:
       cm,cv,ce,cf=pf_[0];sv=((pv>0.5)==(cv>0.5))
       wf[-1]=([0.65*pm[d]+0.35*cm[d] for d in range(_O)],(0.65*pv+0.35*cv) if sv else pv,(0.7*pe_+0.3*ce) if sv else pe_,0.65*pf0+0.35*cf)
       pf_[0]=([0.35*pm[d]+0.65*cm[d] for d in range(_O)],(0.35*pv+0.65*cv) if sv else cv,(0.3*pe_+0.7*ce) if sv else ce,0.35*pf0+0.65*cf)
     wf.extend(pf_);pp=pid;pc=pcl
    if len(wf)>=2:
     if fc in(0,6,7):m0,v0,e0,f0=wf[0];wf[0]=(m0,v0,e0*0.72,f0)
     m1,v1,e1,f1=wf[-1];wf[-1]=(m1,v1,e1*0.65,f1)
    fs.extend(wf);pe=1;pz=0
  for _ in range(pa):fs.append((zm,0.0,0.0,220.0))
 for _ in range(7):fs.append((zm,0.0,0.0,220.0))
 nf=len(fs);f0s=[f[3] for f in fs]
 for fi in range(1,nf-1):
  if fs[fi][1]>0.35 and fs[fi-1][1]>0.35 and fs[fi+1][1]>0.35 and fs[fi][2]>0.02:f0s[fi]=0.25*fs[fi-1][3]+0.5*fs[fi][3]+0.25*fs[fi+1][3]
 o=[0.0]*(nf*_H+_N);rg=0x12345678;pt_=0.0
 for fi in range(nf):
  mc,v,e,_=fs[fi];f0=f0s[fi];ts=fi*_H;te=ts+_H
  if e<0.003:
   if pt_<te:pt_=float(te)
   continue
  h,mg,mr=_mp(mc,ct,hw,gd,rv,tf,ti)
  if v>0.08:
   pd=_SR/max(80.0,f0)
   if pt_<ts:pt_=float(ts)
   gv=e*(v**0.5)*(pd**0.5)*0.34;fd=(fi==0 or fs[fi-1][2]<0.005)
   while pt_<te:
    ip=int(pt_);fr=pt_-ip;w1=gv*(1.0-fr);w2=gv*fr
    for j in range(180):hj=h[j]*(j/12.0 if(fd and j<12) else 1.0);o[ip+j]+=hj*w1;o[ip+j+1]+=hj*w2
    fd=0;pt_+=pd
  else:
   if pt_<te:pt_=float(te)
  nv=1.0-v;ns_=[0j]*256;ns_[0]=complex(mg[0]*((nv+v*ap[0])**0.5),0.0);ns_[128]=complex(mg[128]*((nv+v*ap[128])**0.5),0.0)
  for k in range(1,128):
   rg^=(rg<<13)&0xFFFFFFFF;rg^=(rg>>17);rg^=(rg<<5)&0xFFFFFFFF
   z=mg[k]*((nv+v*ap[k])**0.5)*(1j**((rg&0xFFFF)*(4.0/65536.0)));ns_[k]=z;ns_[256-k]=z.conjugate()
  nh=_ir(ns_,rv,ti);nsc=(e*0.42)/(mr+1e-9)
  for j in range(256):o[ts+j]+=nh[j]*sw[j]*nsc
 return _wav(o)
def tts_to_file(text,out_path):
 """Synthesize Mandarin Chinese and English text and write 16 kHz 16-bit mono PCM WAV to out_path."""
 with open(out_path,'wb') as f:f.write(synthesize(text))
if __name__=='__main__':
 try:ln=input().strip()
 except EOFError:ln=''
 if ln:
  p='out.wav'
  if '\t' in ln:p,ln=ln.split('\t',1)
  tts_to_file(ln,p);print('Wrote',p)
 else:print('Usage: echo "你好世界 Hello" | python3 zh_tts.py  (or "out.wav\t你好世界 Hello")')
