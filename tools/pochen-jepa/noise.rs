// Independent environment module. Advance the exported NumPy PCG64 state and
// implement its bounded uint16 draws four per 64-bit output, low end first.
// An unused 16-bit half is dropped between images. An unused u32 is retained.
#![no_std]
#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! { core::arch::wasm32::unreachable() }
const MUL: u128 = 47026247687942121848144207491837523525;
static mut STATE: u128 = 0;
static mut INC: u128 = 0;
static mut HIGH: Option<u32> = None;
static mut IMAGE: [u8; 320 * 240 * 3] = [0; 320 * 240 * 3];

#[no_mangle]
pub unsafe extern "C" fn init(s1: u64, s0: u64, i1: u64, i0: u64) -> *mut u8 {
    STATE = ((s1 as u128) << 64) | s0 as u128;
    INC = ((i1 as u128) << 64) | i0 as u128;
    HIGH = None;
    core::ptr::addr_of_mut!(IMAGE).cast()
}

#[no_mangle]
pub unsafe extern "C" fn expose(n: i32) {
    let mut high = None;
    let span = (n * 2 + 1) as u32;
    let threshold = 65536 % span;
    for i in 0..320*240*3 {
        let draw = loop {
            let half = if let Some(x) = high {
                high = None;
                x
            } else {
                let word = if let Some(x) = HIGH {
                    HIGH = None;
                    x
                } else {
                    STATE = STATE.wrapping_mul(MUL).wrapping_add(INC);
                    let x = (((STATE >> 64) ^ STATE) as u64).rotate_right((STATE >> 122) as u32);
                    HIGH = Some((x >> 32) as u32);
                    x as u32
                };
                high = Some(word >> 16);
                word & 65535
            };
            let product = half * span;
            if (product & 65535) >= threshold { break (product >> 16) as i32 - n; }
        };
        IMAGE[i] = ((IMAGE[i] as i32 + draw).clamp(0, 255)) as u8;
    }
}
