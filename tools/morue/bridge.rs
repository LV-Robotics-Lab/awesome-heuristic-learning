// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
// Bind a fresh, deterministic, fixed-depth search to a FEN. Native reference
// builds use the same adapter around upstream sources without trace hooks.
#![allow(dead_code)]
mod board;
mod search;
mod tt;
mod eval;
mod base;
mod king;
#[cfg(traced)] mod sample;

use board::{Board, Move, Kind, Color, square_to_algebraic};
use eval::Evaluate;
use std::fmt::Write;

struct Version(u8);
impl Evaluate for Version {
    fn evaluate(&self, board:&Board) -> i32 {
        let score = match self.0 {
            0 => base::Evaluate::evaluate(&base::BasicEval,board),
            1 => king::Evaluate::evaluate(&king::BasicEval,board),
            _ => eval::BasicEval.evaluate(board)
        };
        #[cfg(traced)] sample::leaf(board,score);
        score
    }
}

fn uci(m:Move) -> String {
    let mut s = square_to_algebraic(m.start());
    s.push_str(&square_to_algebraic(m.target()));
    if let Some(k) = m.promotion() {
        s.push(match k {Kind::Queen=>'q',Kind::Rook=>'r',Kind::Bishop=>'b',Kind::Knight=>'n',_=>unreachable!()});
    }
    s
}

fn status(b:&Board,moves:&[Move]) -> (&'static str,bool) {
    let check=b.is_square_attacked(b.king_square(b.turn()).unwrap(),b.turn().opposite());
    let state=if moves.is_empty() {
        if check {"mate"} else {"stalemate"}
    } else if b.has_insufficient_material() {"insufficient"}
    else if b.halfmove_clock()>=100 {"fifty"} else {"play"};
    (state,check)
}

// Only UI presets and successive legal positions from generate_legal_moves.
// Use the same move implementation for castling, promotions and en passant.
fn engine(fen:&str, version:u8, depth:u32, detail:bool) -> Option<String> {
    if version>2 || depth>5 || fen.len()>156 || !fen.is_ascii() {return None}
    let b=Board::from_fen(fen).ok()?;
    for c in [Color::White,Color::Black] {
        let square=b.king_square(c)?;
        if b.turn()!=c && b.is_square_attacked(square,c.opposite()) {return None}
    }
    let moves=b.generate_legal_moves();
    let (status,check)=status(&b,&moves);
    // Ignore an irrelevant en passant target when comparing positions.
    let ep=moves.iter().any(|m| b.is_en_passant(m));
    let mut legal=String::new();
    if detail {
        for m in &moves {
            if !legal.is_empty() {legal.push(',')}
            write!(&mut legal,r#""{}":"{}""#, uci(*m), b.make_move(m).to_fen()).unwrap();
        }
    }
    let eval = Version(version);
    #[cfg(traced)] {sample::reset();sample::start()}
    let cp=eval.evaluate(&b);
    #[cfg(traced)] let static_leaf=sample::take_leaf();
    let mut s=format!(r#"{{"fen":"{}","model":{version},"status":"{status}","check":{check},"ep":{ep},"cp":{cp},"legal":{{{legal}}}"#, b.to_fen());
    if depth>0 && status=="play" {
        let result=search::search(&b,&eval,depth,None,None);
        write!(&mut s,r#","best":"{}","score":{},"depth":{},"nodes":{}"#,
               uci(result.best_move?),result.score,result.depth,result.nodes).unwrap();
    }
    #[cfg(traced)] if detail {
        let trace=sample::take_root();
        write!(&mut s,r#","static":{static_leaf},"calls":[{trace}]"#).unwrap();
    }
    s.push('}');
    Some(s)
}

#[cfg(not(target_arch="wasm32"))]
fn main() {
    use std::io::BufRead;
    let detail=!std::env::args().any(|a| a=="--brief");
    for input in std::io::stdin().lock().lines().map_while(Result::ok) {
        let mut args=input.splitn(3,' ');
        let v=args.next().unwrap().parse::<u8>().unwrap();
        let d=args.next().unwrap().parse::<u32>().unwrap();
        let fen=args.next().unwrap();
        println!("{}",engine(fen,v,d,detail).unwrap_or("null".into()));
    }
}

#[cfg(target_arch="wasm32")]
mod web {
    use std::cell::RefCell;
    thread_local! {
        static REQUEST: RefCell<[u8;160]> = const { RefCell::new([0;160]) };
        static RESPONSE: RefCell<String> = const { RefCell::new(String::new()) };
    }
    #[no_mangle] pub extern "C" fn request() -> *mut u8 {
        REQUEST.with(|s| s.borrow_mut().as_mut_ptr())
    }
    #[no_mangle] pub extern "C" fn response() -> *const u8 {
        RESPONSE.with(|s| s.borrow().as_ptr())
    }
    #[no_mangle] pub extern "C" fn search(n:usize,v:u8,d:u32,detail:bool) -> usize {
        let result=REQUEST.with(|s|{
            let input=s.borrow();
            super::engine(std::str::from_utf8(input.get(..n)?).ok()?,v,d,detail)
        });
        RESPONSE.with(|s|{
            *s.borrow_mut()=result.unwrap_or("null".into());
            s.borrow().len()
        })
    }
}
