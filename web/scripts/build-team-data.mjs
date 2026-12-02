// Build-time generator: reads the experts21 team from this repo and writes
//   src/generated/agents.json     -> PUBLIC: what the browser needs for the sidebar (no prompts)
//   server/generated/team.json    -> PRIVATE: prompts, skills, knowledge and docs, bundled into the
//                                    Netlify Functions only (never shipped to the browser)
//
// Sources (relative to the repo root):
//   .claude/agents/*.md               agent definitions (frontmatter + system prompt)
//   .claude/skills/<name>/SKILL.md    skills the agents preload
//   knowledge/<agent-name>/*          per-agent knowledge folders (md/txt/csv/json/yaml/pdf)
//   docs/*.md                         shared research
import { readFile, readdir, writeFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import YAML from "yaml";
import { extractText, getDocumentProxy } from "unpdf";

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(here, "..");
const REPO = path.resolve(WEB, "..");
const AGENTS_DIR = path.join(REPO, ".claude", "agents");
const SKILLS_DIR = path.join(REPO, ".claude", "skills");
const KNOWLEDGE_DIR = path.join(REPO, "knowledge");
const DOCS_DIR = path.join(REPO, "docs");

const MODEL_IDS = { opus: "claude-opus-5-5", sonnet: "claude-sonnet-5-5", haiku: "claude-haiku-5-5" };
const TEXT_EXT = new Set([".md", ".markdown", ".txt", ".csv", ".tsv", ".json", ".yaml", ".yml"]);
const KNOWLEDGE_WARN_CHARS = 400_000; // ~100K tokens; warn so nobody is surprised by cost
const MAX_INLINE_PDF_BYTES = 20 * 1024 * 1024; // Claude API request limit is 32 MB
// PDF_EXTRACTOR=auto (default) | pdftotext | unpdf | document  (forcing a mode is for testing)
const PDF_MODE = process.env.PDF_EXTRACTOR ?? "auto";

const cleanText = (s) => String(s).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
// Private-use Unicode means the PDF's font had no usable character map for that text extractor.
const garbledShare = (s) => s.length ? [...s].filter((c) => { const n = c.codePointAt(0); return n >= 0xe000 && n <= 0xf8ff; }).length / s.length : 0;

function pdftotext(file) {
  if (PDF_MODE !== "auto" && PDF_MODE !== "pdftotext") return null;
  const r = spawnSync("pdftotext", ["-layout", "-enc", "UTF-8", file, "-"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 && r.stdout ? cleanText(r.stdout) : null;
}

/** Returns {kind:"text", text} when text extraction is clean, else {kind:"pdf", data} so Claude reads the PDF itself. */
async function readPdf(file) {
  const bytes = await readFile(file);
  const pages = (await getDocumentProxy(new Uint8Array(bytes))).numPages;
  const viaPoppler = pdftotext(file);
  if (viaPoppler && viaPoppler.length >= 50 && garbledShare(viaPoppler) < 0.001) return { kind: "text", pages, text: viaPoppler, via: "pdftotext" };
  if (PDF_MODE === "auto" || PDF_MODE === "unpdf") {
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), { mergePages: true });
    const t = cleanText(text);
    if (t.length >= 50 && garbledShare(t) < 0.001) return { kind: "text", pages, text: t, via: "unpdf" };
  }
  if (bytes.length > MAX_INLINE_PDF_BYTES) throw new Error(`PDF text isn't extractable and the file is too large (${(bytes.length / 1e6).toFixed(1)} MB) to send as a document`);
  return { kind: "pdf", pages, data: bytes.toString("base64"), via: "native PDF document" };
}

function splitFrontmatter(text, file) {
  if (!text.startsWith("---\n")) throw new Error(`${file}: frontmatter must start on line 1`);
  const end = text.indexOf("\n---", 4);
  if (end === -1) throw new Error(`${file}: unterminated frontmatter`);
  return { data: YAML.parse(text.slice(4, end)) ?? {}, body: text.slice(end + 4).replace(/^\n+/, "") };
}

const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : String(v).split(",").map((s) => s.trim()).filter(Boolean));
const match = (re, s) => (s.match(re)?.[1] ?? "").trim();

async function listFiles(dir) {
  const out = [];
  let entries = [];
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await listFiles(p)));
    else if (e.isFile() && !e.name.startsWith(".")) out.push(p);
  }
  return out;
}

async function readKnowledge(agentName) {
  const dir = path.join(KNOWLEDGE_DIR, agentName);
  const docs = [], pdfs = [], skipped = [];
  for (const file of await listFiles(dir)) {
    const rel = path.relative(REPO, file).split(path.sep).join("/");
    const ext = path.extname(file).toLowerCase();
    try {
      if (TEXT_EXT.has(ext)) {
        docs.push({ path: rel, text: (await readFile(file, "utf8")).trim() });
      } else if (ext === ".pdf") {
        const pdf = await readPdf(file);
        if (pdf.kind === "text") docs.push({ path: rel, text: `[Text extracted from a ${pdf.pages}-page PDF]\n\n${pdf.text}` });
        else pdfs.push({ path: rel, pages: pdf.pages, data: pdf.data });
        console.log(`PDF ${rel}: ${pdf.pages} pages via ${pdf.via}`);
      } else {
        skipped.push({ path: rel, reason: `unsupported file type ${ext || "(none)"}; use .md, .txt, .csv or .pdf` });
      }
    } catch (err) {
      skipped.push({ path: rel, reason: `could not read: ${err.message}` });
    }
  }
  // README first, then the rest in name order
  docs.sort((a, b) => (a.path.endsWith("/README.md") ? -1 : b.path.endsWith("/README.md") ? 1 : a.path.localeCompare(b.path)));
  return { docs, pdfs, skipped };
}

async function main() {
  // ---- skills
  const skills = {};
  for (const d of (await readdir(SKILLS_DIR, { withFileTypes: true })).filter((e) => e.isDirectory())) {
    const file = path.join(SKILLS_DIR, d.name, "SKILL.md");
    try { await stat(file); } catch { continue; }
    const { data, body } = splitFrontmatter(await readFile(file, "utf8"), file);
    skills[d.name] = { name: d.name, description: data.description ?? "", body: body.trim() };
  }

  // ---- shared docs
  const docs = [];
  for (const f of (await readdir(DOCS_DIR)).filter((f) => f.endsWith(".md")).sort()) {
    docs.push({ path: `docs/${f}`, text: (await readFile(path.join(DOCS_DIR, f), "utf8")).trim() });
  }

  // ---- agents
  const publicAgents = [], privateAgents = {};
  const warnings = [];
  for (const f of (await readdir(AGENTS_DIR)).filter((f) => f.endsWith(".md")).sort()) {
    const file = path.join(AGENTS_DIR, f);
    const { data, body } = splitFrontmatter(await readFile(file, "utf8"), file);
    if (!data.name || !data.description) { warnings.push(`${f}: missing name/description, skipped`); continue; }
    const name = data.name;
    const alias = String(data.model ?? "sonnet");
    const model = MODEL_IDS[alias] ?? (alias.startsWith("claude-") ? alias : MODEL_IDS.sonnet);
    const skillNames = asList(data.skills).slice(0, 32);
    for (const s of skillNames) if (!skills[s]) warnings.push(`${name}: skill '${s}' not found`);
    const knowledge = await readKnowledge(name);
    const kChars = knowledge.docs.reduce((n, d) => n + d.text.length, 0);
    if (kChars > KNOWLEDGE_WARN_CHARS) warnings.push(`${name}: knowledge folder is large (${kChars.toLocaleString()} chars); every message to this agent sends it`);
    for (const s of knowledge.skipped) warnings.push(`${name}: skipped ${s.path} (${s.reason})`);

    const pub = {
      name,
      id: match(/Roster ID:\s*([A-Z]+-\d+)/, body),
      department: match(/Department:\s*([^\n]+)/, body),
      title: match(/You are the \*\*([^*]+)\*\*/, body) || name,
      firstName: match(/\*\*Name:\*\*\s*([^.\n]+)\./, body) || name,
      voice: match(/\*\*Voice:\*\*\s*([^\n]+)/, body),
      workingStyle: match(/\*\*Working style:\*\*\s*([^\n]+)/, body),
      modelAlias: alias,
      model,
      description: data.description,
      color: data.color ?? "",
      knowledgeFiles: [...knowledge.docs, ...knowledge.pdfs].map((d) => d.path.split("/").slice(2).join("/")).sort(),
    };
    publicAgents.push(pub);
    privateAgents[name] = { ...pub, systemPrompt: body.trim(), skills: skillNames.filter((s) => skills[s]), knowledge: knowledge.docs, knowledgePdfs: knowledge.pdfs };
  }

  const order = ["Coordination", "Team Maintenance", "Strategy & Business Domain", "Operations", "Finance",
                 "Legal, Risk & Compliance", "Marketing & Growth", "Technology & Data"];
  const rank = (a) => (order.indexOf(a.department) + 1 || 99) * 1000 + parseInt(a.id.split("-")[1] || "0", 10);
  publicAgents.sort((a, b) => rank(a) - rank(b));

  if (!privateAgents.orchestrator) throw new Error("No 'orchestrator' agent found in .claude/agents; the team mode needs it.");

  await mkdir(path.join(WEB, "src", "generated"), { recursive: true });
  await mkdir(path.join(WEB, "server", "generated"), { recursive: true });
  await writeFile(path.join(WEB, "src", "generated", "agents.json"), JSON.stringify(publicAgents, null, 2));
  await writeFile(path.join(WEB, "src", "generated", "meta.json"), JSON.stringify({
    skills: Object.keys(skills).length, docs: docs.length,
    experts: publicAgents.filter((x) => x.name !== "orchestrator" && x.name !== "team-architect").length,
    models: [...new Set(publicAgents.map((x) => x.modelAlias))].length,
  }, null, 2));
  await writeFile(path.join(WEB, "server", "generated", "team.json"),
    JSON.stringify({ generatedFrom: "experts21 repo", agents: privateAgents, skills, docs }));

  for (const w of warnings) console.warn("WARN", w);
  const kTotal = Object.values(privateAgents).reduce((n, a) => n + a.knowledge.length + a.knowledgePdfs.length, 0);
  console.log(`Team data: ${publicAgents.length} agents, ${Object.keys(skills).length} skills, ${docs.length} docs, ${kTotal} knowledge files.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
