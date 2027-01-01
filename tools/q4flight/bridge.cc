// Small Node-API bridge for Q4's double precision MuJoCo calls.
// One model and one data object per plant, released by the author's close().
#include <node_api.h>
#include <mujoco/mujoco.h>
#include <string>
#include <cmath>
#include <cstdlib>

namespace {
struct Pair { mjModel* m; mjData* d; };
void cleanup(napi_env,void* mem,void*) {
  auto* p=static_cast<Pair*>(mem);
  if(p->d) mj_deleteData(p->d);
  if(p->m) mj_deleteModel(p->m);
  delete p;
}
void check(napi_status s){if(s!=napi_ok)std::abort();}
napi_value fail(napi_env env,const char* reason) {
  napi_throw_error(env,nullptr,reason); return nullptr;
}
napi_value run(napi_env env,napi_callback_info info) {
  napi_value arg[8],result;
  size_t n=8;
  check(napi_get_cb_info(env,info,&n,arg,nullptr,nullptr));
  auto num=[&](double x){napi_value v; check(napi_create_double(env,x,&v)); return v;};
  auto val=[&](int i){double v;check(napi_get_value_double(env,arg[i],&v));return v;};
  auto str=[&](const char* s){napi_value v;check(napi_create_string_utf8(env,s?s:"",NAPI_AUTO_LENGTH,&v));return v;};
  auto obj=[&](){napi_value o; check(napi_create_object(env,&o));return o;};
  auto set=[&](napi_value o,const char* k,napi_value v){check(napi_set_named_property(env,o,k,v));};
  const int op=static_cast<int>(val(0));
  if(op==0) return str(mj_versionString());
  if(op==1) {
    size_t len;
    check(napi_get_value_string_utf8(env,arg[1],nullptr,0,&len));
    std::string xml(len,'\0');
    check(napi_get_value_string_utf8(env,arg[1],xml.data(),len+1,&len));
    char error[1024]={};
    mjSpec* spec=mj_parseXMLString(xml.c_str(),nullptr,error,sizeof(error));
    if(!spec)return fail(env,error);
    mjModel* m=mj_compile(spec,nullptr);
    std::string message=m?std::string():mjs_getError(spec);
    mj_deleteSpec(spec);
    if(!m)return fail(env,message.c_str());
    mjData* d=mj_makeData(m);
    if(!d){mj_deleteModel(m);return fail(env,"mj_makeData");}
    auto o=obj();
    napi_value ref;
    check(napi_create_external(env,new Pair{m,d},cleanup,nullptr,&ref));
    set(o,"pointer",ref);
    set(o,"nq",num(m->nq));set(o,"nv",num(m->nv));set(o,"nu",num(m->nu));
    set(o,"ngeom",num(m->ngeom));set(o,"flags",num(m->opt.disableflags));
    set(o,"ccd",num(mjDSBL_NATIVECCD));
    auto view=[&](const char* k,double* ptr,size_t size){
      napi_value b,a;
      check(napi_create_external_arraybuffer(env,ptr,size*sizeof(double),nullptr,nullptr,&b));
      check(napi_create_typedarray(env,napi_float64_array,size,b,0,&a));
      set(o,k,a);
    };
    view("qpos",d->qpos,m->nq);view("qvel",d->qvel,m->nv);
    view("ctrl",d->ctrl,m->nu);view("dof_damping",m->dof_damping,m->nv);
    return o;
  }
  void* raw;
  check(napi_get_value_external(env,arg[1],&raw));
  auto* pair=static_cast<Pair*>(raw);
  auto* m=pair->m;auto* d=pair->d;
  if(!m||!d)return fail(env,"Plant closed");
  check(napi_get_undefined(env,&result));
  switch(op) {
    case 2:return str(mj_id2name(m,mjOBJ_GEOM,val(2)));
    case 3:mj_resetData(m,d); break;
    case 4:mj_forward(m,d); break;
    case 5:mj_step(m,d); break;
    case 6:mj_fwdPosition(m,d); break;
    case 7:{
      int a=val(2),b=val(3);
      if(a<0||a>=m->ngeom||b<0||b>=m->ngeom)return fail(env,"Invalid geom");
      napi_typedarray_type type; size_t length; void* segment;
      check(napi_get_typedarray_info(env,arg[5],&type,&length,&segment,nullptr,nullptr));
      if(type!=napi_float64_array||length!=6)return fail(env,"Expected 6 doubles");
      return num(mj_geomDistance(m,d,a,b,val(4),static_cast<double*>(segment)));
    }
    case 8:return num(d->time);
    case 9:return num(d->ncon);
    case 10:{
      int i=val(2);if(i<0||i>=d->ncon)return fail(env,"Invalid contact");
      auto o=obj();
      set(o,"geom1",num(d->contact[i].geom[0]));set(o,"geom2",num(d->contact[i].geom[1]));
      set(o,"dist",num(d->contact[i].dist));return o;
    }
    case 11: {
      for (size_t i=2;i<n;i++) check(napi_detach_arraybuffer(env,arg[i]));
      mj_deleteData(d);mj_deleteModel(m);pair->m=nullptr;pair->d=nullptr;
      break;
    }
    default:return fail(env,"Unknown operation");
  }
  return result;
}
}
NAPI_MODULE_INIT() {
  napi_value fn;
  check(napi_create_function(env,"run",NAPI_AUTO_LENGTH,run,nullptr,&fn));
  return fn;
}
