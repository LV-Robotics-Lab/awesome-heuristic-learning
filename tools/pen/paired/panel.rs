// Gallery host for exactly two digest-checked Noesis programs. No command,
// coefficient or posture data are compiled into this module. The unmodified
// interpreter entry also runs in the independent native comparison.
pub mod base85;
pub mod parser;
pub mod ir;
pub mod binary;
pub mod vm;
pub use binary::{encode_binary,decode_binary};
pub use ir::{Module,Value};
pub use parser::{parse_noe,emit_noe};
pub use vm::NoesisVm;

#[cfg(stops)]
mod instrumentation {
    use std::cell::RefCell;
    thread_local! { static PROBE: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) }; }
    pub struct Frame;
    pub fn enter(index:u8)->Frame {
        mark(index);
        Frame
    }
    pub fn mark(value:u8) { PROBE.with(|stack|stack.borrow_mut().push(value)); }
    impl Drop for Frame { fn drop(&mut self){mark(0)} }
    pub fn drain(dst:&mut[u8])->usize {
        PROBE.with(|stack| {
            let mut rows=stack.borrow_mut();
            let n=rows.len();
            dst[..n].copy_from_slice(&rows);
            rows.clear();
            n
        })
    }
}
#[cfg(stops)]
pub(crate) use instrumentation::{enter,mark};

pub struct Panel {
    source:[u8;324],
    #[cfg(stops)] other:[u8;324],
    #[cfg(stops)] alternate:[u8;176],
    weights:[u8;176],
    binary:[u8;320],
    events:[u8;8192],
    fields:[f64;32],
    eye:[f64;6],
    output:[f64;48*22],
    module:Option<Module>,
    #[cfg(stops)]
    session:Option<vm::PenRun>,
}

#[no_mangle]
pub extern "C" fn create()->*mut Panel {
    Box::into_raw(Box::new(Panel{
        #[cfg(stops)] other:[0;324], #[cfg(stops)] alternate:[0;176],
        source:[0;324], weights:[0;176], binary:[0;320], events:[0;8192],
        fields:[0.;32], eye:[0.;6],output:[0.;48*22],module:None,
        #[cfg(stops)] session:None,
    }))
}

// The host owns one Panel at a time and never aliases an outstanding call.
#[no_mangle]
pub unsafe extern "C" fn release(ptr:*mut Panel) {
    drop(Box::from_raw(ptr));
}

macro_rules! field {
    ($name:ident,$ty:ty) => {
        #[no_mangle]
        pub extern "C" fn $name(p:&mut Panel)->*mut $ty { p.$name.as_mut_ptr() }
    }
}
#[cfg(stops)] field!(other,u8);
#[cfg(stops)] field!(alternate,u8);
field!(source,u8); field!(weights,u8); field!(binary,u8); field!(events,u8);
field!(fields,f64); field!(eye,f64); field!(output,f64);

#[no_mangle]
pub extern "C" fn prepare(p:&mut Panel)->usize {
    #[cfg(stops)] {p.session=None;}
    let module=parse_noe(std::str::from_utf8(&p.source).unwrap()).unwrap();
    assert_eq!((module.in_arity,module.bindings.len(),module.cells.len()),(6,1,1));
    let cell=module.cell(0).unwrap();
    assert_eq!((cell.rows,cell.cols),(8,22));
    p.fields[0]=f64::from(cell.cols);
    p.fields[1]=f64::from(cell.rows);
    p.fields[2]=cell.bias;
    p.fields[3]=cell.scale;
    p.fields[4]=module.logic_token_count() as f64;
    p.fields[5]=module.total_weight_params() as f64;
    p.fields[6]=emit_noe(&module).len() as f64;
    p.weights.copy_from_slice(&cell.weights);
    p.module=Some(module);
    p.drain()
}

#[no_mangle]
pub extern "C" fn pack(p:&mut Panel)->usize {
    let module=p.module.as_ref().unwrap();
    let bytes=encode_binary(module);
    let restored=decode_binary(&bytes).unwrap();
    assert!(*module==restored);
    p.fields[7]=bytes.len() as f64;
    p.binary[..bytes.len()].copy_from_slice(&bytes);
    p.drain()
}

// Independent width check from the upstream test. Only a temporary
// copy of the 16 mm module is changed. The selected module stays intact.
#[cfg(stops)]
#[no_mangle]
pub extern "C" fn compare(p:&mut Panel, wide:u32)->usize {
    let live = p.module.as_ref().unwrap();
    let other = parse_noe(std::str::from_utf8(&p.other).unwrap()).unwrap();
    p.alternate.copy_from_slice(&other.cell(0).unwrap().weights);
    let (base,thick) = if wide==0 {(live,&other)} else {(&other,live)};
    let mut copy=base.clone();
    assert_eq!(copy.topology_digest(),thick.topology_digest());
    copy.patch_cell(0,thick.cell(0).unwrap().weights.clone(),None,None).unwrap();
    assert!(copy==*thick);
    p.drain()
}

impl Panel {
    fn drain(&mut self)->usize {
        #[cfg(stops)] {instrumentation::drain(&mut self.events)}
        #[cfg(not(stops))] {0}
    }
    fn inspect(&mut self, v:Value, s:vm::ExecTrace)->usize {
        let rows=v.as_seq().unwrap();
        assert_eq!(rows.len(),48);
        for (k,r) in rows.iter().enumerate(){self.output[22*k..22*k+22].copy_from_slice(r);}
        self.fields[8]=s.registers[6].mean;
        self.fields[9]=s.fuel_used as f64;
        self.fields[10]=s.static_fuel_bound as f64;
        self.fields[11]=s.fuel_limit as f64;
        self.fields[12]=f64::from((s.topology_digest>>32) as u32);
        self.fields[13]=f64::from(s.topology_digest as u32);
        self.fields[14]=f64::from((s.behavioral_digest>>32) as u32);
        self.fields[15]=f64::from(s.behavioral_digest as u32);
        for (i,&k) in s.cells[0].row_hits.iter().enumerate(){self.fields[16+i]=k as f64;}
        self.drain()
    }
}

#[cfg(stops)]
#[no_mangle]
pub extern "C" fn binding(p:&mut Panel)->usize {
    let run=NoesisVm::default().begin_pen(p.module.as_ref().unwrap(),&p.eye).unwrap();
    p.fields[8]=run.phase();
    p.session=Some(run);
    p.drain()
}

#[cfg(stops)]
#[no_mangle]
pub extern "C" fn generate(p:&mut Panel)->usize {
    let result=p.session.take().unwrap().end_pen(p.module.as_ref().unwrap()).unwrap();
    let phase=p.fields[8];
    let n=p.inspect(result.0,result.1);
    assert_eq!(phase,p.fields[8]);
    n
}

#[no_mangle]
pub extern "C" fn direct(p:&mut Panel)->usize {
    let (v,s)=NoesisVm::default().eval_traced(p.module.as_ref().unwrap(),&p.eye).unwrap();
    p.inspect(v,s)
}
