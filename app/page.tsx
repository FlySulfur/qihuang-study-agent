"use client";

import { useEffect, useMemo, useState } from "react";

type View = "home" | "study" | "library" | "report";
type ModuleId = "formula" | "classic" | "diagnosis" | "acupoint";
type ModeId = "guide" | "challenge" | "review";

type KnowledgeChunk = { id: string; bookId: string; book: string; section: string; text: string; keywords: string[] };
type LearningUnit = {
  id: string; formula: string; bookId: string; family: string; pattern: string; evidence: string[];
  principle: string; comparison: string[]; teachingFocus: string; reviewStatus: string;
  citation: { chunkId: string; book: string; section: string; quote: string } | null;
};
type KnowledgeBase = {
  disclaimer: string;
  stats: { books: number; sections: number; chunks: number; learningUnits: number; questions: number };
  books: { id: string; title: string; edition: string; sectionCount: number; chunkCount: number; usage: string }[];
  learningUnits: LearningUnit[];
  chunks: KnowledgeChunk[];
};
type Evaluation = { score: number | null; summary: string; strengths: string[]; gap: string; nextPrompt: string; citations: string[] };
type CaseRecord = { id: string; unitId: string; label: string; stem: string; clues: string[] };
type StepResult = { stage: number; score: number; hints: number; gap: string };
type LearningSession = {
  id: string; date: string; completedAt: string; unitId: string; caseId: string; mode: ModeId;
  score: number; hints: number; dimensions: Record<"information" | "diagnosis" | "mechanism" | "composition", number>;
};
type LearningProfile = { version: 1; sessions: LearningSession[] };

const emptyProfile: LearningProfile = { version: 1, sessions: [] };
const profileStorageKey = "qihuang-learning-profile-v1";

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function daysAgoKey(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return localDateKey(date);
}

function calculateStreak(sessions: LearningSession[]) {
  const dates = new Set(sessions.map((session) => session.date));
  let offset = dates.has(daysAgoKey(0)) ? 0 : dates.has(daysAgoKey(1)) ? 1 : -1;
  if (offset < 0) return 0;
  let streak = 0;
  while (dates.has(daysAgoKey(offset))) { streak += 1; offset += 1; }
  return streak;
}

const modules = [
  { id: "formula" as ModuleId, icon: "方", title: "方剂配伍", desc: "从病机到组方逻辑", meta: "按完整训练计入", ready: true },
  { id: "classic" as ModuleId, icon: "经", title: "经典研读", desc: "原文检索与方证关联", meta: "使用本地知识库", ready: true },
  { id: "diagnosis" as ModuleId, icon: "证", title: "临证辨证", desc: "四诊合参与证候鉴别", meta: "即将开放", ready: false },
  { id: "acupoint" as ModuleId, icon: "穴", title: "经络腧穴", desc: "循经定位与配伍思路", meta: "即将开放", ready: false },
];

const modes = [
  { id: "guide" as ModeId, label: "引导学习", icon: "灯", desc: "逐层拆解 · 适合新手" },
  { id: "challenge" as ModeId, label: "辨错推演", icon: "辨", desc: "找出隐蔽错误 · 适合进阶" },
  { id: "review" as ModeId, label: "模拟考核", icon: "卷", desc: "无提示完成 · 检验掌握" },
];

const modeStages: Record<ModeId, string[]> = {
  guide: ["信息提取", "辨证推理", "治法确立", "方剂选择", "配伍解析"],
  challenge: ["发现错误", "解释错因", "重建推理"],
  review: ["独立作答"],
};

const emptyCase: CaseRecord = {
  id: "setup-required",
  unitId: "",
  label: "等待知识库",
  stem: "尚未生成本地知识库。请按 README 放入有使用权限的典籍文本并运行数据构建命令。",
  clues: [],
};

export default function Home() {
  const [view, setView] = useState<View>("home");
  const [moduleId, setModuleId] = useState<ModuleId>("formula");
  const [modeId, setModeId] = useState<ModeId>("guide");
  const [stage, setStage] = useState(1);
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [hintLevel, setHintLevel] = useState(0);
  const [notice, setNotice] = useState("");
  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBase | null>(null);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [activeBook, setActiveBook] = useState("all");
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [modelConfigured, setModelConfigured] = useState<boolean | null>(null);
  const [activeUnitId, setActiveUnitId] = useState("formula-01");
  const [activeCaseId, setActiveCaseId] = useState("case-01");
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [timeLeft, setTimeLeft] = useState(12 * 60);
  const [stepResults, setStepResults] = useState<StepResult[]>([]);
  const [profile, setProfile] = useState<LearningProfile>(emptyProfile);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const caseBank = useMemo<CaseRecord[]>(() => (
    knowledgeBase?.learningUnits.flatMap((unit, index) => [
      {
        id: `generated-case-${index + 1}`,
        unitId: unit.id,
        label: `方证训练 ${index + 1}`,
        stem: `虚拟教学材料：可见${unit.evidence.join("、")}等表现。请结合这些证据完成分步辨证，不要把本材料用于现实诊疗。`,
        clues: unit.evidence,
      },
    ]) ?? []
  ), [knowledgeBase]);
  const activeCase = caseBank.find((item) => item.id === activeCaseId) ?? caseBank[0] ?? emptyCase;
  const selectedLibraryUnit = knowledgeBase?.learningUnits.find((unit) => unit.id === activeUnitId) ?? null;
  const activeCaseUnit = knowledgeBase?.learningUnits.find((unit) => unit.id === activeCase.unitId) ?? null;
  const activeUnit = view === "study" ? activeCaseUnit ?? selectedLibraryUnit : selectedLibraryUnit ?? activeCaseUnit;
  const lessonStages = modeStages[modeId];
  const formulaName = activeUnit?.formula ?? "待生成";
  const evidence = activeCase.clues;
  const caseText = activeCase.stem;
  const revealAtCurrentStage = modeId === "guide" ? stage >= 4 : modeId === "challenge" ? stage >= 3 : true;
  const canRevealAnswer = submitted && revealAtCurrentStage;
  const guideQuestions = [
    `请从材料中提取 3～4 项最有鉴别价值的信息，并说明它们共同指向什么。`,
    `请判断病位与病性，并用一句话概括本案的核心病机。`,
    `由病机推导治法：本证应确立什么治法？请说明证据。`,
    `哪个方剂最吻合？请给出方名，并选一个最相近的方证说明为何不选。`,
    `请围绕你选择的方剂说明配伍逻辑，以及核心药物如何共同实现治法。`,
  ];
  const challengeQuestions = [
    `待辨观点：“只要出现${evidence[0]}，便可直接锁定某一方剂，无需结合其他脉证。”请找出至少两处错误。`,
    `这些错误会怎样导致病机、治法与方剂错配？请逐层解释。`,
    `请重建完整推理：关键证据 → 病机 → 治法 → 方剂结论，并给出一项类方鉴别。`,
  ];
  const reviewQuestion = `请独立完成本题：提取关键证据，判断病机与治法，选择方剂，并自行选择最相近的方证完成鉴别。模拟考核不提供提示。`;
  const currentQuestion = modeId === "guide" ? guideQuestions[stage - 1] : modeId === "challenge" ? challengeQuestions[stage - 1] : reviewQuestion;
  const guideBriefs = [
    { goal: "只提取证据，不急着报方名", format: "关键证据：①…②…③…；组合意义：…", criteria: "证据是否有鉴别价值，是否说明了证据组合的意义" },
    { goal: "从证据归纳病位、病性与病机", format: "病位：…；病性：…；核心病机：…；依据：…", criteria: "病机必须能由前一步证据推出，而不是只写证名或方名" },
    { goal: "由病机推出治法", format: "治法：…；因为…，所以需要…", criteria: "治法与病机是否一一对应，是否引用本案证据" },
    { goal: "完成方剂判断与类方排除", format: "选择：…；关键理由：…；不选…，因为…", criteria: "方证匹配、鉴别证据和排除理由是否完整" },
    { goal: "解释组方如何落实治法", format: "核心配伍：…；作用分工：…；共同实现：…", criteria: "药物作用是否围绕治法形成配伍逻辑，而非只背组成" },
  ];
  const challengeBriefs = [
    { goal: "定位错误，不急着给标准方", format: "错误①：…；错误②：…；遗漏证据：…", criteria: "是否找到单一症状定方、忽略脉证等推理错误" },
    { goal: "说明错误如何沿推理链传导", format: "证据误读 → 病机误判 → 治法偏差 → 选方错配", criteria: "是否解释因果关系，而非只说结论不对" },
    { goal: "重建完整且可核验的推理链", format: "证据 → 病机 → 治法 → 方剂 → 类方鉴别", criteria: "各环节衔接完整，并能用关键证据复核" },
  ];
  const reviewBrief = { goal: "独立完成整条辨证选方链", format: "证据 → 病机 → 治法 → 方剂 → 类方鉴别", criteria: "不使用提示，按证据、推理、结论和鉴别综合评分" };
  const currentBrief = modeId === "guide" ? guideBriefs[stage - 1] : modeId === "challenge" ? challengeBriefs[stage - 1] : reviewBrief;
  const fullReferenceAnswer = `证据：${evidence.join("、")}。病机：${activeUnit?.pattern ?? "需结合脉证判定"}。治法：${activeUnit?.principle ?? "由病机确立对应治法"}。方剂：${formulaName}。类方鉴别：${activeUnit?.comparison?.length ? `需与${activeUnit.comparison.join("、")}结合关键脉证鉴别` : "需与相近方证进行鉴别"}。配伍要点：${activeUnit?.teachingFocus ?? "围绕核心治法说明药物分工与协同"}。`;
  const guideReferences = [
    `关键证据可提取为：${evidence.join("、")}。本步重点是说明这些信息必须合参，不能用一个症状或一个方名代替证据链。`,
    `病位、病性与病机应归纳为：${activeUnit?.pattern ?? "需结合前述证据进一步判断"}。回答时要把至少两项关键证据与病机对应起来。`,
    `本案治法方向为：${activeUnit?.principle ?? "根据病机确立相应治法"}。完整表达应说明“因为什么病机，所以采用什么治法”。`,
    `本案方剂判断为${formulaName}。鉴别时不能只比较方名，应指出${activeUnit?.comparison?.[0] ?? "相近方证"}与本案在关键症状、舌脉或病机上的差别。`,
    fullReferenceAnswer,
  ];
  const challengeReferences = [
    `错误包括：仅凭“${evidence[0]}”这一单项表现锁定方剂；忽略${evidence.slice(1, 4).join("、")}等合参证据；没有经过病机与治法环节便直接选方。`,
    "单项证据被过度放大，会先造成病性或病机误判，继而使治法方向偏离，最终形成方证错配。应逐层说明每个环节如何受前一环节影响。",
    fullReferenceAnswer,
  ];
  const referenceAnswer = modeId === "guide" ? guideReferences[stage - 1] : modeId === "challenge" ? challengeReferences[stage - 1] : fullReferenceAnswer;
  const isFinalStep = stage >= lessonStages.length;

  const completedSessions = profile.sessions.length;
  const todaySessions = profile.sessions.filter((session) => session.date === localDateKey()).length;
  const recentSessions = profile.sessions.filter((session) => session.date >= daysAgoKey(6));
  const completedUnitCount = new Set(profile.sessions.map((session) => session.unitId)).size;
  const streakDays = calculateStreak(profile.sessions);
  const learnerLevel = completedSessions < 5 ? "初阶" : completedSessions < 15 ? "二阶" : completedSessions < 30 ? "三阶" : "四阶";
  const dimensionDefinitions = [
    { key: "information" as const, label: "信息提取" },
    { key: "diagnosis" as const, label: "证候辨析" },
    { key: "mechanism" as const, label: "病机推理" },
    { key: "composition" as const, label: "配伍逻辑" },
  ];
  const dimensionValues = dimensionDefinitions.map((item) => {
    const values = profile.sessions.map((session) => session.dimensions[item.key]);
    return { ...item, value: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0 };
  });
  const overallMastery = dimensionValues.some((item) => item.value > 0)
    ? Math.round(dimensionValues.reduce((sum, item) => sum + item.value, 0) / dimensionValues.length)
    : 0;
  const liveMastery = stepResults.length
    ? Math.round(stepResults.reduce((sum, item) => sum + item.score, 0) / stepResults.length)
    : overallMastery;
  const liveChange = stepResults.length ? liveMastery - overallMastery : 0;
  const reportStatus = completedSessions === 0 ? "尚未评估" : overallMastery >= 85 ? "扎实" : overallMastery >= 70 ? "良好" : "待巩固";
  const weakestDimension = [...dimensionValues].sort((left, right) => left.value - right.value)[0];
  const weekActivity = Array.from({ length: 7 }, (_, index) => {
    const offset = 6 - index;
    const date = new Date();
    date.setDate(date.getDate() - offset);
    const dateKey = localDateKey(date);
    return { dateKey, label: ["日", "一", "二", "三", "四", "五", "六"][date.getDay()], done: profile.sessions.some((session) => session.date === dateKey) };
  });
  const dueReviewCount = new Set(profile.sessions.filter((session) => session.date <= daysAgoKey(1)).map((session) => session.caseId)).size;
  const averageRecentHints = recentSessions.length ? (recentSessions.reduce((sum, session) => sum + session.hints, 0) / recentSessions.length).toFixed(1) : "0";
  const lastSession = profile.sessions[profile.sessions.length - 1] ?? null;
  const lastCompletedUnit = knowledgeBase?.learningUnits.find((unit) => unit.id === lastSession?.unitId) ?? null;
  const formatFutureDate = (days: number) => { const date = new Date(); date.setDate(date.getDate() + days); return `${date.getMonth() + 1}月${date.getDate()}日`; };

  useEffect(() => {
    fetch("/api/knowledge", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("knowledge unavailable");
        return response.json();
      })
      .then((data: KnowledgeBase) => {
        setKnowledgeBase(data);
        if (!data.learningUnits.length) setNotice("尚未添加本地典籍；请按 README 生成知识库后刷新页面。");
      })
      .catch(() => setNotice("典籍内容暂时无法读取，请重新加载。"));
    fetch("/api/tutor")
      .then((response) => response.json())
      .then((data) => setModelConfigured(Boolean(data.configured)))
      .catch(() => setModelConfigured(false));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(profileStorageKey);
        if (saved) {
          const parsed = JSON.parse(saved) as LearningProfile;
          if (parsed?.version === 1 && Array.isArray(parsed.sessions)) setProfile(parsed);
        }
      } catch {
        setNotice("本地学情记录读取失败，本次将从空白记录开始。");
      } finally {
        setProfileLoaded(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!profileLoaded) return;
    let noticeTimer: number | undefined;
    try {
      window.localStorage.setItem(profileStorageKey, JSON.stringify(profile));
    } catch {
      noticeTimer = window.setTimeout(() => setNotice("本地学情记录保存失败，请检查浏览器存储权限。"), 0);
    }
    return () => { if (noticeTimer) window.clearTimeout(noticeTimer); };
  }, [profile, profileLoaded]);

  useEffect(() => {
    if (view !== "study" || modeId !== "review" || submitted) return;
    const timer = window.setInterval(() => setTimeLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [modeId, submitted, view]);

  const selectedMode = modes.find((mode) => mode.id === modeId)!;
  const score = useMemo(() => {
    if (!answer.trim()) return 0;
    const keywords = [...evidence, activeUnit?.pattern ?? "", formulaName].filter(Boolean);
    return Math.min(96, 62 + keywords.filter((word) => answer.includes(word)).length * 8);
  }, [activeUnit?.pattern, answer, evidence, formulaName]);

  const libraryResults = useMemo(() => {
    if (!knowledgeBase) return [];
    const query = libraryQuery.trim();
    return knowledgeBase.chunks
      .filter((chunk) => activeBook === "all" || chunk.bookId === activeBook)
      .map((chunk) => {
        let relevance = query ? (chunk.text.includes(query) ? 30 : chunk.id === query ? 50 : 0) : 1;
        for (const term of chunk.keywords) if (query.includes(term) || term.includes(query)) relevance += 6;
        for (let index = 0; index < query.length - 1; index += 1) if (chunk.text.includes(query.slice(index, index + 2))) relevance += 1;
        return { ...chunk, relevance };
      })
      .filter((chunk) => chunk.relevance > 0)
      .sort((left, right) => right.relevance - left.relevance)
      .slice(0, 12);
  }, [activeBook, knowledgeBase, libraryQuery]);

  function startStudy(unitId?: string) {
    const candidates = unitId ? caseBank.filter((item) => item.unitId === unitId) : caseBank;
    if (!candidates.length) {
      setNotice("尚未生成方证学习单元，请先添加本地典籍并运行 npm run data:build。");
      window.setTimeout(() => setNotice(""), 3600);
      return;
    }
    const currentIndex = candidates.findIndex((item) => item.id === activeCaseId);
    const nextCase = candidates[(currentIndex + 1 + candidates.length) % candidates.length] ?? caseBank[0];
    setActiveCaseId(nextCase.id);
    setActiveUnitId(nextCase.unitId);
    setStage(1);
    setAnswer("");
    setSubmitted(false);
    setHintLevel(0);
    setEvaluation(null);
    setStepResults([]);
    setTimeLeft(12 * 60);
    setView("study");
  }

  function chooseModule(id: ModuleId, ready: boolean) {
    if (!ready) {
      setNotice("该模块将在下一阶段开放，本次 Demo 聚焦方剂配伍学习。 ");
      window.setTimeout(() => setNotice(""), 2600);
      return;
    }
    setModuleId(id);
    if (id === "classic") setView("library");
  }

  async function submitAnswer() {
    if (!answer.trim()) {
      setNotice("先写下你的判断，哪怕只是一条线索也可以。 ");
      window.setTimeout(() => setNotice(""), 2200);
      return;
    }
    setEvaluating(true);
    let resultEvaluation: Evaluation = {
      score,
      summary: "基础教学评估已完成。",
      strengths: ["已形成初步判断"],
      gap: "智能辅导暂时不可用。",
      nextPrompt: "请继续用证据完善推理。",
      citations: [],
    };
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer, question: currentQuestion, caseText, stage, mode: modeId, unitId: activeUnit?.id, goal: currentBrief.goal, criteria: currentBrief.criteria, answerFormat: currentBrief.format }),
      });
      const data = await response.json();
      if (response.ok && data.configured && data.evaluation) {
        resultEvaluation = data.evaluation as Evaluation;
      } else {
        if (!response.ok) setModelConfigured(false);
        resultEvaluation = {
          score,
          summary: "已完成基础教学评估。启用智能辅导后，将进一步分析证据链与病机推理。",
          strengths: ["能够主动提取医案证据"],
          gap: revealAtCurrentStage ? `建议明确说明证据如何共同指向${activeUnit?.pattern ?? "核心病机"}。` : "建议继续用病位、病性和证据组合完善推理。",
          nextPrompt: revealAtCurrentStage ? `哪一项证据最能排除${activeUnit?.comparison?.[0] ?? "相似方证"}？` : "哪项证据最能排除你想到的相似方证？",
          citations: revealAtCurrentStage ? (data.retrieved ?? []).slice(0, 2).map((item: { id: string }) => item.id) : [],
        };
      }
    } catch {
      resultEvaluation.nextPrompt = "请继续引用典籍证据。";
    }
    const resultScore = typeof resultEvaluation.score === "number" ? resultEvaluation.score : score;
    resultEvaluation = { ...resultEvaluation, score: resultScore };
    setEvaluation(resultEvaluation);
    setStepResults((current) => [...current.filter((item) => item.stage !== stage), { stage, score: resultScore, hints: hintLevel, gap: resultEvaluation.gap }]);
    setEvaluating(false);
    setSubmitted(true);
  }

  function completeSession() {
    if (!stepResults.length) return;
    const adjusted = (result?: StepResult) => result ? Math.max(0, Math.round(result.score - result.hints * 2)) : 0;
    const average = Math.round(stepResults.reduce((sum, result) => sum + adjusted(result), 0) / stepResults.length);
    const at = (targetStage: number) => adjusted(stepResults.find((result) => result.stage === targetStage)) || average;
    const dimensions = modeId === "guide"
      ? { information: at(1), diagnosis: Math.round((at(1) + at(2)) / 2), mechanism: Math.round((at(2) + at(3)) / 2), composition: Math.round((at(4) + at(5)) / 2) }
      : modeId === "challenge"
        ? { information: at(1), diagnosis: Math.round((at(1) + at(2)) / 2), mechanism: at(2), composition: at(3) }
        : { information: average, diagnosis: average, mechanism: average, composition: average };
    const now = new Date();
    const session: LearningSession = {
      id: `${now.getTime()}-${activeCase.id}`,
      date: localDateKey(now),
      completedAt: now.toISOString(),
      unitId: activeCase.unitId,
      caseId: activeCase.id,
      mode: modeId,
      score: average,
      hints: stepResults.reduce((sum, result) => sum + result.hints, 0),
      dimensions,
    };
    setProfile((current) => ({ ...current, sessions: [...current.sessions, session].slice(-100) }));
    setNotice(`已完成一次${selectedMode.label}，学情记录已更新。`);
    window.setTimeout(() => setNotice(""), 2600);
    setView("report");
  }

  function nextStep() {
    if (stage >= lessonStages.length) {
      completeSession();
      return;
    }
    setStage((current) => current + 1);
    setAnswer("");
    setSubmitted(false);
    setHintLevel(0);
    setEvaluation(null);
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setView("home")} aria-label="回到首页">
          <span className="brand-seal">岐</span>
          <span><strong>岐黄学伴</strong><small>QIHUANG AI TUTOR</small></span>
        </button>

        <nav className="main-nav" aria-label="主导航">
          <button className={view === "home" ? "active" : ""} onClick={() => setView("home")}><span>⌂</span>学习首页</button>
          <button className={view === "study" ? "active" : ""} onClick={() => setView("study")}><span>◫</span>学习空间</button>
          <button className={view === "library" ? "active" : ""} onClick={() => setView("library")}><span>册</span>典籍知识库</button>
          <button className={view === "report" ? "active" : ""} onClick={() => setView("report")}><span>◒</span>学情报告</button>
        </nav>

        <div className="side-spacer" />
        <div className="streak-card">
          <div className="streak-top"><span className="streak-icon">火</span><span><small>连续学习</small><strong>{streakDays} 天</strong></span></div>
          <div className="week-dots">
            {weekActivity.map((day) => (
              <span key={day.dateKey} className={day.done ? "done" : ""}><i>{day.done ? "✓" : ""}</i>{day.label}</span>
            ))}
          </div>
        </div>
        <button className="profile-row" onClick={() => setShowProfile((value) => !value)} aria-expanded={showProfile} aria-label="打开学习者菜单">
          <span className="avatar">演</span>
          <span><strong>演示学员</strong><small>本地学习档案 · {learnerLevel}</small></span>
          <b>{showProfile ? "×" : "···"}</b>
        </button>
        {showProfile && (
          <div className="profile-menu">
            <div><span className="avatar large">演</span><p><strong>演示学员</strong><small>近 7 日 {recentSessions.length} 次 · 累计 {completedSessions} 次 · 5 次升二阶</small></p></div>
            <button onClick={() => { setView("report"); setShowProfile(false); }}><span>◒</span>查看学情报告<b>→</b></button>
            <button onClick={() => { setView("library"); setShowProfile(false); }}><span>册</span>打开典籍书目<b>→</b></button>
            <button onClick={() => { setStage(1); setAnswer(""); setSubmitted(false); setEvaluation(null); setStepResults([]); setShowProfile(false); setNotice("本次练习进度已重置。"); window.setTimeout(() => setNotice(""), 2200); }}><span>↻</span>重置本次练习<b>→</b></button>
          </div>
        )}
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="crumb"><span>学习中心</span><b>/</b><strong>{view === "home" ? "今日学习" : view === "study" ? "方剂配伍" : view === "library" ? "典籍知识库" : "学情报告"}</strong></div>
          <div className="top-actions">
            <span className={`safe-pill ${modelConfigured ? "online" : "local"}`}>● {modelConfigured ? "智能辅导已启用" : "经典研读模式"}</span>
            <button className="notification-btn" onClick={() => setShowNotifications((value) => !value)} aria-label="学习提醒" aria-expanded={showNotifications}>铃<i /></button>
            {showNotifications && (
              <div className="notification-panel">
                <div className="notification-head"><span>学习提醒</span><button onClick={() => setShowNotifications(false)}>关闭</button></div>
                <button onClick={() => { setModeId("review"); startStudy(); setShowNotifications(false); }}><i>复</i><p><strong>今日有 {dueReviewCount} 项待复习</strong><small>{dueReviewCount ? "从已完成案例中抽取变式题" : "完成首轮训练后生成复习任务"}</small></p><b>→</b></button>
                <button onClick={() => { setView("library"); setShowNotifications(false); }}><i>经</i><p><strong>本地典籍知识库</strong><small>{knowledgeBase?.books.length ? `已载入 ${knowledgeBase.books.length} 部典籍` : "等待使用者添加典籍"}</small></p><b>→</b></button>
                <div className="notification-foot">所有提醒仅保存在当前设备</div>
              </div>
            )}
          </div>
        </header>

        {view === "home" && (
          <div className="page home-page">
            <section className="hero-card">
              <div className="hero-copy">
                <div className="eyebrow"><span />今日已完成 {todaySessions} 次完整训练</div>
                <h1>循证而学，<em>知方有度</em></h1>
                <p>{knowledgeBase?.books.length ? `已载入 ${knowledgeBase.books.length} 部本地典籍，可从证候到方药完成分步推理。` : "这是一个不附带典籍内容的学习 Agent 框架。添加自己的典籍与大模型 API 后即可开始训练。"}</p>
                <div className="classic-badges">
                  {knowledgeBase?.books.length ? knowledgeBase.books.slice(0, 2).map((book) => <span key={book.id}>{book.title}</span>) : <span>等待导入典籍</span>}
                  <small>{knowledgeBase?.books.length ? "本地依据可追溯" : "README 提供配置方法"}</small>
                </div>
                <div className="hero-actions">
                  <button className="primary-btn" onClick={() => startStudy()}>继续上次学习 <span>→</span></button>
                  <button className="quiet-btn" onClick={() => setView("report")}>查看学习报告</button>
                </div>
              </div>
              <div className="hero-motif" aria-hidden="true">
                <div className="orbit orbit-one" /><div className="orbit orbit-two" />
                <span className="herb herb-a">甘</span><span className="herb herb-b">桂</span><span className="herb herb-c">芍</span>
                <div className="yin"><i /><b /></div>
              </div>
            </section>

            <div className="section-head"><div><span className="step-no">壹</span><h2>选择学习模块</h2></div><small>学什么</small></div>
            <div className="module-grid">
              {modules.map((item) => (
                <button key={item.id} className={`module-card ${moduleId === item.id ? "selected" : ""} ${!item.ready ? "locked" : ""}`} onClick={() => chooseModule(item.id, item.ready)}>
                  <span className="module-icon">{item.icon}</span>
                  <span className="module-content"><strong>{item.title}</strong><small>{item.desc}</small><i>{item.id === "formula" ? `已完成 ${completedUnitCount} / ${knowledgeBase?.learningUnits.length ?? 0} 个方证` : item.meta}</i></span>
                  <b>{item.ready ? "→" : "锁"}</b>
                </button>
              ))}
            </div>

            <div className="section-head mode-title"><div><span className="step-no">贰</span><h2>选择学习方式</h2></div><small>怎么学</small></div>
            <div className="mode-grid">
              {modes.map((mode) => (
                <button key={mode.id} className={`mode-card ${modeId === mode.id ? "selected" : ""}`} onClick={() => setModeId(mode.id)}>
                  <span className="mode-radio"><i /></span><span className="mode-glyph">{mode.icon}</span>
                  <span><strong>{mode.label}</strong><small>{mode.desc}</small></span>
                  {mode.id === "guide" && <em>推荐</em>}
                </button>
              ))}
            </div>

            <div className="start-bar">
              <div><span className="mini-seal">今</span><p><strong>本次预计 15 分钟</strong><small>从典籍方证库抽取未知案例 · 完成后计入学情</small></p></div>
              <button className="primary-btn" onClick={() => startStudy()}>开始{selectedMode.label} <span>→</span></button>
            </div>
          </div>
        )}

        {view === "study" && (
          <div className="page study-page">
            <div className="study-header">
              <div><button className="back-btn" onClick={() => setView("home")}>←</button><span className="case-kicker">方剂配伍 · {selectedMode.label} · 案例 {caseBank.findIndex((item) => item.id === activeCaseId) + 1}/{caseBank.length}</span><h1>未知方证推演</h1></div>
              <div className="study-header-actions"><button className="switch-case-btn" onClick={() => startStudy()}>↻ 换一案</button><div className="lesson-status"><span>{modeId === "review" ? `剩余 ${String(Math.floor(timeLeft / 60)).padStart(2, "0")}:${String(timeLeft % 60).padStart(2, "0")}` : "本节进度"}</span><strong>{stage} / {lessonStages.length}</strong><i><b style={{ width: `${stage / lessonStages.length * 100}%` }} /></i></div></div>
            </div>

            <div className="study-layout">
              <section className="case-column">
                <div className="case-paper">
                  <div className="paper-head"><span className="paper-seal">案</span><div><small>虚拟教学医案</small><strong>{activeCase.label} · 方证待辨</strong></div><em>{canRevealAnswer ? "答案已解锁" : "答案未揭示"}</em></div>
                  <p>{caseText}</p>
                  <div className="evidence-tags">{evidence.slice(0, 5).map((item, index) => <span key={item}>{modeId === "review" ? `证据 ${index + 1}` : item}</span>)}</div>
                  {canRevealAnswer ? <button className="source-link" onClick={() => { setLibraryQuery(formulaName); setActiveBook(activeUnit?.bookId ?? "shanghanlun"); setView("library"); }}>书 查看原典依据</button> : <button className="source-link locked-source" disabled>完成方剂判断后查看依据</button>}
                </div>

                <div className="tutor-thread">
                  <div className="tutor-message">
                    <span className="tutor-avatar">岐</span>
                    <div>
                      <small>岐黄学伴 · {selectedMode.label} · 第 {stage} 步</small>
                      <p>{modeId === "guide" && stage === 1 ? `先不急着选方。${currentQuestion}` : currentQuestion}</p>
                    </div>
                  </div>

                  <div className="step-brief">
                    <div className="brief-heading"><span>本步任务</span><strong>{currentBrief.goal}</strong></div>
                    <div><p><small>建议作答格式</small><b>{currentBrief.format}</b></p><p><small>本步评分重点</small><b>{currentBrief.criteria}</b></p></div>
                    {modeId === "guide" && stage < 4 && <footer>提前写出方名可以作为补充，但不能替代本步要求的证据与推理，因此不会单独获得高分。</footer>}
                  </div>

                  {!submitted ? (
                    <div className="answer-box">
                      <textarea value={answer} onChange={(event) => setAnswer(event.target.value)} onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter") submitAnswer(); }} placeholder={modeId === "challenge" ? "指出错误，并解释错因……" : modeId === "review" ? "独立写出完整推理链……" : "写下你的判断与依据……"} aria-label="学习回答" />
                      <div className="answer-tools">
                        <div>
                          {modeId === "guide" ? <button onClick={() => setHintLevel((level) => Math.min(3, level + 1))}>灯 获取提示 {hintLevel ? `· ${hintLevel}/3` : ""}</button> : <span className="mode-rule">{modeId === "challenge" ? "辨错模式 · 聚焦错误链" : "考核模式 · 不提供提示"}</span>}
                          <span>⌘ Enter 提交</span>
                        </div>
                        <button className="submit-btn" onClick={submitAnswer} disabled={evaluating}>{evaluating ? "正在检索典籍…" : "提交判断"} <span>→</span></button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="feedback-card">
                        <div className="feedback-score"><span>本步得分</span><strong>{evaluation?.score ?? score}</strong><small>/ 100</small></div>
                        <div className="feedback-copy"><span className="correct">✓ {evaluation?.strengths?.[0] || "已完成当前步骤"}</span><p>{evaluation?.summary || "已完成本步作答，请结合解析检查证据链。"}</p><div>{canRevealAnswer && evaluation?.citations?.length ? evaluation.citations.map((id) => <button key={id} onClick={() => { setLibraryQuery(id); setView("library"); }}>{id}</button>) : <span>{canRevealAnswer ? "教学解析" : "方名仍保持隐藏"}</span>}<span>{evaluation?.gap || "待补充本步推理"}</span></div></div>
                        <button onClick={nextStep}>{isFinalStep ? "完成学习并更新报告" : "进入下一步"} →</button>
                      </div>
                      <div className="analysis-guide">
                        <header><span>析</span><div><small>本步解析与指导</small><strong>先对照任务，再检查自己的推理</strong></div><em>参考表达并非唯一答案</em></header>
                        <p>{referenceAnswer}</p>
                        <div className="analysis-actions"><span><small>需要改进</small><b>{evaluation?.gap || "补充证据与结论之间的联系"}</b></span><span><small>建议自问</small><b>{evaluation?.nextPrompt || "哪一项证据最能支持或排除你的判断？"}</b></span></div>
                      </div>
                      {isFinalStep && (
                        <div className="final-solution">
                          <header><span>解</span><div><small>案例最终答案</small><strong>{formulaName} · {activeUnit?.pattern ?? "方证解析"}</strong></div><em>完成后解锁</em></header>
                          <div className="solution-chain"><span><small>关键证据</small><b>{evidence.join("、")}</b></span><i>→</i><span><small>核心病机</small><b>{activeUnit?.pattern ?? "结合脉证判定"}</b></span><i>→</i><span><small>治法</small><b>{activeUnit?.principle ?? "由病机确立"}</b></span><i>→</i><span><small>方剂</small><b>{formulaName}</b></span></div>
                          <p><strong>配伍与鉴别：</strong>{activeUnit?.teachingFocus ?? "围绕核心治法说明药物分工与协同"}。{activeUnit?.comparison?.length ? `需重点与${activeUnit.comparison.join("、")}结合关键脉证鉴别。` : "需结合相近方证完成鉴别。"}</p>
                          {activeUnit?.citation && <blockquote><small>原典依据 · 《{activeUnit.citation.book}》· {activeUnit.citation.section}</small>{activeUnit.citation.quote}</blockquote>}
                        </div>
                      )}
                    </>
                  )}
                  {modeId === "guide" && hintLevel > 0 && !submitted && <div className="hint-card"><span>提示 {hintLevel}</span><p>{hintLevel === 1 ? `关注${evidence.slice(0, 2).join("与")}的组合意义。` : hintLevel === 2 ? `把“${evidence.slice(0, 3).join(" + ")}”作为一组证据来思考。` : "尝试先确定病位与病性，再自行找一个最接近的方证作排除。"}</p></div>}
                </div>
              </section>

              <aside className="progress-column">
                <div className="side-panel reasoning-panel">
                  <div className="panel-title"><span>推理路径</span><small>实时更新</small></div>
                  <div className="reason-steps">
                    {lessonStages.map((item, index) => {
                      const stepNumber = index + 1;
                      const isCompleted = stepNumber < stage;
                      const isCurrent = stepNumber === stage;
                      return <div key={item} className={isCompleted ? "done" : isCurrent ? "current" : ""}><i>{isCompleted ? "✓" : stepNumber}</i><span><strong>{item}</strong><small>{isCompleted ? "已完成" : isCurrent ? "正在进行" : "待解锁"}</small></span></div>;
                    })}
                  </div>
                </div>
                <div className="side-panel mastery-panel">
                  <div className="panel-title"><span>本节实时表现</span><small>{stepResults.length ? `${liveChange >= 0 ? "+" : ""}${liveChange}` : "待作答"}</small></div>
                  <div className="mastery-main"><div className="ring" style={{ background: `conic-gradient(#3a7566 0 ${liveMastery}%,#e4e5de ${liveMastery}%)` }}><strong>{liveMastery}</strong><small>本节均分</small></div><p><strong>{stepResults.length ? (liveMastery >= 80 ? "表现扎实" : "继续完善") : "尚未评分"}</strong><small>{stepResults.length ? `已完成 ${stepResults.length}/${lessonStages.length} 步评分` : "提交后实时计算"}</small></p></div>
                  <div className="micro-bars"><span><i>当前均分</i><b><em style={{ width: `${liveMastery}%` }} /></b><strong>{liveMastery}</strong></span><span><i>提示使用</i><b><em style={{ width: `${Math.min(100, stepResults.reduce((sum, item) => sum + item.hints, 0) * 12)}%` }} /></b><strong>{stepResults.reduce((sum, item) => sum + item.hints, 0)}</strong></span></div>
                </div>
                <div className="safety-note"><span>盾</span><p><strong>学习边界</strong><small>本案例为虚构教学内容，不构成诊疗建议。</small></p></div>
              </aside>
            </div>
          </div>
        )}

        {view === "library" && (
          <div className="page library-page">
            <div className="library-heading">
              <div><span className="report-seal">经</span><p><small>CLASSICS READING</small><h1>典籍知识库</h1><span>原文可追溯 · 解释与原典分层展示</span></p></div>
              <button className="primary-btn" onClick={() => startStudy(activeUnitId)}>训练：{formulaName} <span>→</span></button>
            </div>

            <section className="library-summary">
              <div className="summary-copy"><span>两部经典已加入</span><h2>《伤寒论》与《金匮要略》</h2><p>按篇章研读原文，关联方剂、证候与脉证。每条学习依据均可返回典籍出处核对。</p></div>
              <div className="summary-stats">
                <span><strong>{knowledgeBase?.stats.books ?? 0}</strong><small>部典籍</small></span>
                <span><strong>{knowledgeBase?.stats.sections ?? 0}</strong><small>篇章</small></span>
                <span><strong>{knowledgeBase?.stats.chunks ?? 0}</strong><small>可检索条文</small></span>
                <span><strong>{knowledgeBase?.stats.learningUnits ?? 0}</strong><small>方证单元</small></span>
              </div>
            </section>

            <div className="quality-banner"><span>校</span><p><strong>内容说明</strong><small>典籍原文用于引用；校注、现代解释与练习题仍需教师复核。经典论述与现代临床证据会保持区分。</small></p><em>学习资料</em></div>

            <div className="library-toolbar">
              <label><span>检</span><input value={libraryQuery} onChange={(event) => setLibraryQuery(event.target.value)} placeholder="搜索方剂、症状、脉证或引用编号…" aria-label="搜索典籍" /><kbd>⌘ K</kbd></label>
              <div className="book-tabs">
                <button className={activeBook === "all" ? "active" : ""} onClick={() => setActiveBook("all")}>全部</button>
                {knowledgeBase?.books.map((book) => <button key={book.id} className={activeBook === book.id ? "active" : ""} onClick={() => setActiveBook(book.id)}>{book.title}</button>)}
              </div>
            </div>

            <div className="library-layout">
              <aside className="formula-index">
                <div className="index-title"><span>方证学习单元</span><small>{knowledgeBase?.learningUnits.length ?? 0} 条</small></div>
                <div className="unit-list">
                  {knowledgeBase?.learningUnits.map((unit) => (
                    <button key={unit.id} className={activeUnitId === unit.id ? "active" : ""} onClick={() => { setActiveUnitId(unit.id); setLibraryQuery(unit.formula); setActiveBook(unit.bookId); }}>
                      <span>{unit.formula.slice(0, 1)}</span><p><strong>{unit.formula}</strong><small>{unit.pattern}</small></p><em>→</em>
                    </button>
                  ))}
                </div>
              </aside>

              <section className="search-results">
                <div className="results-head"><div><strong>原典检索结果</strong><small>“{libraryQuery || "全部"}” · {libraryResults.length} 条优先结果</small></div><span>按相关度排序</span></div>
                {libraryResults.length ? libraryResults.map((chunk) => (
                  <article className="classic-result" key={chunk.id}>
                    <div className="result-meta"><span>{chunk.book}</span><strong>{chunk.section}</strong><button onClick={() => navigator.clipboard?.writeText(`[${chunk.id}]《${chunk.book}》·${chunk.section}\n${chunk.text}`)}>复制引用</button></div>
                    <p>{chunk.text}</p>
                    <footer><code>{chunk.id}</code><div>{chunk.keywords.slice(0, 6).map((term) => <button key={term} onClick={() => setLibraryQuery(term)}>{term}</button>)}</div><em>原典文本</em></footer>
                  </article>
                )) : <div className="empty-results"><span>寻</span><strong>未找到直接匹配的条文</strong><p>尝试搜索方名、症状组合或脉象，例如“往来寒热”“胸背痛”“脉浮缓”。</p></div>}
              </section>
            </div>
          </div>
        )}

        {view === "report" && (
          <div className="page report-page">
            <div className="report-heading"><div><span className="report-seal">学</span><p><small>LEARNING PORTRAIT</small><h1>你的学习，不止于答对</h1><span>基于近 7 日 {recentSessions.length} 次、累计 {completedSessions} 次完整训练生成</span></p></div><button className="primary-btn" onClick={() => startStudy()}>继续学习 <span>→</span></button></div>
            <div className="quality-banner metric-basis"><span>据</span><p><strong>数据口径</strong><small>只有完成最后一步才计为一次训练；分步评分扣除提示依赖后形成四项能力，方证进度按完成过的不同方证计算，连续天数按当前设备的完成日期计算。</small></p><em>本地记录</em></div>

            <div className="report-grid">
              <section className="report-card overview-card">
                <div className="card-title"><div><span>总</span><p><strong>综合掌握度</strong><small>{completedSessions ? `由 ${completedSessions} 次完整训练的分步评分计算` : "完成一次完整训练后生成"}</small></p></div><em>{lastSession ? `更新于 ${new Date(lastSession.completedAt).toLocaleDateString("zh-CN")}` : "暂无记录"}</em></div>
                <div className="overview-body">
                  <div className="big-ring" style={{ background: `conic-gradient(#2e6759 0 ${overallMastery}%,#e5e5de ${overallMastery}%)` }}><div><strong>{overallMastery}</strong><small>{reportStatus}</small></div></div>
                  <div className="dimension-list">{dimensionValues.map((item) => <div key={item.label}><span><i>{item.label}</i><strong>{item.value}%</strong></span><b><em style={{ width: `${item.value}%` }} /></b></div>)}</div>
                </div>
              </section>

              <section className="report-card diagnosis-card">
                <div className="card-title"><div><span>诊</span><p><strong>学习诊断</strong><small>{completedSessions ? "根据评分、提示使用和覆盖范围生成" : "等待首份训练数据"}</small></p></div></div>
                <div className="diagnosis-list">
                  <div className="priority"><i>01</i><p><strong>{completedSessions ? `${weakestDimension.label}是当前最低维度` : "尚无可诊断数据"}</strong><small>{completedSessions ? `当前均值 ${weakestDimension.value} 分，建议下一轮优先练习这一环节。` : "完成整套学习流程后，系统会定位推理链中的薄弱环节。"}</small><em>{completedSessions ? `建议：选择${weakestDimension.label}强化练习` : "建议：开始一次引导学习"}</em></p></div>
                  <div><i>02</i><p><strong>提示依赖度</strong><small>近 7 日每次完整训练平均使用 {averageRecentHints} 次提示。</small></p></div>
                  <div><i>03</i><p><strong>方证覆盖范围</strong><small>已完成 {completedUnitCount} / {knowledgeBase?.learningUnits.length ?? 0} 个不同方证。</small></p></div>
                </div>
              </section>

              <section className="report-card path-card">
                <div className="card-title"><div><span>路</span><p><strong>推荐学习路径</strong><small>根据薄弱点自动编排</small></p></div></div>
                <div className="path-flow">
                  <div className={lastSession ? "complete" : ""}><i>{lastSession ? "✓" : "1"}</i><span><small>{lastSession ? "最近完成" : "待完成"}</small><strong>{lastCompletedUnit ? `${lastCompletedUnit.formula}方证训练` : "首个完整方证训练"}</strong></span><em>{lastSession ? `${lastSession.score}分` : "暂无"}</em></div>
                  <div className="next"><i>今</i><span><small>下一步 · 约 12 分钟</small><strong>{completedSessions ? `${weakestDimension.label}强化` : "引导学习入门"}</strong><b>{completedSessions ? "根据最低维度自动推荐" : "完成后生成首份能力画像"}</b></span><button onClick={() => { setModeId("guide"); startStudy(); }}>开始 →</button></div>
                  <div><i>3</i><span><small>随后</small><strong>已学方证的间隔复习</strong></span><em>{dueReviewCount ? `${dueReviewCount} 项待复习` : "完成后解锁"}</em></div>
                </div>
              </section>

              <section className="report-card review-card">
                <div className="card-title"><div><span>复</span><p><strong>复习节律</strong><small>按完成案例安排 1、3、7 天复习</small></p></div><em>{dueReviewCount} 项待复习</em></div>
                <div className="review-days"><div className="today"><span>今天</span><strong>{dueReviewCount}</strong><small>待复习</small></div><div><span>{formatFutureDate(1)}</span><strong>{completedSessions ? 1 : 0}</strong><small>轮复习</small></div><div><span>{formatFutureDate(3)}</span><strong>{completedSessions ? Math.min(3, completedUnitCount) : 0}</strong><small>方证</small></div><div><span>{formatFutureDate(7)}</span><strong>{completedSessions ? completedUnitCount : 0}</strong><small>方证</small></div></div>
                <button className="review-action" onClick={() => { setModeId("review"); startStudy(); }}><span>↻</span><p><strong>{dueReviewCount ? "开始今日复习" : "开始一次模拟考核"}</strong><small>约 8 分钟 · 完成后更新复习记录</small></p><b>→</b></button>
              </section>
            </div>
          </div>
        )}
      </section>

      {notice && <div className="toast" role="status"><span>岐</span>{notice}</div>}
    </main>
  );
}
