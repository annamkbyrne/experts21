#!/usr/bin/env python3
"""Validate the experts21 agent team: .claude/agents/*.md and .claude/skills/*/SKILL.md.

Usage: python3 .claude/skills/agent-skill-authoring/scripts/validate_team.py [repo_root]
Exit code 1 if any ERROR is found. WARNs don't fail the run.
"""
import os, re, sys

try:
    import yaml
except ImportError:  # pragma: no cover
    sys.exit("PyYAML is required: pip install pyyaml")

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else
                       os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
AG = os.path.join(ROOT, ".claude", "agents")
SK = os.path.join(ROOT, ".claude", "skills")
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
COORDINATORS = {"orchestrator", "team-architect"}
errors, warns = [], []

def front(path):
    text = open(path, encoding="utf-8").read()
    if not text.startswith("---\n"):
        return None, text, "frontmatter must start on line 1"
    end = text.find("\n---", 4)
    if end == -1:
        return None, text, "unterminated frontmatter"
    try:
        data = yaml.safe_load(text[4:end]) or {}
    except yaml.YAMLError as e:
        return None, text, f"YAML error: {e}"
    return data, text[end + 4:], None

def as_list(v):
    if v is None: return []
    if isinstance(v, str): return [x.strip() for x in v.split(",") if x.strip()]
    return list(v)

# ---- skills
skills = {}
for d in sorted(os.listdir(SK)) if os.path.isdir(SK) else []:
    p = os.path.join(SK, d, "SKILL.md")
    if not os.path.isfile(p):
        continue
    data, body, err = front(p)
    if err: errors.append(f"skill {d}: {err}"); continue
    if not NAME_RE.match(d): errors.append(f"skill {d}: directory name must be lowercase-hyphenated")
    if data.get("name", d) != d: errors.append(f"skill {d}: frontmatter name '{data.get('name')}' != directory")
    desc = (data.get("description") or "") + (data.get("when_to_use") or "")
    if not data.get("description"): errors.append(f"skill {d}: missing description")
    if len(desc) > 1536: warns.append(f"skill {d}: description+when_to_use is {len(desc)} chars (>1536 gets truncated)")
    if len(body.splitlines()) > 500: warns.append(f"skill {d}: body over 500 lines")
    skills[d] = data

# ---- agents
agents, used, personas = {}, {}, {}
for f in sorted(os.listdir(AG)) if os.path.isdir(AG) else []:
    if not f.endswith(".md"): continue
    p = os.path.join(AG, f)
    data, body, err = front(p)
    if err: errors.append(f"agent {f}: {err}"); continue
    n = data.get("name")
    if not n: errors.append(f"agent {f}: missing name"); continue
    if not NAME_RE.match(n) or ":" in n: errors.append(f"agent {f}: invalid name '{n}'")
    if n in agents: errors.append(f"agent {f}: duplicate name '{n}'")
    if not data.get("description"): errors.append(f"agent {n}: missing description")
    sk = as_list(data.get("skills"))
    if len(sk) > 32: warns.append(f"agent {n}: {len(sk)} skills; only the first 32 are preloaded")
    for s in sk:
        if s not in skills: errors.append(f"agent {n}: skill '{s}' not found in .claude/skills")
        elif skills[s].get("disable-model-invocation") in (True, "true"):
            errors.append(f"agent {n}: skill '{s}' sets disable-model-invocation and can't be preloaded")
        used.setdefault(s, []).append(n)
    if not re.search(r"Roster ID: [A-Z]+-\d+", body): warns.append(f"agent {n}: body lacks 'Roster ID:' line")
    if data.get("model") not in ("opus", "sonnet", "haiku", "inherit") and not str(data.get("model", "")).startswith("claude-"):
        errors.append(f"agent {n}: model must be opus, sonnet, haiku, inherit or a claude-* ID (got {data.get('model')!r})")
    if not os.path.isfile(os.path.join(ROOT, "knowledge", n, "README.md")):
        errors.append(f"agent {n}: missing knowledge/{n}/README.md")
    if f"knowledge/{n}/" not in body:
        errors.append(f"agent {n}: instructions don't tell it to read knowledge/{n}/")
    fn = re.search(r"\*\*Name:\*\* ([^.\n]+)\.", body)
    if not fn: warns.append(f"agent {n}: no persona '**Name:**' line")
    else: personas.setdefault(fn.group(1).strip(), []).append(n)
    if n not in COORDINATORS:
        dis = as_list(data.get("disallowedTools"))
        if "Agent" not in dis: warns.append(f"agent {n}: experts should disallow the Agent tool")
    agents[n] = data

# ---- cross checks
if not 10 <= len(agents) <= 50: errors.append(f"team has {len(agents)} agents; target is 10-50")
for s, data in skills.items():
    if data.get("context") == "fork":
        if data.get("agent") not in agents: errors.append(f"skill {s}: fork agent '{data.get('agent')}' not found")
    elif s not in used:
        warns.append(f"skill {s}: not preloaded by any agent")

def read(path):
    return open(path, encoding="utf-8").read() if os.path.isfile(path) else ""
orch = read(os.path.join(AG, "orchestrator.md"))
routing = read(os.path.join(SK, "expert-routing", "SKILL.md"))
roster = read(os.path.join(ROOT, "docs", "expert-roster.md"))
claude_md = read(os.path.join(ROOT, "CLAUDE.md"))
for n in agents:
    if n in COORDINATORS: continue
    if f"`{n}`" not in orch: warns.append(f"orchestrator.md: expert table missing '{n}'")
    if n not in routing: warns.append(f"expert-routing: routing table never mentions '{n}'")
for n in agents:
    if n not in roster: warns.append(f"docs/expert-roster.md: no mention of agent '{n}'")
    if claude_md and n not in claude_md: warns.append(f"CLAUDE.md: team table missing '{n}'")
for s in skills:
    if s not in roster: warns.append(f"docs/expert-roster.md: no mention of skill '{s}'")

for first, owners in personas.items():
    if len(owners) > 1: errors.append(f"persona name '{first}' used by {owners}")
brains = read(os.path.join(ROOT, "docs", "agent-brains.md"))
kn_index = read(os.path.join(ROOT, "knowledge", "README.md"))
for n, data in agents.items():
    if f"`{n}`" not in brains: warns.append(f"docs/agent-brains.md: missing agent '{n}'")
    elif data.get("model") and f"**{data['model']}**" not in [l for l in brains.splitlines() if l.startswith("|") and f"`{n}`" in l][0]:
        warns.append(f"docs/agent-brains.md: model for '{n}' doesn't match its file ({data['model']})")
    if f"`{n}/`" not in kn_index: warns.append(f"knowledge/README.md: missing folder '{n}/'")
total_desc = sum(len(a.get("description", "")) for a in agents.values())
if total_desc > 50_000: warns.append(f"agent descriptions total {total_desc} chars; keep under the 15K-token budget")

print(f"Agents: {len(agents)}  Skills: {len(skills)}  Agent description chars: {total_desc}")
for w in warns: print("WARN ", w)
for e in errors: print("ERROR", e)
print("OK" if not errors else f"{len(errors)} error(s)")
sys.exit(1 if errors else 0)
