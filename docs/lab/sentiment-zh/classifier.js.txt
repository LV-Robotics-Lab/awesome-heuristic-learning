// Pure JS port of src/heuristic_sentiment_zh/classifier.py
// Verified for 100% prediction & score parity via tests/test_js_parity.py

const T2S_MAP = {
  "這": "这", "為": "为", "來": "来", "時": "时", "對": "对", "會": "会",
  "說": "说", "裡": "里", "們": "们", "後": "后", "發": "发", "經": "经",
  "開": "开", "關": "关", "過": "过", "問": "问", "個": "个", "學": "学",
  "點": "点", "機": "机", "還": "还", "從": "从", "動": "动", "實": "实",
  "當": "当", "現": "现", "體": "体", "樣": "样", "長": "长", "見": "见",
  "給": "给", "總": "总", "無": "无", "應": "应", "進": "进", "業": "业",
  "種": "种", "與": "与", "條": "条", "話": "话", "覺": "觉", "讓": "让",
  "錯": "错", "買": "买", "賣": "卖", "貴": "贵", "舊": "旧", "髒": "脏",
  "壞": "坏", "爛": "烂", "難": "难", "滿": "满", "歡": "欢", "樂": "乐",
  "薦": "荐", "評": "评", "價": "价", "務": "务", "態": "态", "環": "环",
  "間": "间", "廳": "厅", "館": "馆", "電": "电", "設": "设", "網": "网",
  "訊": "讯", "號": "号", "線": "线", "書": "书", "頁": "页", "裝": "装",
  "訂": "订", "紙": "纸", "質": "质", "譯": "译", "邏": "逻", "輯": "辑",
  "閱": "阅", "讀": "读", "購": "购", "貨": "货", "運": "运", "廠": "厂",
  "優": "优", "顯": "显", "鍵": "键", "盤": "盘", "螢": "萤", "風": "风",
  "熱": "热", "聲": "声", "響": "响", "統": "统", "驅": "驱", "驚": "惊",
  "遺": "遗", "騙": "骗", "厭": "厌", "氣": "气", "憤": "愤", "語": "语",
  "極": "极", "並": "并", "較": "较", "雖": "虽", "結": "结", "標": "标",
  "廣": "广", "東": "东", "納": "纳", "調": "调", "於": "于", "衛": "卫",
};

const CLAUSE_SPLIT_RE = /[，。！？；、,.!?;\n\r~～…\s]+/;
const REPLY_RE = /(宾馆反馈|酒店反馈|商家回复|店家回复)\s*\d{4}.*$/;

const CONTRAST_HEADS = [
  "但是", "不过", "可是", "然而", "唯独", "唯一不足", "唯一缺点",
  "遗憾的是", "结果", "居然", "竟然", "却",
];
const CONCESSIVE_HEADS = ["虽然", "尽管", "虽说", "固然", "本来以为", "原本以为"];
const SUMMARY_HEADS = [
  "总的来说", "总体来说", "总体而言", "总之", "综上所述", "总体看", "总体上", "总而言之",
];
const NEG_EXEMPT = [
  "没想到", "想不到", "迫不及待", "不可多得", "不错", "不愧", "不仅", "不但",
  "不管", "不论", "无论", "不用说", "不得不", "无不", "没有不", "爱不释手",
  "百看不厌", "赞不绝口", "不虚此行", "物有所值", "不亦乐乎", "不厌其烦",
  "不二之选", "不赖", "不贵",
];
const NEG_PREFIX = [
  "不是", "并不", "并非", "没有", "不太", "不够", "不能", "不再", "毫无", "难以",
  "一点也不", "一点都不", "根本不", "完全不", "不算", "不怎么", "不大", "不", "没",
];

const SUB_DECAY = 0.70;
const UNIGRAM_SUB_DECAY = 0.00;
const CONTRAST_MULT = 1.35;
const AFTER_CONTRAST_MULT = 1.10;
const CONCESSIVE_MULT = 0.75;
const SUMMARY_MULT = 1.45;
const NEG_FLIP_SCALE = 0.85;
const DECISION_BIAS = -1.50;

let _cachedWeights = null;

function getWeights(rawRules) {
  if (_cachedWeights !== null) return _cachedWeights;
  const src = rawRules !== undefined ? rawRules : (typeof HL_RAW_RULES !== "undefined" ? HL_RAW_RULES : "");
  const map = new Map();
  for (const line of src.split("\n")) {
    if (!line) continue;
    const tab = line.indexOf("\t");
    if (tab === -1) continue;
    map.set(line.slice(0, tab), parseFloat(line.slice(tab + 1)));
  }
  _cachedWeights = map;
  return map;
}

function preprocess(text) {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out += T2S_MAP[ch] || ch;
  }
  return out.replace(REPLY_RE, "").trim();
}

function countNonOverlapping(str, sub) {
  let count = 0;
  let pos = 0;
  while (true) {
    const idx = str.indexOf(sub, pos);
    if (idx === -1) break;
    count++;
    pos = idx + sub.length;
  }
  return count;
}

const ABSTAIN_THRESHOLD_FULL = 1.0;

function classifyText(text, rawRules, abstain = true) {
  const r = classifyBinary(text, rawRules);
  if (!abstain) return r;
  let reason = null;
  if (r.hits.length === 0) reason = "no_evidence";
  else if (Math.abs(r.score) < ABSTAIN_THRESHOLD_FULL) reason = "low_margin";
  if (reason === null) return r;
  return { ...r, label: -1, sentiment: "无法判断", abstained: true, abstain_reason: reason };
}

function classifyBinary(text, rawRules) {
  const weights = getWeights(rawRules);
  const norm = preprocess(text);
  const clauses = norm.split(CLAUSE_SPLIT_RE).map((c) => c.trim()).filter(Boolean);

  let total = DECISION_BIAS;
  const seenGrams = new Set();
  const hits = [];
  let afterContrast = false;

  for (const cl of clauses) {
    let mult = 1.0;
    let clauseTags = [];
    const head6 = cl.slice(0, 6);
    const head8 = cl.slice(0, 8);

    if (CONTRAST_HEADS.some((h) => head6.includes(h))) {
      afterContrast = true;
      mult = CONTRAST_MULT;
      clauseTags.push("转折加权");
    } else if (afterContrast) {
      mult = AFTER_CONTRAST_MULT;
      clauseTags.push("转折后句");
    }

    if (CONCESSIVE_HEADS.some((h) => head6.includes(h))) {
      mult = CONCESSIVE_MULT;
      afterContrast = false;
      clauseTags = ["让步降权"];
    }

    if (SUMMARY_HEADS.some((h) => head8.includes(h))) {
      mult = SUMMARY_MULT;
      clauseTags.push("总结加权");
    }

    const length = cl.length;
    const matchedSpans = [];
    for (const n of [4, 3, 2, 1]) {
      if (length < n) continue;
      for (let i = 0; i <= length - n; i++) {
        const g = cl.slice(i, i + n);
        const w = weights.get(g);
        if (w === undefined || seenGrams.has(g)) continue;
        matchedSpans.push([i, i + n, g, w]);
      }
    }

    const covered = new Array(length).fill(false);
    for (const [i, j, g, w] of matchedSpans) {
      if (seenGrams.has(g)) continue;
      seenGrams.add(g);

      let isSub = true;
      for (let k = i; k < j; k++) {
        if (!covered[k]) {
          isSub = false;
          break;
        }
      }
      const factor = isSub ? (g.length === 1 ? UNIGRAM_SUB_DECAY : SUB_DECAY) : 1.0;
      for (let k = i; k < j; k++) covered[k] = true;

      if (factor === 0.0) continue;

      const tags = clauseTags.slice();
      if (isSub) tags.push("子串衰减");

      let effW = w * factor * mult;
      if (g.length <= 2 && w > 0.45 && !g.startsWith("不") && !g.startsWith("没") && !g.startsWith("无")) {
        const prefix = cl.slice(Math.max(0, i - 4), i);
        const win = cl.slice(Math.max(0, i - 4), Math.min(length, j + 2));
        if (
          prefix &&
          !NEG_EXEMPT.some((ex) => win.includes(ex)) &&
          NEG_PREFIX.some((np) => prefix.endsWith(np))
        ) {
          effW = -effW * NEG_FLIP_SCALE;
          tags.push("否定翻转");
        }
      }

      total += effW;
      hits.push({ term: g, base_weight: w, contribution: effW, tags });
    }
  }

  if (norm.includes("？！") || norm.includes("!?") || norm.includes("???") || norm.includes("？？？")) {
    total -= 1.2;
    hits.push({ term: "标点:？！/???", base_weight: -1.2, contribution: -1.2, tags: ["标点规则"] });
  }

  if (countNonOverlapping(norm, "...") >= 2 || countNonOverlapping(norm, "。。。") >= 2) {
    total -= 0.8;
    hits.push({ term: "标点:连续省略号", base_weight: -0.8, contribution: -0.8, tags: ["标点规则"] });
  }

  const label = total >= 0.0 ? 1 : 0;
  const sentiment = label === 1 ? "正面" : "负面";
  const confidence_proxy = 1.0 / (1.0 + Math.exp(-Math.abs(total) / 4.0));
  return {
    label, sentiment, score: total, confidence_proxy, hits, clauses_count: clauses.length,
    mode: "full", abstained: false, abstain_reason: null,
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { classifyText, classifyBinary, preprocess };
}
