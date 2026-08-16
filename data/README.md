# 本地知识库目录

公开仓库不附带任何典籍正文或已生成索引。

将你有权使用的 UTF-8 文本放在本目录：

```text
data/伤寒论.txt
data/金匮要略.txt
```

然后运行：

```bash
npm run data:build
```

生成结果位于 `data/generated/classics-index.json`。原始文本和生成结果都已被 `.gitignore` 排除。

如果使用其它书名或数据结构，可以修改 `scripts/build-classics.mjs` 中的 `sources` 配置，或按照 `knowledge-base.schema.json` 自行生成 JSON。还可以通过 `.env.local` 的 `KNOWLEDGE_BASE_PATH` 指向另一个本地 JSON 文件。

请自行确认底本、标点、校勘、注释和整理内容的使用与再分发权限。
