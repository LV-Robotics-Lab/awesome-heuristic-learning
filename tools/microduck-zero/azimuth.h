/* A portable atan2 for the Python orientation measurements.
 * Include after tools/mj36/trig.c for its compensated arithmetic.
 * Synthetic numerical test and coefficient selection in angle_probe.c.
 * Only the real arguments y,x are used. No test, gait or time index.
 */
static pair opposite(pair a) {return (pair){-a.hi,-a.lo};}

static double small_angle(pair offset, pair r) {
    const double z=r.hi*r.hi;
    const double c[]={
        -1.7516722679922977e-18, -0.3333333333333223,
        0.19999999998870424+7*0x1p-55, -0.14285713850874396-2*0x1p-50,
        0.11111031328927991, -0.09083380671338483, 0.07338328868674018
    };
    double p=c[6];
    for(int j=5;j>=3;--j)p=fma(p,z,c[j]);
    /* atan(h) = h*(1 + z*c1) + h*(c0 + z*z*c2 + z*z*z*p). */
    pair major=add((pair){1,0},(pair){c[1]*z,0});
    double minor=fma(z*z,c[2],fma(z*z*z,p,c[0]));
    pair tail=mul((pair){minor,0},(pair){r.hi,0});
    pair t=add(offset,add(mul(major,r),tail));
    return t.hi;
}

EXPORT(azimuth) double azimuth(double y, double x) {
    if(!isfinite(x)||!isfinite(y)||x==0||y==0)return atan2(y,x);
    int inverse=fabs(y)>fabs(x);
    pair a={inverse?fabs(x):fabs(y),0}, b={inverse?fabs(y):fabs(x),0};
    pair offset={0,0};
    static const pair angles[]={
        {0x1.fd5ba9aac2f6ep-4,-0x1.cd37686760c17p-59},
        {0x1.f5b75f92c80ddp-3,0x1.8ab6e3cf7afbdp-57},
        {0x1.dac670561bb4fp-2,0x1.a2b7f222f65e2p-56}
    };
    for(int i=2;i>=0;--i) {
        double c=(1<<i)*.125;
        if(a.hi/b.hi>=c) {
            pair next={a.hi-c*b.hi,0};
            b=add(b,mul((pair){c,0},a));
            a=next;
            offset=add(offset,angles[i]);
        }
    }
    /* Keep the uncorrected quotient in the high part during polynomial evaluation. */
    double q=a.hi/b.hi;
    pair residue=add(a,mul((pair){-q,0},b));
    pair corrected=renorm(q,residue.hi/b.hi);
    pair r={q,(corrected.hi-q)+corrected.lo};
    if(inverse)offset=add((pair){0x1.921fb54442d18p+0,0x1.1a62633145c07p-54},opposite(offset));
    if(x<0)offset=add((pair){0x1.921fb54442d18p+1,0x1.1a62633145c07p-53},opposite(offset));
    if(inverse!=(x<0))r=opposite(r);
    return copysign(small_angle(offset,r),y);
}
