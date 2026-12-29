// For Box2D positions in the two Gymnasium tasks. Coefficient values
// from glibc 2.39 sysdeps/ieee754/flt-32/s_sincosf_data.c.
inline void landRotation(float a,float& s,float& c){
    double angle=a;
    int q=int(__builtin_nearbyint(angle*0x1.45F306DC9C883p-1));
    double t=angle-q*0x1.921FB54442D18p0;
    double z=t*t, p=t*z, z2=z*z;
    float sn=(t+p*(-0x1.555545995a603p-3))+p*z*(0x1.1107605230bc4p-7-z*0x1.994eb3774cf24p-13);
    float cs=((1-z*0x1.ffffffd0c621cp-2)+z2*0x1.55553e1068f19p-5)+z2*z*(-0x1.6c087e89a359dp-10+z*0x1.99343027bf8c3p-16);
    s=q&1 ? cs : sn;
    c=q&1 ? -sn : cs;
    if(q&2){ s=-s; c=-c; }
}
