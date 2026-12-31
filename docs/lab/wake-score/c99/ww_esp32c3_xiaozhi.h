/*
 * WW-ESP32C3-XiaoZhi: Zero-Neural-Network Pure-Integer C99 Chinese Wake-Word Engine ("你好小智")
 * Target: FoloToy AI Passport (ESP32-C3, 160 MHz RV32IMC, 8 MB Flash, NO PSRAM, 16 kHz mono PCM)
 * Build:  Generic unseen-voice Mandarin base model
 * Window: 64 frames (1280 ms), 20 ms hop, 100 ms (10 Hz) scoring cadence.
 * Zero float, zero double, zero math.h, zero malloc! Only <stdint.h>.
 */
#ifndef WW_ESP32C3_XIAOZHI_H
#define WW_ESP32C3_XIAOZHI_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define WW_XIAOZHI_SAMPLE_RATE  16000
#define WW_XIAOZHI_HOP_SAMPLES  320      /* 20 ms per push_frame */
#define WW_XIAOZHI_WIN_FRAMES   64
#define WW_XIAOZHI_WORD         "你好小智"
#define WW_XIAOZHI_MAX_SMOOTH   6

typedef struct {
    int16_t overlap[192];
    int16_t prev_before_overlap;
    uint8_t spec[64][16];
    uint8_t head;
    uint8_t filled;
    uint8_t hop_mod;
    /* Causal multi-hop temporal smoothing + hysteresis/cooldown streaming state machine */
    int32_t threshold;
    int32_t last_score;
    int32_t last_smooth_score;
    int32_t hist_scores[WW_XIAOZHI_MAX_SMOOTH];
    uint8_t hist_idx;
    uint8_t hist_filled;
    uint8_t smooth_hops;
    uint8_t cooldown_hops;
    uint8_t cooldown_rem;
} ww_xiaozhi_state_t;

void ww_xiaozhi_init(ww_xiaozhi_state_t *st);

/* Optional runtime sensitivity tuning (threshold applies to the smooth_hops moving-sum score). */
void ww_xiaozhi_set_config(ww_xiaozhi_state_t *st, int32_t threshold, uint8_t smooth_hops, uint8_t cooldown_hops);

/* Compute raw int32 wake-word confidence score for the current 64-frame (1280 ms) ring buffer. */
int32_t ww_xiaozhi_score_window(const ww_xiaozhi_state_t *st);

/*
 * Feed 320 int16 PCM samples (20 ms @ 16 kHz).
 * Every 5 frames (100 ms), evaluates the 64-frame ring buffer through the causal smoothing + cooldown FSM.
 * Returns 1 if Chinese wake-word "你好小智" triggered on this chunk, 0 otherwise.
 */
int ww_xiaozhi_push_frame(ww_xiaozhi_state_t *st, const int16_t pcm[320], int *out_evaluated);

#ifdef __cplusplus
}
#endif

#endif /* WW_ESP32C3_XIAOZHI_H */
