// Project Chrono 10.0.0 bindings for one ground-truth Sedan trial.
// The browser worker runs one world. All kinematics and tire forces come from it.
#include <emscripten.h>
#include <memory>
#include <string>
#include "chrono/physics/ChBodyEasy.h"
#include "chrono/physics/ChContactMaterialSMC.h"
#include "chrono/collision/ChCollisionShapeBox.h"
#include "chrono_vehicle/ChVehicleDataPath.h"
#include "chrono_vehicle/ChTransmission.h"
#include "chrono_vehicle/terrain/FlatTerrain.h"
#include "chrono_models/vehicle/sedan/Sedan.h"

using namespace chrono;
using namespace chrono::vehicle;
using Body = std::shared_ptr<ChBody>;
using Gear = ChAutomaticTransmission::DriveMode;
static std::unique_ptr<sedan::Sedan> model;
static std::unique_ptr<FlatTerrain> surface;
static std::shared_ptr<ChContactMaterialSMC> mat;
static DriverInputs inputs{};
static double values[80];

extern "C" {
EMSCRIPTEN_KEEPALIVE int init(double x,double y,double yaw){
    SetVehicleDataPath("/");
    model.reset();
    model=std::make_unique<sedan::Sedan>();
    model->SetContactMethod(ChContactMethod::SMC);
    model->SetChassisCollisionType(CollisionType::HULLS);
    model->SetTireType(TireModelType::TMEASY);
    model->EnableBrakeLocking(true);
    model->SetInitPosition(ChCoordsys<>(ChVector3d(x,y,.25),QuatFromAngleZ(yaw)));
    model->Initialize();
    const auto chassis=model->GetVehicle().GetChassisBody();
    if (!chassis->IsCollisionEnabled()) return 0;
    surface=std::make_unique<FlatTerrain>(0.0,0.9f);
    mat=chrono_types::make_shared<ChContactMaterialSMC>();
    inputs={};
    return chassis->GetCollisionModel()->GetNumShapes();
}
EMSCRIPTEN_KEEPALIVE void mirror(double u,double v,double halfX,double halfY){
    auto shape=chrono_types::make_shared<ChCollisionShapeBox>(mat,2*halfX,2*halfY,.15);
    model->GetVehicle().GetChassisBody()->AddCollisionShape(shape,ChFramed(ChVector3d(u,v,.88),QUNIT));
}
EMSCRIPTEN_KEEPALIVE void blocker(double l,double b,double r,double t,int high){
    auto box=chrono_types::make_shared<ChBodyEasyBox>(r-l,t-b,high?.15:1.5,1000.,false,true,mat);
    box->SetFixed(true);
    box->SetPos(ChVector3d(.5*(l+r),.5*(b+t),high?1.09:.85));
    model->GetSystem()->AddBody(box);
}
EMSCRIPTEN_KEEPALIVE void change(int gear){
    const auto transmission=std::dynamic_pointer_cast<ChAutomaticTransmission>(model->GetVehicle().GetTransmission());
    transmission->SetDriveMode(gear==1?Gear::FORWARD:Gear::REVERSE);
}
EMSCRIPTEN_KEEPALIVE void command(double steer,double gas,double brake){
    inputs.m_steering=steer;
    inputs.m_throttle=gas;
    inputs.m_braking=brake;
}
EMSCRIPTEN_KEEPALIVE int advance(){
    auto sys=model->GetSystem();
    model->Synchronize(sys->GetChTime(),inputs,*surface);
    model->Advance(.002);
    return sys->GetNumContacts();
}
EMSCRIPTEN_KEEPALIVE double speed(){return model->GetVehicle().GetSpeed();}
EMSCRIPTEN_KEEPALIVE double* pose(){
    auto& car=model->GetVehicle();
    auto p=car.GetPos();
    values[0]=p.x(); values[1]=p.y();
    values[2]=car.GetRot().GetCardanAnglesZYX().z();
    return values;
}
EMSCRIPTEN_KEEPALIVE double* velocity(){
    auto v=model->GetVehicle().GetChassisBody()->GetPosDt();
    values[0]=v.x(); values[1]=v.y();
    return values;
}
EMSCRIPTEN_KEEPALIVE double* state(){
    auto& car=model->GetVehicle();
    pose();
    values[3]=speed();
    values[4]=.5*(car.GetSteeringAngle(0,LEFT)+car.GetSteeringAngle(0,RIGHT));
    return values;
}
EMSCRIPTEN_KEEPALIVE double* bodies(){
    // Rendering and instrumentation only. Poses use Chrono's global Z-up frame.
    int n=0;
    auto add=[&](ChVector3d p, ChQuaternion<> r) {
        for(double x : {p.x(),p.y(),p.z(),r.e1(),r.e2(),r.e3(),r.e0()}) values[n++]=x;
    };
    auto& car=model->GetVehicle();
    add(car.GetPos(),car.GetRot());
    for(int a : {0,1}) for(auto side : {LEFT,RIGHT}){
        add(car.GetSpindlePos(a,side),car.GetSpindleRot(a,side));
        auto tire=car.GetTire(a,side);
        auto force=tire->ReportTireForce(surface.get()).force;
        values[n++]=car.GetSteeringAngle(a,side);
        values[n++]=car.GetSpindleOmega(a,side);
        values[n++]=tire->GetLongitudinalSlip();
        values[n++]=force.z();
    }
    return values;
}
}
