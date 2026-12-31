// These notes describe the readable trace, never the byte count of the original.
// Each item follows the corresponding yield in the running experiment.
export function guide(id, lines, t) {
  const pack = (title, summary, notes) => ({title,summary,notes});
  if(id==='pen') {
    const fixed=lines[0].startsWith('a = ');
    return pack(
      fixed?t('The same start for every drop','每次都从同一拍开始'):t('One reading sets the start','只看一次，决定从哪一拍开始'),
      fixed?t('The seed still changes how the pen falls. The hand ignores the pen and always enters its 48-tick cycle at the tick you choose. The Original tab keeps Weng’s policy intact.',
              '种子仍会改变笔的初始位置和朝向。手不读笔的状态，每次都从你指定的那一拍进入 48 拍循环。「原始代码」保留作者的原版。'):
            t('The hand starts in the same pose. The seed changes the pen’s release and sensor noise. The controller reads six numbers once, then repeats eight poses. It never sees an image.',
              '手从同一姿势开始。种子改变笔的初始位置、朝向和测量噪声。第一次动作前，仿真器只给程序六个数，输入里没有图像。'),
      [
        ...(fixed?[t('a is a fixed offset from 0 to 47. It moves the starting point along the cycle, with no waiting time before motion.',
                     'a 是 0 到 47 的固定偏移，表示直接从循环中的哪一拍开始，手不会先停下来等。')]:[
          t('e contains the noisy pen center and shaft direction in the palm frame. The simulator encodes each position as 0.25 × tanh(4 × position in meters). The direction is a unit vector.',
            'e 是掌心坐标系里带噪声的笔中心和笔轴方向。位置各分量的编码为 0.25 × tanh(4 × 米数)，方向是单位向量。'),
          t('v is a complex number. Its imaginary part is approximately atan2(e[4], e[3]) × 10⁻⁶. This extracts the angle of the pen projected onto the palm’s x–y plane.',
            'v 是复数，虚部近似为 atan2(e[4], e[3]) × 10⁻⁶。它提取了笔轴在手掌 x–y 平面内的投影角。'),
          t('a combines that angle with the encoded height e[2]. Round down and wrap into 0–47 to find the starting tick. This is the last time the policy uses the pen reading.',
            'a 由投影角和编码后的高度 e[2] 算出。向下取整后对 48 取模得到起始拍。此后策略不再读取笔的状态。')
        ]),
        t('Each group of eight characters stores one joint’s targets for poses 0–7. The 176 characters occupy 211 UTF-8 bytes within the 365-byte program. The highlighted characters select the current pose.',
          '每组 8 个字符存一个关节在手势 0–7 下的目标角。176 个字符按 UTF-8 占 211 字节，包含在 365 字节的完整程序内。高亮的是当前手势用到的字符。'),
        t('i counts elapsed 20 ms ticks. It wraps after 48 ticks, so a full cycle takes 0.96 seconds.',
          'i 记录经过了多少个 20 毫秒。每 48 拍归零一次，一圈动作共 0.96 秒。'),
        t('p selects one of eight poses, numbered 0–7 in code. Each spans six ticks (120 ms). The first pose can start partway through.',
          'p 选取八个手势中的一个，代码中编号为 0–7。每个手势持续 6 拍（120 毫秒），开头可以从某个手势中途切入。'),
        t('Start at index p and take every eighth character. The result holds one target for each of the 22 joints.',
          '从下标 p 开始，每隔 8 个字符取一个。得到的 22 个字符分别对应 22 个关节。'),
        t('ord turns a character into its numeric code. The shift and remainder decode u, a list of 22 signed integers.',
          'ord 取字符的数值编码。平移和取余把它们解码为 22 个带符号的整数 u。'),
        t('Each unit of u represents 0.014 radians. ctrl[::2] writes these target angles to the even actuator slots. Actual angles depend on contact and dynamics.',
          'u 的每个单位代表 0.014 弧度。ctrl[::2] 将目标角写入偶数编号的控制通道。实际关节角还取决于接触和动力学。'),
        lines.at(-1).includes('joint_scale=')?t(
          'Scale the static and sliding friction limits of all 22 finger joints once. For each 5 ms substep the joint speeds set the current limits. f₀ is the first joint’s friction limit at the last substep. The pen surface and all 176 targets stay unchanged.',
          '将 22 个手指关节的静摩擦和动摩擦上限一次性乘以指定倍率。每个 5 毫秒物理步按关节速度更新当前上限。f₀ 是最后一个物理步第一个关节的摩擦力矩上限。笔表面和 176 个目标角保持不变。'):
        t('MuJoCo takes up to four 5 ms steps, updating friction from joint speed. A drop or a simulation warning stops the loop early. The hand never reads the score.',
          'MuJoCo 最多推进四个 5 毫秒物理步，按关节速度更新摩擦。笔落地或仿真出现警告时提前结束。策略不读取评分。')
      ]);
  }
  if(id==='ball')return pack(t('A clock drives 21 joints','用时钟驱动 21 个关节'),
    t('The clock sets all 21 commands. The sphere first touches the hand on step 27. Contact and spin are measured only for display. The script stops at 10 s. Choose 20 s to run the same controller for twice as long.',
      '时钟决定全部 21 路指令。第 27 步球第一次碰到手。接触和转速只用于测量，策略看不到它们。原脚本在 10 秒后停止，选 20 秒可让相同的控制器多跑 10 秒。'),[
      t('d is the simulation state. Its time in seconds sets the oscillation angle t at 8 radians per second.','d 是仿真状态。仿真秒数乘以 8，得到振荡相位 t，单位为弧度。'),
      t('wave combines a constant with two waves a quarter of a cycle apart. Mixing them gives each joint its own timing.','wave 包含一个常数和相差四分之一周期的两个波。不同的混合比例让关节错开运动。'),
      t('b holds 21 bytes, one per joint. These are the program’s stored parameters.','b 里有 21 个字节，每个关节对应一个参数。'),
      t('W has three rows. Raise each byte to powers 15, 16 and 17, retaining signed 64-bit wraparound as in NumPy.','W 有三行，每个字节分别取 15、16、17 次幂，保留 NumPy 的 64 位有符号整数回绕行为。'),
      t('The @ operator multiplies wave by W. Each entry of u mixes a bias, sine and cosine for one joint.','@ 表示矩阵乘法。u 的每一项为一个关节组合常量、正弦和余弦。'),
      t('Scale u down and add a base command of 0.5 to produce 21 actuator inputs in d.ctrl.','将 u 缩小再加上基准值 0.5，得到 21 路驱动指令 d.ctrl。'),
      t('m describes the hand and ball. MuJoCo computes contact and friction, then advances d by 2 ms. The original loop takes 5,000 steps.','m 描述手和球。MuJoCo 求解接触和摩擦，将状态 d 推进 2 毫秒。原脚本共推进 5,000 步。')
    ]);
  if(id==='mnist'){
    if(lines[1]==='if K is None:')return pack(
      t('Move the transform out of the image loop','把变换移到读图之前'),
      t('Miles Cranmer’s 154-byte classifier can score the same digit two ways. Yasuhiro Matsumoto folds the inverse Fourier transform and the ten weight rows into 47,040 numbers (367.5 KiB). The first image builds it. Later images reuse it. Reset to watch the build again.',
        'Miles Cranmer 的 154 字节分类器有两条计算路径。Yasuhiro Matsumoto 把逆傅里叶变换和十行权重合成一张含 47,040 个数的表（367.5 KiB）。第一张图需要建表，后续图片可以复用，重置可再看一次建表过程。'),
      [
        t('The same 57 bytes appear in the original Python expression. They determine every entry of the table.','这 57 个字节来自原始 Python 表达式，整张表都由它们决定。'),
        t('A cached table lets this image skip the next four lines. No example labels or predictions are cached.','如果已有表，就跳过接下来的四行。表中不存样本标签或预测答案。'),
        t('Raise each byte to powers 11 through 20. Preserve signed 64-bit overflow before using the numbers as weights.','每个字节取 11 到 20 次幂，保留有符号 64 位整数溢出结果，得到十行权重。'),
        t('There are 28 × 28 pixels, 3 × 2 derivative channels and 10 possible digits. Storing all 47,040 entries in double precision takes 367.5 KiB at run time.','28 × 28 个像素、3 × 2 个导数通道、10 个候选数字。共 47,040 个双精度数，在运行时占 367.5 KiB。'),
        t('Visit the first 57 coefficients in the transposed inverse transform, in the same order as the FFT version.','按 FFT 版本的顺序，依次取转置后逆变换的前 57 个系数。'),
        t('Each coefficient contributes a cosine wave scaled by ten weights. Interior frequencies have a reflected partner. The ten maps on the left show the growing first channel for digits 0 to 9.','每个系数贡献一张余弦图，分别乘十个权重。内部频率要计入镜像项。左侧十张小图显示数字 0 到 9 的第一个通道如何累加。'),
        t('Read the 784 brightness values only after K is ready. The gallery code computes these operations in JavaScript. Original links to the Python and Go sources.','表 K 备好后读入 784 个亮度值。展台用 JavaScript 执行这些运算，原始代码页提供 Python 和 Go 来源。'),
        t('Measure local changes along rows and columns. Use one-sided differences on the image boundary.','沿行列方向计算亮度变化，图像边界使用单边差分。'),
        t('Differentiate the two fields again along the channel, row and column axes. These six fields have a matching entry in K at each pixel.','再沿通道、行和列对两个梯度场求差分，每个像素产生六个量，分别对应 K 中的六个通道。'),
        t('Start ten scores at zero. Every image gets a fresh set of scores.','每张图都从十个零分开始累加。'),
        t('The orange band follows the row currently being scored. Empty rows leave all bars unchanged.','橙色横条跟随正在计算的行。空白行不会改变任何分数。'),
        t('Skip black pixels. Multiply brightness by each of the six derivatives and add the corresponding ten weighted contributions. The common FFT divisor of 9,072 drops out of the ranking.','跳过黑色像素。用亮度乘六个导数，再把对应的十组加权结果累加。省去 FFT 共有的除数 9,072 不影响排序。'),
        t('The lowest score wins. On the full MNIST test set the table and FFT agree on all 10,000 predictions and get 9,511 right.','取分数最低的数字。完整 MNIST 测试集中，查表与 FFT 路径的 10,000 次预测完全一致，均答对 9,511 张。')
      ]);
    const jelly=lines[7].startsWith('key ='), small=lines[1].startsWith('dx,');
    const image=t('X has 28 rows and 28 columns. Each pixel is an integer from 0 (background) to 255 (bright ink).','X 有 28 行、28 列。每个像素取 0（背景）到 255（最亮的笔画）之间的整数。');
    const dot=t('Each row of W votes for one digit. The dot product with f gives ten raw scores, one per candidate.','W 的每行对应一个数字。与 f 做点积，得到十个候选数字的原始分数。');
    function binaryNotes(){
      const rounds=Number(lines[1].match(/range\((\d+)\)/)[1]);
      const modes=Number(lines[5].match(/modes=(\d+)/)[1]);
      const count=lines[7].split('"')[1].length/2;
      const dims=rounds===7?'24 × 25':'23 × 24',length=2*modes*modes;
      const rows={38:'2 × 31 + 8 × 30',39:'10 × 31',40:'8 × 32 + 2 × 31',45:'9 × 36 + 1 × 34'}[count];
      const width={38:31,39:31,40:32,45:36}[count];
      const feedback=lines[9].startsWith('first =');
      return [image,
        t(`Transpose the grid and add neighboring rows. Repeating this ${rounds} times smooths the strokes and shrinks the grid to ${dims}.`,
          `每次先转置再把相邻两行相加。重复 ${rounds} 次，平滑笔画，网格缩成 ${dims}。`),
        t('The square root reduces the contrast between bright strokes and faint ones.','开平方减小深浅笔画之间的亮度差。'),
        t('Each pair holds an upward difference and a rightward difference as real and imaginary parts. The unpaired bottom edge stays real.','上下和左右亮度差分别作为实部和虚部。最后一行只有左右差分，Jelly 将它保留为实数。'),
        t('Squaring doubles the direction angle. The image of Im Z shows where horizontal and vertical changes coincide.','复数平方让角度翻倍。Im Z 显示横竖方向同时变化的位置。'),
        t(`Project each row onto ${modes} sine waves. Jelly’s dot product conjugates the edge values, reversing the imaginary signs.`,
          `每行使用 ${modes} 种正弦模式投影。点积对边缘值取共轭，虚部变号。`),
        t(`Repeat along the other axis. Interleave the real and imaginary parts to get ${length} numbers. At most ${width} feed each score.`,
          `沿另一方向再投影一次。实部、虚部交错排列成 ${length} 个数，每一类计分时最多读取前 ${width} 个。`),
        t(`These ${count} bytes come from the original Jelly string. Two hex digits represent one byte.`,
          `这 ${count} 字节取自原始 Jelly 字符串。每两位十六进制数表示一个字节。`),
        t(`Read each byte plus one as a base-250 digit. Split the binary digits into ten rows (${rows}). Each row selects features for one digit.`,
          `每个字节加一，按 250 进制读成整数。转为二进制，再分成十行（${rows}）。每行给一个数字选择特征。`),
        t('Each 1 keeps a feature and each 0 skips it. Sum the retained values for each digit.','每位为 1 就选中对应特征，为 0 就跳过。每个数字的分数是选中特征的和。'),
        ...(feedback?[
          t('Add one sixteenth of each score to the corresponding feature. This changes f[0] through f[9]. All other features keep their original values.',
            '把每个初始分数的十六分之一加到对应的特征上。这样只会改动 f[0] 到 f[9]，后面的数值保持不变。'),
          t('Read the revised features with the same W. Cyan ticks show the first scores. The second pass adds a linear correction, with no intervening activation.',
            '用同一张 W 再算一遍，青色刻度标出第一次的分数。两次打分之间没有激活函数，这一步相当于线性修正。')
        ]:[]),
        t('Return every digit tied for the largest sum. Each test image has one winner.','返回分数并列最高的所有数字。测试集每张图都只有一个最高分。')
      ];
    }
    return pack(t('From pixels to a digit','从像素到数字'),
      t('Only the 784 grayscale pixels reach the classifier. The label beside a test image lets you check its answer.',
        '分类器只接收 784 个灰度像素。样本旁的真实标签用于核对结果。'),
      lines[1].startsWith('for _')?binaryNotes():jelly?[image,...(small?[
        t('Compare intensities two pixels apart directly on the input. The 96-byte version skips slant correction.','直接比较相隔两格的输入像素，96 字节版省掉了倾斜校正。'),
        t('Transpose the two differences to match the original Jelly list order.','转置两种差分，恢复原 Jelly 列表的排列顺序。'),
        t('Square each edge response and multiply the two responses together. Keep unmatched tails in the cross product.','计算两个方向的平方和交叉乘积。交叉项保留长度不等的末端。'),
        t('B holds five sine patterns. The 96-byte program uses 11 as the divisor.','B 保存五个正弦图案，96 字节版用 11 作分母。'),
        t('Project along both axes. Five patterns per axis and three edge products produce 75 numbers.','沿两个方向投影，各五种模式乘以三种边缘乘积，得到 75 个数。'),
        t('Only the first 54 correspond to weight bytes.','只使用与参数字节一一对应的前 54 个特征。')
      ]:[
        t('r gives the 28 coordinates relative to pixel 14, scaled down by three.','r 是 28 个相对第 14 号像素的坐标，再除以三。'),
        t('The brightness-weighted cross moment estimates slant. shift converts it to an integer displacement for each row.','用像素亮度加权的交叉矩估计笔画倾斜，再用 shift 得到每行的整数位移。'),
        t('Y rolls each row by its shift, wrapping pixels across the edge to straighten the writing.','Y 将每行按 shift 循环平移，使倾斜的笔迹变直。'),
        t('dx and dy compare pixels two positions apart to locate changes across and down the image.','dx 和 dy 比较相隔两格的像素，找出横、纵向的亮度变化。'),
        t('A collects squared edges and their cross products. The array ends follow Jelly’s rules for unequal lengths.','A 收集边缘差分的平方与交叉乘积。长度不等的数组末端按 Jelly 规则处理。'),
        t('Project A onto sine patterns and keep 64 responses in the feature vector f.','将 A 投影到正弦图案上，保留 64 个响应作为特征向量 f。')]),
        t('key is a fixed string from the Jelly program. Each pair of hex digits preserves one byte of its code page. It stays the same for every image.','key 来自 Jelly 程序里的固定字符串。每两个十六进制数字表示代码页中的一个字节。换图片不会改变它。'),
        t('Each byte generates one column of W. Take the sines of integer powers from 1 through 10.','对每个字节的 1 到 10 次整数幂取正弦值，构成权重矩阵 W 的一列。'),dot,
        t('p is the index of the highest score. Each Jelly program maximizes its score.','p 是分数最高的下标。Jelly 程序均取最大值。')
      ]:[image,
        t('d1 holds two gradients. Each measures brightness changes along one image axis, revealing stroke edges.','d1 包含两个方向的梯度，分别衡量亮度沿行、列的变化，找出笔画边缘。'),
        t('d2 differentiates d1 across the gradient channels, rows and columns, producing six maps.','d2 对 d1 沿梯度通道、行和列再次求差分，得到六张特征图。'),
        t('Z weights each map by the original brightness, suppressing the background.','Z 将每张图乘以原像素亮度，减弱背景影响。'),
        t('The inverse real Fourier transform mixes the maps into spatial patterns. .T reverses the axis order of A.','实数傅里叶逆变换将特征图混合为空间图案。.T 将 A 的轴顺序反转。'),
        lines[5].includes('57')?t('Flatten the selected part of A and keep the first 57 numbers as f.','把 A 选中的部分展平，取前 57 个数作为 f。'):t('A 3 × 3 patch with six channels becomes 54 numbers in f.','把 3 × 3 区域的六个通道展平，得到 54 个数构成的 f。'),
        t('key is a byte string stored in the program. There is one byte per feature. Every space counts. A new image changes f. The key stays fixed.','key 是写在程序里的字节串。每个字符（包括空格）对应一个特征的一个字节。图片改变时 f 会改变，key 保持不变。'),
        t('Raise each byte of key to powers 11 through 20 with signed 64-bit wraparound. W has one row per digit.','将 key 里的字节分别取 11 到 20 次幂，保留 64 位有符号整数的回绕结果。W 每行对应一个数字。'),dot,
        t('p is the index of the lowest score. The two NumPy programs both minimize their scores.','p 是分数最低的下标。两个 NumPy 版本都取最小值。')
      ]);
  }
  if(id==='tanks')return pack(t('Predict the lower tank’s sensor reading','预测下水箱的传感器读数'),
    t('The pump fills the upper tank, which drains into the lower one. After two initial readings the model predicts the lower sensor voltage from pump history alone. The upper level is unmeasured. Compare the orange prediction with the white line on the lower tank. Both use volts. Impeller motion illustrates the drive signal.',
      '水泵向上水箱注水，水再流进下水箱。模型用两次读数初始化，之后只根据水泵输入的历史预测下水箱的传感器电压。没有上水箱的水位读数。下水箱的白线是实测值，橙环是预测值，单位均为伏特。叶轮转动仅表示水泵驱动信号。'),[
      t('The notebook stores its fixed weights as Base64 text. Decoding the text recovers 80 bytes of parameters. The program and the measurements are separate.',
        '原始笔记本用 Base64 文本保存固定权重。解码后是 80 字节的参数，程序代码和测量数据另计。'),
      t('Read each pair of bytes as a little-endian float16. Arrange the 40 numbers in 20 rows and two columns. Rows start at 0. The output uses only the first entry in row 6. The second is unused.',
        '每两个字节按小端顺序读成一个半精度数。把 40 个数排成 20 行、2 列的 P 矩阵，行号从 0 开始。第 6 行只用第一个数作偏置，第二个数没有参与计算。'),
      t('U records pump voltage and Y records the lower sensor voltage. Rows 0–4 map samples 49 and 34 plus a constant to two hidden values x. They need not equal physical water heights.',
        'U 是水泵电压，Y 是下水箱的传感器电压。用第 49 和 34 号样点的读数及常数 1 乘 P 的前五行，得到两个隐状态 x。它们不一定等于实际水位。'),
      t('F estimates how fast both state values change over a four-second sampling interval. Each update calls it four times with different trial states z.',
        'F 估计两个状态的变化率，以 4 秒的采样间隔为时间单位。每次更新用不同的试算状态 z 调用它四次。'),
      t('Join the two values of z, the pump voltage u and a constant 1. This last entry lets the model add a bias.',
        '把 z 的两个分量、水泵电压 u 和常数 1 拼成向量 v。最后的 1 用来加偏置。'),
      t('Rows 11–16 form three sets of four weights. Each set produces a weighted sum of v. ReLU clips negative results to zero.',
        '把第 11–16 行重排成三组，每组四个权重。每组对 v 做加权求和，再用 ReLU 把负值截为 0。'),
      t('Rows 7–10 give the linear part. Rows 17–19 mix the three ReLU outputs into two corrections. Adding them gives the two rates.',
        '第 7–10 行给出线性项。第 17–19 行把三个 ReLU 输出组合成两个修正量。两项相加得到两个变化率。'),
      t('Starting at sample 50, read one pump voltage every four seconds. Later sensor measurements only enter the error calculation.',
        '从第 50 号样点开始，每四秒读一次水泵电压。之后的实测水位信号只用来计算误差。'),
      t('The @ operator takes a dot product with row 5. Add the bias in row 6 to predict the voltage now, before u changes the next state.',
        '用 @ 把当前两个隐状态与 P 的第 5 行做点积，再加第 6 行的偏置，预测此刻的传感器电压。当前水泵输入 u 会影响下一步状态。'),
      t('a is the initial rate. Keep the same pump voltage u for all four evaluations.','a 是起点的变化率。四次试算都用同一个水泵电压 u。'),
      t('b estimates the rate halfway through the interval using the first estimate a.','用第一次估计 a 走半步，在中点估计变化率 b。'),
      t('c takes a second look at the midpoint using b, refining the slope.','改用 b 走半步，再次估算中点的变化率 c。'),
      t('d uses c to estimate the slope at the end of the interval.','用 c 走完整步，估计区间末端的变化率 d。'),
      t('This fourth-order Runge–Kutta update gives the midpoint slopes twice the weight. The next prediction starts from this updated x.','四阶龙格–库塔法给两个中点斜率双倍权重。下一次预测从模型自己更新后的 x 开始。')
    ]);
  if(id==='envpool')return pack(t('Balance by reading the cart and both links','读取小车和两根摆杆的状态来保持平衡'),
    t('Every 50 ms the controller measures the cart and both hinges again. Push the cart to see how a change in velocity changes the next motor command.',
      '控制器每 50 毫秒重新测量小车和两个铰链。试试「推车」，观察速度变化如何改变下一条电机指令。'),[
      t('x is the cart position in meters. s and c hold the sine and cosine of each hinge angle.','x 是小车位置（米），s 和 c 分别是两个铰链角的正弦值和余弦值。'),
      t('arctan2 recovers signed joint angles in radians. upper is the bend of the second link relative to the first.','arctan2 还原带符号的关节角（弧度）。upper 是第二根杆相对第一根杆的转角。'),
      t('v is cart speed in m/s. w1 and w2 are joint rates in rad/s. Each reading is clipped to ±10.','v 是车速（米/秒），w1、w2 是关节角速度（弧度/秒）。三个读数都在 ±10 处截断。'),
      t('u starts with a correction for how far and how fast the cart is moving away from the center.','先根据小车偏离中心的距离和速度，得到初始修正量 u。'),
      t('Each hinge angle changes u. The larger coefficient gives the upper hinge more influence per radian.','两个关节角共同修正 u。上关节系数更大，同一转角对指令的影响更大。'),
      t('The velocity terms let the controller distinguish falling away from upright from swinging back.','角速度项让控制器区分摆杆还在倒下，还是正在回正。'),
      t('Limit u to ±1 and send it to the single cart motor. Neither link has a motor.','把 u 限制到 ±1，再送给小车唯一的电机。两根摆杆都没有电机。'),
      t('Five physics steps advance the scene by 50 ms. A push acts through the simulation, changing the next reading.','五个物理步共推进 50 毫秒。推力作用于仿真小车，改变下一次的测量值。')
    ]);
  if(id==='go')return pack(t('How does it choose the next stone?','下一颗棋子下在哪儿？'),
    t('The first program written by 6.2 Astra plays both colors until two consecutive passes. Each turn it reads the board, the side to play and the move history. It scores every legal point and plays the one with the highest weight. The table shows the top four before filtering.',
      '6.2 Astra 写的第一版程序轮流执黑白，直到双方连续停着。每次读取棋盘、轮到哪方和走棋历史，给每个合法落点评分，决定落子或停着。表中列出筛选前权重最高的四个点。'),[
      t('side names the player to move. Black goes first.','side 表示轮到哪一方，黑棋先行。'),
      t('groups connects same-color neighbors and tracks their liberties, the empty points beside each chain.','groups 记录相连的同色棋块和每块棋的气，即相邻空点。'),
      t('moves keeps empty points that pass the capture, suicide and repetition checks.','moves 保留经过提子、自杀和重复局面检查的可落子空点。'),
      t('own and enemy record distances from each point to the nearest stone of either color.','own 和 enemy 分别记录每个点到最近己方和对方棋子的距离。'),
      t('v gives each candidate a starting score using opening preferences and nearby stones.','v 根据开局偏好和周围棋子为候选点给出初始分数。'),
      t('Adjust v for captures, defense, liberties, eye filling and proximity to the last move.','根据提子、防守、气、填眼和上一步的位置调整 v。'),
      t('In the C++ source, draw() supplies random bits. For each legal point, search() adds a number from 0 up to 0.45 to the rule score. Reusing the seed repeats the same opening.','原版 C++ 的 draw() 生成伪随机数。search() 给每个合法点的规则分加一个从 0 到 0.45 之间的扰动。种子相同，开局就相同。'),
      t('Add the position score, tactical adjustment and noise to get v. The formula turns v into an integer weight for ranking. No games are simulated to obtain it.','位置分、战术加分和随机扰动相加得到 v。公式把 v 换成用于排序的整数权重。程序没有模拟对局，也没有估计胜率。'),
      t('Pass if the best score falls below −2.8. Also pass after the other side passes when more than 160 stones are on the board and this side leads after komi.','最佳得分低于 −2.8 时停着。若对方刚停着、盘上超过 160 子且算上贴目后己方领先，也选择停着。'),
      t('keep marks points with at least half the highest weight, rounded down.','keep 标出权重达到最高权重一半（向下取整）的点。'),
      t('Pass when stop is true. Otherwise choose the first point with the highest retained weight.','stop 为真时停着，否则取保留点中第一个权重最大的点。'),
      t('Pass or place the stone. When placing a stone, remove captures and record the new position.','停着或落子。落子后提掉无气的敌方棋子，保存新局面。'),
      t('Two successive passes end the game. Count stones and empty regions surrounded by one color. White gets 7.5 extra points. Small squares mark territory.','连续两次停着后终局，统计盘上棋子和仅被同色包围的空点。白方加 7.5 目，小方块标出空点归属。')
    ]);
  throw new Error('Missing guide for '+id);
}
