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
        t('MuJoCo advances four 5 ms steps, updating friction from joint speed. The simulator tracks turns and drops for scoring. The hand never reads those scores.',
          'MuJoCo 连续推进四个 5 毫秒物理步，按关节速度更新摩擦。仿真器统计圈数和掉笔，策略不读取评分。')
      ]);
  }
  if(id==='ball')return pack(t('A clock drives 21 joints','用时钟驱动 21 个关节'),
    t('The scene resets to the same grasp. Time alone sets the commands. The simulator measures sphere rotation for the display, and the policy never sees it.',
      '每次从同一抓握状态开始。指令完全由时间决定。仿真器测量球的转速供界面显示，策略不读取这些值。'),[
      t('d is the simulation state. Its time in seconds sets the oscillation angle t at 8 radians per second.','d 是仿真状态。仿真秒数乘以 8，得到振荡相位 t，单位为弧度。'),
      t('wave combines a constant with two waves a quarter of a cycle apart. Mixing them gives each joint its own timing.','wave 包含一个常数和相差四分之一周期的两个波。不同的混合比例让关节错开运动。'),
      t('b holds 21 bytes, one per joint. These are the program’s stored parameters.','b 里有 21 个字节，每个关节对应一个参数。'),
      t('W has three rows. Raise each byte to powers 15, 16 and 17, retaining signed 64-bit wraparound as in NumPy.','W 有三行，每个字节分别取 15、16、17 次幂，保留 NumPy 的 64 位有符号整数回绕行为。'),
      t('The @ operator multiplies wave by W. Each entry of u mixes a bias, sine and cosine for one joint.','@ 表示矩阵乘法。u 的每一项为一个关节组合常量、正弦和余弦。'),
      t('Scale u down and add a base command of 0.5 to produce 21 actuator inputs in d.ctrl.','将 u 缩小再加上基准值 0.5，得到 21 路驱动指令 d.ctrl。'),
      t('m describes the hand and ball. MuJoCo advances their state d by one physics step, solving for contact and friction.','m 描述手和球。MuJoCo 求解接触与摩擦，将状态 d 推进一个物理步。')
    ]);
  if(id==='mnist'){
    const jelly=lines[1].startsWith('r =');
    const image=t('X has 28 rows and 28 columns. Each pixel is an integer from 0 (background) to 255 (bright ink).','X 有 28 行、28 列。每个像素取 0（背景）到 255（最亮的笔画）之间的整数。');
    const dot=t('Each row of W votes for one digit. The dot product with f gives ten raw scores, one per candidate.','W 的每行对应一个数字。与 f 做点积，得到十个候选数字的原始分数。');
    return pack(t('From pixels to a digit','从像素到数字'),
      t('The input really is an image. Only the 784 grayscale pixels reach the classifier. The label beside a test image lets you check its answer.',
        '这里的输入确实是图片。分类器只接收 784 个灰度像素。样本旁的真实标签用于核对结果。'),
      jelly?[image,
        t('r gives the 28 coordinates relative to pixel 14, scaled down by three.','r 是 28 个相对第 14 号像素的坐标，再除以三。'),
        t('The brightness-weighted cross moment estimates slant. shift converts it to an integer displacement for each row.','用像素亮度加权的交叉矩估计笔画倾斜，再用 shift 得到每行的整数位移。'),
        t('Y rolls each row by its shift, wrapping pixels across the edge to straighten the writing.','Y 将每行按 shift 循环平移，使倾斜的笔迹变直。'),
        t('dx and dy compare pixels two positions apart to locate changes across and down the image.','dx 和 dy 比较相隔两格的像素，找出横、纵向的亮度变化。'),
        t('A collects squared edges and their cross products. The array ends follow Jelly’s rules for unequal lengths.','A 收集边缘差分的平方与交叉乘积。长度不等的数组末端按 Jelly 规则处理。'),
        t('Project A onto sine patterns and keep 64 responses in the feature vector f.','将 A 投影到正弦图案上，保留 64 个响应作为特征向量 f。'),
        t('key is a fixed string from the Jelly program. Each pair of hex digits preserves one byte of its code page. It stays the same for every image.','key 来自 Jelly 程序里的固定字符串。每两个十六进制数字表示代码页中的一个字节。换图片不会改变它。'),
        t('key contains 64 bytes. Taking sines of integer powers creates the ten rows of W.','key 有 64 字节。对其整数幂取正弦值，构成权重矩阵 W 的十行。'),dot,
        t('p is the index of the highest score. This 130-byte Jelly program maximizes its score.','p 是分数最高的下标。130 字节的 Jelly 程序取最大值。')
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
    t('The pump fills the upper tank, which drains into the lower one. After two initial readings the model predicts the lower sensor voltage from pump history alone. The white measurements let you check the orange predictions.',
      '水泵向上水箱注水，水再流进下水箱。模型用两次读数初始化，之后只根据水泵输入的历史预测下水箱的传感器电压。白线是用于核对的实测值，橙线是预测值。'),[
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
  if(id==='ant')return pack(t('A rhythm with steering feedback','节律步态加转向反馈'),
    t('The same pose starts every run. Each step mixes a repeatable leg rhythm with fresh measurements of joint angles, heading and turn rate. This demo runs the gait on its own.',
      '每次都从相同姿势开始。每步把周期性的迈腿动作和新测得的关节角、航向及转向速度结合起来。这里单独运行步态控制器。'),[
      t('q is the vector of eight joint angles. yaw is the body’s heading in radians and wz is its z angular velocity.','q 是八个关节角，yaw 是身体的航向角（弧度），wz 是绕 z 轴的角速度。'),
      t('p is an array of four leg phases. LEG_PHASE offsets alternate legs by half a cycle.','p 是四条腿的相位，LEG_PHASE 让相邻腿错开半个周期。'),
      t('hip combines sine waves at one, two and three times the gait frequency, with amplitudes and offsets in HIP.','hip 由步频及其二、三倍频的正弦波合成，HIP 给出幅度、偏移等系数。'),
      t('ankle mixes three cosine waves with a different set of coefficients, ANKLE.','ankle 使用另一组系数 ANKLE，混合三个余弦波。'),
      t('ky and kw weight heading and angular velocity. steer changes hip targets when the body turns.','ky 和 kw 分别给航向和角速度加权。身体转向时，steer 会改变髋关节目标。'),
      t('goal lists eight desired angles, accounting for the layout of each leg and the steering adjustment.','goal 按腿的安装方向和转向修正量给出八个目标角。'),
      t('kp scales the current angle error. Each motor command is limited to the interval from −1 to 1.','kp 放大当前角度误差，每个电机指令都限幅在 −1 到 1 之间。'),
      t('dphi is the fixed phase increment. The gait clock keeps the same pace while steering responds to feedback.','dphi 是固定的相位增量。转向由反馈调整，步态时钟保持固定节奏。'),
      t('MuJoCo advances state d for five physics steps before the next observation.','MuJoCo 把状态 d 推进五个物理步，再进行下一次观测。')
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
  if(id==='dsp')return pack(t('Two numbers balance the pole','两个读数让摆杆保持直立'),
    t('From the same small tilt, both published rules update the motor every 20 ms using the pole angle and angular speed. The gray pole shows what happens without these corrections.',
      '两条公开公式从相同的小倾角开始，每 20 毫秒根据杆的角度和角速度更新一次电机指令。灰色摆杆显示没有这些修正时的运动。'),[
      t('x and v describe the cart. The policy uses only theta (pole angle in radians) and omega (angular speed in rad/s).','x 和 v 描述小车。策略只用 theta（杆的倾角，弧度）和 omega（角速度，弧度/秒）。'),
      t('tilt weights the present angle. A larger lean calls for a stronger response.','tilt 给当前倾角加权。倾斜越大，相应的修正越强。'),
      t('damping accounts for the direction and speed of the swing. The two formulas weight it differently.','damping 考虑摆动方向和快慢，两个公式给它的权重不同。'),
      t('a adds the angle and rate terms to obtain the requested action.','a 将角度项和速度项相加，得到所需动作。'),
      t('Round a to 32-bit precision, clip to ±1 and scale to a horizontal force of at most 30 N.','把 a 转成 32 位浮点数，限幅到 ±1，再换算为不超过 30 牛顿的水平力。'),
      t('The environment updates all four state variables over 0.02 seconds using the chosen force.','仿真环境根据推力将四个状态变量推进 0.02 秒。'),
      t('steps counts the completed control updates. A full run lasts 1,000 updates or 20 seconds.','steps 记录控制更新次数。完整一次为 1,000 步，共 20 秒。'),
      t('Stop after 1,000 steps or if the cart passes ±2.4 m or the pole tilts beyond ±12°.','达到 1,000 步，或小车位置超出 ±2.4 米，或摆杆倾角超出 ±12° 时停止。')
    ]);
  if(id==='go')return pack(t('How does it choose the next stone?','下一颗棋子下在哪儿？'),
    t('The first program written by 6.2 Astra plays both colors for 24 moves. Each turn it reads the board, the side to play and the move history. It scores every legal point and plays the one with the highest weight. The table shows the top four before filtering.',
      '6.2 Astra 写的第一版程序轮流执黑白，下开局的前 24 手。每次读取棋盘、轮到哪方和走棋历史，给每个合法落点评分，选权重最高的一点。表中列出筛选前权重最高的四个点。'),[
      t('side names the player to move. Black goes first.','side 表示轮到哪一方，黑棋先行。'),
      t('groups connects same-color neighbors and tracks their liberties, the empty points beside each chain.','groups 记录相连的同色棋块和每块棋的气，即相邻空点。'),
      t('moves keeps empty points that pass the capture, suicide and repetition checks.','moves 保留经过提子、自杀和重复局面检查的可落子空点。'),
      t('own and enemy record distances from each point to the nearest stone of either color.','own 和 enemy 分别记录每个点到最近己方和对方棋子的距离。'),
      t('v gives each candidate a starting score using opening preferences and nearby stones.','v 根据开局偏好和周围棋子为候选点给出初始分数。'),
      t('Adjust v for captures, defense, liberties, eye filling and proximity to the last move.','根据提子、防守、气、填眼和上一步的位置调整 v。'),
      t('In the C++ source, draw() supplies random bits. For each legal point, search() adds a number from 0 up to 0.45 to the rule score. Reusing the seed repeats the same opening.','原版 C++ 的 draw() 生成伪随机数。search() 给每个合法点的规则分加一个从 0 到 0.45 之间的扰动。种子相同，开局就相同。'),
      t('Add the position score, tactical adjustment and noise to get v. The formula turns v into an integer weight for ranking. No games are simulated to obtain it.','位置分、战术加分和随机扰动相加得到 v。公式把 v 换成用于排序的整数权重。程序没有模拟对局，也没有估计胜率。'),
      t('keep marks points with at least half the highest weight, rounded down.','keep 标出权重达到最高权重一半（向下取整）的点。'),
      t('choice is the first point with the highest retained weight.','choice 取保留点中第一个权重最大的点。'),
      t('Place the stone, remove captures and save the new board in the position history.','落子、提子，并将新局面存入历史记录。')
    ]);
  if(id==='cap')return pack(t('Turn geometry into drawing paths','把几何形状转换成绘图路径'),
    t('These published commands specify the shape and scale in advance. They produce coordinates on a board. The browser draws between the points without a robot or a language model.',
      '公开程序预先指定形状和缩放倍数，算出白板上的路径坐标。浏览器在点之间绘制轨迹，不调用真实机械臂或语言模型。'),[
      t('c converts the middle of the normalized drawing area into the board’s local coordinates.','c 把归一化绘图区的中点转换成白板的局部坐标。'),
      t('polygon is a regular hexagon centered at c with a radius of 0.05 m.','polygon 是以 c 为中心、半径 0.05 米的正六边形。'),
      t('loop contains six vertices and repeats the first point at the end to close the path.','loop 存有六个顶点，末尾再重复起点使路径闭合。'),
      t('Follow each edge in order. The cursor interpolates between the stored points.','依次走过各条边，光标在路径点之间插值移动。'),
      t('cut connects opposite vertices 0 and 3, dividing the hexagon in half.','cut 连接相对的 0 号和 3 号顶点，将六边形平分。'),
      t('Move from one endpoint of cut to the other and draw the diagonal.','从 cut 的一个端点走到另一个端点，画出对角线。'),
      t('Clear the marks but keep the original coordinates for reuse.','擦掉笔迹，保留原坐标供后续使用。'),
      t('pts takes the outline first and the diagonal second. Each path is scaled separately.','pts 先取轮廓再取对角线，分别缩放两条路径。'),
      t('m is the coordinate mean of this path. The repeated starting point shifts the outline’s mean slightly.','m 是当前路径的坐标均值。轮廓的起点出现两次，会让均值略有偏移。'),
      t('Double each point’s displacement from m and add m back to get scaled.','把每个点相对 m 的位移放大两倍，再加回 m，得到 scaled。'),
      t('Draw this enlarged path. Both paths retain their own center of scaling.','绘制放大后的路径。两条路径各自保留自己的缩放中心。')
    ]);
  if(id==='funsearch'||id==='eoh')return pack(
    id==='funsearch'?t('Choose a bin by its leftover space','按装入后的剩余空间选箱'):t('Balance tight fits against spare room','权衡紧凑装箱和预留空间'),
    t('The same 500 items arrive one by one. Only the current item and each bin’s free space reach the rule. A placement changes the options for the next item.',
      '两种规则面对同一批依次到达的 500 个物品。每次只读取当前物品和各箱剩余容量，装入后会改变下一次选择。'),[
      t('i counts previous placements. x is the size of the next item.','i 是已装入的物品数，x 是下一个物品的大小。'),
      t('ids lists every bin with at least x free units. Unused bins start with 150 units.','ids 列出所有能装下 x 的箱号。空箱容量为 150。'),
      ...(id==='funsearch'?[
        t('gap is the space each candidate would have left after taking the item.','gap 表示每个候选箱放入物品后会剩余多少空间。'),
        t('cut divides gaps into nine ranges. A gap of two belongs to the first range.','cut 把剩余空间分成九档。恰好剩余 2 时属于第一档。'),
        t('pts assigns one score to each range. A gap of zero, one or two earns four points.','pts 依次给出各档的分数。剩余量为 0、1 或 2 都得 4 分。'),
        t('searchsorted finds the first cutoff at least as large as the gap. take retrieves that range’s score.','searchsorted 找到第一个不小于 gap 的分界点，take 取出该档分数。')
      ]:[
        t('b stores each feasible bin’s remaining capacity before placement.','b 是各个候选箱放置前的剩余容量。'),
        t('gap is the capacity that would remain after placing x.','gap 是放入 x 后将剩余的容量。'),
        t('e grows exponentially with gap, so the first term in the final score falls rapidly as space increases.','e 随 gap 指数增长，使最终分数的第一项随剩余空间增大而迅速下降。'),
        t('comb multiplies the fraction x/b filled by this item by the square root of the remaining space.','comb 将物品占当前余量的比例 x/b 乘以放置后剩余空间的平方根。'),
        t('bonus gives an extra half point to bins that would still have room for more than three times x.','如果放置后的余量超过 x 的三倍，bonus 会多给半分。'),
        t('score adds the tight-fit term, comb and bonus for each feasible bin.','每个候选箱将紧密填充项、comb 和 bonus 相加，得到 score。')
      ]),
      t('j is the original index of the highest-scoring bin. The earliest bin wins ties.','j 是得分最高的箱号。并列时取最靠前的箱子。'),
      t('Commit the choice. Only bin j loses x units of free space.','完成装箱。只有第 j 个箱子的剩余容量减少 x。')
    ]);
  if(id==='sindy')return pack(t('Fit equations, then predict a new trajectory','拟合方程，再预测新轨迹'),
    t('Fit a model from 5,000 simulated Lorenz states starting at (−8, 8, 27). Then start both the model and reference at (8, 7, 15) and let them evolve independently.',
      '用从 (−8, 8, 27) 出发的 5,000 个洛伦兹系统状态拟合模型。再让模型和参考方程都从 (8, 7, 15) 出发，各自独立演化。'),[
      t('X holds the training trajectory. W fits three rates to constant, linear and quadratic terms. Refit after dropping coefficients below 0.1 in magnitude.','X 是训练轨迹。W 用常数、一次项和二次项拟合三个变化率，剔除绝对值小于 0.1 的系数后重新拟合。'),
      t('dx estimates how fast x changes by weighting ten features of the current x, y and z.','dx 用当前 x、y、z 的十个特征加权估算 x 的变化率。'),
      t('dy uses the second row of W to estimate the rate of change of y.','dy 用 W 的第二行估算 y 的变化率。'),
      t('dz uses the third row of W for the z component.','dz 用 W 的第三行估算 z 的变化率。'),
      t('Run five fourth-order Runge–Kutta steps of 0.002 time units. Recompute the rates at each intermediate state.','采用四阶龙格–库塔法推进五步，步长为 0.002，每个中间状态都重新计算变化率。'),
      t('gap is the 3D distance between prediction and reference. The reference never corrects the prediction.','gap 是预测和参考之间的三维距离。模型不会用参考结果纠正预测。')
    ]);
  if(id==='pysr')return pack(t('Test one expression at a time','逐个测试候选公式'),
    t('Each expression predicts a number for a pair of inputs. The browser tests 401 points on a line. The final option refits three coefficients on separate samples. The full Julia search runs outside this demo.',
      '每条表达式将两个输入映射为一个预测值。浏览器沿一条直线测试 401 个点，最后一项用另外的样本重新拟合三个系数。完整的 Julia 搜索在演示之外进行。'),[
      ...(lines.length===6?[t('Fit a, b and c by least squares on 128 generated examples. They weight the square, cosine and constant terms.','在 128 个生成样本上用最小二乘法估计 a、b 和 c，分别对应平方项、余弦项和常数项。')]:[]),
      t('k indexes the test points. x3 is the input swept along the horizontal axis.','k 是测试点下标，x3 是沿横轴扫描的输入。'),
      t('Set x0 in proportion to x3 so two inputs can be plotted on a single curve.','令 x0 与 x3 成正比，让两个输入可以用一条曲线展示。'),
      t('target is the value of the tutorial’s reference equation for this input.','target 是教程中参考方程在这个输入处的值。'),
      t('y is the value predicted by the selected expression at exactly the same point.','y 是所选表达式在同一个点给出的预测值。'),
      t('error is the root mean square difference between y and target over the points seen so far.','error 是至今所有测试点上 y 和 target 的均方根误差。')
    ]);
  throw new Error('Missing guide for '+id);
}
