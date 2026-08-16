import { loadKnowledgeBase } from "../../lib/knowledge-base";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(await loadKnowledgeBase(), {
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
