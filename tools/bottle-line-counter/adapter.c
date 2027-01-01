// The browser provides exactly one 512 x 192 planar RGB tensor per tick.
// Compile this file twice. Only the observed build has calls inserted in core.c.
#include "core.h"
static int journal[512][6], cursor;
static void hit(int line, int a, int b, int c, int d) {
    if (cursor>=512) __builtin_trap();
    int *v = journal[cursor++];
    v[0] = line; v[1] = a; v[2] = b; v[3] = c; v[4] = d; v[5] = total;
}
#include "core.c"
static unsigned char rgb[512*192*3];

unsigned char *input(void) { return rgb; }
int *trace(void) { return &journal[0][0]; }
int *scores(void) { return points; }
Box *boxes(void) { return box; }
int detections(void) { return n; }
int count(void) { return total; }
const short *rules(void) { return &R[0][0]; }
int frame(int now) {
    cursor=0;
    // host.c uses the single-worker order. No frame index goes to the scanner.
    scan(rgb,0);
    scan(rgb,1);
    finish(now);
    return cursor;
}
