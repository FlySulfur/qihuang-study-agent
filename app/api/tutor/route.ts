import { loadKnowledgeBase, type KnowledgeBase, type KnowledgeChunk } from "../../lib/knowledge-base";

export const runtime = "nodejs";

function retrieve(knowledgeBase: KnowledgeBase, query: string, limit = 5) {
  const compact = query.replace(/\s+/g, "");
  const bigrams = new Set<string>();
  for (let index = 0; index < compact.length - 1; index += 1) {
    const pair = compact.slice(index, index + 2);
    if (/^[\u3400-\u9fff]{2}$/.test(pair)) bigrams.add(pair);
  }

  return knowledgeBase.chunks
    .map((chunk: KnowledgeChunk) => {
      let score = 0;
      for (const keyword of chunk.keywords) if (compact.includes(keyword)) score += keyword.length * 5;
      for (const pair of bigrams) if (chunk.text.includes(pair)) score += 1;
      if (compact.includes(chunk.book)) score += 8;
      return { chunk, score };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map(({ chunk, score }) => ({ ...chunk, score }));
}

function endpointFromEnv() {
  if (process.env.LLM_CHAT_COMPLETIONS_URL) return process.env.LLM_CHAT_COMPLETIONS_URL;
  const base = process.env.LLM_API_BASE?.replace(/\/$/, "");
  return base ? `${base}/chat/completions` : "";
}

function parseModelJson(content: string) {
  const cleaned = content.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return {
      score: null,
      summary: content,
      strengths: [],
      gap: "模型未返回结构化结果，请人工复核。",
      nextPrompt: "请继续用典籍证据说明你的判断。",
      citations: [],
    };
  }
}

function hideFormulaNames(evaluation: Record<string, unknown>, formulas: string[]) {
  const redact = (value: unknown) => {
    if (typeof value !== "string") return value;
    return formulas.reduce((text, formula) => text.split(formula).join("目标方剂"), value);
  };
  return {
    ...evaluation,
    summary: redact(evaluation.summary),
    strengths: Array.isArray(evaluation.strengths) ? evaluation.strengths.map(redact) : [],
    gap: redact(evaluation.gap),
    nextPrompt: redact(evaluation.nextPrompt),
    citations: [],
  };
}

export async function GET() {
  const knowledgeBase = await loadKnowledgeBase();
  return Response.json({
    configured: Boolean(endpointFromEnv() && process.env.LLM_API_KEY && process.env.LLM_MODEL),
    model: process.env.LLM_MODEL || null,
    knowledgeReady: knowledgeBase.chunks.length > 0 && knowledgeBase.learningUnits.length > 0,
    knowledgeBase: knowledgeBase.stats,
  });
}

export async function POST(request: Request) {
  const knowledgeBase = await loadKnowledgeBase();
  if (!knowledgeBase.chunks.length || !knowledgeBase.learningUnits.length) {
    return Response.json(
      { error: "尚未生成本地知识库，请按 README 添加典籍并运行 npm run data:build" },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const answer = typeof body.answer === "string" ? body.answer.slice(0, 2400) : "";
  const question = typeof body.question === "string" ? body.question.slice(0, 1200) : "";
  const caseText = typeof body.caseText === "string" ? body.caseText.slice(0, 1600) : "";
  const stage = typeof body.stage === "number" ? body.stage : 1;
  const goal = typeof body.goal === "string" ? body.goal.slice(0, 300) : "完成当前步骤要求";
  const criteria = typeof body.criteria === "string" ? body.criteria.slice(0, 500) : "根据当前问题评分";
  const answerFormat = typeof body.answerFormat === "string" ? body.answerFormat.slice(0, 400) : "按问题要求作答";
  const mode = ["guide", "challenge", "review"].includes(body.mode) ? body.mode : "guide";
  const modeLabel = mode === "challenge" ? "辨错推演" : mode === "review" ? "模拟考核" : "引导学习";
  const formulaNames = knowledgeBase.learningUnits.map((unit) => unit.formula);
  const revealAllowed = mode === "guide" ? stage >= 4 : mode === "challenge" ? stage >= 3 : true;

  if (!answer.trim()) return Response.json({ error: "回答不能为空" }, { status: 400 });

  const retrieved = retrieve(knowledgeBase, `${question}\n${caseText}\n${answer}`);
  const endpoint = endpointFromEnv();
  if (!endpoint || !process.env.LLM_API_KEY || !process.env.LLM_MODEL) {
    return Response.json({ configured: false, retrieved });
  }

  const context = retrieved
    .map((item) => `[${item.id}]《${item.book}》·${item.section}\n${item.text}`)
    .join("\n\n");

  const system = `你是一个中医经典学习应用的教学评估器，不提供现实诊疗。
规则：
1. 当前材料是虚构教学案例。若输入出现真实患者求诊、剂量决策或急症，停止推演并提示线下就医。
2. 只能引用检索上下文，不得伪造条文、条文号或出处。
3. 明确区分经典原文、教学解释和现代临床证据。
4. 评分关注证据提取、病机推理和结论匹配，不因恰好猜中方名而给高分。
5. 仅返回 JSON，字段为：score(0-100整数), summary(80字内), strengths(字符串数组), gap(80字内), nextPrompt(60字内), citations(引用ID数组)。
6. 当前${revealAllowed ? "允许" : "不允许"}揭示标准方名。${revealAllowed ? "可以在完成方剂判断后给出依据。" : "不得在任何字段中泄露方名或能直接锁定答案的内容，citations 返回空数组。"}
7. 严格按本步目标评分；提前猜中后续方名不能补偿当前步骤缺失的证据、病机或治法。

检索上下文：
${context || "未检索到可用内容；不得给出确定性经典引用。"}`;

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_API_KEY}` },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        model: process.env.LLM_MODEL,
        temperature: 0.2,
        messages: [
          { role: "system", content: system },
          { role: "user", content: `学习方式：${modeLabel}\n教学步骤：${stage}\n本步目标：${goal}\n建议格式：${answerFormat}\n评分重点：${criteria}\n问题：${question}\n虚拟材料：${caseText}\n学习者回答：${answer}` },
        ],
      }),
    });
  } catch {
    return Response.json({ error: "智能辅导请求失败", retrieved }, { status: 502 });
  }

  if (!upstream.ok) {
    return Response.json({ error: "大模型接口调用失败，请检查本地配置", retrieved }, { status: 502 });
  }

  const result = await upstream.json();
  const content = result?.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    return Response.json({ error: "模型响应格式不兼容", retrieved }, { status: 502 });
  }

  const parsed = parseModelJson(content) as Record<string, unknown>;
  const evaluation = revealAllowed ? parsed : hideFormulaNames(parsed, formulaNames);
  return Response.json({ configured: true, evaluation, retrieved });
}
