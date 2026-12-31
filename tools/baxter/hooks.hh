// Named C++ frames are pushed and popped by actual function entries and exits.
// Only report the frames reached by a solver call. Auditing also calls scene().
extern "C" __attribute__((import_module("env"),import_name("cycle")))
void cycle(int line, const float *data, int count, int label, double number,
           const int *stack, int depth);

namespace trace {
int stack[20], depth=0;
struct In {
    explicit In(int id) { stack[depth++]=id; }
    ~In() { --depth; }
};

void report(int line, const float *data=nullptr, int count=0, int label=0, double number=0) {
    if (depth && stack[0]==346) cycle(line,data,count,label,number,stack,depth);
}
void point(int line, const Q& a, int label=0, double value=0) {
    auto x=a.to_array();
    report(line,x.data(),1,label,value);
}
void edge(int line, const Q& a, const Q& b, int label=0, double value=0) {
    float x[28];
    std::copy_n(a.to_array().data(),14,x);
    std::copy_n(b.to_array().data(),14,x+14);
    report(line,x,2,label,value);
}
void path(int line, const Path& p, int label=0, double value=0) {
    std::vector<float> data(p.size()*14);
    int i=0;
    for(const auto& q:p) {
        std::copy_n(q.to_array().data(),14,data.data()+i);
        i+=14;
    }
    report(line,data.data(),int(p.size()),label,value);
}
}
