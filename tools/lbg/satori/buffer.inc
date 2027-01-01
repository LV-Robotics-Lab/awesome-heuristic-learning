// Optional, single-world allocator for a branch search with the Python bindings.
// Only one process-local simulation may be used. Never read a snapshot from disk.
// PyBox2D allocates the world with new, the rest with b2Alloc. The world, its
// block allocator and this fixed address space stay alive across both children.
#include <Box2D/Dynamics/b2World.h>
#include <cstring>
#include <cstdint>
namespace {
alignas(16) unsigned char storage[8 << 20];
size_t used = 0;
struct Frame {
    const b2World* owner;
    size_t used;
    unsigned char world[sizeof(b2World)];
    unsigned char data[1 << 20];
};
Frame frames[64];
}
void* b2Alloc(int32 size) {
    if (size < 0) abort();
    const auto start = used;
    used += ((size_t(size) + 15) & ~size_t(15));
    if (used > sizeof(storage)) abort();
    return storage + start;
}
// Reclaim an allocation when the enclosing branch is rolled back.
void b2Free(void*) {}
#define C_API extern "C" __attribute__((visibility("default")))
C_API int saveBranch(b2World* world, unsigned i) {
    if (!world || world->IsLocked() || i >= 64 || used > sizeof(frames[0].data)) return -1;
    Frame& f = frames[i];
    f.owner = world;
    f.used = used;
    std::memcpy(f.world, (const void*)world, sizeof *world);
    std::memcpy(f.data, storage, used);
    return int(used);
}
C_API int restoreBranch(b2World* world, unsigned i) {
    if (!world || world->IsLocked() || i >= 64 || frames[i].owner != world) return -1;
    Frame& f = frames[i];
    std::memcpy((void*)world, f.world, sizeof *world);
    std::memcpy(storage, f.data, f.used);
    if (used > f.used) std::memset(storage + f.used, 0, used - f.used);
    used = f.used;
    return int(used);
}
