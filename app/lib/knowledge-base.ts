import { readFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";

export type KnowledgeChunk = {
  id: string;
  bookId: string;
  book: string;
  section: string;
  text: string;
  keywords: string[];
};

export type LearningUnit = {
  id: string;
  formula: string;
  bookId: string;
  family: string;
  pattern: string;
  evidence: string[];
  principle: string;
  comparison: string[];
  teachingFocus: string;
  citation: { chunkId: string; book: string; section: string; quote: string } | null;
  reviewStatus: string;
  evidenceLevel: string;
};

export type KnowledgeBase = {
  schemaVersion: number;
  generatedAt: string | null;
  disclaimer: string;
  books: Array<{
    id: string;
    title: string;
    edition: string;
    sourceFile?: string | null;
    sectionCount: number;
    chunkCount: number;
    usage: string;
  }>;
  stats: { books: number; sections: number; chunks: number; learningUnits: number; questions: number };
  learningUnits: LearningUnit[];
  questions: unknown[];
  chunks: KnowledgeChunk[];
};

const emptyKnowledgeBase: KnowledgeBase = {
  schemaVersion: 1,
  generatedAt: null,
  disclaimer: "尚未配置本地典籍知识库。请按 README 添加有使用权限的文本并运行 npm run data:build。",
  books: [],
  stats: { books: 0, sections: 0, chunks: 0, learningUnits: 0, questions: 0 },
  learningUnits: [],
  questions: [],
  chunks: [],
};

function knowledgeBasePath() {
  const configured = process.env.KNOWLEDGE_BASE_PATH?.trim();
  if (!configured) return join(process.cwd(), "data", "generated", "classics-index.json");
  return isAbsolute(configured) ? configured : resolve(/* turbopackIgnore: true */ process.cwd(), configured);
}

function isKnowledgeBase(value: unknown): value is KnowledgeBase {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<KnowledgeBase>;
  return Array.isArray(candidate.books)
    && Array.isArray(candidate.learningUnits)
    && Array.isArray(candidate.chunks)
    && Boolean(candidate.stats);
}

export async function loadKnowledgeBase(): Promise<KnowledgeBase> {
  try {
    const parsed: unknown = JSON.parse(await readFile(/* turbopackIgnore: true */ knowledgeBasePath(), "utf8"));
    return isKnowledgeBase(parsed) ? parsed : emptyKnowledgeBase;
  } catch {
    return emptyKnowledgeBase;
  }
}
