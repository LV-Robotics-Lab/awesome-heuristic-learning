/* Numerical check for azimuth.h. Feed synthetic ratios, independent of all robot
 * files, to the host math library. The coarse grid picks coefficients for the
 * reduced arctangent. See README.md for provenance and scope.
 *
 * Compile with -O3 -ffp-contract=off -fno-fast-math and -I ../mj36.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#define __real_cos cos
#define __real_sin sin
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wunknown-attributes"
#include "trig.c"
#pragma clang diagnostic pop
#undef EXPORT
#define EXPORT(x)
#include "azimuth.h"

static const double co[] = {
    -1.7516722679922977e-18,-0.3333333333333223,0.19999999998870424,
    -0.14285713850874396,0.11111031328927991,-0.09083380671338483,0.07338328868674018
};
static uint64_t state=183672963;
static double sample(void) {
    state^=state<<13;
    state^=state>>7;
    state^=state<<17;
    return (double)(state>>11)*0x1p-53;
}

static int loss[8][20][11];

static int probe(double y,double x) {
    double target=atan2(y,x),h=y/x,l=fma(-h,x,y)/x;
    double ulp=nextafter(target,INFINITY)-target,z=h*h,z2=z*z,leading=z*co[1];
    double p=fma(z,fma(z,fma(z,co[6],co[5]),co[4]),co[3]);
    double a=fma(z2,fma(z,p,co[2]+7*0x1p-55),co[0]);
    pair r={h,l}, est=add(r,mul(r,add((pair){leading,0},(pair){a,0})));
    /* Only spend time on arguments near an output rounding boundary. */
    if(fabs(fabs((target-est.hi)-est.lo)-.5*ulp)>.05e-18*h)return 0;
    pair sum=add(r,mul(r,(pair){leading,0}));
    for(int i=3;i<11;i++)for(int j=-10;j<10;j++){
        double A=co[2]+i*0x1p-55,B=co[3]+j*0x1p-50;
        double q=fma(z,fma(z,fma(z,co[6],co[5]),co[4]),B);
        double v=fma(q,z,A),t[]={
            fma(z2,v,co[0]),z2*v+co[0],fma(z,z*v,co[0]),z*(z*v)+co[0],
            fma(z2*z,q,fma(z2,A,co[0])),fma(z2*z,q,co[0])+z2*A,
            fma(z2,A,fma(z2*z,q,co[0])),fma(z,z*A,co[0])+z2*z*q,
            fma(z2,A,co[0])+z2*z*q,z2*v,z*(z*v)
        };
        for(int k=0;k<11;k++){
            pair minor=mul((pair){h,0},(pair){t[k],k>=9?co[0]:0});
            loss[i-3][j+10][k] += add(sum,minor).hi!=target;
        }
    }
    return 1;
}

int main(void) {
    int selected=0;
    for(int n=0;n<100000000;n++){
        double x=.5+.5*sample(), y=.125*sample()*x;
        selected+=probe(y,x);
    }
    int low=100000000,a=0,b=0,c=0;
    for(int i=0;i<8;i++)for(int j=0;j<20;j++)for(int k=0;k<11;k++){
        if(loss[i][j][k]<low){low=loss[i][j][k];a=i+3;b=j-10;c=k;}
    }
    printf("near %d / 100000000 best %d i %d j %d scheme %d\n",selected,low,a,b,c);
    /* Independent general-angle check in all four quadrants. */
    state=72982341;
    int different=0;
    double maxdiff=0;
    for(int i=0;i<10000000;i++) {
        double x=2*sample()-1,y=2*sample()-1;
        double error=fabs(azimuth(y,x)-atan2(y,x));
        different+=error!=0;
        maxdiff=fmax(maxdiff,error);
    }
    printf("different %d / 10000000 max %.17g rad\n",different,maxdiff);
    return 0;
}
