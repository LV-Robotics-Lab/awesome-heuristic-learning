"""Insert read-only observation points in a private copy at the pinned revision."""
from pathlib import Path
import json
import shutil

LOOP='core/physics/loop.hpp'
DLC='dynamic_oa/hl_dyn_lidar_compact.hpp'
DLP='dynamic_oa/hl_dyn_lidar_perf.hpp'
DDC='dynamic_oa/hl_dyn_depth_compact.hpp'
DDP='dynamic_oa/hl_dyn_depth_perf.hpp'
SLC='obstacle_avoidance/hl_lidar_compact.hpp'
SLP='obstacle_avoidance/hl_lidar_perf.hpp'
SDC='obstacle_avoidance/hl_depth_compact.hpp'
SDP='obstacle_avoidance/hl_depth_perf.hpp'
TC='target_tracking/hl_tracking_compact.hpp'
TP='target_tracking/hl_tracking_perf.hpp'
EX=['autonomous_exploration/hl_exp_'+x+'.hpp' for x in ['lidar_compact','lidar_perf','depth_perf','depth_compact']]


def mark(root,site):
    paths=['planner.cpp','tracking.cpp','exploration.cpp',LOOP,DLC,DLP,DDC,DDP,SLC,SLP,SDC,SDP,TC,TP,
           *EX,'core/physics/Quadrotor.cpp','autonomous_exploration/sensor.cpp','core/physics/SO3Control.cpp','target_tracking/episode.cpp','core/protocol/observations.hpp','target_tracking/interface.hpp',
           'autonomous_exploration/interface.hpp','dynamic_oa/interface.hpp','lab.hpp','core/physics/mixer.hpp',
           'sim_api.cpp','dynamic_oa/moving_cylinders.hpp','core/sensors/depth.cpp','core/sensors/lidar.hpp','target_tracking/detector.cpp','target_tracking/detector.hpp','target_tracking/estimator.cpp','target_tracking/visibility.cpp']
    sources={k:(root/k).read_text() for k in paths}
    files={k:v.splitlines() for k,v in sources.items()}
    events=[]
    shutil.copyfile(Path(__file__).with_name('observe.hpp'),root/'observe.hpp')
    def edit(path,n,txt,before=False):
        rows=files[path]
        rows[n-1]=(txt+' '+rows[n-1]) if before else (rows[n-1]+' '+txt)
    def group(path,method):
        def write(n,kind,vals='',fmt='x',*,at=None,span=1,pre=False,extra='',test=''):
            location=at or n
            src=sources[path].splitlines()[n-1:n-1+span]
            assert src and src[0].strip() and not src[0].strip().startswith('//'), (path,n)
            id=len(events)
            events.append(dict(file=path,line=n,length=span,fn=method,key=kind,fmt=fmt))
            item='trace_flight::event('+str(id)+(','+vals if vals else '')+');'
            if fmt in ('xy','xyz'):
                item='trace_flight::'+fmt+'('+str(id)+','+vals+');'
            txt=extra+item
            if test: txt='if('+test+'){'+txt+'}'
            edit(path,location,txt,pre)
        return write
    # All Flight translation units see the same observed definition.
    edit(LOOP,1,'\n#include "observe.hpp"')
    a=group(LOOP,'Flight::control')
    a(31,'setpoint','u.des_acc','xyz',span=2,at=32,extra='trace_flight::control(o,u);')
    a(39,'force','cmd.force[0],cmd.force[1],cmd.force[2]','vector',at=42)
    a=group(LOOP,'Flight::step')
    a(45,'mix','rpm.rpm[0],rpm.rpm[1],rpm.rpm[2],rpm.rpm[3]','rpm',at=49)
    a(51,'plant','o.pos','xyz',at=58,extra='trace_flight::step(rpm.rpm,s.motor_rpm,o);')

    p='planner.cpp'
    a=group(p,'Planner::command')
    a(104,'scan','hits.size(),o.sensing_radius','scan',
      extra='for(const auto&pt:hits)trace_flight::point(3,pt);')
    a(110,'grid','trace_flight::count(3,3),o.sensing_radius','scan')
    a(115,'image','image.size()','int',extra='trace_flight::depth(image);')
    a(118,'obstacles','traffic.size()','int',extra='trace_flight::depth(image);')
    a=group(p,'Planner::run')
    a(96,'state','o.pos','xyz')
    a(97,'reset','o.step','int',test='reset')
    a(99,'compute','o.step','int',pre=True)
    a=group(p,'Planner::tick')
    a(124,'start','f.sim_time','time',pre=True)
    a(127,'advance','i+1,f.vel.norm()','step')
    a(130,'sphere','done','int')
    a(131,'sweep','done','int',test='!traffic.empty()')
    a(132,'goal','(f.goal-f.pos).norm()')
    a(135,'finish','f.sim_time,done','tick')

    for compact,path in [(True,DLC),(False,DLP)]:
        a=group(path,'LiDARPolicy::compute')
        b=group(path,'LiDARPolicy::observe')
        a(20 if compact else 178,'relative','g','xy')
        (a if compact else b)(24 if compact else 62,'slab','o.scan_hit_count','int',
                               at=31 if compact else 70)
        if compact:
            a(49,'circle','c','xy',extra='trace_flight::moving(c,o.pos.z(),u);')
            a(57,'remember','obs.size(),trace_flight::count(4,6)','pair')
            a(64,'bias','bias',at=65,pre=True,test='trace_flight::count(4,6)>0')
        else:
            b(102,'circle','c','xy')
            b(108,'track','tracks.size()','int',at=108,
              extra='for(const auto&t:tracks)trace_flight::moving(t.p,o.pos.z(),t.v,t.missed);')
            a(179,'remember','tracks.size(),trace_flight::count(4,6)','pair')
            group(path,'LiDARPolicy::plan')(160,'route','route.size()','int')
            a(187,'aim','aim','xy',
              extra='for(const auto&x:route)trace_flight::append(5,x.x(),x.y(),o.pos.z());')
        # One recorded endpoint per integration within every candidate, including those rejected.
        roll=78 if compact else 204
        edit(path,roll,'trace_flight::path(p+z,o.pos.z());')
        a(68 if compact else 194,'choose','S,A','limits',pre=True)
        a(101 if compact else 226,'score','j,score,risk,score>best','score',pre=True,
          extra='trace_flight::candidate(j,score,risk,score>best);')
        a(106 if compact else 231,'ref','cmd','xy',pre=True)

    for compact,path in [(True,DDC),(False,DDP)]:
        a=group(path,'DepthPolicy::compute')
        b=a if compact else group(path,'DepthPolicy::sense')
        c=a if compact else group(path,'DepthPolicy::chooseVelocity')
        a(28 if compact else 202,'relative','g','xy')
        b(31 if compact else 53,'age','pts.size()' if compact else 'hits.size()','int',
          span=1 if compact else 3,at=31 if compact else 55)
        # Preserve the pixels actually sampled along the visible world horizon.
        edit(path,37 if compact else 65,
             'trace_flight::append(8,i,j);' if compact else 'trace_flight::append(8,i,row);')
        b(37 if compact else 65,'horizon','trace_flight::count(8,2)','int',at=38 if compact else 66)
        if compact:
            a(58,'vertical','n','int',pre=True,test='n%3==0')
            a(69,'remember','pts.size(),trace_flight::count(4,6)','pair',
              extra='for(const auto&h:pts)if(h.m)trace_flight::moving(h.x,o.pos.z(),h.v,n-h.t);')
            a(75,'survey','pan,d,stop','pan')
            a(80,'side','goal','xy')
        else:
            a(204,'remember','hits.size(),trace_flight::count(4,6)','pair',
              extra='for(const auto&h:hits)if(h.cylinder)trace_flight::moving(h.position,o.pos.z(),h.velocity,o.step-h.seen);')
            group(path,'DepthPolicy::survey')(108,'survey','wideScan,distance,stop','pan')
            a(210,'side','target','xy',at=211,span=2)
            c(131,'pan','o.step','int',pre=True,test='o.step < (wideScan ? 53 : 34)')
            c(132,'coastCheck','g.norm()',pre=True)
        c(83 if compact else 142,'sample','s' if compact else 'speed',pre=True)
        edit(path,91 if compact else 152,'trace_flight::path(x,o.pos.z());')
        desc='val,cost+risk,val>top' if compact else 'score,loss+risk,score>best'
        c(112 if compact else 178,'score','i,'+desc,'score',pre=True,
          extra='trace_flight::candidate(i,'+desc+');')
        a(114 if compact else 224,'velocity','aim','xy')
        a(117 if compact else 229,'yaw','yaw')
        a(121 if compact else 238,'accel','acc','xyz')
        a(122 if compact else 240,'ref','acc','xyz',pre=True)

    # Insert after the visibility test, so the displayed scan contains actual returns.
    edit('core/sensors/lidar.hpp',1,'\n#include "observe.hpp"')
    edit('core/sensors/lidar.hpp',44,'if(!trace_flight::actor)trace_flight::point(3,w.center(id));')
    for compact,path in [(True,SLC),(False,SLP),(True,SDC),(False,SDP)]:
        a=group(path,'HLPolicy::compute')
        rev=('for(auto it=path.rbegin();it!=path.rend();++it)trace_flight::point(5,*it);' if path!=SDP
             else 'for(const auto&x:route)trace_flight::point(5,x);')
        if path==SLC or path==SLP:
            if compact:
                a(19,'position','p','xyz')
                a(28,'climb','tunnel','int',span=2,at=37)
                a(74,'route','path.size()','int')
            else:
                a(192,'climb','tunnel','int')
                group(path,'HLPolicy::plan')(112,'route','path.size()','int')
            a(79 if compact else 196,'lead','lead','xyz',extra=rev)
            a(89 if compact else 197,'lookahead','dir','xyz')
            a(97 if compact else 199,'velocity','vel','xyz')
            a(98 if compact else 200,'rawCmd','cmd','xyz')
            if not compact:a(201,'protect','cmd','xyz')
            a(101 if compact else 207,'brake','cmd','xyz')
            a(107 if compact else 214,'accel','acc','xyz')
            a(108 if compact else 216,'ref','acc','xyz',pre=True)
        elif compact:
            edit(path,62,'trace_flight::append(8,u,v);')
            a(91,'stride','trace_flight::count(8,2)','int',test='o.depth_updated')
            group(path,'HLPolicy::plan')(56,'route','path.size()','int')
            a(93,'lead','base','xyz',extra=rev)
            a(99,'lookahead','aim','xyz')
            a(110,'yaw','yaw')
            a(113,'velocity','desired','xyz')
            a(115,'accel','acc','xyz')
            a(116,'ref','acc','xyz',pre=True)
        else:
            edit(path,63,'trace_flight::append(8,x,y);')
            a(199,'stride','trace_flight::count(8,2)','int')
            group(path,'HLPolicy::plan')(169,'route','route.size()','int')
            a(203,'lead','base','xyz',extra=rev)
            a(227,'surveying','scanning','int')
            a(234,'lookahead','diff','xyz')
            a(247,'yaw','yaw')
            a(265,'velocity','velocity','xyz')
            a(266,'accel','acc','xyz')
            a(267,'ref','acc','xyz',pre=True)

    # The target advances a whole turn first. Keep its calls separate from those of the follower.
    p='tracking.cpp'
    a=group(p,'Tracking::flyEvader')
    edit(p,71,'trace_flight::actor=1;')
    a(67,'escapeGoal','destination','xyz')
    a(73,'escapeScan','evader.sensing_radius')
    a(75,'escapeCommand','u.des_acc','xyz')
    a(82,'tape','i,evader.pos.x(),evader.pos.y(),evader.pos.z()','target')
    a(86,'escape','target','xyz')
    edit(p,86,'trace_flight::actor=0;')
    a=group(p,'Tracking::tick')
    a(89,'start','e.state.sim_time','time',pre=True)
    a(90,'mapDelta','e.delta.size(),mapped','pair')
    a(91,'trackingRef','u.des_acc','xyz')
    a(92,'finish','e.state.sim_time,done','tick')
    edit('target_tracking/detector.cpp',1,'\n#include "observe.hpp"')
    a=group('target_tracking/detector.cpp','Detector::capture')
    a(7,'detect','captured,drop,f.visible(),f.x','detection')
    p='target_tracking/episode.cpp'
    a=group(p,'Episode::observe')
    edit(p,39,'trace_flight::point(3,c);')
    a(49,'localMap','delta.size()','int')
    a(50,'sight','view.fov,view.los,view.u,view.v','sight')
    a(53,'filter','obs.estimate.valid,obs.estimate.updated,obs.estimate.age_s','estimate')
    a(54,'visible','stats.visible,stats.n','ratio')
    a=group(p,'Episode::step')
    a(60,'limit','clip,commanded','clip')
    a(72,'avoid','fixed,target','margins')
    a(76,'crash','fixed,target','margins')

    for compact,path in [(True,TC),(False,TP)]:
        name='TrackingSeed' if compact else 'TrackingPerf'
        a=group(path,name+'::track')
        a(15 if compact else 19,'measurement','e.valid,e.updated,e.age_s','estimate',
          extra='trace_flight::point(9,e.pos); trace_flight::point(9,e.vel);')
        a(19 if compact else 23,'innovation','acc' if compact else 'accel','xyz')
        a(20 if compact else 24,'correction','goal' if compact else 'target','xyz')
        a(25 if compact else 31,'predict','goal' if compact else 'target','xyz')
        a=group(path,name+'::compute')
        point='goal' if compact else 'target'
        a(45 if compact else 52,'estimatePos',point,'xyz',extra='trace_flight::point(9,'+point+');')
        a(50 if compact else 57,'lookahead','d','xyz',extra='trace_flight::point(9,p+d);')
        a(55 if compact else 65,'pursuit','radial' if compact else 'forward')
        a(56 if compact else 66,'crosswind','turn')
        a(64 if compact else 75,'patch','cells.size()' if compact else 'points.size()','int')
        a(68 if compact else 83,'sightline','eye','xyz',
          extra='trace_flight::point(8,eye);trace_flight::point(8,eye+line);')
        if compact:a(81,'recover','a','xyz',test='o.estimate.age_s>.14')
        else:a(97,'recover','a','xyz')
        a(92 if compact else 112,'arc','pass,t,x.z()','pass',
          extra='trace_flight::point(1,x);')
        a(117 if compact else 138,'accel','cmd','xyz')
        a(118 if compact else 139,'ref','cmd','xyz',pre=True)

    p='exploration.cpp'
    a=group(p,'Explorer::observe')
    a(246,'surveyClock','o.scan_id,o.scan_updated','pair')
    a(250,'rays','o.ray_count,trace_flight::count(4)','pair',
      extra='for(const auto&r:scan.packet){trace_flight::point(3,o.pos+r.range_m*r.unit_world);trace_flight::append(4,r.hit);}')
    a(251,'newVoxels','o.delta_count','int')
    a(264,'threshold','seen,reachable.count,100.*seen/reachable.count,done','coverage')
    a=group(p,'Explorer::tick')
    a(267,'start','f.sim_time','time',pre=True)
    a(268,'explored','f.sim_time,done','tick',pre=True,test='done')
    a(269,'timeUp','f.sim_time,3','tick',pre=True,test='f.sim_time>=o.horizon_s')
    a(270,'surveyRef','u.des_pos','xyz')
    a(272,'limitedPos','u.des_pos','xyz')
    a(273,'limitedVel','u.des_vel','xyz')
    a(275,'limitedYaw','yaw,u.des_yaw_dot','pair')
    a(280,'jerk','jerkIntegral')
    a(282,'crashCheck','f.pos','xyz',pre=True)
    a(284,'finish','f.sim_time,done','tick')
    for k,path in enumerate(EX):
        a=group(path,'ExplorationPolicy::compute')
        compact=k in [0,3]
        if k<2:
            a(256 if compact else 411,'local','p','xyz')
            a(257 if compact else 413,'memory','o.delta_count','int',
              test='o.scan_updated||o.delta_count||o.ray_count')
            a(258 if compact else 414,'planTick','Q' if compact else 'planned','int')
            a(259 if compact else 416,'aim','D+G' if compact else 'aim+origin','xyz',
              test='Q' if compact else 'planned')
            a(260 if compact else 417,'feedback','ax' if compact else 'jerk','xyz')
            a(261 if compact else 418,'accel','B' if compact else 'accel','xyz')
            a(262 if compact else 419,'toward','af' if compact else 'look','xyz')
            if not compact:a(424,'swing','err')
            a(266 if compact else 428,'yaw','H' if compact else 'yaw')
            a(267 if compact else 432,'velocity','desired','xyz')
            a(268 if compact else 433,'thrust','thrust','xyz')
            a(269 if compact else 434,'ref','thrust','xyz',pre=True)
        else:
            a(124 if compact else 161,'memory','o.delta_count','int',test='o.scan_updated')
            a(125 if compact else 163,'aim','t' if compact else 'carrot','xyz',
              test='o.step%20==0' if compact else '')
            if not compact:a(164,'nextPlan','nextPlan','int')
            a(126 if compact else 168,'toward','u','xyz')
            a(128 if compact else 170,'scout','p' if compact else 'scout','xyz')
            a(132 if compact else 174,'filtered','j,u.x(),u.y(),u.z()','passVector')
            a(134 if compact else 176,'velocity','w','xyz')
            a(135 if compact else 177,'accel','a','xyz')
            a(136 if compact else 178,'yaw','y' if compact else 'yaw')
            a(137 if compact else 179,'ref','a','xyz',pre=True)

    edit(LOOP,20,'for(auto m:s.motor_rpm)trace_flight::append(10,m);')
    edit('planner.cpp',131,'for(const auto&m:traffic){auto center=m.center(t);trace_flight::append(9,center.x(),center.y());}')

    edit('exploration.cpp',296,'trace_flight::begin();')
    edit('planner.cpp',116,'if(mode==1)trace_flight::buf[11]=trace_flight::buf[3];')
    edit('tracking.cpp',43,'trace_flight::append(11,evader.quat.x(),evader.quat.y(),evader.quat.z(),evader.quat.w());')

    for p,lines in files.items():
        src='\n'.join(lines)+'\n'
        if src!=sources[p]:(root/p).write_text(src)
    (site/'code.json').write_text(json.dumps(dict(events=events,sources=sources),separators=(',',':'))+'\n')
