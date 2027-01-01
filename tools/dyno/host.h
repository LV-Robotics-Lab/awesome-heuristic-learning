/* Bind the same Dyno callbacks as g1.py. The host owns MuJoCo and the
 * virtual clock. Asyncify suspends here without changing the loop equations. */
#define IMPORT(name) __attribute__((import_module("dyno"), import_name(name)))
#define EXPORT(name) __attribute__((export_name(name)))
IMPORT("read") double race_read(int slot);
IMPORT("motor") void race_motor(int slot, double speed);
IMPORT("pause") void race_pause(int mark, double a, double b, double c);
IMPORT("frame") void race_frame(int id);

static void race_leave(int *id) {
    race_frame(-*id);
}
#define FRAME(n) int race_here __attribute__((cleanup(race_leave))) = (n); race_frame(race_here)

/* [start,end) and a 64 KiB stack for the single suspended operation. */
static unsigned race_area[16386];
EXPORT("stack") unsigned *race_stack(void) {
    race_area[0] = (unsigned)(race_area + 2);
    race_area[1] = (unsigned)(race_area + 16386);
    return race_area;
}
