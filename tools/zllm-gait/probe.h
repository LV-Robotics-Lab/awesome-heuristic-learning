// Calls in the C module are grouped by their full parent path.
// Scope cleanup also covers early returns.
int z_enter(int id);
void z_leave(int *parent);
#define Z_TRACE(id) int z_previous_scope __attribute__((cleanup(z_leave))) = z_enter(id)
