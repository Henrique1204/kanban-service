import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { createInterface } from "node:readline";

const current = process.env.CODEX_THREAD_ID;
if (!current) throw new Error("Não foi possível identificar o chat atual.");
const [id, start = 1] = process.argv.slice(2);
function repository(cwd) {
  return execFileSync("git", ["rev-parse", "--show-toplevel"], {
    cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}
const project = repository(process.cwd());
const root = join(process.env.CODEX_HOME || join(homedir(), ".codex"), "sessions");
let latest;
let incomplete = 0;

for (const file of await readdir(root, { recursive: true })) {
  if (!file.endsWith(".jsonl") || file.includes(current)) continue;
  if (id && !file.endsWith(`-${id}.jsonl`)) continue;
  const stream = createReadStream(join(root, file));
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  const messages = [];
  let meta;
  try {
    for await (const line of lines) {
      const { type, payload, timestamp } = JSON.parse(line);
      if (!meta) {
        if (type !== "session_meta") throw new Error("Metadados ausentes");
        meta = payload;
        if (meta.id === current || meta.source?.subagent || meta.thread_source === "subagent") break;
        if (!meta.cwd) break;
        try {
          if (relative(project, repository(meta.cwd))) break;
        } catch {
          break;
        }
      }
      if (type !== "response_item" || payload.type !== "message") continue;
      if (!["user", "assistant"].includes(payload.role)) continue;
      const text = payload.content.map((part) => part.text).filter(Boolean).join("\n");
      if (!text || /^(# AGENTS\.md instructions|<environment_context>|<permissions instructions>)/.test(text)) continue;
      messages.push({ timestamp, role: payload.role, text });
    }
  } catch {
    incomplete++;
  } finally {
    stream.destroy();
  }
  const last = messages.at(-1)?.timestamp;
  if (last && (!latest || Date.parse(last) > Date.parse(latest.last))) {
    latest = { id: meta.id, cwd: meta.cwd, last, messages };
  }
}
if (incomplete) console.error("Arquivos com leitura incompleta:", incomplete);
if (!latest) {
  console.log("Nenhum chat anterior encontrado para esse filtro.");
} else {
  const { messages, ...info } = latest;
  console.log(JSON.stringify({ ...info, total: messages.length }));
  if (id) {
    let size = 0;
    for (let i = Number(start) - 1; i < messages.length; i++) {
      if (size >= 12000) {
        console.log("Próximo número:", i + 1);
        break;
      }
      const entry = JSON.stringify({ n: i + 1, ...messages[i] });
      console.log(entry);
      size += entry.length;
    }
  }
}
