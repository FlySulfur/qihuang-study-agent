import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import process from "node:process";

const command = process.argv[2];
if (!new Set(["dev", "build", "start"]).has(command)) {
  console.error("启动参数无效，请使用 dev、build 或 start。");
  process.exit(1);
}

const [major, minor] = process.versions.node.split(".").map(Number);
const currentSupported = major > 22 || (major === 22 && minor >= 13);
const bundledNode = process.env.USERPROFILE
  ? join(process.env.USERPROFILE, ".cache", "codex-runtimes", "codex-primary-runtime", "dependencies", "node", "bin", "node.exe")
  : "";
const nodeExecutable = currentSupported
  ? process.execPath
  : bundledNode && existsSync(bundledNode)
    ? bundledNode
    : "";

if (!nodeExecutable) {
  console.error(`当前 Node.js 版本为 ${process.versions.node}，本项目需要 Node.js 22.13 或更高版本。`);
  console.error("请升级 Node.js，重新打开终端后再运行命令。");
  process.exit(1);
}

const cli = join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
if (!existsSync(cli)) {
  console.error("尚未安装项目依赖，请先运行 npm install。");
  process.exit(1);
}

const result = spawnSync(nodeExecutable, [cli, command, ...process.argv.slice(3)], {
  cwd: process.cwd(),
  env: process.env,
  stdio: "inherit",
});

if (result.error) {
  console.error(`启动失败：${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
