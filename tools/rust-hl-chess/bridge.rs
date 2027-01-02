//! Local positions and a one-worker bridge for the Rust v5.0-HL core.
#![allow(dead_code, unused_imports)]
mod magic;
mod position;
mod nnue;
mod eval;
mod search;

use std::cell::RefCell;
use std::fmt::Write;
use std::sync::OnceLock;
use position::{Position, INITIAL_FEN, MAX_MOVES, move_to_uci};
use eval::{NUM_FEATURES, evaluate_classical_white_pov, evaluate_hl_detectors_white_pov};

const PRESETS: [&str; 10] = [
    "4k3/8/8/8/2p5/4K3/8/8 w - - 0 1", // 0. One step from the active king test
    "7k/8/8/P7/8/8/8/4K3 w - - 0 1",  // 1. Source test A
    INITIAL_FEN,
    "4k3/8/8/8/2p5/3K4/8/8 w - - 0 1", // 3. Source test B, active
    "4k3/8/8/8/2p5/8/8/6K1 w - - 0 1", // 4. Source test B, passive
    "r3k2r/pppp4/8/8/8/8/PPP5/R3K2R w - - 0 1", // 5. Source test C
    "4k2r/pppp4/8/8/8/8/PPP5/4K2R w - - 0 1",  // 6. Source test C, after exchange
    "5kn1/8/5p2/P7/6P1/8/8/4K3 w - - 0 1",
    "6k1/8/2p5/P7/6P1/8/8/4K3 w - - 0 1",
    "7k/P7/8/8/8/8/8/4K3 w - - 0 1",
];

fn weights() -> &'static [f64; NUM_FEATURES] {
    static W: OnceLock<[f64; NUM_FEATURES]> = OnceLock::new();
    W.get_or_init(|| {
        let (w,k) = eval::load_weights_json("learned_weights.json").unwrap();
        let mut cfg = search::engine().cfg.lock().unwrap();
        cfg.k_scale = k;
        assert!(cfg.nnue.is_none() && cfg.exp_hash == 0);
        w
    })
}

// Called by the instrumented build at the exact point a detector changes its sum.
// Search events record root calls, including aspiration retries and bound type.
// The native reference has none of the injections and returns empty event lists.
#[derive(Default)]
struct Observations {
    inspect: bool,
    rules: Vec<String>,
    steps: Vec<String>,
    depth: i32,
    eval_count: usize,
}
thread_local! {static TRACE: RefCell<Observations> = RefCell::new(Observations::default());}

fn rule(line: usize, before: f64, after: f64, sq: usize, extra: usize) {
    TRACE.with(|t| {
        let mut t = t.borrow_mut();
        if t.inspect {
            t.rules.push(format!("[{line},{},{after},{sq},{extra}]",after-before));
        }
    });
}

fn iteration(depth:i32) {
    TRACE.with(|t| t.borrow_mut().depth=depth);
}

fn examined() {
    TRACE.with(|t| t.borrow_mut().eval_count+=1);
}

fn returned(line:i32, mv:u32, score:f64, a:f64, b:f64, nodes:u64) {
    TRACE.with(|t| {
        let mut t=t.borrow_mut();
        let d=t.depth;
        let count=t.eval_count;
        let u=move_to_uci(mv);
        t.steps.push(format!(r#"[{line},{d},"{u}",{score},{a},{b},{nodes},{count}]"#));
    });
}

fn inspect(pos:&Position) -> String {
    let w = weights();
    let base = evaluate_classical_white_pov(pos, w, 0);
    TRACE.with(|t| t.borrow_mut().inspect=true);
    let hl = evaluate_hl_detectors_white_pov(pos);
    let rows = TRACE.with(|t| {
        let mut t=t.borrow_mut();
        t.inspect=false;
        std::mem::take(&mut t.rules).join(",")
    });
    // The engine's own feature extractor exposes every active linear coefficient.
    let mut f=[0.0;NUM_FEATURES];
    eval::compute_features(pos,&mut f);
    let mut sparse=String::new();
    let mut dot=0.0;
    for (i,&v) in f.iter().enumerate() {
        if v!=0.0 {
            if !sparse.is_empty(){sparse.push(',')}
            write!(sparse,"[{i},{v}]").unwrap();
            dot+=w[i]*v;
        }
    }
    let fen=pos.to_fen();
    format!(r#"{{"fen":"{fen}","base":{base},"hl":{hl},"dot":{dot},"features":[{sparse}],"rules":[{rows}]}}"#)
}

fn analyze(case: usize, depth: i32, moves: &str) -> Option<String> {
    if !(1..=5).contains(&depth) || moves.len()>8192 || !moves.is_ascii(){return None}
    let start = *PRESETS.get(case)?;
    let mut pos = Position::from_fen(start).ok()?;
    TRACE.with(|t| *t.borrow_mut()=Observations::default());
    let mut played=Vec::new();
    for s in moves.split_whitespace() {
        if !(4..=5).contains(&s.len()) || pos.game_status()!=0 || pos.is_repetition(pos.hist_len) {return None}
        let m=pos.find_uci_move(s)?;
        played.push(pos.uci_to_san(s));
        pos.make_move(m);
    }
    let check=pos.in_check(pos.side);
    let mut status=pos.game_status();
    let repetition=pos.is_repetition(pos.hist_len);
    if status==0 && repetition {status=3}
    let initial=inspect(&pos);
    let mut legal=[0u32;MAX_MOVES];
    let n=pos.gen_legal_moves(&mut legal);
    let mut plans=Vec::new();
    let mut search_result=String::from("null");
    if status==0 {
        for &m in &legal[..n] {
            let u=move_to_uci(m);
            let san=pos.uci_to_san(&u);
            let undo=pos.make_move(m);
            let post=inspect(&pos);
            pos.unmake_move(m,&undo);
            plans.push(format!(r#"{{"u":"{u}","san":"{san}","post":{post}}}"#));
        }
        let decision=search::search_configured(start,moves,Some(weights()),Some(false),
            true,depth,0,search::FLAG_FULL,1,false,false,None).ok()?;
        let best=decision.best_move?;
        let sc=decision.score_cp;
        let d=decision.depth;
        let nodes=decision.nodes;
        let pv=decision.pv;
        let leaf=decision.leaf_fen;
        let steps=TRACE.with(|t| std::mem::take(&mut t.borrow_mut().steps).join(","));
        search_result=format!(r#"{{"best":"{best}","score":{sc},"depth":{d},"pv":{pv:?},"leaf":"{leaf}","nodes":{nodes},"steps":[{steps}]}}"#);
    }
    let plans=plans.join(",");
    Some(format!(r#"{{"initial":{initial},"status":{status},"repetition":{repetition},"check":{check},"played":{played:?},"legal":[{plans}],"search":{search_result}}}"#))
}

#[cfg(not(target_arch="wasm32"))]
fn main() {
    for line in std::io::stdin().lines() {
        let line=line.unwrap();
        let mut arg=line.splitn(3,' ');
        let i=arg.next().unwrap().parse().unwrap();
        let d=arg.next().unwrap().parse().unwrap();
        println!("{}",analyze(i,d,arg.next().unwrap_or("")).unwrap_or_default());
    }
}

#[cfg(target_arch="wasm32")]
mod web {
    use super::*;
    thread_local! {
        static INPUT: RefCell<[u8;8192]> = const {RefCell::new([0;8192])};
        static OUTPUT: RefCell<String> = const {RefCell::new(String::new())};
    }
    #[no_mangle]
    pub fn input() -> *mut u8 { INPUT.with(|b| b.borrow_mut().as_mut_ptr()) }
    #[no_mangle]
    pub fn output() -> *const u8 { OUTPUT.with(|s| s.borrow().as_ptr()) }
    #[no_mangle]
    pub fn run(i:usize,d:i32,n:usize) -> usize {
        if n>8192 {return 0}
        let result=INPUT.with(|b| {
            let bytes=b.borrow();
            let moves=std::str::from_utf8(&bytes[..n]).ok()?;
            analyze(i,d,moves)
        });
        OUTPUT.with(|s| {
            let mut s=s.borrow_mut();
            *s=result.unwrap_or_default();
            s.len()
        })
    }
}
