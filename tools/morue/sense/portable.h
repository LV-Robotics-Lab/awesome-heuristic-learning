// SPDX-License-Identifier: GPL-3.0-only
// 2027-01-01. Equivalent bit operations for the ChessSense attack and pawn tables.
#pragma once
#include <cstdint>
#if defined(SENSE_SIMDE)
# define SIMDE_ENABLE_NATIVE_ALIASES
# include <simde/x86/avx2.h>
# include <simde/x86/sse4.2.h>
#else
inline uint32_t _mm_crc32_u64(uint32_t key, uint64_t value) {
    for (int byte = 0; byte != 8; ++byte) {
        key ^= uint8_t(value);
        for (int bit = 0; bit != 8; ++bit)
            key = (key >> 1) ^ ((0u - (key & 1u)) & 0x82f63b78u);
        value >>= 8;
    }
    return key;
}
#endif
inline uint64_t _pext_u64(uint64_t value, uint64_t mask) {
    uint64_t r = 0;
    for (uint64_t bit = 1; mask; mask &= mask - 1, bit <<= 1)
        if (value & (mask & -mask)) r |= bit;
    return r;
}
inline uint64_t _pdep_u64(uint64_t value, uint64_t mask) {
    uint64_t r = 0;
    for (; mask; mask &= mask-1, value >>= 1)
        if (value & 1) r |= mask & -mask;
    return r;
}
