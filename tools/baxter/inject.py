"""Emit stops inside the pinned C++ planner, leaving the displayed source intact."""
import hashlib
from pathlib import Path

SHA = "aa7e65b3acd8637b8898dc2bf802f04135ce73fca1c0463f0a579f3461acab09"
FUNCS = {
    24:"scene",41:"protected_scene",53:"dense",82:"tauten",115:"polish",
    166:"indexed",225:"release_arm",271:"release_approach",
    301:"synchronize",311:"transfer",346:"plan",
}
# Positions refer to the 388 lines of the authors' compact file.
AFTER = {
    18:'#include "hooks.hh"',
    35:'trace::report(35,nullptr,0,n);',
    48:'trace::report(48,nullptr,0,i,margin);',
    93:'trace::path(93,p);',
    110:'trace::path(110,p,pass+1);',
    116:'trace::path(116,p);',
    169:'trace::edge(169,a,b,side,limit); bool sawBlocked=false,sawGrowth=false,sawGap=false;',
    187:'if(!t)trace::point(187,r,side);',
    189:'if(!t)trace::point(side<0?189:188,r,side);',
    194:'if(!t)trace::point(194,r,side);',
    198:'if(!t)trace::edge(198,x,r,flip,d);',
    201:'if(!t)trace::edge(201,x,q,flip,h);',
    203:'if(!sawGrowth || beacon) {sawGrowth=true;trace::edge(203,x,q,flip,draws);}',
    215:'trace::path(216,p,side,draws);',
    218:'if(!sawGap){sawGap=true;trace::point(218,z,!flip,draws);}',
    229:'trace::edge(229,a,b,side,used);',
    233:'trace::edge(233,a,start,side,used);',
    249:'trace::path(249,path,side,used);',
    306:'trace::report(306,nullptr,0,int(knots.size()));',
    308:'trace::path(308,p);',
    315:'trace::point(315,c,first);',
    317:'trace::path(317,p,first,used);',
    319:'trace::path(319,q,1-first,used);',
    325:'trace::path(325,sync);',
    328:'trace::path(328,p);',
    338:'trace::path(338,from);',
    352:'trace::edge(352,a,b);',
    355:'trace::report(355);',
    373:'trace::path(373,path,used);',
}
# Keep the same predicates and branch placement. Bind each result once.
REPLACE = {
    49:'bool ok=edge(a,a,e)&&edge(b,b,e); trace::edge(49,a,b,ok,margin); if(ok)return e;',
    55:'if(!vamp::planning::validate_motion<Robot,W,resolution>(p[i-1],p[i],e)){trace::edge(55,p[i-1],p[i],int(i),resolution);return false;}',
    56:'trace::path(56,p,resolution);return true;',
    113:'trace::path(113,p);return p;',
    170:'bool direct=edge(a,b,e); trace::edge(170,a,b,direct,side); if(direct){Path p;p.push_back(a);p.push_back(b);return p;}',
    202:'''const bool beacon=t==15||t==255||t==4095||t==65535||t==524287;
if(!edge(x,q,e)){A.nodes[i].blocked=true;if(!sawBlocked||beacon){sawBlocked=true;trace::edge(202,x,q,flip,draws);}continue;}''',
    209:'if(!edge(B.point(j),z,e)){if(!sawGap){sawGap=true;trace::edge(209,B.point(j),z,!flip,draws);}break;}',
    221:'trace::report(221,nullptr,0,side,draws);return{};',
    269:'trace::report(269,nullptr,0,side,used);return{};',
    313:'bool direct=edge(a,b,e);trace::edge(313,a,b,direct,used); if(direct){Path p;p.push_back(a);p.push_back(b);return p;}',
    316:'bool valid=edge(c,c,e);trace::point(316,c,valid,first);if(!valid)continue;',
    342:'trace::edge(342,a,b,-1,budget-used);return indexed(a,b,e,rng,-1,budget-used,used);',
    379:'trace::path(379,path,int(path.size()));return int(path.size());'
}
def inject(path):
    data=path.read_bytes()
    assert hashlib.sha256(data).hexdigest()==SHA
    lines=[]
    for i,line in enumerate(data.decode().splitlines(),1):
        lines.append(REPLACE.get(i,line))
        entry=346 if i==347 else i
        if entry in FUNCS and i!=346:
            assert line.endswith('{'),(i,line)
            lines.append('trace::In scope('+str(entry)+');')
        if AFTER.get(i): lines.append(AFTER[i])
    return '\n'.join(lines)+'\n'
if __name__=='__main__':
    import sys
    Path(sys.argv[2]).write_text(inject(Path(sys.argv[1])))
