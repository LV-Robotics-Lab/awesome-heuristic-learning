"""Observe completed calculations at exact source lines. Keep originals for the reader."""

RACE = 'racing.cpp'
COMPACT = 'procedural_racing/hl_racing_compact.hpp'
PERF = 'procedural_racing/hl_racing_perf.hpp'
MARKS = {
    RACE:{
        35:'tap::log(1035,i,p.gates,p.tick);',
        36:'tap::observe(1036,obs);',
        37:'tap::motors(1037,a);',
        39:'tap::advance(1039,next.x);',
        43:'tap::judge(1043,verdict);',
        44:'if(!alternate)tap::judge(1044,verdict);',
        46:'if(verdict.pass)tap::log(1046,p.gates);',
        47:'if(!verdict.failure && p.tick<course.steps)tap::v(1047,p.s.x);',
        51:'tap::log(1051,p.tick,p.status,p.gates);',
    },
    COMPACT:{
        19:'tap::v(19,x);',
        22:'tap::v(22,R.col(2));',
        28:'tap::v(28,next);',
        48:'++tap::t.costs;',
        49:'if(tap::t.costs==1)tap::log(48,h,g,score);',
        50:'tap::v(49,exit,duration,tap::t.costs);',
        58:'tap::v(58,ref);',
        60:'tap::v(60,force);',
        71:'tap::log(71,c);',
        76:'tap::four(76,w);',
        78:'tap::log(78,lag);',
        81:'tap::log(81,roll,pitch);',
        89:'if(k%4==3)tap::four(89,z);',
        96:'tap::log(96,i,u[i],target);',
        98:'tap::four(98,u);',
    },
    PERF:{
        37:'tap::log(37,changed,power);',
        43:'tap::v(43,wind);',
        52:'tap::log(52,thrust);',
        63:'tap::v(63,wind,drag);',
        69:'tap::v(69,next);',
        114:'++tap::t.costs;',
        120:'tap::log(118,tap::t.costs,choices[0].time,choices[0].score);',
        135:'if(!launch)tap::v(135,miss,score);',
        144:'tap::v(144,miss,retry);',
        159:'tap::v(159,miss,improved);',
        163:'tap::v(163,miss,retry);',
        154:'tap::v(154,exit,duration);',
        155:'tap::v(155,bias);',
        167:'tap::v(167,bias);',
        169:'tap::log(169,t);',
        177:'tap::v(177,ref);',
        178:'tap::v(178,speed);',
        183:'tap::v(183,goal,c);',
        207:'if(j==3 && !tap::t.forecast)tap::four(206,u);',
        213:'tap::v(213,x);',
        215:'tap::four(215,w);',
        217:'tap::log(217,launch,changed);',
        220:'if(!power)tap::log(220,lag);',
        221:'tap::v(221,wind,drag);',
        227:'tap::log(227,power);',
        230:'if(launch||changed)tap::log(230,duration,tap::t.previews,tap::t.previewSteps);',
        231:'tap::four(231,desired);',
        237:'tap::log(237,i,out[i],target);',
        239:'tap::four(239,out);',
        243:'tap::v(243,b);',
        244:'tap::v(244,h);',
        252:'tap::log(252,c);',
        254:'tap::v(254,aim);',
        259:'tap::Forecast forecastScope;',
        272:'tap::virtualStep(y);',
    }
}


def observe(path,text):
    lines=text.splitlines(True)
    events=MARKS[path]
    for n,cmd in events.items():
        if path==COMPACT and n==78:
            # Inside the one-shot startup branch, after the actual assignment.
            assert lines[n-1].count("first=-1;")==1
            lines[n-1]=lines[n-1].replace("first=-1;", 'first=-1;'+cmd)
            continue
        if n in (98,239):
            assert 'return ' in lines[n-1]
            lines[n-1]=cmd+'\n'+lines[n-1]
        else:
            lines[n-1]+=cmd+'\n'
    return ''.join(lines)
