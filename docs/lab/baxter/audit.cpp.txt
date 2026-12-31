// Additional calls for the inspector and the independent path check.
// Compiled after the complete solver in the same translation unit.
#include <cstring>
extern "C" void balls(const float *joints, float *xyzw) {
    Robot::ConfigurationBlock<1> x;
    for(int j=0;j<DIM;++j) x[j]=joints[j];
    Robot::Spheres<1> s;
    Robot::sphere_fk<1>(x,s);
    for(int i=0;i<int(Robot::n_spheres);++i) {
        *xyzw++=s.x[{i,0}];
        *xyzw++=s.y[{i,0}];
        *xyzw++=s.z[{i,0}];
        *xyzw++=s.r[{i,0}];
    }
}
// Return the first rejected configuration. Include both ends of each
// segment. Check the sample interval of 1/320 in joint space in double.
extern "C" int audit(const float *p, int count, const float *boxes, int n,
                     const float *ends, double *report, float *hit) {
    const auto world=scene(boxes,n);
    std::fill_n(report,6,0.);
    if(count<2) return 0;
    double eps=0;
    for(int i=0;i<count;i++) for(int j=0;j<DIM;j++) {
        const double q=p[i*DIM+j];
        if(!std::isfinite(q)) return -4;
        eps=std::max({eps,Robot::s_a[j]-q,q-(Robot::s_a[j]+Robot::s_m[j])});
    }
    report[4]=eps;
    if(eps>1.e-6)return -2;
    for(int j=0;j<DIM;j++){
        report[5]=std::max({report[5],std::abs(double(p[j])-ends[j]),
                      std::abs(double(p[(count-1)*DIM+j])-ends[DIM+j])});
    }
    if(report[5]>1.e-6)return -3;
    for(int i=0;i<count-1;i++){
        const float *a=p+i*DIM,*b=a+DIM;
        double delta[DIM],d=0;
        for(int j=0;j<DIM;j++){
            delta[j]=double(b[j])-a[j];d+=delta[j]*delta[j];
        }
        d=std::sqrt(d);
        const int num=std::max(1,int(std::ceil(320.*d)));
        for(int k=0;k<=num;k++){
            const double t=double(k)/num;
            Robot::ConfigurationBuffer q{};
            for(int j=0;j<DIM;j++)q[j]=float(a[j]+delta[j]*t);
            auto v=read_q(q.data());
            ++report[0];
            if(!edge(v,v,world)){
                report[2]=i;
                report[3]=t;
                std::copy_n(q.data(),DIM,hit);
                return -1;
            }
        }
        report[1]+=d;
    }
    return 1;
}
