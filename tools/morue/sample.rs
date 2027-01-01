// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
// Root calls and the first actual static leaf of each child. Never ask the
// evaluator to run again in order to produce the trace.
use crate::{Board, Move, uci};
use std::cell::RefCell;
use std::fmt::Write;
thread_local! { static LOG: RefCell<Log> = RefCell::new(Log::default()); }

#[derive(Default)]
struct Log {
    active: bool,
    leaf: String,
    path: Vec<(u32, bool, String)>,
    edge: (Option<Move>, u32),
    root: String,
    start: u64,
    nodes: u64,
    leaves: u64,
    phase: Option<i32>,
    pieces: Vec<[i32; 4]>,
}

pub fn reset() { LOG.with(|l| *l.borrow_mut() = Log::default()); }

pub fn start() {
    LOG.with(|l| {
        let mut l = l.borrow_mut();
        l.active = true;
        l.path.clear();
        l.leaf.clear();
        l.phase = None;
        l.pieces.clear();
        l.start = l.nodes;
        l.leaves = 0;
    });
}
pub fn edge(m: Option<Move>, line: u32) {
    LOG.with(|l| {let mut l=l.borrow_mut(); if l.active {l.edge=(m,line)}});
}
pub fn enter(board:&Board, ply: u32, q: bool, depth: u32, a: i32, b: i32, n: u64) {
    LOG.with(|l| {
        let mut l = l.borrow_mut();
        l.nodes = n;
        if !l.active {return}
        // Depth zero enters quiescence on the same board. Preserve both frames.
        while let Some((p, was_q, _)) = l.path.last() {
            if *p < ply || (*p == ply && q && !*was_q) {break}
            l.path.pop();
        }
        let (mv,line)=l.edge;
        let u=mv.map(uci).unwrap_or_default();
        let row = format!(r#"[{ply},{q},{depth},{a},{b},{n},{line},"{u}","{}"]"#,board.to_fen());
        l.path.push((ply, q, row));
    });
}

pub fn phase(phase: i32) {
    LOG.with(|l| {let mut l = l.borrow_mut(); if l.active {l.phase=Some(phase)}});
}
pub fn add(sq: usize, value: i32, subtotal: i32, material: i32) {
    LOG.with(|l| {let mut l = l.borrow_mut(); if l.active {
        l.pieces.push([sq as i32, material, value - material, subtotal])
    }});
}
pub fn leaf(board: &Board, cp: i32) {
    LOG.with(|l| {
        let mut l = l.borrow_mut();
        l.leaves += 1;
        if !l.active {return}
        l.active = false;
        let mut frames = String::new();
        for (_,_,entry) in &l.path {
            if !frames.is_empty() {frames.push(',')}
            frames.push_str(entry);
        }
        let phase = l.phase.unwrap_or(-1);
        l.leaf = format!(r#"{{"fen":"{}","stack":[{}],"phase":{},"pieces":{:?},"cp":{}}}"#,
            board.to_fen(), frames, phase, l.pieces, cp);
    });
}

pub fn take_leaf() -> String {LOG.with(|l| std::mem::take(&mut l.borrow_mut().leaf))}

pub fn finish(d: u32, m: Move, alpha: i32, score: i32, better: bool, best: Option<(Move,i32)>, n: u64) {
    LOG.with(|l| {
        let mut l = l.borrow_mut();
        l.active = false;
        if !l.root.is_empty() {l.root.push(',')}
        let leaf = if l.leaf.is_empty() {"null".to_string()} else {std::mem::take(&mut l.leaf)};
        let (selected, high) = best.unwrap();
        let evals = l.leaves;
        let nodes = n - l.start;
        write!(&mut l.root, r#"{{"d":{d},"move":"{}","alpha":{alpha},"score":{score},"better":{better},"best":"{}","high":{high},"nodes":{nodes},"n":{n},"evals":{evals},"leaf":{leaf}}}"#,
            uci(m), uci(selected)).unwrap();
    });
}
pub fn take_root() -> String {LOG.with(|l| std::mem::take(&mut l.borrow_mut().root))}
