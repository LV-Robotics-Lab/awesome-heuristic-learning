// HP_BROWSER=chrome node tools/gallery.mjs [site URL]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4198/';
const tasks=['pen','ball','go63','morue','go2','g1walk','r1','elf3','agendex','mmpga','baxter','fivedemos','pixel','tiny-return','drive','mnist','imagenet','exoplanet','evolved-nir','table-grid','ocr','maskless','codefield','langid','sentiment-zh','commands','tinytts','emg','pybot','classic','kori-routes','kori-recommend','kori-grid','kori-mapf','domino','loopback','sketch-4kb','swiftvo','pulse-filter','pywake-steering','flow','battery53','patch-antenna','hedo','tanks','envpool','anonymous-cube','star-ferry','rps'];
const choices=[
  ['?chess=king&chessAt=last#morue','7,866'],['?chess=dev&chessN=53&chessAt=last#chess-sense','10,000'],
  ['#eight-arms','14,584'],['?eaPlan=proposal&eaArm=2&eaTarget=0&eaAt=6&eaMesh=1&eaView=touch#eight-arms','14,584'],
  ['?eaCell=cuarms9&eaPlan=cuarms&eaAt=1196&eaArm=1&eaMesh=1&eaView=touch#eight-arms','138,944'],
  ['#baxter','1,468'],['?rack=m0594&bxAt=check#baxter','1,468'],['?rackMM=625&bxAt=straight#baxter','1,468'],
  ['#skydio','3,600'],['?height=30#skydio','236'],['?height=100#skydio','3,600'],
  ['?airTask=dynamic_lidar#flight-lab','276,814'],['?airTask=static_depth#flight-lab','7.570'],
  ['?airTask=tracking&navCue=missing#flight-lab','95.01%'],['?airTask=depth&navMap=rooms#flight-lab','15.52%'],
  ['?airSeed=43010&airGust=5&flyAt=162#flight-lab','117/120'],
  ['?flight=compact&airSeed=43010&airGust=-2&flyAt=108#flight-lab','7/120'],['?airSeed=43010&airGust=5&airSide=tape&flyAt=167#flight-lab','0/120'],
  ['#flight-lab','118/120'],['?flight=compact&course=stress&airSeed=43010#flight-lab','120/120'],
  ['?flight=perf&course=dev&airSeed=620005#flight-lab','620005'],['?course=slalom_loop&airSeed=910008#flight-lab','910008'],
  ['#reflex-forge','29/32'],['?rfSeed=404&rfPolicy=gen0#reflex-forge','101,532'],
  ['?rfPolicy=lab-swing&rfSeed=505&rfLayout=ceiling&rfCompare=1#reflex-forge','32/32'],
  ['#frontier-program','5,952'],['?frontierPair=18&frontierStep=1627#frontier-program','5,952'],
  ['?frontierVersion=feedback&frontierStep=5#frontier-program','5,952'],
  ['#drone-race-lab','7.602'],['?fishMode=blind#drone-race-lab','4.101'],
  ['#hedo','24 × 24'],['?cloth=sphere#hedo','40 × 40'],
  ['#sentiment-zh','10,525'],
  ['#pulse-filter','507'],['?signal=clean#pulse-filter','5.681'],
  ['#pywake-steering','192'],['?windSeed=7065#pywake-steering','5,840'],['?windSeed=lillgrund&windView=vane#pywake-steering','7,224'],
  ['#kilobyte-libero','520'],['?kbSet=matched&kbLayout=15&kbPolicy=994#kilobyte-libero','520'],['?kbSet=fresh&kbLayout=15&kbPolicy=990#kilobyte-libero','520'],
  ['#kori-routes','525'],['?routeTask=tsp&routeCase=a280&routeMode=3&routeSeed=509#kori-routes','525'],
  ['#kori-shop','209,232'],['?ksCase=orb03&ksMode=6&ksSeed=8191&ksCue=search#kori-shop','209,232'],
  ['#kori-blocks','3,893'],['?towerCase=59&towerMethod=anchored#kori-blocks','3,893'],
  ['#kori-falkenauer','384'],['?binCase=t60_07&binMethod=repair#kori-falkenauer','384'],
  ['#code-general-tracking','1.06'],['?cgtTest=side&cgtFrame=126#code-general-tracking','1.06'],['#olympics','1,520,996'],
  ['#kori-sets','1.319'],['?setTask=cut&setCase=G22&setMode=4&setSeed=401#kori-sets','1.219'],
  ['#kori-graphs','132'],['?kgTask=clique&kgGraph=brock200_1&kgMode=3#kori-graphs','102'],
  ['#kori-puzzle15','4,000,000'],['?p15Set=generated&p15Case=1&p15Mode=4#kori-puzzle15','4,000,000'],
  ['#kori-recommend','3,072'],['?recSeed=61001&recWorld=hidden&recCue=change#kori-recommend','512'],
  ['#push-alphabet','138'],['?paWord=I&paSeed=0#push-alphabet','6.7'],
  ['#ding-g1','21,045'],['?dingClip=demo&dingCase=mu_0.6#ding-g1','14.47'],
  ['#tiny-vad-hl','1,686'],['?vadClip=yes#tiny-vad-hl','42'],
  ['#tiny-shift-mnist','9,595'],['?tsImage=259&tsX=0&tsY=-4#tiny-shift-mnist','9,480'],
  ['#kori-language','9,368'],['?langSample=door#kori-language','6,133'],
  ['#kori-racing','102,333'],['?raceSeed=957407521&raceMode=0#kori-racing','102,333'],
  ['#backer-go2','100'],['?backerSeed=1099#backer-go2','100'],
  ['#kori-metaworld','448,000'],['?kmTask=stick-push&kmVersion=expert&kmSeed=10000#kori-metaworld','892/896'],
  ['#kori-grid','2,400'],['?gridTask=box&gridV=4&gridCue=unlock#kori-grid','158,533'],['?gridTask=boss&gridV=3&gridView=map#kori-grid','2,400'],
  ['#kori-mapf','1,950'],['?fleet=340&priority=s_repair#kori-mapf','281,946'],
  ['#tinytts','13,696'],['#tts993','15,250'],['#hl-lab-parking','5.38'],['?parkRun=80000&parkRound=first#hl-lab-parking','27.2'],
  ['?omokBudget=512#omok-hl','40'],['?wiring=3#anonymous-cube','1,565'],['?sfRoute=997&sfTurn=25#star-ferry','600,000'],['?fashionIndex=12#fmnist-hl-reg','191'],
  ['?lidarCourse=corridor_3box&lidarSeed=813701#go2-lidar','211/220'],
  ['?task=fault&layout=21#tiny-hl','22/22'],['?task=cube&condition=shifted&layout=1#five3887','0.081°'],
  ['?task=reserve-47#nerogolf','23/24'],
  ['?pureIndex=18&pureCase=combo&pureBytes=577#pure-hl-mnist','150,000'],['?strokeIndex=6#strokesum','9,504'],
  ['?glyph=2#omni','256/400'],
  ['?fashion=0#four-cv','93.61'],
  ['#q4flight','1,600'],['?q4Mode=zero#q4flight','64/64'],['?q4Mode=tight#q4flight','94'],
  ['?q4Mode=slit&q4At=2193&q4Cam=slot#q4flight','3,392/3,392'],['?q4Mode=slit-tight&q4At=5313&q4Cam=slot#q4flight','2.180'],
  ['#ocr','1,073'],
  ['?grip=fingers-05t&seed=845230#pen','1,370'],['?grip=fingers-05m&seed=845742#pen','584'],
  ['?grip=fingers-05g&seed=845755#pen','37,632'],['?grip=fingers-05t&seed=845437#pen','1,927'],
  ['?grip=pearl-wide&seed=73103011#pen','29/32'],['?grip=pearl-self-box&seed=73103008#pen','0/32'],
  ['?grip=seven&seed=1034312#pen','1034281'],['?grip=seven-hour&seed=1034312#pen','350.775'],
  ['?grip=noesis&seed=10075554#pen','1,056'],['?grip=noesis-wide&seed=1845266#pen','1845536'],
  ['?grip=whole&seed=11937687497#pen','2,048'],['?grip=whole-base&seed=11937687497#pen','2,048'],
  ['#yang-rod','18,000'],['?rodAt=300&rodTC=3&rodModel=none#yang-rod','8.61558'],['?rodHz=1&rodModel=constant#yang-rod','194,400'],
  ['#battery53','14,170'],['?sampleSet=hust#battery53','144,366'],
  ['#g1trail','34,365,151'],['?trail=a01&trailAt=1000#g1trail','48.443'],['#g1bike','415'],['?bike=bolted&rider=1&ride=shove-left-150N-at-5s&bikeAt=post#g1bike','420'],
  ['?traffic=line#drive','610,310'],['?traffic=line&track=D-007&pilot=V5&versus=V6#drive','1,168'],
  ['#hog979','9,870'],['?hogIndex=320#hog979','10,000'],['?hogIndex=902#hog979','2,880'],
  ['#promptpo','768'],['?control=reach&round=1&seed=0#promptpo','768'],['?control=swim&round=5&seed=63#promptpo','768'],
  ['?control=hopper&round=1&seed=4#promptpo','256,000'],['?control=double&round=5&seed=6#promptpo','768'],
  ['?control=ant&round=5&seed=52&trig=arm64#promptpo','744.57'],['?control=cheetah&round=1&seed=1#promptpo','744.57'],
  ['#mmpga','149'],['?way=1#mmpga','149'],['#motion','240'],['?layout=2&pair=1&revision=constant#motion','240'],['?layout=g11&revision=forward#motion','240'],
  ['?cue=retry#libero-67kb','160/160'],
  ['?foam=pa&seed=100&cue=retry#novak-jepa','19/20'],['?foam=pa&seed=109&cue=end#novak-jepa','123'],
  ['?cue=fit#novak-jepa','2,808'],['?seed=101&cue=split#novak-jepa','331'],
  ['#microduck-boogie','23.04'],['?beatMode=blind&beatSeed=200000&beatAt=125#microduck-boogie','23.04'],
  ['#microduck-repair','0.1882'],['?drCase=env_03.heldout.1002#microduck-repair','18/60'],
  ['#swiftbox','35,822'],['?boxSample=cat#swiftbox','35,822'],
  ['#mnist-shrink160','9,912'],['?shrinkIndex=321#mnist-shrink160','5,576'],
  ['#simon-wbt','500'],['?simonTick=245#simon-wbt','500'],
  ['#lsy-safe4','36'],['?lsySeed=4001&lsyCue=change#lsy-safe4','4.36'],
  ['#latex-ocr','150'],['?formula=rotation_matrix#latex-ocr','79'],
  ['#acerola-cube','810'],['?turnSeed=10213&turnCase=push2#acerola-cube','810'],
  ['#photo-gate','v06'],['?pet=0&light=night#photo-gate','v06'],
  ['#monobow','A4'],['?mbCase=test05&mbTake=1&mbCue=end#monobow','A4'],
  ['#nativepilot-so101','NativePilot'],['?npSeed=25&npCue=end#nativepilot-so101','NativePilot'],
  ['#nano-sign','6,784'],['?signIndex=12#nano-sign','43,000'],
  ['#kori-digits','160,000'],['?shiftDir=up&shiftIndex=92#kori-digits','9,506'],
  ['#kori-bandit','61,440,000'],['?banditProblem=5&banditSeed=9727&banditPolicy=Global#kori-bandit','61,440,000'],
  ['#cruzr-assembly','2,128'],['?chessAt=blockade#rust-hl-chess','655'],
  ['#kori-cache','6,015'],['?cacheSlots=500&cacheRule=blend#kori-cache','36,090'],
  ['#microduck-hl','4,102'],['?mhCase=r004852&mhTick=241#microduck-hl','4,102'],
  ['#microduck-zero','347,840'],['?duck=push320-251-back-3&duckTick=163#microduck-zero','133/168'],
  ['#microduck-kaiwen','1,836'],['?kwFit=after&kwPose=live22#microduck-kaiwen','414'],
  ['#s10piper','39,200'],['?lesson=ascent&version=initial#s10piper','39,200'],
  ['?wbcTick=4021#g1-wbc','22,217'],
  ['#pace17','184,455'],['?pacePolicy=17&pacePair=1&paceTick=200&paceOp=140#pace17','253/256'],
  ['#g1-cem-walk','1.46'],['?cemCase=2&cemSide=0#g1-cem-walk','2.16'],
  ['#dyno-g1','617,889'],['?race=opus&raceSeed=119#dyno-g1','34.72'],
  ['#g1-tennis','5009'],['?gtPlay=single&gtSeed=4000&gtAt=5#g1-tennis','5009'],
  ['#zllm-gait','480,579'],['?zGait=flat-roll-112&zTick=795#zllm-gait','480,579'],
  ['#o1','246,993'],['?course=gap22#o1','246,993'],['?o1Plan=reverse#o1','246,993'],
  ['#walk977','1,040'],['?walker=go1&shove=0.5&seconds=20#walk977','15.814'],
  ['?walk=hits&test=course&seed=90031000#go2','1,998'],['?walk=hits&test=stock&seed=90031399#go2','8,419,383'],
  ['?walk=hits&test=stress&seed=90031174#go2','2,000'],
  ['?walk=gerald&test=main&seed=5000000#go2','229/300'],['?walk=gerald&test=slip&seed=69612941#go2','229/300'],
  ['#go2','1,490'],['?test=offset&sensor=plus15&version=4&seed=3930861555#go2','1,490'],
  ['?pushPolicy=360#pixel','56,729'],['?pushPolicy=257&pushSeed=300360#pixel','58,289'],
  ['?pushPolicy=283&pushSeed=100468#pixel','100468'],
  ['#lambda-star','935'],['#penlogic','698'],['?pushPolicy=2032#pixel','621'],
  ['?task=disturb&revision=richard&push=2&layout=20007#jepa-copula','340,196'],['?voFrame=442#swiftvo','16,801'],['#sketch-4kb','309,936'],['#emnist','18,692'],['#ftlc','9,912'],['#evolved-nir','1,422'],['?sample=18#ethanol-window','479'],['#word-switch','321/400'],['?dance=81#r1','30,504'],
  ['?condition=push&trial=44#codetrack','260,470'],['?elf=ccw#elf3','19.986'],
  ['#exoplanet','6,136'],['?star=EPIC_212428509&model=141#exoplanet','6,136'],['?star=TIC_365509373&model=141#exoplanet','0.000707'],
  ['#algodig','496'],['?digClip=35&digReverse=1#algodig','477'],
  ['?myoTask=arm&myoPath=eight&myoSample=24&myoPolicy=rehearsed&myoNoise=1#myo-reach','12.5'],
  ['?myoTask=arm&myoPath=eight&myoSample=24&myoPolicy=feedback#myo-reach','585'],
  ['?myoTask=body&myoSeed=15970075#myo-reach','254'],['?myoTask=body&myoPolicy=open#myo-reach','251'],
  ['#myo-reach','252'],['?myoSeed=15970037#myo-reach','56'],['?myoGoal=fixed#myo-reach','252'],
  ['#sharpa-walk','2,145'],['?gait=B0#sharpa-walk','2,145'],
  ['#sharpa-general','250'],['?sgSlot=D10&sgPose=25#sharpa-general','250'],
  ['?grip=eason&seed=870035#pen','540'],
  ['?grip=smooth&seed=200000#pen','90'],['?grip=smooth-hybrid-poke&seed=845230#pen','90'],
  ['?grip=swivel&seed=1861891138#pen','235'],['?grip=swivel-base&seed=1861891138#pen','235'],
  ['#sharpa-lift','457'],['?wave=201#sharpa-lift','0.184'],
  ['?grip=look-direction&seed=1845240#pen','879'],['?grip=look&seed=1845257#pen','895'],
  ['?grip=catch995&seed=845239#pen','845346'],['?grip=catch995-wide-thick&seed=845346#pen','995'],
  ['?grip=catch995-spread&seed=2010001#pen','512'],['?grip=settle&seed=845241#pen','3,890'],['?grip=settle&seed=88000000#pen','3,890'],
  ['?grip=settle-skip&seed=845241#pen','620'],['?grip=rehearse&seed=845241#pen','384'],
  ['?grip=rehearse-base&seed=845241#pen','384'],
  ['#pen','6,144'],['#ball','210,000'],['?ballPolicy=card#ball','112,176'],['?ballPolicy=card&cardItem=halo#ball','112,176'],
  ['?control=chairs&seed=74#envpool','349,468'],['#code2control','3.42'],['?c2Skill=bulb_stiff#code2control','31'],['?c2Skill=cube#code2control','31'],['?c2Skill=pen&c2World=mismatch_late#code2control','3.42'],['#dex5s-pair','740.50'],['?slip=2&orbit=clock#dex5s-pair','740.50'],['?ballPolicy=91#ball','130,000'],['#dexcuber','1,944'],['#cyberdex','124'],['?dexMove=roll#cyberdex','124'],['#go63','105,412'],
  ['?goRound=9&goCompare=8&goPly=8#go63','1,116'],['?player=62-selected&goRound=149&goCompare=148&goPly=8#go63','1,116'],['#rps','321,040'],['#g1walk','551,000'],['#g1-snowboard','5,166'],['#boneseed','8,700'],['#g1nav','270,652'],['?course=turn&navSeed=42#g1nav','67,663'],['#g1-996','93/96'],['#g1flip','2,016'],['#zero-nn-g1','355'],['#agendex','962'],['?graspScene=belt#agendex','219'],['?graspScene=bowl&seed=20001#agendex','219'],['#fivedemos','3,072'],
  ['#codefield','621'],['#backflip','400,000'],['#cifar100','72.07'],['#bottle-line-counter','104'],['#jepa-copula','128,536'],['?task=shuffle&layout=27#jepa-copula','54'],
  ['?task=stack#jepa-copula','496,860'],['?task=stack&revision=single&layout=28#jepa-copula','19.370'],
  ['?task=disturb&push=2&layout=20000#jepa-copula','400'],['#jepa4plus1','4,391'],['?revision=v2#jepa4plus1','23,423'],
  ['?task=cube&revision=first#jepa4plus1','4,391'],['?revision=state#jepa4plus1','1,449'],['#giuliano','4,057'],['#jepa1827','7,500'],['?task=airpods_insertion&arm=white&layout=first-2&revision=masked#jepa1827','2,880'],
  ['#pochen-jepa','38,671'],['?task=marker_insertion&layout=perturbed-350#pochen-jepa','38,671'],
  ['#jepa4993','4,993'],['?task=cube&layout=7-9#jepa4993','4,993'],
  ['?layout=all-299&revision=adapt#jepa1827','998'],['?layout=table-2&revision=masked#jepa1827','219'],
  ['?task=rs-Lift&seed=300000&servo=0#golf-robot','1,982'],['?task=rs-Stack&seed=300025&servo=1#golf-robot','1,982'],['?task=rs-PickPlaceCan&seed=300048&servo=0#golf-robot','1,982'],['?task=rs-NutAssemblySquare&seed=300098&servo=1#golf-robot','1,982'],
  ['?task=mw-push&seed=300000#golf-robot','781,888'],['?task=mw-drawer-close&seed=300095#golf-robot','4,816'],['#golf-robot','2,477'],['?task=hand&seed=300016#golf-robot','2,477'],
  ['#hl15mw','4,997'],['?task=StickPull&layout=74&revision=loss#hl15mw','4,997'],
  ['?task=push&layout=559#hl15','133,881'],['?task=buds&layout=1244&actor=ref#hl15','14,484'],
  ['?cup=2&cupMode=gentle#g1world','3.3.2'],['?carton=302&cartonMode=tactile#g1world','3.3.2'],
  ['?hcuSeed=930839168&hcuPolicy=02#offline-browser','288'],['#g1-dishes','22,008'],['?task=swap&revision=reset&layout=01-PAJE#jepa-jiufeng','384'],
  ['?task=swap&revision=fixed&layout=16-PJAE#jepa-jiufeng','384'],['#jepa-jiufeng','0.70'],['?task=tracking&revision=scheduled&layout=40100#jepa-jiufeng','0.70'],['#jepa2265','34'],['#jepa1593','34'],['#jepa-fivecpu','254,900'],['#jepa4868','460'],['#code2jepa','31,592'],['#jepa4948','0.01131'],
  ['?env=lunar&policy=timing&start=72050&edit=20#classic','21,504'],
  ['?env=acro&policy=gauges&gauge=B1_2&start=3088134597945439696#classic','198,641'],
  ['?env=walker&policy=simple-shinka&start=0#classic','15,207'],['?env=walker&policy=feedback#classic','297,074'],
  ['#cbwbt','18,000'],['?tracker=82#cbwbt','15,000'],['?clip=booster&condition=hardware#cbwbt','9,000'],['?clip=unitree_g1&condition=hardware#cbwbt','54,000'],['?clip=t2&level=0#cbwbt','54,000'],
  ['#kori-locomotion','60,000'],['?control=swim#kori-locomotion','240,000'],
  ['#twintable','124/124'],['?task=bud&layout=809&shift=1&revision=after#twintable','124/124'],
  ['#kori-transport','1,024'],['#jepa3d','4,489'],['#one-miss','122.4'],['#hl3550','3,550'],['#kori-load','168'],['#kws','23'],['#wake-score','4,890'],['#domino','327'],['?domino=36009#domino','327'],['#novak101','180'],['?seed=300&layout=block&revision=initial&cue=grip&draw=boxes#novak101','180'],['#hl879','879'],['?task=sequence&layout=paired&seed=9#hl879','879'],['#retry','500'],['?fixture=T001&rule=Delayed&sight=partial#retry','500'],['#pushjepa','10037'],['?seed=30000&depth=level#pushjepa','10037'],['#loopback','384'],['#camera4999','4,999'],['#tiny-return','610'],['#billiards','600'],['#air-hockey','60'],['#five4564','4,564'],['#maskless','236'],['#ink396','3,920,000'],['#drive','105,626'],['?traffic=highway#drive','12,080'],['?traffic=roundabout#drive','4,535'],['#evojepa','2,999'],['#dex-keypoints','12,960'],['#nero','14,098'],['#nerone','8,717'],['#piper3658','3,658'],['?revision=301&layout=84&paint=EPJA#green-j','324'],['#jepa2985','2,985'],['#kori-fetch','1,662'],['#kori-adroit','64,000'],['?task=hammer&revision=pulse#kori-adroit','1,024'],['?fixture=probe&task=push#jepa999','500'],['#airpods499','499'],['#jepa-hl','287'],['#kori-five','2,460'],['?task=cube&revision=gerald-strong&layout=1#kori-five','2,545'],['#make-it-miss','49,999'],['?task=earbuds&cue=white&revision=next#make-it-miss','576'],['?task=earbuds&revision=frontier&shift=1#make-it-miss','574'],['#letters1746','785'],['#demoparty','1,200'],['#myjepa','24,980'],['#jepa999','15,684'],['#mnist','100,000'],['?model=86#mnist','100,000'],['?model=78#mnist','1,317'],['#imagenet','32,997'],['#hlimage','4,000'],['#wuji','50.62'],['?wuji=paced&wujiWide=1#wuji','1,024'],['#langid','2,368'],['#nlp-rules','186'],['#table-grid','40.09'],['#commands','6,835'],
  ['#emg','56,600,000'],['#pybot','11,155'],['#pixel','495'],['#classic','287,049'],['?env=acro&policy=golf&start=300145#classic','519,521'],['?policy=golf&env=inverted&start=851027616#classic','500,000'],['?env=acro&policy=treeyeert#classic','634,746'],['#flow','7.425'],['#patch-antenna','128'],['?patch=20&patchModel=9#patch-antenna','H10'],['#tanks','0.218923'],['#envpool','2,339,427'],
  ['#hl-lab-handwriting','7,559'],
  ['#go','545,534'],['?player=62-selected#go63','106,219'],['?player=63-start#go-check','100,987'],
  ['?player=62-start#go-check','120,951'],['?grip=reach&seed=88000000#pen','1,536'],['?grip=rulf&seed=4024983466#pen','1,017'],['?grip=rulf-wide-base&seed=4024983466#pen','1,020'],['#ruhl','785'],['?grip=adjusted#pen','17.6'],
  ['#ant','5,000'],['?control=gait#ant','50,000'],['?control=cheetah&policy=staged#envpool','5,000'],
  ['?control=walker&policy=mass&seed=6136582372#envpool','87/96'],
  ['?control=walker&policy=cpg-run&seed=1000#envpool','5,908.58'],
  ['?control=walker&policy=cpg-basic&seed=1004&walkerCue=drift-action#envpool','1,475,844'],
  ['?control=walker&policy=cpg-mpc&seed=1000&walkerCue=plan-5-8#envpool','1,475,844'],
  ['?control=walker&policy=mass&seed=6153666771#envpool','87/96'],
  ['?env=lunar&policy=luoject&start=10999#classic','8,937'],
  ['?env=lunar&policy=luoject-initial&start=11135#classic','8,937'],
  ['?control=cheetah&policy=envpool#envpool','2,816']
];
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader']});
let count=0,details=0;
const missed=new Set();
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // The citation panel is immediately accessible on a cold direct link.
  // Force the six-line policy to arrive after the visitor has opened it.
  const delayed='**/classic/index.js*';
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  await page.route(delayed,async route=>{await gate;await route.continue()});
  await page.goto(new URL('?env=acro&policy=treeyeert#classic',base).href,{waitUntil:'domcontentloaded'});
  const check=page.locator('#run-checks');
  try{
    await page.locator('button.check-toggle[aria-expanded]').click();
    assert.ok((await check.innerText()).includes('634,746'));
  }finally{release()}
  await page.locator('.step:enabled').waitFor();
  assert.ok(await check.isVisible());
  assert.ok((await check.innerText()).includes('634,746'));
  await page.unroute(delayed);
  for(const width of [1440,375,320]){
    await page.setViewportSize({width,height:width===1440?920:810});
    const zh=width!==1440;
    for(const [route,expected] of width===320?choices.slice(0,5):choices){
      const url=new URL(route,base);
      if(zh)url.searchParams.set('lang','zh');
      await page.goto('about:blank');
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      if(url.hash==='#flight-lab'&&url.searchParams.has('airGust')){
        const air=page.locator('.air-race[data-ready=true]');
        await air.waitFor();
        assert.equal(await air.getAttribute('data-stream'),url.searchParams.get('airSide')||'pilot');
        assert.equal(await air.getAttribute('data-tick'),url.searchParams.get('flyAt'));
      }
      if(url.hash==='#g1-wbc'){
        await page.locator('.lab-note .blurb').filter({hasText:'22,217'}).waitFor();
        assert.equal(await page.locator('.g1-skill').inputValue(),'22');
        const wbc=page.locator('.g1-wbc[data-ready=true]');
        assert.deepEqual(JSON.parse(await wbc.getAttribute('data-stats')),
          {ticks:22217,writes:222127,unwritten:46,rescues:605,policyError:0,writeError:0});
        assert.equal(await wbc.getAttribute('data-tick'),'4021');
        assert.equal(await wbc.locator('.wbc-clip option').count(),31);
        await wbc.locator('.reset').click();
        assert.equal(await wbc.getAttribute('data-line'),'233');
        assert.equal(await wbc.locator('.wbc-goal').innerText(),'—');
        await wbc.locator('.step').click();
        assert.equal(await wbc.getAttribute('data-line'),'234');
        await wbc.locator('.rv-end').click();
        assert.equal(await wbc.getAttribute('data-tick'),'22216');
        assert.equal(await wbc.locator('.wbc-writes').innerText(),'0');
      }
      if(url.hash==='#reflex-forge'){
        const lab=page.locator('.rf[data-rf-playing]');
        await lab.waitFor();
        assert.equal(await lab.getAttribute('data-rf-policy'),url.searchParams.get('rfPolicy')||'lab-final');
        if(url.searchParams.has('rfCompare'))assert.equal(await lab.locator('.rf-ghost').getAttribute('aria-pressed'),'true');
      }
      const button=page.locator('button.check-toggle');
      // Some demos attach their evidence after fetching the example index.
      await page.locator('button.check-toggle[aria-expanded]').waitFor({state:'attached'}).catch(error=>{
        throw new Error('Missing verification on '+url.href+' at width '+width,{cause:error});
      });
      assert.equal(await button.textContent(),zh?'复现核对':'Verification');
      const tabs=page.locator('.lab-tabs a');
      assert.deepEqual(await tabs.evaluateAll(aa=>aa.map(a=>a.hash.slice(1))),tasks);
      assert.equal(await tabs.evaluateAll(aa=>new Set(aa.map(a=>a.offsetTop)).size),1);
      assert.equal(await button.getAttribute('aria-expanded'),'false');
      assert.equal(await page.locator('dialog[open]').count(),0,'Unexpected project notes on '+url.href);
      await button.click();
      const box=page.locator('#run-checks');
      await box.waitFor();
      assert.equal(await button.getAttribute('aria-expanded'),'true');
      assert.ok((await box.textContent()).includes(expected),route);
      const links=await box.evaluate(el=>{
        if(el.scrollWidth>el.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)
          throw Error('Horizontal overflow on '+location.href);
        return [...el.querySelectorAll('a')].map(a=>a.href);
      });
      assert.equal(links.length,3);
      const prefix='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/';
      for(const u of links)
        assert.ok(u.startsWith(prefix)&&existsSync(new URL('../'+u.slice(prefix.length).split('#')[0],import.meta.url)),u);
      await button.press('Escape');
      await box.waitFor({state:'hidden'});
      const item=await page.evaluate(()=>{
        const b=document.querySelector('.lab-note button.notes');
        if(!b||!b.getClientRects().length)return null;
        b.click();
        const title=document.querySelector('dialog[open] #dialog-title');
        return title?.textContent.trim()||false;
      });
      if(item===false)missed.add(url.hash);
      if(item)details++;
      count++;
    }
  }
  for(const lang of ['en','zh']){
    const url=new URL('jiayi/'+(lang==='zh'?'?lang=zh':'')+'#discussion',base);
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.locator('#discussion .thread-list').first().waitFor();
    const vision=await page.locator('#vision').evaluate(node=>({
      shown:[...node.querySelectorAll('a.go-link')].map(a=>a.href),
      sources:[...node.querySelectorAll('details a')].map(a=>a.href),
      programs:node.querySelectorAll('details tbody tr').length,
      refs:window.evidence.article.refs
    }));
    assert.equal(vision.programs,8);
    assert.equal(vision.sources.length,new Set(vision.sources).size);
    for(const url of vision.refs)assert.ok(vision.sources.includes(url),url);
    assert.deepEqual(vision.shown.map(s=>new URL(s).searchParams.get('example')),['1','0']);
    for(const url of vision.shown){
      assert.equal(new URL(url).hash,'#cifar100');
      assert.ok(!new URL(url).searchParams.has('model'));
    }
    const list=page.locator('#discussion li');
    const items=await list.evaluateAll(rows=>rows.map(r=>({
      id:r.dataset.project,sources:[...r.querySelectorAll('.thread-posts a')].map(a=>a.href),
      notes:r.querySelector('a').href,run:r.querySelector('.go-link')?.href
    })));
    assert.equal(items.length,39);
    assert.deepEqual(items.find(r=>r.id==='functional-choice').sources,[
      'https://x.com/chenru_duan/status/2138813105027285353',
      'https://x.com/Trinkle23897/status/2138824366423257484',
      'https://x.com/chenru_duan/status/2138826506575008000'
    ]);
    const hardware=items.find(r=>r.id==='locomotion-challenge');
    assert.ok(hardware&&!hardware.run);
    assert.deepEqual(hardware.sources,[
      'https://x.com/Trinkle23897/status/2138731170716414161',
      'https://x.com/mike_chong_zh/status/2138392118817444317',
      'https://x.com/Trinkle23897/status/2139254319799284129',
      'https://x.com/Trinkle23897/status/2139256713501188194',
      'https://x.com/Trinkle23897/status/2138392604522025261',
      'https://x.com/mofamulumulu/status/2138402245448532382',
      'https://x.com/Trinkle23897/status/2138423369695723567'
    ]);
    assert.equal(new Set(items.map(r=>r.id)).size,items.length);
    const expectedWeng={'locomotion-challenge':5,pybot:2,pen:3,deng:3,life:2,render:2,
      r1:0,codetrack:0,elf3:0,penlogic:0,'lambda-star':0,'wukong-hl':0};
    const linked=await page.evaluate(()=>window.postLinks);
    let quotes=0;
    for(const {id,notes,run,sources} of items){
      assert.ok(sources.length>=2);
      for(const href of sources)assert.ok(href.startsWith('https://x.com/')||
        (id==='pybot'&&href==='https://github.com/huggingface/pybot')||
        (id==='go'&&[linked.go['Independent analysis'],linked.go['Game matches'],new URL((lang==='zh'?'?lang=zh&':'?')+'player=63-selected&rival=pachi&game=1&move=147#go-check',base).href].includes(href))||
        (['r1','codetrack','elf3','jethexa'].includes(id)&&href===linked[id]['Hardware trials'])||
        (['lambda-star','wukong-hl','penlogic','jethexa','s10piper'].includes(id)&&href===linked[id].Code)||
        (id==='deng'&&href===new URL((lang==='zh'?'?lang=zh':'')+'#fivedemos',base).href)||
        (id==='deng'&&href===new URL('jepa/'+(lang==='zh'?'?lang=zh':''),base).href)||
        (id==='so101'&&href.startsWith(base)&&new URL(href).hash.startsWith('#notes-so101/')),href);
      const weng=sources.filter(h=>h.includes('/Trinkle23897/status/'));
      if(id==='pybot')assert.equal(weng.length,2);
      else quotes+=weng.length;
      assert.equal(weng.length,expectedWeng[id]??1,id);
      assert.equal(new Set(sources).size,sources.length,id);
      for(const s of sources.filter(s=>s.startsWith('https://x.com/')))assert.ok(Object.values(linked[id]).includes(s),s);
      const prefix=lang==='zh'?'?lang=zh':'';
      assert.equal(notes,new URL(prefix+'#notes-'+id,base).href);
      const expected={
        intact5kb:'task=swap&revision=reset&layout=01-PAJE#jepa-jiufeng',
        rulf:'grip=rulf&seed=4024983466#pen',
        jepa1827:'task=marker_insertion&revision=robust&layout=757#jepa1827'
      }[id];
      if(expected)assert.equal(run,new URL(prefix+(lang==='zh'?'&':'?')+expected,base).href);
      else if(run)assert.equal(run,new URL(prefix+'#'+(id==='go'?'go63':id),base).href);
    }
    assert.equal(quotes,42);
    const checkbox=page.locator('.thread-toggle input');
    for(const width of [1440,820,375,320]){
      await page.setViewportSize({width,height:820});
      assert.ok(await page.locator('#discussion').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await checkbox.check();
      assert.deepEqual(await list.evaluateAll(rr=>rr.map(el=>el.dataset.project)),items.filter(r=>r.run).map(r=>r.id));
      assert.equal(await list.count(),22);
      await checkbox.uncheck();
      assert.equal(await list.count(),items.length);
    }
    await page.locator('[data-project=locomotion-challenge] a').first().click();
    const challenge=page.locator('dialog[open]');
    await challenge.waitFor();
    assert.ok((await challenge.innerText()).includes('90%'));
    const exported=await page.locator('#markdown').evaluate(async a=>({
      filename:a.download,body:await (await fetch(a.href)).text()
    }));
    assert.equal(exported.filename,lang==='zh'?'README.zh-CN.md':'README.md');
    const links=Array.from(exported.body.matchAll(/\]\(([^)\s]+)\)/g),m=>m[1]);
    assert.equal(links.length,new Set(links).size);
    assert.ok(links.every(href=>/^(?:https:\/\/|#)/.test(href)));
    assert.equal(links.filter(href=>href.includes('/main/.github/')&&href.endsWith('.svg')).length,4);
    assert.ok(links.includes(lang==='zh'?'#引用':'#citation'));
    assert.ok(exported.body.includes('/main/docs/assets/mark.svg"'));
    assert.equal(await challenge.locator('.notes-run,#player').count(),0);
    assert.equal(await challenge.locator('.links a[href^="https://x.com/"]').count(),10);
    for(const id of ['2139254319799284129','2139256713501188194'])
      assert.equal(await challenge.locator('.links a[href$="/'+id+'"]').count(),1);
    assert.equal(await challenge.locator('.links a[href$="/2138607458885173559"]').count(),1);
    assert.ok(await challenge.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.goto(new URL((lang==='zh'?'?lang=zh':'')+'#feng-racing',base).href,{waitUntil:'domcontentloaded'});
    const flight=page.locator('dialog[open] .flight-edits');
    await flight.waitFor();
    const settings=await flight.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[
      row.querySelector('a').href,row.cells[2].innerText,row.cells[3].innerText
    ]));
    assert.deepEqual(settings,[[39,38,0],[42,38,72],[43.5,80,84],[45,142,97],[49,187,99],[52,117,97]]
      .map(([time,lines,rate])=>['https://www.bilibili.com/video/BV1Qj2rzvEp4/?t='+time,String(lines),rate+'%']));
    assert.equal(await page.locator('dialog[open] .flight-compare a').count(),4);
    assert.equal(await page.locator('dialog[open] .flight-compare a[href$="#q4flight"]').count(),2);
    assert.equal(await page.locator('dialog[open] .flight-compare a[href$="#flight-lab"]').count(),1);
    assert.equal(await page.locator('dialog[open] .notes-run').count(),0);
    assert.ok(await challenge.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.locator('[data-project=so101] a').first().click();
    await page.locator('dialog[open]').waitFor();
    assert.ok((await page.locator('dialog[open]').innerText()).includes('SO-101'));
    const selects=page.locator('dialog .clip-selectors select');
    assert.equal(await selects.count(),2);
    assert.equal(await selects.first().inputValue(),'overview');
    assert.equal(await selects.first().locator('option').count(),4);
    await selects.first().selectOption('slots');
    assert.equal(await selects.last().locator('option').count(),8);
    const wrist=await page.evaluate(()=>window.catalog.entries.find(e=>e.id==='so101').films.findIndex(f=>f.clip==='slots/wrist-look'));
    await selects.last().selectOption(String(wrist));
    assert.ok((await page.locator('#player video').getAttribute('src')).endsWith('wrist-look-'+lang+'.mp4'));
    await selects.first().selectOption('rings');
    assert.equal(await selects.last().locator('option').count(),14);
    await selects.first().selectOption('cube');
    assert.equal(await selects.last().locator('option').count(),6);
    await page.goto(new URL((lang==='zh'?'?lang=zh':'')+'#notes-so101/rings/fails',base).href);
    await page.locator('#player video[src$="/fails.mp4"]').waitFor({state:'attached'});
    assert.equal(await selects.first().inputValue(),'rings');
    assert.ok(await page.locator('dialog .clip-selectors').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  console.log('Checked discussion sources, runnable filters and hardware links in both languages.');
  assert.deepEqual(errors,[]);
  console.log('Checked',details,'project detail buttons.');
  assert.deepEqual([...missed],[],'Missing project notes on '+[...missed].join(', '));
  console.log('Verified',count,'routes and widths with one row of',tasks.length,'tasks.');
}finally{await browser.close()}
