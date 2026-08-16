import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function text(path) {
  return readFile(new URL(path, root), "utf8");
}

test("is a local Next.js application without demo authentication or quota code", async () => {
  const [layout, tutor, packageJson] = await Promise.all([
    text("app/layout.tsx"),
    text("app/api/tutor/route.ts"),
    text("package.json"),
  ]);
  const pkg = JSON.parse(packageJson);

  assert.match(pkg.scripts.dev, /run-next\.mjs dev/);
  assert.match(pkg.scripts.build, /run-next\.mjs build/);
  assert.match(pkg.scripts.start, /run-next\.mjs start/);
  assert.doesNotMatch(layout, /AccessGate|demo-auth/);
  assert.doesNotMatch(tutor, /tokenLimit|reservationTokens|isAuthorized|getDemoDb|访问密码/);
  assert.equal(pkg.dependencies["drizzle-orm"], undefined);
  assert.equal(pkg.devDependencies.wrangler, undefined);
  assert.equal(pkg.devDependencies.vinext, undefined);
});

test("loads user-generated knowledge through a documented local contract", async () => {
  const [loader, route, schema, readme] = await Promise.all([
    text("app/lib/knowledge-base.ts"),
    text("app/api/knowledge/route.ts"),
    text("data/knowledge-base.schema.json"),
    text("data/README.md"),
  ]);

  const parsedSchema = JSON.parse(schema);
  assert.equal(parsedSchema.title, "Qihuang local knowledge base");
  assert.match(loader, /KNOWLEDGE_BASE_PATH/);
  assert.match(loader, /data", "generated", "classics-index\.json/);
  assert.match(route, /loadKnowledgeBase/);
  assert.match(readme, /npm run data:build/);
});

test("does not distribute classics, generated indexes, hosting config, or test credentials", async () => {
  const forbidden = [
    "data/伤寒论.txt",
    "data/金匮要略.txt",
    "data/generated/classics-index.json",
    "data/sample/classics-index.json",
    ".openai/hosting.json",
    "app/api/demo-auth/route.ts",
    "app/access-gate.tsx",
  ];

  for (const path of forbidden) await assert.rejects(access(new URL(path, root)));

  const [envExample, gitignore] = await Promise.all([text(".env.example"), text(".gitignore")]);
  assert.doesNotMatch(envExample, /DEMO_ACCESS_PASSWORD|DEMO_SESSION_SECRET/);
  assert.match(gitignore, /\/data\/\*\.txt/);
  assert.match(gitignore, /\/data\/generated\//);
});
