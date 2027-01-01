// Local transport and probe surface for a single Controller. This replaces
// two OS channels, policy_{new,step,free} and their worker thread. No task,
// seed, scene or privileged estimate is passed to the policy instance.
use std::marker::PhantomData;

extern "C" {
    fn pause(line: u32, code: i32, data: *const f64, len: usize);
    fn rgb(dest: *mut u8) -> i32;
    fn enter(line: u32);
    fn leave(line: u32);
    fn scanned(row0: usize, row1: usize, col0: usize, col1: usize, mask: *const u8);
}

static mut CONTINUATION: [u64; 32769] = [0; 32769];
static mut MASK: [u8; 320*240] = [0; 320*240];
static mut COUNTS: [u32; 3] = [0; 3];
static mut ORIGIN: u32 = 0;

#[no_mangle]
pub extern "C" fn continuation() -> *mut u64 {
    std::ptr::addr_of_mut!(CONTINUATION).cast()
}
#[no_mangle]
pub extern "C" fn counts() -> *const u32 {
    std::ptr::addr_of!(COUNTS).cast()
}
// Repeated pixel helpers are counted on every call. Only their first entry
// between suspensions crosses the Wasm boundary for the call-tree display.
static mut REPORTED: u32 = 0;
fn tally(i: usize, line: u32) -> Option<Frame> {
    unsafe {
        COUNTS[i] += 1;
        if REPORTED & (1 << i) != 0 { return None; }
        REPORTED |= 1 << i;
    }
    Some(Frame::new(line))
}
fn changes(count: usize) -> usize {
    probe(554, &[count as f64]);
    count
}
fn draw(c: f64, r: f64, class: usize) {
    unsafe { MASK[(r as usize) * 320 + c as usize] = class as u8; }
}
fn reset_mask() {
    unsafe { MASK = [0; 320*240]; }
}
fn done_mask(r0: usize, r1: usize, c0: usize, c1: usize) {
    unsafe { scanned(r0, r1, c0, c1, std::ptr::addr_of!(MASK).cast()); }
}
struct Frame(u32);
impl Frame {
    fn new(line: u32) -> Self {
        unsafe { enter(line); }
        Self(line)
    }
}
impl Drop for Frame {
    fn drop(&mut self) {
        unsafe { leave(self.0); }
    }
}
fn probe(line: u32, values: &[f64]) {
    unsafe { pause(line, -1, values.as_ptr(), values.len()); REPORTED = 0; }
}
fn from_line(line: u32) {
    unsafe { ORIGIN = line; }
}

struct SyncSender<T>(PhantomData<T>);
struct Receiver<T>(PhantomData<T>);
impl SyncSender<(i32, [f64; 14])> {
    fn send(&self, (code, value): (i32, [f64; 14])) -> Result<(), ()> {
        unsafe {
            pause(ORIGIN, code, value.as_ptr(), if code == 3 { 14 } else { 0 });
            REPORTED = 0;
        }
        Ok(())
    }
}
impl Receiver<Option<Vec<u8>>> {
    fn recv(&self) -> Result<Option<Vec<u8>>, ()> {
        // An empty acknowledgement starts the coroutine or accepts a joint command.
        // Only the preceding camera request can supply 230,400 bytes.
        let mut v = Vec::new();
        if unsafe { rgb(std::ptr::null_mut()) != 0 } {
            v.resize(320*240*3, 0);
            let n = unsafe { rgb(v.as_mut_ptr()) };
            assert_eq!(n, 320*240*3);
        }
        Ok(Some(v))
    }
}

#[no_mangle]
pub extern "C" fn run() {
    let mut controller = Controller {
        q: PARK_JOINTS, fast: false, perturbed: false,
        tx: SyncSender(PhantomData), rx: Receiver(PhantomData),
    };
    controller.run();
}
