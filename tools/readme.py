"""Render the bilingual Awesome List from the site catalog."""
ROOT_URL = 'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning'
SITE = 'https://lv-robotics-lab.github.io/awesome-heuristic-learning/'
SUGGEST = ROOT_URL + '/issues/new?template=suggest.yml'
SCOPES = {
    'named': ('Heuristic Learning', '启发式学习'),
    'loop': ('Similar process', '机制相近'),
    'imitation': ('Learned from demonstrations', '示范学习'),
    'search': ('Rule search', '规则搜索'),
    'wsp': ('WSP × HL', 'WSP × HL'),
    'model': ('System identification', '系统辨识'),
    'benchmark': ('Evaluation only', '评测基准'),
    'unknown': ('Partial evidence', '证据有限'),
}
GROUPS = {
    'essays': ('Start here', '从这里读起'),
    'control': ('Robot control', '机器人控制'),
    'recognition': ('Recognition', '识别'),
    'generation': ('Generation', '生成'),
    'dynamics': ('Dynamics and control', '动力学与控制'),
    'games': ('Game playing', '游戏决策'),
    'weights': ('Weight-space programming', '权重空间编程'),
    'algorithms': ('Learning algorithms', '学习算法'),
    'discovery': ('Policy benchmarks', '策略评测'),
}
LABELS = {
    'Bilibili':'B 站原片', 'Visual input':'是否使用视觉', 'Gate information':'门的信息',
    'Single-track expert':'单赛道专家', 'Chinese thread':'中文讨论', 'Single post':'单桩', 'Two posts':'双桩',
    'Policy input':'策略输入', 'Next gate':'下一扇门', 'Policy stays fixed':'飞行时策略固定',
    'Demo scope':'演示范围', 'Reply to Weng':'回复翁家翌', 'Quote of Weng':'引用翁家翌',
    'Ablations':'消融实验','Benchmarks':'评测','Body trials':'全身实测','Counterexample':'反例',
    'Decoder':'解码器','English':'英文说明','Environment':'环境','Full body':'全身','Hand':'手部',
    'Hardware video':'真机视频','Interpreter':'解释器','LiDAR':'激光雷达','Listener':'听音判定',
    'Original post':'首帖','Policies':'策略','Recording':'动作回放','Revisions':'改写记录',
    'Specification':'格式规范','Standing test':'站立伸手','Transfer test':'迁移测试','Variants':'版本',
    'Video guide':'视频说明','Viewer':'查看器','Web source':'网页源码','Workbench':'实验环境',
    'Pen simulation':'转笔仿真','Fresh seeds':'新种子','Comparison':'对照测试','Rehearsal':'预演','Pen':'转笔','Feedback':'反馈',
    'Lookup table':'查找表', 'Near the wrist':'腕部失误', 'PPO retest':'PPO 复测',
    'Robot model':'机器人模型','Dynamics':'动力学','Author reply':'作者回复',
    'Blog':'文章','Goal photo':'目标照片','15-task prompt':'15 项任务提示词', 'Lab thread':'实验室原帖',
    'Velocity limit':'速度上限','Off-center mass':'重心偏移','Release plan':'发布计划',
    'Test set':'测试集','Quarter turns':'直角旋转','Upright':'正立版',
    'Earlier version':'早期版本','Evaluation proposal':'评测提议',
    'Algorithm 8': '算法 8',
    'Algorithm 11': '算法 11',
    'Algorithm 12': '算法 12',
    'Algorithm 13': '算法 13',
    'Article': '文章',
    'Ball results': '移球结果',
    'Camera': '相机实验',
    'Card': '项目卡片',
    'Check results': '复查结果',
    'Classifier': '分类器',
    'Code post': '代码原帖',
    'Context': '背景',
    'Controller': '控制器',
    'Cost': '开销',
    'Credits': '出处与许可',
    'Cube update': '方块实验更新',
    'Decisions': '决策记录',
    'Distillation': '蒸馏',
    'Drone': '无人机',
    'Earlier post': '早期原帖',
    'Earlier version': '· X 早期版本 · X',
    'Engine': '引擎',
    'Evaluation': '评测',
    'Evaluator': '评测器',
    'Example': '示例',
    'Examples': '示例',
    'Experiments': '实验',
    'Feedback tests': '反馈测试',
    'First policy': '初版策略',
    'First version': '初版',
    'Formula': '公式',
    'Gait': '步态',
    'Hammer': '敲钉子',
    'Hardware': '硬件',
    'Helper': '辅助程序',
    'Highway': '高速公路',
    'Holdout': '留出集',
    'Images': '图片',
    'Index': '索引',
    'Inference': '推理',
    'Inputs': '输入',
    'Languages': '语言',
    'Log': '记录',
    'Measurements': '测量结果',
    'Model': '模型',
    'Motions': '动作',
    'Multiple flips': '连续翻转',
    'Nail results': '敲钉结果',
    'Notice': '说明',
    'Offline revision': '离线修订',
    'Paced': '节奏版',
    'Packed coefficients': '打包系数',
    'Paired results': '配对结果',
    'Pairs': '配对',
    'Parameters': '参数',
    'Pinky': '小指',
    'Planner': '规划器',
    'Playground': '互动演示',
    'Pose policy': '位姿策略',
    'Posts': '相关帖子',
    'Probe': '探测',
    'Projects': '项目',
    'Push test': '推力测试',
    'Push tests': '推力测试',
    'QA results': '· X 问答结果 · X',
    'Race results': '竞赛结果',
    'Racetrack': '赛道',
    'Racing': '竞速',
    'Readable': '可读版',
    'Recoveries': '恢复记录',
    'Recovery': '恢复',
    'Recovery results': '恢复结果',
    'Release notes': '发布说明',
    'Relocate': '移球',
    'Repair': '修正',
    'Reproduce': '复现',
    'Results': '结果',
    'Revised policy': '改进策略',
    'Robust': '稳健版',
    'Round one': '第一轮',
    'Round three': '第三轮',
    'Roundabout': '环岛',
    'Run': '运行',
    'Runs': '运行记录',
    'Scene': '场景',
    'Score': '评分',
    'Seeds': '随机种子',
    'Servo': '伺服',
    'Simulator': '仿真器',
    'Single flip': '单次翻转',
    'Six-face solver': '六面还原',
    'Small': '精简版',
    'Source': '来源',
    'Source image': '原图', 'Command check':'指令核对',
    'Steering results': '转向结果',
    'Study': '研究',
    'Subset': '子集',
    'Test protocol': '测试规程',
    'Test results': '测试结果',
    'Tracking': '跟踪',
    'Training': '训练',
    'Use terms': '使用条款',
    'Verification': '验证', 'Development':'开发过程', 'World Chase Tag':'追逐赛滑铲',
    'Verify': '验证',
    'Version 0.2': '版本 0.2',
    'Walk': '行走',
    'Walking tests': '行走测试',
    'Weng on feedback': '翁家翌谈反馈',
    'Word task': '拼词任务',
    'Paper thread':'论文讨论','Camera post':'相机实验原帖','Balance test':'重心测试',
    'Translation test':'平移测试','Search comparison':'搜索预算对照','Router':'任务分派',
    'Basketball':'篮球','Badminton':'羽毛球','Table tennis':'乒乓球','Soccer':'足球',
    'Volleyball':'排球','Dodgeball':'躲避球','Baseball':'棒球',
    'R1 response':'R1 作者回应','Follow-up':'后续讨论','Assignment test':'分配测试',
    'Noise comparison':'噪声对比','Independent analysis':'独立分析','Challenge reply':'挑战回帖',
    'Pen diameter':'笔的直径','Author’s simulator':'作者模拟器','Analysis post':'分析原帖',
    'Standing policy':'站立策略','Hardware question':'真机提问','Randomized trials':'随机试验',
    'Both versions':'两个版本','On hardware safeguards':'真机保护措施','Hardware trials':'真机试验',
    'Submission rules':'投稿要求','Holdout advice':'留出测试','Offline check':'离线核对',
    'Teacher vs program':'模型与程序的胜率','Weng’s citation':'翁家翌提及','Simulation':'仿真',
    'Ring trials':'套环试验','Overview':'概览',
    'Head model':'头部代码','Views':'八视图','Experiment':'实验',
    'Feature walkthrough': '特征解读',
    'One bit': '改一位',
    'Balls': '双球',
    'Dice': '骰子',
    'Trials': '试验记录',
    'Links': '作者链接',
    'Baseline': '基线',
    'Benchmark': '基准',
    'Release': '发布版本',
    'Motion': '运动定义',
    'Check': '检查脚本',
    'Iterations': '迭代记录',
    'Loss': '失败棋局',
    'Voxel constraint': '体素限制',
    'Field': '场程序',
    'Search': '搜索过程',
    'Photos': '原帖图片',
    'Modeling tools': '建模工具',
    'Discussion': '讨论',

    'What counts as a model?': '模型有多大？',
    'Reranking': '重排范围',
    'Runtime': '对话程序',    'Weng’s quote': '翁家翌引用',
    'Code status': '代码发布说明',
    'Weng’s post': '翁家翌原帖', 'Fixed assignment':'固定分工',
    'Weng’s reply': '翁家翌回复',
    'Second reply': '另一条回复',
    'Slot transfer': '移杆入槽',
    'Ring stacking': '双环套杆',
    'Cube placement': '方块搬运',
    'Correction': '作者更正',
    'Phase 2': '第二阶段',
    'Arbiter': '仲裁代码',
    'Weng on Wu': '翁家翌引用 Wu',
    'Weng on Wen': '翁家翌引用 Wen',
    'Task video': '任务视频',
    '100 rounds': '百轮实验', 'Tests': '复核结果', 'Code': '代码', 'Method': '方法', 'Task': '任务', 'Loop': '控制循环',
    'Rules': '规则', 'Scores': '评测', 'Bench': '测评页', 'Notebook': '笔记本',
    'Essay': '原文', '中文': '中文', 'X': '原帖', 'Control': '控制代码',
    'Prompt': '提示词', 'Other tasks': '其他任务', 'Project': '项目页', 'Paper': '论文',
    'Optimizer': '优化器', 'Full text': '全文', 'Demo': '演示',
    'Protocol':'实验设置', 'Report':'实验分析', 'History':'迭代记录',
    'Tykoo · Commentary':'Tykoo · 观点整理','Challenge':'挑战规则','Arm':'机械臂','Training':'训练方法','Agent trace':'智能体记录','Simulation question':'仿真提问','Archive':'压缩包','Folding towels':'叠毛巾','LEAP cube':'LEAP 方块旋转','Pen spinning':'转笔',
    'Calibration':'标定','Vision':'视觉','Refit':'重新拟合','Data':'数据','Comment':'相关讨论','Limits':'局限','Usage':'用法','Inspiration':'灵感来源',
    'Video':'视频', 'Policy':'策略', 'Prompts':'提示词',
}
RUNNABLE = {'olympics','kori-sets','code-general-tracking','kori-falkenauer','kori-graphs','kilobyte-libero','kori-routes','kori-shop','kori-blocks','kori-puzzle15','kori-bandit','rust-hl-chess','cruzr-assembly','ding-g1','push-alphabet','tiny-vad-hl','tiny-shift-mnist','kori-racing','kori-language','kori-metaworld','backer-go2','kori-mapf','kori-grid','kori-cache','kori-recommend','kori-digits','nano-sign','nativepilot-so101','pywake-steering','monobow','photo-gate','acerola-cube','latex-ocr','lsy-safe4','pulse-filter','simon-wbt','mnist-shrink160','sentiment-zh','swiftbox','microduck-hl','hedo','hl-lab-parking','tinytts','tts993','g1trail','omok-hl','anonymous-cube','sharpa-general','tiny-hl','code2control','go2-lidar','five3887','pure-hl-mnist','strokesum','nerogolf','so101','bimanual-hl','eight-arms','pace17','frontier-program','drone-race-lab','four-cv','fmnist-hl-reg','star-ferry','g1-wbc','microduck-boogie','morue','chess-sense','reflex-forge','patch-antenna','g1-cem-walk','microduck-repair','hl-lab-handwriting','ethanol-window','jepa4993','bottle-line-counter','dyno-g1','g1-tennis','zllm-gait','pochen-jepa','yang-rod','battery53','microduck-kaiwen','microduck-zero','g1bike','novak-jepa','libero-67kb','twintable','s10piper','green-j','sharpa-walk','novak101','hl879','g1world','offline-browser','retry','domino','pushjepa','inkmatch','g1-dishes','hog979','promptpo','skydio','q4flight','flight-lab','exoplanet','algodig','myo-reach','sharpa-lift','o1','baxter','ocr','g1nav','nerone','mmpga','muse-rover','dex5s-pair','walk977','motion','go2','hl15','cyberdex','boneseed','ruhl','swiftvo','emnist','sketch-4kb','ftlc','g1-snowboard','wake-score','g1-996','word-switch','penlogic','evolved-nir','codetrack','elf3','r1','lambda-star','zero-nn-g1','nlp-rules','table-grid','jepa1827','jepa4plus1','giuliano','pixel','dex-keypoints','evojepa','drive','ink396','maskless','five4564','air-hockey','billiards','tiny-return','camera4999','loopback','kws','kori-load','piper3658','hl3550','one-miss','jepa3d','dexcuber','jepa2985','airpods499','jepa-hl','nero','kori-transport','cbwbt','rps','kori-locomotion','kori-adroit','kori-fetch','jepa999','make-it-miss','letters1746','myjepa','demoparty','kori-five','code2jepa','jepa4948','jepa-fivecpu','jepa4868','jepa2265','jepa1593','jepa-copula','jepa-jiufeng','backflip','codefield','cifar100','agendex','wuji','g1walk','g1flip','flow','imagenet','hlimage','pybot','classic','langid','commands','emg','fivedemos','pen','ball','mnist','tanks','ant','envpool','go'}
# Alternate programs share an existing simulation and its tab.
VARIANTS = {
    'simple-shinka': {'demo':'classic','query':'env=walker&policy=simple-shinka&start=0'},
    'pen-eason': {'demo': 'pen', 'query': 'grip=eason&seed=870035'},
    'pen-smooth': {'demo': 'pen', 'query': 'grip=smooth&seed=200000'},
    'hl-lab-dex5s': {'demo': 'pen', 'query': 'grip=swivel&seed=1861891138'},
    'catch995': {'demo': 'pen', 'query': 'grip=catch995&seed=845239'},
    'settle355': {'demo': 'pen', 'query': 'grip=settle&seed=845241'},
    'pen-rehearsal': {'demo': 'pen', 'query': 'grip=rehearse&seed=845241'},
    'pace17': {'demo': 'pace17', 'query': 'pacePolicy=17&pacePair=1&paceTick=200&paceOp=140'},
    'eight-arms': {'demo': 'eight-arms', 'query': 'eaPlan=proposal&eaArm=6&eaTarget=0'},
    'card-inhand': {'demo': 'ball', 'query': 'ballPolicy=card'},
    'card-rocket-chairs': {'demo': 'envpool', 'query': 'control=chairs&seed=74'},
    'card-humanoid': {'demo': 'envpool', 'query': 'control=humanoid&policy=card-balance&condition=side&seed=74'},
    'novak-pa': {'demo': 'novak-jepa', 'query': 'foam=pa&seed=100'},
    'walker2d-cpg': {'demo': 'envpool', 'query': 'control=walker&policy=cpg-run&seed=1000'},
    'walker2d-mass': {'demo': 'envpool', 'query': 'control=walker&policy=mass&seed=6136582372'},
    'hl-playground': {'demo': 'drive', 'query': 'traffic=line'},
    'luoject-lander': {'demo': 'classic', 'query': 'env=lunar&policy=luoject&start=10999'},
    'lander-timing': {'demo': 'classic', 'query': 'env=lunar&policy=timing&start=72050&edit=20'},
    'rgb-gauges': {'demo': 'classic', 'query': 'env=acro&policy=gauges&gauge=B1_2&start=3088134597945439696'},
    'rulf-go2': {'demo': 'go2', 'query': 'walk=rulf'},
    'go2-hits': {'demo': 'go2', 'query': 'walk=hits&test=course&seed=90031000'},
    'zou4': {'demo': 'go2', 'query': 'walk=gerald&test=main&seed=5000000'},
    'hl-extensions': {'demo': 'baxter', 'query': 'rack=demo'},
    'rulf': {'demo': 'pen', 'query': 'grip=rulf&seed=4024983466'},
    'pen-phase': {'demo': 'pen', 'query': 'grip=seven&seed=1034312'},
    'pearl-pen': {'demo': 'pen', 'query': 'grip=pearl-wide&seed=73103011'},
    'noesis-pen': {'demo': 'pen', 'query': 'grip=noesis&seed=10075554'},
    'pen30019': {'demo': 'pen', 'query': 'grip=whole&seed=11937687497'},
    'pen-fingers': {'demo': 'pen', 'query': 'grip=fingers-05t&seed=845230'},
    'pen-reach': {'demo': 'pen', 'query': 'grip=reach&seed=88000000'},
    'richard': {'demo': 'jepa-copula', 'query': 'task=disturb&revision=richard&push=2&layout=20007'},
    'cbwbt-t2': {'demo': 'cbwbt', 'query': 'clip=booster&condition=hardware&seed=0'},
    'cbwbt-cross': {'demo': 'cbwbt', 'query': 'clip=unitree_g1&condition=hardware&seed=0'},
    'policy-golf': {'demo': 'pixel', 'query': 'pushPolicy=360'},
    'pusht2032': {'demo': 'pixel', 'query': 'pushPolicy=2032'},
    'revo91': {'demo': 'ball', 'query': 'ballPolicy=91'},
    'intact5kb': {'demo': 'jepa-jiufeng', 'query': 'task=swap&revision=reset&layout=01-PAJE'},
}
PRIMARY = {'algorithms':'Paper','essays':'Essay', 'discovery':'Paper', 'recognition':'Code',
           'dynamics':'Paper', 'control':'Code', 'games':'Code', 'generation':'Code', 'weights':'Project'}
SHORT = {
    'pen': ('The pen’s height and direction at release set the starting tick of a 960 ms cycle. Eight hand poses then repeat.',
            '根据落笔时的高度和朝向选定起始拍，之后每 960 毫秒循环八个手势。'),
    'ball': ('A shared sine wave and its phase shifts coordinate 21 joints, with one byte of weights per joint.',
             '共享的正弦波配合相位偏移驱动 21 个关节，每个关节的权重编码为一个字节。'),
    'mnist': ('Two NumPy programs disagree on 453 of 10,000 test digits. Inspect individual predictions in the gallery.',
              '两个 NumPy 程序对 10,000 张测试图中的 453 张给出了不同答案。可以在演示页逐张对照。'),
    'tanks': ('Forty half-precision values parameterize a two-state model of connected tanks. The notebook reports 0.2189 V RMSE from sample 50 onward.',
              '40 个半精度参数描述串联水箱的双状态模型。作者报告从样本索引 50 起，输出电压的均方根误差为 0.2189 V。'),
    'bnn': ('Jiayi Weng shows how coding agents revise programs after inspecting trajectories, errors and win rates.',
            'Jiayi Weng 用转笔、图像识别和围棋展示编程智能体如何根据轨迹、错误和胜率修改程序。'),
    'lbg': ('Follow a Breakout controller from a repeating ball path to a perfect score, one rule change at a time.',
            '跟着打砖块控制器逐次修改规则，看它如何打破球路循环，最终拿到满分。'),
}


def link(label, url):
    return f'[{label}]({url})'


def navigation(lang):
    """Return the four header links, with accessible text for image-free readers."""
    zh = '?lang=zh' if lang else ''
    return [
        (('Run demos','运行演示')[lang], 'demos'+('-zh' if lang else ''), SITE+zh),
        (('Read the essay','阅读英文文章')[lang], 'essay'+('-zh' if lang else ''), SITE+'essay/'),
        ('BibTeX', 'bibtex', ('#citation','#引用')[lang]),
        ('English','en','README.md') if lang else ('简体中文','zh','README.zh-CN.md'),
    ]


def bullet(e, site, lang):
    key = e['id']
    links = dict(e['links'])
    if key=='cifar100' and lang:
        links={k:v.replace('#en-llms','#zh-llms') for k,v in links.items()}
    if key=='so101' and lang:
        links={k:v.replace('so101-sim-to-real.html','so101-sim-to-real.zh.html').replace('.en.html','.html') for k,v in links.items()}
    if not lang:
        links = {k:v.replace('#zh-appendix-unitree','#en-appendix-unitree').replace('/#zh','/#en')
                 if k != '中文' else v for k,v in links.items()}
    primary = {'mnist':'Bench','tanks':'Notebook','rho':'Project',
               'envpool':'Control','bnn':'中文' if lang else 'Essay'}.get(key, PRIMARY[e['category']])
    name = e['name'][lang]
    if key in ('pen','ball'):
        name = e['label'][lang] + ' · ' + name
    if key == 'tanks':
        name += ' · small_ctsubnet'
    url = links.pop(primary if primary in links else next(iter(links)))
    text = SHORT.get(key,e['summary'])[lang]
    refs = []
    if key=='kori':
        refs.append(link(('39 experiments','39 项实验')[lang],SITE+'experiments/'+('?lang=zh' if lang else '')))
    if key=='classic':
        refs.append(link(('178 B Acrobot','178 B 摆起')[lang],SITE+('?lang=zh&' if lang else '?')+'env=acro&policy=treeyeert#classic'))
    if key=='kori-adroit':
        refs.append(link(('286 B hammer','286 B 挥锤')[lang],SITE+('?lang=zh&' if lang else '?')+'task=hammer&revision=pulse#kori-adroit'))
    if key=='kori-five':
        refs.append(link(('Compare paired starts','对照实验')[lang],SITE+'experiments/'+('?lang=zh' if lang else '')+'#act'))
    if key=='flight-lab' and 'Playground' in links:
        refs.append(link(('Drone navigation','无人机导航')[lang],SITE+('?lang=zh&' if lang else '?')+'airTask=dynamic_lidar#flight-lab'))
        refs.append(link(('Author’s simulator','作者模拟器')[lang],links.pop('Playground')))
    if key=='go':
        refs.append(link(('Play 6.3','对弈 6.3')[lang],site+'#go63'))
        refs.append(link(('6.2 self-play','6.2 自弈')[lang],site+'#go'))
        refs.append(link(('Compare rounds','迭代对照')[lang],SITE+('?lang=zh&' if lang else '?')+'goRound=9&goCompare=8&goPly=8#go63'))
        refs.append(link(('Pachi rematch','Pachi 重赛')[lang],SITE+('?lang=zh&' if lang else '?')+'player=63-selected&rival=rerun&game=1#go-check'))
    elif key in VARIANTS:
        variant = VARIANTS[key]
        href = SITE + ('?lang=zh&' if lang else '?') + variant['query'] + '#' + variant['demo']
        refs.append(link(('Run','运行')[lang], href))
    elif key in RUNNABLE:
        label=('Quadruped','四足') if key=='kori-locomotion' else ('Run','运行')
        if key=='four-cv':
            label=('Fashion-MNIST','Fashion-MNIST')
        if key=='g1-wbc':
            label=('Recompute targets','重算目标角')
        if key=='lambda-star':
            label=('Check commands','核对指令')
        refs.append(link(label[lang],site+'#'+key))
        if key=='hl15':
            refs.append(link(('Timed basketball','定时投篮')[lang],site+'#hl15mw'))
        if key=='kori-locomotion':
            refs.append(link(('Swimmer','游动')[lang],SITE+('?lang=zh&' if lang else '?')+'control=swim#kori-locomotion'))
            refs.append(link(('Walker','双足')[lang],SITE+('?lang=zh&' if lang else '?')+'env=walker&policy=feedback#classic'))
            refs.append(link(('Drone','无人机')[lang],SITE+('?lang=zh&' if lang else '?')+'control=drone&policy=live&seed=250000#kori-locomotion'))
    if key=='policy-golf':
        refs.append(link(('Fetch','机械臂')[lang],site+'#golf-robot'))
        refs.append(link('Panda',SITE+('?lang=zh&' if lang else '?')+'task=rs-NutAssemblySquare&seed=300098#golf-robot'))
        refs.append(link('Meta-World',SITE+('?lang=zh&' if lang else '?')+'task=mw-push&seed=300000#golf-robot'))
        refs.append(link(('Shadow Hand','灵巧手')[lang],SITE+('?lang=zh&' if lang else '?')+'task=hand#golf-robot'))
        refs.append(link(('Classic control','经典控制')[lang],SITE+('?lang=zh&' if lang else '?')+'env=acro&policy=golf&start=300130#classic'))
        refs.append(link(('25 B pole','25 B 倒立摆')[lang],SITE+('?lang=zh&' if lang else '?')+'policy=golf&env=inverted&start=851027616#classic'))
        refs.append(link(('26 tasks','26 项实测')[lang],links.pop('Reproduction')))
    if key=='four-cv':
        refs.append(link('Omniglot',SITE+('?lang=zh&' if lang else '?')+'glyph=2#omni'))
    if key=='bnn':
        refs.append(link(('Experiment index','实验索引')[lang],SITE+'jiayi/'+('?lang=zh' if lang else '')))
    if key=='lbg':
        refs.append(link(('Projects on X','X 上的相关项目')[lang],SITE+'jiayi/'+('?lang=zh' if lang else '')+'#discussion'))
    if key=='breakout':
        refs.append(link(('62 vision scores','62 局视觉测试')[lang],SITE+'jiayi/?'+('lang=zh&' if lang else '')+'game=Breakout#atari'))
    if key=='pong':
        refs.append(link(('Compare protocols','对比三种实验')[lang],site+'#notes-pong'))
    if key=='pen':
        refs.append(link(('Compare grips','对比握法')[lang],SITE+'jiayi/'+('?lang=zh' if lang else '')+'#grips'))
        refs.append(link(('48 starting ticks','48 个起点对照')[lang],SITE+'essay/#phase-sweep'))
    # The catalog preserves every source, benchmark, and video. Keep each
    # reference list short here and keep the primary source on the work title.
    if key=='locomotion-challenge':
        refs.append(link(('Trial requirements','试验要求')[lang],site+'#notes-'+key))
        return format_row(e, name, url, text, refs)
    if key=='mnist':
        refs.append(link(('Verification','复算方法')[lang],'tools/MNIST.md'))
    if key in ('pong','go'):
        return format_row(e, name, url, text, refs)
    extra = {k:v for k,v in links.items() if v!=url and not (key=='mnist' and k.endswith(' B'))}
    for label in ('Paper','Code'):
        if label in extra and len(refs)<2:
            refs.append(link(LABELS[label] if lang else label, extra.pop(label)))
    if e.get('media') or e.get('films') or key=='pixel':
        kind = ('Plot','原图') if key=='tanks' else (('GIF','动图') if e.get('films') and all(f['kind']=='gif' for f in e.get('films',[])) and not e.get('media') else ('Video','原视频'))
        title = (('Media & sources','媒体及来源') if extra else kind)[lang]
        refs.append(link(title,site+'#notes-'+key))
    elif len(extra)>2-len(refs) and extra:
        refs.append(link(('Sources','更多来源')[lang],site+'#notes-'+key))
    else:
        for label, address in extra.items():
            refs.append(link(LABELS.get(label,label) if lang else label, address))
    return format_row(e, name, url, text, refs)


def format_row(e, name, url, text, refs):
    author = '' if e['id']=='bnn' else e['author']+' · '
    return (f'- **{link(name,url)}** – {text} '
            f'<sub>{author}{e["year"]}</sub>' + ''.join(' · ' + ref for ref in dict.fromkeys(refs)))


def scope_guide(lang):
    descriptions = {
        'named': ('The authors use the term for this experiment or project. Evidence varies by release.',
                  '作者用这个词描述该实验或项目，各项公开证据详略不同。'),
        'loop': ('A coding agent tests a decision rule on a task and revises the rule using the results. We use this label when the authors use other terms.',
                 '编程智能体根据任务反馈修改决策程序，再次执行验证。作者使用其他术语时，本站按这个过程归类。'),
        'imitation': ('Demonstrations supply targets or statistics for fitting the program.',
                      '程序利用示范中的动作目标或统计量拟合参数。'),
        'search': ('An optimizer tests changes to a rule against a training score. The published procedure can run without a coding agent.',
                   '优化器根据训练得分筛选修改后的规则，公开过程可以独立于编程智能体运行。'),
        'wsp': ('A model tests changes to network weights and uses the results to decide what to change or keep. The deployed result is a neural network.',
                '模型试运行改过权重的网络，依据结果决定下一次修改或保留哪些改动。最终运行的是神经网络。'),
        'model': ('A predictor estimates the effect of a supplied action. The pump example illustrates the distinction between prediction and control.',
                  '预测器估计给定动作的后果。水箱展示了预测水位和控制水泵的区别。'),
        'benchmark': ('The benchmark evaluates policies. Each submission needs its own evidence for how it was developed.',
                      '基准能评测策略，每份提交是怎样得到的需要单独核实。'),
        'unknown': ('A description or program is available, but the evidence for how feedback changed it is limited.',
                    '可查到方法说明或最终程序，反馈如何改变程序的证据有限。')
    }
    prefix = SITE + ('?lang=zh&' if lang else '?')
    return '\n'.join('- **'+link(label[lang],prefix+'scope='+kind+'#collection')+'** — '+descriptions[kind][lang]
                     for kind,label in SCOPES.items())


def related_sources(related, site, lang):
    """Keep comparison material browsable without a wall of inline links."""
    count = len(related)
    title = (f'Browse {count} related sources', f'浏览 {count} 项相关资料')[lang]
    parts = [f'<details>\n<summary><b>{title}</b></summary>']
    def item(e):
        label = f'- {link(e["name"][lang], site + "#" + e["id"])} <sub>{e["author"]}</sub>'
        if e['id'] in VARIANTS:
            variant = VARIANTS[e['id']]
            href = SITE + ('?lang=zh&' if lang else '?') + variant['query'] + '#' + variant['demo']
            label += ' · ' + link(('Run', '运行')[lang], href)
        return label
    for category, names in GROUPS.items():
        rows = [item(e) for e in related if e['category'] == category]
        if rows:
            parts.extend([f'**{names[lang]}**', '\n'.join(rows)])
    parts.append('</details>')
    return '\n\n'.join(parts)


def render(entries,media,results,lang,related,bibtex):
    def t(en,cn):
        return (en,cn)[lang]
    site = SITE + ('?lang=zh' if lang else '')
    nav = [link(f'![{label}](.github/{icon}.svg)', dest) for label,icon,dest in navigation(lang)]
    toc = [link(title[lang], '#'+title[lang].lower().replace(' ','-')) for title in GROUPS.values()]
    toc += [link(t('Related sources','相关资料'),t('#related-sources','#相关资料')),
            link(t('Selection criteria','收录标准'),t('#selection-criteria','#收录标准')),
            link(t('Contributing','参与贡献'),t('#contributing','#参与贡献'))]
    by_id = {e['id']:e for e in entries}
    parts = [
        '# <img alt="" src="docs/assets/mark.svg" width="32" align="absmiddle"> Awesome Heuristic Learning [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)',
        t('A curated list of experiments in replacing neural networks with code.',
          '探索如何用代码替代神经网络，收录相关研究、程序与可交互的实验。'),
        ' '.join(nav),
        '<details>\n<summary><b>'+t('Contents','目录')+'</b></summary>',
        '\n'.join('- '+item for item in toc),
        '</details>',
    ]
    for category,title in GROUPS.items():
        parts.append('## '+title[lang])
        if category=='control':
            jepa = SITE+'jepa/'+('?lang=zh' if lang else '')
            parts.append(t(f'[Compare JEPA policies]({jepa}) on the same five tasks. Check the inputs and test conditions before comparing success rates.',
                           f'[对比 JEPA 策略]({jepa})在五项任务中的表现。比较成功率时，请留意各方案使用的输入和测试条件。'))
        parts.append('\n'.join(bullet(e,site,lang) for e in entries if e['category']==category))
        if category=='control':
            parts.append(t('The pen, Revo3 and Wuji controllers run in MuJoCo. Byte counts include controller code and encoded weights. In the [interactive demos](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?view=guide#pen), choose **Explain** to inspect inputs and variables or select a single line to see its value.',
                           '转笔、Revo3 和 舞肌灵巧手程序均在 MuJoCo 中运行。字节数包括控制代码和编码权重。在[浏览器演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&view=guide#pen)里可选择「讲解」查看输入和变量，也可点击单行查看注释和当前值。'))
        if category=='weights':
            wsp = SITE+'wsp/'+('?lang=zh' if lang else '')
            parts.append(t(f'The [weight-space index]({wsp}) compares 350 works. See which ones use feedback to revise a program and which ones edit a network directly.',
                           f'[权重空间编程索引]({wsp})涵盖 350 项工作，可按证据区分哪些用反馈修改程序、哪些直接修改网络。'))
        if category=='recognition':
            scores = {r['source']:r for r in results['entries'] + results['additional']}
            rows = [t('| MNIST demo | Author | Language | Test accuracy |','| MNIST 来源 | 作者 | 语言 | 测试准确率 |'),
                    '| --- | --- | --- | ---: |']
            for name,url in by_id['mnist']['links'].items():
                if not name.endswith(' B'):
                    continue
                score = scores[url]
                author = {'SolsticeEm73365':'aiusecaneverything', '_Wolfino':'Wolfino','ke_vgeniy':'Eugenio'}.get(score['name'],score['name'])
                language = 'Python + NumPy' if score['language']=='NumPy' else score['language']
                rows.append(f'| [{score["bytes"]} B]({url}) | {author} | {language} | {score["test"]/results["out_of"]["test"]:.2%} |')
            parts += ['\n'.join(rows),t('Our [JavaScript implementations](tools/compact/README.md) reproduced all ten scores on the full test set. Jelly uses its own single-byte encoding and falls outside the Python rules.',
                                         '十个成绩均用[网页的 JavaScript 实现](tools/compact/README.md)在完整测试集上独立复算。Jelly 采用自己的单字节码页，不属于 Python 规则组。')]
    parts += [t('## Related sources','## 相关资料'),
              t('These examples cover compressed networks, alternative scoring rules and other approaches. Each entry links to its sources and any available original media.',
                '这些对照案例涉及压缩神经网络、不同的评分规则等。各条目保留出处和可用的原始媒体。'),
              related_sources(related, site, lang)]
    parts += ['## '+t('Selection criteria','收录标准'),
              t('In *Learning Beyond Gradients*, Jiayi Weng describes how a coding agent learns by running a program, inspecting the result and revising the code. He calls this **heuristic learning**. A gripper closing more tightly when an object slips shows feedback control. Changing the grasp rule after a failed trial and testing it on new objects shows how a program can improve.',
                '翁家翌在《Learning Beyond Gradients》中把编程智能体运行程序、根据结果修改代码并复测的过程称为**启发式学习**。发现物体打滑后收紧夹爪，属于反馈控制。从抓取失败中找出原因，修改抓取规则并用新物体复测，才体现了程序如何改进。'),
              t('A policy chooses an action. A robot makes repeated decisions, while a classifier chooses a label in one step. We also include comparisons that help distinguish how a program was found from what it does at runtime.',
                '策略决定采取什么动作。机器人连续做决策，分类器一次选出标签。我们也收录对照案例，区分程序的形成过程和运行时的行为。'),
              scope_guide(lang),
              t('See the [reproduction notes](REPRODUCTIONS.md) for the inputs, test conditions and limits of the browser demos.',
                '各项演示的输入、测试条件和复现局限见[复现说明](REPRODUCTIONS.md)。')]
    parts += ['## '+t('Citation','引用'),
              t('If you use the collection or our browser implementations, cite the project below. Please also cite the original authors of each method or result you use.',
                '如使用本合集或网页复现，请引用本项目。涉及具体方法或实验结果时，请同时引用原作者的工作。'),
              '```bibtex\n'+bibtex+'\n```',
              link(t('Download BibTeX','下载 BibTeX'),'docs/awesome-heuristic-learning.bib')+' · '+
              link(t('Copy BibTeX','复制 BibTeX'),site+'#citation')]
    parts += ['## '+t('Contributing','参与贡献'),
              t(f'Know a policy worth reading? [Suggest it]({SUGGEST}) with a primary source and a short explanation of the decision rule. See the [contribution guide](CONTRIBUTING.md) for pull requests.',
                f'遇到了值得一读的策略？欢迎[推荐项目]({SUGGEST})，附上原始来源和一句决策机制说明。提交修改前请参阅[贡献指南](CONTRIBUTING.md)。')]
    return '\n\n'.join(parts)+'\n'
