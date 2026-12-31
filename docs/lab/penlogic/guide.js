// Line numbers in the pinned release. All words below explain those lines.
// Only observed lines receive an execution marker.
export function guide(t,{task,mode}){
  const r=(pos,en,zh,body,note)=>[pos,t(en,zh),t(body,note)];
  const opening=[
    r(124,'Read the question','读入问题','Split the English prompt at the options heading. See Input for the exact string sent to Python.','按选项标记分开英文题干和选项。点“原题”查看送进 Python 的文本。'),
    r(126,'Find the choices','提取选项','Only lines with an uppercase option letter in parentheses count. Open questions have no choices.','只读取以括号和大写字母开头的选项。开放题可以没有选项。')
  ];
  if(mode==='transfer')return [
    r(12,'Find labelled options','读取选项','This is the separate follow-up parser. Its answers never enter the frozen score.','此处运行作者另写的解析器，输出不计入冻结版成绩。'),
    r(14,'Split the story','拆分故事','Read the assignment, the trades and the question as clauses. The parser accepts periods and line breaks.','用句号和换行分出初始分配、交换描述和最终问题。'),
    r(27,'Assign one item','建立归属','Match the end of each assignment to the option text. Store its letter under the name found in the sentence.','匹配句尾的物品名，按句中读到的人名保存对应选项。每读一人暂停一次。'),
    r(28,'Check coverage','检查人数','The routine needs at least two people and one owner for every option.','至少两个人，人数还必须与选项数相同。'),
    r(35,'Read the two names','识别交换双方','Match the names already present in the ownership table. No fixed names are needed.','在交换句中寻找归属表里已知的名字，无需预设两个人名。'),
    r(38,'Exchange the letters','互换选项','Swap the two entries. The picture moves each item to the holder now in the table.','交换两人的选项。图上的物品随归属表移动。'),
    r(39,'Find the question subject','查找被问的人','Look for a known name in the last clause.','在最后一句里匹配归属表中的名字。'),
    r(40,'Read the answer','查表作答','Return the stored letter only if exactly one name was found.','只在恰好找到一人时返回其选项。')
  ];
  if(task==='swap')return [...opening,
    r(149,'Check the opening names','检查开头的人名','The frozen solver only calls the swap routine when the story starts with Alice, Bob, including the commas. Try Zora and Niko.','冻结版用开头的人名和逗号判断是否调用交换函数。改成 Zora 和 Niko 再试。'),
    r(95,'Read assignments','拆解初始分配','Read the comma-separated clauses after the colon. The next line indexes those clauses by person.','提取冒号之后用逗号隔开的分配语句，再按人名建立索引。'),
    r(96,'Build the table','建立归属表','Each name points to an entire phrase. Only its ending identifies the item.','每个人名指向整段描述。程序根据描述的末尾识别物品。'),
    r(97,'Select the pair','识别交换双方','The next matched pair of names comes from a trade, swap or switch sentence.','依序匹配包含 trade、swap 或 switch 的英文句子，取出一对人名。'),
    r(98,'Exchange the objects','互换物品','Python exchanges the two stored phrases. The item follows the new key even when the phrase still contains its former owner.','Python 交换两段描述。虽然描述中仍有原主人的名字，物品以交换后的键为准。'),
    r(99,'Read the last clause','读取提问对象','The first word after the last comma identifies the person to look up.','最后一个逗号之后的第一个词是待查询的人名。'),
    r(102,'Score one choice','检查一个选项','A matching suffix scores its length. Other choices score −1. The program keeps the largest score.','若物品是描述的后缀，就取其长度；其余记为 −1。程序选择分数最大的选项。'),
    r(150,'Return the chosen letter','返回选项','This is the return from the frozen solver. The follow-up parser uses a different entry point.','这里是冻结版返回的位置。作者后续解析器有单独的入口。'),
    r(217,'Check other formats','尝试别的题型','If the name check failed, the remaining rules try other formats. None fits this story.','开头的人名未命中时还会尝试其他题型。这则故事没有匹配的后备规则。'),
    r(201,'Abstain','弃答','With guessing off, the frozen solver returns an empty string. Every abstention counts as a miss.','关闭猜测时，冻结版返回空字符串。评分时弃答计错。')
  ];
  if(task==='walk')return [...opening,
    r(145,'Recognize a route','识别路径问题','The question asks whether the route returns to its starting point.','根据英文关键词判断题目是否要求回到起点。'),
    r(107,'Place the starting point','设置起点','The real axis points right. A complex number stores position and a second number stores direction.','实轴向右，用两个复数分别表示位置和朝向。'),
    r(110,'Read an instruction','读取一条指令','Split the current instruction into words. Turning and walking take different branches.','将当前指令拆词。转身和前进走不同的分支。'),
    r(112,'Turn in place','原地转向','A left turn multiplies the heading by the imaginary unit. The point stays fixed.','左转时朝向乘以虚数单位，位置不变。'),
    r(114,'Advance along the heading','沿当前朝向移动','The step count scales the heading. Add that displacement to the current point.','将步数乘以当前朝向，再把位移加到坐标上。'),
    r(146,'Check the endpoint','核对终点','A return to the origin is the only way this routine answers Yes.','只有终点与原点重合才回答 Yes。')
  ];
  if(task==='rank')return [...opening,
    r(151,'Recognize an ordering','识别排序问题','The question supplies relative positions and asks which statement holds.','题干给出相对位置，选项询问哪种顺序成立。'),
    r(51,'Count the objects','提取三个对象','The reference index follows the order of the names in the introduction. Positions below are one-based for readability.','按题干里对象出现的顺序编号。画面中的位置从 1 开始。'),
    r(67,'Build a comparison','编译相对顺序','The function it returns compares two positions. A right-of clue reverses the operands.','返回的函数比较两个对象的位置。遇到“在右边”时交换比较对象。'),
    r(80,'Build an option test','编译选项','Each answer is a test for one position. Here every option names a possible first badge.','每个选项成为一个位置判断。本例三个选项都问哪枚徽章排第一。'),
    r(85,'Try an ordering','尝试排列','The tuple records each badge’s position. The displayed row places the badges in those slots.','元组依次记录各徽章的位置。画面按对应位置摆放徽章。'),
    r(86,'Test the clues','核对线索','Every clue must pass. A single failure moves the loop on to another ordering.','所有线索必须成立。只要一条不成立就继续枚举。'),
    r(87,'Keep matching options','保留相容选项','Keep options which hold for this valid ordering and all earlier valid orderings.','取交集，只保留与当前和之前所有有效排列都相容的选项。'),
    r(152,'Return the option','返回选项','The routine can stop as soon as one option remains.','剩下一个选项时即可结束搜索。')
  ];
  if(task==='stack')return [...opening,
    r(135,'Recognize a bracket question','识别括号题','A phrase in the question selects the closing-bracket rule.','根据问题里的英文提示选择括号规则。'),
    r(136,'Start an empty stack','初始化空栈','The stack stores the closing symbols still needed.','栈中保存还需要补上的右括号。'),
    r(137,'Read a symbol','读取括号','Consume one input symbol at a time, skipping spaces.','忽略空格，依次读取每个括号。'),
    r(139,'Push the matching closer','压入右括号','An opening bracket adds its matching closing bracket to the right of the stack.','读到左括号时，将匹配的右括号放在栈的最右端。'),
    r(140,'Pop and compare','弹出并比较','Remove the top element and check it against this closing symbol.','从栈顶取出一个符号，与刚读到的右括号比较。'),
    r(142,'Read from the top','从栈顶读出','The closing sequence runs from the newest remaining entry to the oldest.','按后进先出的顺序依次读出尚未使用的右括号。')
  ];
  return [...opening,
    r(163,'Recognize adjective order','识别形容词顺序题','The question asks for a natural adjective order before a noun.','题目要求比较名词前多个形容词的先后顺序。'),
    r(119,'Look up each adjective','查询形容词类别','A small number should come before a large one. Size is 1 and color is 4. Unknown words are skipped.','类别数字小的词应在前面。大小是 1，颜色是 4。未知词被跳过。'),
    r(120,'Count reversed pairs','统计逆序对','Each descending pair adds one violation. A phrase with one known word has no reversed pairs.','每个逆序对加一。只有一个已知词时，逆序对为零。'),
    r(164,'Compare the phrases','汇总两项分数','The score is the number of violations for each candidate phrase.','分数表示每组词里有多少个逆序对。'),
    r(165,'Check for a tie','检查平局','Without a score difference, strict mode gives no guess.','分数相等时严格版不会猜测。'),
    r(166,'Abstain','弃答','With the hand-written labels only, teal has no category. Both phrases score zero.','只用手工标签时，teal 没有对应类别，两组词的分数都是 0。'),
    r(167,'Choose the lower score','选择低分项','The expanded vocabulary adds categories extracted from a frozen model. No model runs here.','扩展词表补充从冻结模型中提取的类别。答题时无需运行模型。')
  ];
}

export function describe(e,t){
  const join=v=>v.join(' · ');
  switch(e.kind){
    case 'split':return e.size+t(' characters',' 个字符');
    case 'choices':return join(e.options)||t('No options','无选项');
    case 'test':return e.passed?t('Matched','命中'):t('Prefix not matched','开头不匹配');
    case 'fallback':return t('No matching rule','无匹配规则');
    case 'entries':case 'names':return join(e.people||e.labels);
    case 'assigned':return e.name?e.name+' → '+e.table[e.name]:Object.keys(e.table).length+t(' entries',' 条记录');
    case 'pair':return e.pair.join(' ↔ ');
    case 'swap':return '#'+e.swaps+' · '+e.pair.join(' ↔ ');
    case 'check':return e.count+t(' owners',' 人');
    case 'clauses':return e.clauses+t(' clauses',' 段');
    case 'query':return e.who;
    case 'option':return e.option+' → '+e.match;
    case 'start':return '(0, 0) →';
    case 'words':return e.instruction.replace(/\.$/,'');
    case 'move':case 'turn':return '('+e.path.at(-1).join(', ')+') '+arrow(e.heading);
    case 'rule':return e.rule;
    case 'try':return '#'+e.attempt+' · '+e.places.map(v=>v+1).join(' ');
    case 'testorder':return e.valid?t('Both clues pass','两条均成立'):t('Rejected','不成立');
    case 'narrow':return join(e.allowed);
    case 'stack':return '[]';
    case 'push':case 'pop':return '[ '+e.stack.join(' ')+' ]';
    case 'token':return e.token;
    case 'tags':return e.tags.map(x=>x??'—').join(' · ');
    case 'order':return e.totals.at(-1)+t(' reversed pairs',' 个逆序对');
    case 'scores':return Object.entries(e.scores).map(([a,b])=>a+' '+b).join(' · ');
    case 'tie':return e.tie?t('Tie','平分'):t('Different scores','分数不同');
    case 'result':return e.result||t('Unknown · abstained','Unknown · 弃答');
  }
}
export function arrow([x,y]){return x>0?'→':x<0?'←':y>0?'↑':'↓'}
