import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = join(root, "data", "generated");

const sources = [
  {
    id: "shanghanlun",
    short: "shl",
    title: "伤寒论",
    file: "伤寒论.txt",
    edition: "本地用户提供文本；版本与再分发许可须由使用者确认",
  },
  {
    id: "jinguiyaolue",
    short: "jgy",
    title: "金匮要略",
    file: "金匮要略.txt",
    edition: "本地用户提供文本；版本与再分发许可须由使用者确认",
  },
];

const formulaTerms = [
  "桂枝汤", "麻黄汤", "小柴胡汤", "大柴胡汤", "白虎汤", "承气汤", "四逆汤",
  "理中丸", "五苓散", "真武汤", "半夏泻心汤", "葛根汤", "小青龙汤", "栀子豉汤",
  "桂枝茯苓丸", "栝楼薤白白酒汤", "肾气丸", "甘麦大枣汤", "当归芍药散",
  "苓桂术甘汤", "防己黄芪汤", "酸枣仁汤", "黄土汤", "大黄牡丹汤",
];

const syndromeTerms = [
  "太阳", "阳明", "少阳", "太阴", "少阴", "厥阴", "发热", "恶寒", "恶风", "汗出",
  "无汗", "口渴", "往来寒热", "胸胁苦满", "心下痞", "腹满", "下利", "呕吐", "咳",
  "喘", "头痛", "身痛", "脉浮", "脉沉", "脉弦", "脉数", "脉迟", "脉缓", "舌",
];

const unitSeeds = [
  {
    formula: "桂枝汤", bookId: "shanghanlun", family: "解表剂", pattern: "太阳中风，营卫不和",
    evidence: ["发热", "汗出", "恶风", "脉浮缓"], principle: "解肌发表，调和营卫",
    comparison: ["麻黄汤", "桂枝加葛根汤"], teachingFocus: "辨清表虚自汗与表实无汗的证据边界",
  },
  {
    formula: "麻黄汤", bookId: "shanghanlun", family: "解表剂", pattern: "太阳伤寒，表实无汗",
    evidence: ["恶寒", "发热", "无汗", "身疼", "喘", "脉浮紧"], principle: "发汗解表，宣肺平喘",
    comparison: ["桂枝汤", "大青龙汤"], teachingFocus: "避免仅凭发热选方，必须抓住无汗、身痛与脉紧",
  },
  {
    formula: "小柴胡汤", bookId: "shanghanlun", family: "和解剂", pattern: "少阳枢机不利",
    evidence: ["往来寒热", "胸胁苦满", "默默不欲饮食", "心烦喜呕"], principle: "和解少阳",
    comparison: ["大柴胡汤", "柴胡桂枝汤"], teachingFocus: "识别少阳主证，不以全部兼证同时出现为必要条件",
  },
  {
    formula: "白虎汤", bookId: "shanghanlun", family: "清热剂", pattern: "阳明气分热盛",
    evidence: ["身大热", "大汗", "大渴", "脉洪大"], principle: "清热生津",
    comparison: ["白虎加人参汤", "竹叶石膏汤"], teachingFocus: "区分气分热盛与津气两伤",
  },
  {
    formula: "四逆汤", bookId: "shanghanlun", family: "温里剂", pattern: "少阴阳衰，阴寒内盛",
    evidence: ["四肢厥逆", "下利清谷", "脉微欲绝"], principle: "回阳救逆",
    comparison: ["通脉四逆汤", "当归四逆汤"], teachingFocus: "同名‘四逆’须从寒热、脉证和病机鉴别",
  },
  {
    formula: "半夏泻心汤", bookId: "shanghanlun", family: "和解剂", pattern: "寒热错杂，中焦痞塞",
    evidence: ["心下痞", "满而不痛", "呕", "肠鸣下利"], principle: "寒热平调，消痞散结",
    comparison: ["生姜泻心汤", "甘草泻心汤"], teachingFocus: "以心下痞的成因和兼证辨别三泻心汤",
  },
  {
    formula: "桂枝茯苓丸", bookId: "jinguiyaolue", family: "活血化瘀剂", pattern: "妇人癥病，瘀血内阻",
    evidence: ["妊娠下血", "腹中癥块", "胎动不安"], principle: "活血化瘀，缓消癥块",
    comparison: ["当归芍药散", "温经汤"], teachingFocus: "经典语境涉及妊娠，必须强调学习用途与现实用药风险",
  },
  {
    formula: "栝楼薤白白酒汤", bookId: "jinguiyaolue", family: "理气剂", pattern: "胸痹，胸阳不振，痰浊闭阻",
    evidence: ["喘息咳唾", "胸背痛", "短气", "寸口脉沉迟"], principle: "通阳散结，行气祛痰",
    comparison: ["瓜蒌薤白半夏汤", "枳实薤白桂枝汤"], teachingFocus: "围绕胸痹程度、痰饮和气机上逆辨类方",
  },
  {
    formula: "肾气丸", bookId: "jinguiyaolue", family: "补益剂", pattern: "肾阳不足，气化失司",
    evidence: ["腰痛", "少腹拘急", "小便不利", "小便反多"], principle: "温补肾阳，化气行水",
    comparison: ["六味地黄丸", "真武汤"], teachingFocus: "从气化不利理解小便异常，不机械套用单一症状",
  },
  {
    formula: "甘麦大枣汤", bookId: "jinguiyaolue", family: "安神剂", pattern: "妇人脏躁，心神失养",
    evidence: ["喜悲伤欲哭", "象如神灵所作", "数欠伸"], principle: "养心安神，和中缓急",
    comparison: ["酸枣仁汤", "百合地黄汤"], teachingFocus: "传统证候概念不等同于现代精神疾病诊断",
  },
];

function clean(text) {
  return text.replace(/^\uFEFF/, "").replace(/\r/g, "").replace(/[ \t\u00a0]+/g, " ").trim();
}

function sectionTitle(text, book) {
  const patterns = book.id === "shanghanlun"
    ? [/^(辨[^。；]{2,32}?病脉证并治(?:[（(][上中下][）)])?)/, /^(伤寒论[^。；]{0,25})/, /^(宋刻《伤寒论》序)/, /^(张仲景原序)/, /^(目\s*次)/, /^(索引)/]
    : [/^(卷[上中下]\s*[^。；]{2,38}?第[一二三四五六七八九十百]+(?:篇)?)/, /^(金匮要略方论序)/, /^(金匮要略[^。；]{0,25})/, /^(附方)/];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1].replace(/\s+/g, " ");
  }
  return `${book.title}·其他`;
}

function sentences(text) {
  return text.match(/[^。！？；]+[。！？；]?/g)?.map((item) => item.trim()).filter(Boolean) ?? [];
}

function makeChunks(sectionText, section, book, start) {
  const result = [];
  let buffer = "";
  const flush = () => {
    if (buffer.length < 24) return;
    const terms = [...formulaTerms, ...syndromeTerms].filter((term) => buffer.includes(term));
    result.push({
      id: `${book.short}-${String(start + result.length).padStart(4, "0")}`,
      bookId: book.id,
      book: book.title,
      section,
      text: buffer,
      keywords: [...new Set(terms)].slice(0, 16),
    });
    buffer = "";
  };

  for (const sentence of sentences(sectionText)) {
    if (sentence.length > 520) {
      flush();
      for (let index = 0; index < sentence.length; index += 360) {
        buffer = sentence.slice(index, index + 360);
        flush();
      }
      continue;
    }
    if (buffer && buffer.length + sentence.length > 380) flush();
    buffer += sentence;
    if (buffer.length >= 220) flush();
  }
  flush();
  return result;
}

function bestCitation(chunks, seed) {
  const candidates = chunks.filter((chunk) => chunk.bookId === seed.bookId && chunk.text.includes(seed.formula));
  const ranked = candidates
    .map((chunk) => ({
      chunk,
      score: (chunk.text.includes("主之") ? 8 : 0) + seed.evidence.filter((term) => chunk.text.includes(term)).length * 3
        - (/索引|目 次/.test(chunk.section) ? 20 : 0),
    }))
    .sort((a, b) => b.score - a.score);
  const hit = ranked[0]?.chunk;
  if (!hit) return null;
  const position = hit.text.indexOf(seed.formula);
  const start = Math.max(0, position - 130);
  const end = Math.min(hit.text.length, position + seed.formula.length + 150);
  return { chunkId: hit.id, book: hit.book, section: hit.section, quote: hit.text.slice(start, end) };
}

const allChunks = [];
const books = [];

for (const source of sources) {
  const raw = clean(await readFile(join(root, "data", source.file), "utf8"));
  const parts = raw.split(/={10,}/).map(clean).filter((part) => part.length > 20);
  const start = allChunks.length + 1;
  for (const part of parts) {
    const title = sectionTitle(part, source);
    allChunks.push(...makeChunks(part, title, source, allChunks.length + 1));
  }
  books.push({
    id: source.id,
    title: source.title,
    edition: source.edition,
    sourceFile: source.file,
    sectionCount: parts.length,
    chunkCount: allChunks.length - start + 1,
    usage: "本地教学与检索；现代校注内容的再分发授权需另行确认",
  });
}

const learningUnits = unitSeeds.map((seed, index) => ({
  id: `formula-${String(index + 1).padStart(2, "0")}`,
  ...seed,
  citation: bestCitation(allChunks, seed),
  reviewStatus: "待中医教师复核",
  evidenceLevel: "经典条文 + 教学性结构化整理",
}));

const questions = learningUnits.flatMap((unit, index) => [
  {
    id: `q-${String(index * 2 + 1).padStart(3, "0")}`,
    unitId: unit.id,
    type: "evidence_extraction",
    prompt: `请从典籍依据中提取支持${unit.formula}的关键证据，并概括核心病机。`,
    rubric: { evidence: 40, mechanism: 30, citation: 20, expression: 10 },
    keyPoints: [...unit.evidence, unit.pattern],
    reviewStatus: "待中医教师复核",
  },
  {
    id: `q-${String(index * 2 + 2).padStart(3, "0")}`,
    unitId: unit.id,
    type: "differential",
    prompt: `${unit.formula}与${unit.comparison[0]}应如何鉴别？请使用症状或脉证作为依据。`,
    rubric: { sharedFeatures: 20, differences: 45, mechanism: 25, expression: 10 },
    keyPoints: [unit.teachingFocus, ...unit.evidence],
    reviewStatus: "待中医教师复核",
  },
]);

const payload = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  disclaimer: "由本地用户提供的文本生成，仅供个人学习与技术测试，不构成诊疗建议。公开或再分发前须核实底本、校注和整理内容的许可；结构化解释与题目须经中医教师复核。",
  books,
  stats: {
    books: books.length,
    sections: books.reduce((sum, book) => sum + book.sectionCount, 0),
    chunks: allChunks.length,
    learningUnits: learningUnits.length,
    questions: questions.length,
  },
  learningUnits,
  questions,
  chunks: allChunks,
};

await mkdir(outputDir, { recursive: true });
await writeFile(join(outputDir, "classics-index.json"), `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(JSON.stringify(payload.stats));
