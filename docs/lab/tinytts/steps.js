export function program(t,small){
  if(small)return {size:'993 B',file:'tts999_v3.py',lines:[
    [124,t('Encode pinyin','转换拼音'),t('The separate demo.py front end reads numbered syllables. It splits each into an initial, a final and a tone. For example, shi4 becomes sh-iii4.','独立的 demo.py 把数字标调的音节拆成声母、韵母和声调。例如 shi4 转成 sh-iii4。'),'demo.py'],
    [3,t('Decode 78 bytes','解码 78 字节'),t('Each pair of byte values in B supplies two acoustic parameters. The engine uses different rows for vowels, tones and consonants.','B 中每对字节解出两个声学参数。不同的行对应韵母、声调和声母。')],
    [4,t('Fold spelling','替换拼写'),t('Apply the substitutions in order. For example, sh becomes S and iii becomes R. Each stop shows the actual string.','依次替换符号。例如 sh 变成 S，iii 变成 R。每次停下都显示替换后的字符串。')],
    [6,t('Insert a pause','插入停顿'),t('Punctuation, including the two boundary tokens, adds nine silent control frames. Each hop spans 125 samples.','标点和首尾的边界符各加入九帧静音控制量。帧移为 125 个采样。')],
    [7,t('Read tone and onset','读声调和声母'),t('k selects an initial, t selects a tone. A neutral syllable uses t = −1 and 11 vowel frames. The four other tones use 18.','k 索引声母，t 索引声调。轻声的 t 为 −1，韵母部分占 11 帧。其余四声用 18 帧。')],
    [8,t('Build the initial','生成声母'),t('When k is valid, append controls for the initial. Its duration and noise depend on the consonant group.','有声母时加入相应的控制帧。声母所属的分组决定时长和噪声。')],
    [9,t('Shape the final','生成韵母'),t('The final sets a pair of resonance parameters and a pitch ramp o + d × j / m. The tile includes both initial and final.','韵母提供一对共振参数，音高按 o + d × j / m 变化。上方音节块含声母和韵母。')],
    [10,t('Mix 23 harmonics','混合 23 个谐波'),t('Smooth six control tracks, interpolate, sum harmonics and filtered noise, then divide by seven standard deviations. The displayed pitch follows the phase increment 0.4s converted to Hz. Noise uses seed 12.','对六路控制量平滑插值，叠加谐波和滤波噪声，再除以标准差的七倍。音高由相位增量 0.4s 换算为赫兹。噪声种子为 12。')],
    [155,t('Write PCM','写入 PCM'),t('demo.py clips and rounds the samples into signed 16-bit mono audio at 16 kHz. Select a tile to hear its time slice.','demo.py 限幅并取整，写出 16 kHz 的 16 位单声道音频。点选音节即可听对应片段。'),'demo.py']
  ]};
  return {size:'98,237 B',file:'zh_tts.py',lines:[
    [471,t('Unpack tables','解包声学表'),t('Read the compressed data inside the Python file. The counts show Chinese character mappings, Mandarin trajectories and English phone entries.','解码原 Python 文件中的压缩数据。数值依次是汉字映射数、普通话轨迹数和英语音素条目数。')],
    [473,t('Split clauses','划分分句'),t('Normalize text, look up pronunciation and apply tone changes. Unknown characters may be skipped. For 你好, the first third tone becomes a second tone.','规范文本，查读音并应用变调。不支持的字符可能被跳过。例如“你好”中第一个三声变成二声。')],
    [485,t('Choose a syllable','选择音节'),t('The dictionary gives a trajectory ID and a surface tone. T5 marks neutral tone. T6 is the short, falling form of the third tone.','字典给出轨迹编号和实际声调。T5 为轻声，T6 为半三声。')],
    [502,t('Add pitch contour','添加声调轮廓'),t('Two codebooks supply the spectral envelope. The tone function sets pitch and adjusts it for position and questions. Each frame advances 8 ms.','两个码本给出频谱包络。声调函数给出基频，再根据位置和疑问句调整。每帧前进 8 毫秒。')],
    [511,t('Read English phone','读取英语音素'),t('The number after # is the original English phone ID. st indicates stress. A word can produce several phones.','井号后是原程序的英语音素编号，st 表示重音。一个单词会产生多个音素。')],
    [549,t('Add phone frames','添加音素帧'),t('Interpolate the phone template, adjust stress and blend some boundaries. Tiles use the exact start and end frames.','对音素模板插值，调节重音，并混合部分边界。音素块采用实际起止帧。')],
    [559,t('Allocate samples','分配采样'),t('Smooth adjacent voiced pitches. The output reserves 128 samples per frame plus a 256-sample tail.','对相邻有声帧的基频平滑。每帧留 128 个采样，另留 256 个尾部采样。')],
    [561,t('Read frame pitch','读取帧基频'),t('The tile now shows the smoothed pitch controls for this unit, in Hz. An unvoiced frame can carry a pitch value even when the pulse generator is off.','音节块现在显示平滑后的音高控制量，单位为赫兹。即使脉冲激励关闭，清音帧也可以携带音高值。')],
    [581,t('Add filtered noise','叠加滤波噪声'),t('The vocoder overlaps voiced pulses with shaped noise. The trace samples the last active frame of each unit. Each tile spans its control frames, so sound can spill across a boundary.','声码器叠加有声脉冲和滤波噪声。这里采样每个单元的最后一个有效帧。音节块按控制帧划分，声音可能跨越边界。')],
    [582,t('Encode WAV','编码 WAV'),t('Scale and quantize the complete waveform. Select any tile to hear its portion of the actual 16 kHz output.','对完整波形缩放和量化。点选音节即可听实际 16 kHz 输出的对应片段。')]
  ]};
}
