/* Test harness around the original model.py output. No pauses or added
 * statements in the detector. Like test_wake_word_cn.cc, pad 600 ms per side.
 * Keep calling the C engine after a hit to exercise its cooldown path. */
#include "ww_esp32c3_xiaozhi.h"
#include <stdint.h>
#include <string.h>

void baseline(const int16_t *x, int n, int32_t *rows) {
    ww_xiaozhi_state_t state;
    ww_xiaozhi_init(&state);
    for (int pos = -9600; pos + 320 <= n + 9600; pos += 320) {
        int16_t pcm[320] = {0};
        if (pos >= 0 && pos < n) {
            int count = (n - pos < 320) ? n - pos : 320;
            memcpy(pcm, x + pos, count * sizeof(int16_t));
        }
        int evaluated = 0;
        int hit = ww_xiaozhi_push_frame(&state, pcm, &evaluated);
        *rows++ = evaluated;
        *rows++ = state.last_score;
        *rows++ = state.last_smooth_score;
        *rows++ = state.cooldown_rem;
        *rows++ = hit;
        *rows++ = state.head;
        *rows++ = state.filled;
        *rows++ = state.hop_mod;
        *rows++ = state.hist_idx;
        *rows++ = state.hist_filled;
        for (int i = 0; i < 16; ++i) *rows++ = state.spec[(state.head+63)&63][i];
    }
}
