// Test the actual rounding of a fused multiply-add. The probe is the
// one-function WebAssembly module built from tools/mj315/fused.c.
const code="AGFzbQEAAAABCAFgA3x8fAF8AwIBAAQFAXABAQEFAwEAAQcSAgZtZW1vcnkCAAVwcm9iZQAAChYBFAAgAP0UIAH9FCAC/RT9hwL9IQAL";
export function nativeFMA(madd){
  try{
    if(!madd){
      const bytes=Uint8Array.from(atob(code),c=>c.charCodeAt(0));
      madd=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports.probe;
    }
    return madd(1+2**-27,1-2**-27,-1)===-(2**-54);
  }catch{return false}
}
