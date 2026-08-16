# 岐黄学伴：基于中医典籍的自适应中医学习 Agent

这是一个可在本地运行的中医经典学习 Agent 项目。仓库提供页面、学习流程、知识库数据接口、索引脚本和大模型接口，但不附带典籍正文、测试账号、访问密码、共享 Token 限额或线上部署配置。

使用者需要自行准备有使用权限的典籍文本和大模型 API。

> 仅用于教育、研究和软件演示，不构成诊断、处方、剂量或针刺操作建议。

## 仓库包含什么

```text
app/
  page.tsx                 学习首页、学习空间、典籍检索和学情报告
  api/knowledge/route.ts   本地知识库读取接口
  api/tutor/route.ts       OpenAI-compatible 大模型辅导接口
  lib/knowledge-base.ts    知识库类型、路径和空库回退逻辑
  globals.css              页面样式

data/
  README.md                本地典籍放置说明
  knowledge-base.schema.json  知识库 JSON 数据契约

scripts/
  build-classics.mjs       本地文本清洗、切分和索引构建脚本

tests/                     页面与接口结构测试
.env.example               大模型环境变量模板
```

## 环境要求

- Node.js 22.13 或更高版本
- npm 10 或更高版本

## 1. 安装并启动空框架

```bash
npm install
npm run dev
```

打开 `http://localhost:3000`。没有知识库时页面仍可运行，并会提示添加本地典籍。

## 2. 配置大模型 API

复制环境变量模板：

Windows PowerShell：

```powershell
Copy-Item .env.example .env.local
```

macOS / Linux：

```bash
cp .env.example .env.local
```

编辑 `.env.local`：

```dotenv
LLM_API_BASE=https://your-provider.example/v1
LLM_API_KEY=your-api-key
LLM_MODEL=your-model-name
```

也可以直接指定完整的 Chat Completions 地址：

```dotenv
LLM_CHAT_COMPLETIONS_URL=https://your-provider.example/v1/chat/completions
```

接口需要兼容常见的 `POST /chat/completions` 请求和 `choices[0].message.content` 响应格式。

## 3. 添加自己的典籍

将有合法使用权限的 UTF-8 文本放入：

```text
data/伤寒论.txt
data/金匮要略.txt
```

然后运行：

```bash
npm run data:build
```

脚本会生成：

```text
data/generated/classics-index.json
```

重新启动或刷新应用即可读取。原始 TXT 和生成索引均已被 Git 忽略，不会进入公开提交。

如需使用其它书目、切分规则或学习单元，请修改 `scripts/build-classics.mjs`，或按照 [`data/knowledge-base.schema.json`](data/knowledge-base.schema.json) 自行生成 JSON。

也可以在 `.env.local` 中指向另一个本地文件：

```dotenv
KNOWLEDGE_BASE_PATH=D:/your-data/classics-index.json
```

## 4. 运行检查

```bash
npm run lint
npm test
npm audit
```

## 数据流

```text
本地典籍 TXT
      ↓ npm run data:build
本地 JSON 知识库
      ↓ /api/knowledge
前端检索与学习单元
      ↓ /api/tutor
使用者自己的大模型 API
```

学习记录只保存在浏览器 `localStorage`，不会上传到服务器。

## 数据与版权

本仓库不授予任何第三方典籍、现代标点、校勘、注释、教材或数据库内容的使用权。使用者需要自行确认本地文本的来源、授权和再分发范围。参见 [DATA_LICENSE.md](DATA_LICENSE.md)。

## 许可

程序代码采用 Apache License 2.0。参见 [LICENSE](LICENSE)。
