// Adapter for Heuristic-Mimic c419088 and the virtual-time driver only.
// See build.py for the generated extracts and NOTICE for upstream credits.
#include <algorithm>
#include <cstring>
#include <cstdint>
#include <cmath>
#include <memory>
#include <coroutine>
#include <utility>
#include "online/planner.h"

namespace rt {
struct Pair { uint32_t reference, plan; } latency;
struct Wire {
    alignas(8) uint8_t data[16 + 46 * 31 * sizeof(double)]{};
    int bytes = 0;
    int read(void* destination, int capacity) {
        if (!bytes) { errno = EAGAIN; return -1; }
        int count = bytes;
        bytes = 0;
        std::memcpy(destination, data, std::min(count, capacity));
        return count;
    }
} wire;

// Event numbers index the readable program in program.js. Mark the branch
// that actually ran, including the first hold and the stop condition.
struct Trace {
    struct Call {double op, a, b;};
    Call log[48];
    int count = 0;
    void add(int op, double a=0, double b=0) {
        if(count >= 48) std::abort();
        log[count++] = {double(op),a,b};
    }
} events;
}
#include "tracking.h"

namespace rt {
struct Sim final : IO {
    Packet sensor[2];
    int offset = 0;
    int64_t seq = 0;
    Command cmd{};
    Status read(Reading& reading) override {
        if(offset==2) return Status::empty;
        reading.seq = seq;
        reading.sent = .002*(seq++);
        reading.sensors = sensor[offset++];
        return Status::packet;
    }
    bool write(const Output& out) override {
        cmd = out.command;
        events.add(10,cmd.q[3],cmd.q[9]);
        return true;
    }
};

// A single browser worker executes the two virtual-time jobs in order.
// Each result can only be consumed after its own sampled release time.
struct Jobs {
    struct Result { double start; online::Trajectory plan; } result;
    Request input{};
    online::Planner planner;
    online::Planner::Window active, next;
    static constexpr int iterations = 2;
    bool pending = false, finished = false, stale_flag = false;
    double available = 0, available_at = 0;
    Jobs() : planner(mpc_limits(),2) {
        planner.reset();
        planner.cpu().enabled = false; // delays supplied by the official trace
    }
    bool failed() const { return false; }
    bool stale() const { return stale_flag; }
    bool busy(double t) const { return t+1e-9 < available_at; }
    Result* take(double t) {
        if(!pending || busy(t))return nullptr;
        pending = false;
        return &result;
    }
    bool submit(const State& state, const Reference& ref, double start, const Command&, const Command&) {
        result.start = input.start = start;
        input.state = state;
        ref.snapshot(input.window);
        events.add(11,start,state.time);
        if(!latency.plan || !latency.reference || pending) return false;
        if(active.x.empty()){
            planner.correct(input.window,start,active);
            events.add(12,start,0);
        } else {
            if(finished && start+1e-9>=available){
                std::swap(active,next);
                finished = false;
                events.add(13,active.time,start-active.time);
            }
            if(!finished && start-active.time >= online::Planner::REFERENCE_PERIOD-1e-6){
                planner.correct(input.window,start,next);
                available = start + latency.reference*1e-6;
                finished = true;
                events.add(14,start,available);
            }
        }
        if(start-active.time > .12+1e-9){
            stale_flag = true;
            return true;
        }
        auto& s=input.state;
        planner.sample(s.time,active);
        events.add(15,s.time,active.time);
        const bool complete = planner.optimize(Eigen::Map<const codemimic::Pose>(s.x),
              Eigen::Map<const online::Velocity>(s.v), s.time, result.plan, iterations);
        events.add(16,complete,iterations);
        return true;
    }
    bool await_plan(double t) {
        pending = true;
        available_at = t + latency.plan*1e-6;
        events.add(17,t,available_at);
        return true;
    }
};

// Only the adapter uses C++20. A suspended tick owns the live estimator,
// command and time, so a single step never executes the next operation.
struct Tick {
    struct promise_type;
    using Handle = std::coroutine_handle<promise_type>;
    struct promise_type {
        int line = 0;
        const char* reason = nullptr;
        Tick get_return_object(){ return Tick{Handle::from_promise(*this)}; }
        std::suspend_always initial_suspend() noexcept { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        std::suspend_always yield_value(int n) noexcept { line=n; return {}; }
        void return_value(const char* why) noexcept { reason=why; }
        void unhandled_exception(){ std::abort(); }
    };
    Handle h{};
    explicit Tick(Handle h) : h(h) {}
    Tick(Tick&& t) noexcept : h(std::exchange(t.h,{})) {}
    Tick(const Tick&) = delete;
    ~Tick(){ if (h) h.destroy(); }
};

struct Virtual {
    struct Settings { int stride=2; bool virtual_time=true; } options;
    Sim io;
    Reference reference{0};
    Estimator estimator;
    Tracking feedback;
    Jobs worker;
    Command previous{};
    int64_t i=0, last_slot=-1, quiet_since=-1;
    double last_plan=0,stop_wait=0;
    int submitted=0,applied=0;

    Tick run(){
        events.count = 0;
        if (!i) {
            if(!reference.start(true)) co_return "reference_start";
            events.add(0,46,reference.current()[2]);
            co_yield 3;
        }
        io.offset = i==0 ? 1 : 0;
        #include "tick.inc"
        ++i;
        co_return nullptr;
    }
};
static std::unique_ptr<Virtual> model;
static std::unique_ptr<Tick> frame;
#define EXPORT(label) extern "C" __attribute__((export_name(label)))
EXPORT("reset") void restart(){ frame.reset(); model.reset(new Virtual); }
EXPORT("stream") uint8_t* stream(){ return wire.data; }
EXPORT("packets") Packet* packets(){ return model->io.sensor; }
EXPORT("motors") Command* motors(){ return &model->io.cmd; }
EXPORT("tick") int step(int bytes, uint32_t reference_us, uint32_t plan_us){
    if(!frame){
        wire.bytes = bytes;
        latency = {reference_us, plan_us};
        frame.reset(new Tick(model->run()));
    }
    const auto h = frame->h;
    h.resume();
    if(!h.done())return h.promise().line;
    int why = int(reinterpret_cast<uintptr_t>(h.promise().reason));
    frame.reset();
    return -why;
}
EXPORT("trace") Trace::Call* trace(){return events.log;}
EXPORT("calls") int calls(){return events.count;}
EXPORT("submitted") int submitted(){return model->submitted;}
EXPORT("applied") int applied(){return model->applied;}
} // namespace rt
