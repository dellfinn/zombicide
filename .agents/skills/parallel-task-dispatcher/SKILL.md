---
name: parallel-task-dispatcher
description: Split a large engineering task into independent, substantial parallel workstreams with disjoint file ownership, self-contained Markdown specs, and optional automated dispatch via ~/bin/gemini-dispatch. Use when the user asks to parallelize work across multiple Gemini agents, divide a big refactor or feature into independent subtasks, generate task plans for concurrent execution, or dispatch parallel tasks with gemini-dispatch.
allowed-tools: client
---
# parallel-task-dispatcher

Break a large, complex task into independent workstreams that separate Gemini agents can execute concurrently without merge conflicts, and optionally launch them simultaneously with `/Users/macbookair/bin/gemini-dispatch`.

## Hard Platform Limit: Maximum 15 Concurrent Sessions

Gemini Desktop enforces a **hard limit of 15 concurrent Task sessions** at once, and `gemini-dispatch`'s `--limit N` flag **slices the total number of prompts dispatched** (it does **not** act as a concurrency queue).

- **NEVER generate a prompt file with `> 15` prompts paired with `--limit 15`** — doing so silently stops after the first 15 prompts and leaves the remaining work unexecuted.
- **For normal engineering tasks:** target **2 to 5** substantial workstreams (always `<= 15`).
- **For large batch/review jobs with `> 15` logical batches:** keep small, atomic per-batch input/output files (e.g., `batch_001_input.json` -> `batch_001_output.json`), **but pack all batches evenly into at most 15 worker prompts** in the `prompts_*.md` file. Each worker processes its assigned 2–N batch files sequentially, writing and validating each batch's individual output file before moving to the next. That guarantees 100% of the workload finishes in a single 15-session dispatch wave.

## When to Use

- The user wants to parallelize a large refactor, migration, or multi-layer feature across multiple Gemini agents.
- The user asks to split a big problem into independent subtasks or Markdown plans for other agents to pick up.
- The user mentions `gemini-dispatch`, `gemini dispatcher`, or running multiple Gemini Task sessions concurrently on a repository.

## Steps

### 1. Audit Dependencies and Design Workstreams

Inspect the codebase first (files, schemas, queries, modules, tests) before dividing the work. Never guess file paths or symbol names.

- Target **2 to 5 substantial blocks** for engineering refactors/features, or **at most 15 worker prompts** for large batch-processing jobs. Avoid micro-tasks that are faster to run sequentially.
- Partition by **strictly disjoint file ownership**. If two workstreams touch the same file, reassign that file to a single owner and expose the boundary through a shared contract instead.
- Reserve sequential shared resources upfront (for example: database migration numbers `000052`, `000053`, `000054`, route prefixes, or generated artifact names) so parallel agents never collide.

### 2. Define the Shared Interface Contract

Write one identical "Shared Contract" section included in every task plan so each agent knows the exact names, schemas, endpoints, and types created by sibling agents:

- Exact migration numbers and table/column/index names owned by each agent.
- Exact API/type contracts crossing boundaries.
- Shared generated files (such as `sqlcgen`, `build_runner`, lockfiles) that must be regenerated once after merging all workstreams.

### 3. Write Self-Contained Task Plans

Create one Markdown file per workstream in the repository root (or user-requested directory), named `TASK_<TOPIC>_01_<SCOPE>.md`, `TASK_<TOPIC>_02_<SCOPE>.md`, etc. (For large batch-review jobs, reference the exact per-batch JSON input/output files assigned to each worker.)

Every task file must include:

- **Context:** Project rules (reference `AGENTS.md` if present), MCPs to use, unrelated uncommitted files to leave untouched, and why the work exists.
- **Shared Contract:** The exact cross-agent contract from Step 2.
- **Exclusive File Ownership:** Explicit "Allowed to edit/create" list and explicit "Do NOT touch" list.
- **Detailed Requirements:** Concrete, verified file paths, tables, functions, edge cases, and compatibility rules.
- **Verification Steps:** Exact build, lint, static analysis, and test commands the agent must pass.

### 4. Generate the `gemini-dispatch` Prompt File

Create a companion file `prompts_<topic>.md` in the repository root (or `/tmp/prompts_<topic>.md`) formatted strictly for `/Users/macbookair/bin/gemini-dispatch`, containing **at most 15 prompts total** so every prompt can run in one wave without truncation.

`gemini-dispatch` parses prompts using this exact pattern (level-3 heading + **four-backtick** `markdown` fence):

```markdown
### Task 01 - Short Descriptive Title

````markdown
Leia o AGENTS.md e execute integralmente a task descrita em TASK_<TOPIC>_01_<SCOPE>.md no root do repositorio. Use os MCPs disponiveis, respeite estritamente o escopo de arquivos do Agente 1 para nao conflitar com os demais agentes, adicione testes de regressao e valide tudo ao final.
````
```

Keep each dispatched prompt concise and self-contained, pointing the agent to its dedicated `TASK_*.md` file (or its assigned subset of `batch_NNN_input.json` / `batch_NNN_output.json` files).

### 5. Validate and Dispatch via `gemini-dispatch`

Run `/Users/macbookair/bin/gemini-dispatch` via the `desktop-commander` MCP (so macOS `osascript` and `CoreGraphics` GUI automation execute in the user's desktop session):

1. Always validate parsing first with `--dry-run`:

```bash
/Users/macbookair/bin/gemini-dispatch <prompt_file> --folder <repo_folder_name> --dry-run
```

2. Verify stdout reports `Selecionados: N de N` where `N <= 15` and `N` matches **100%** of the workstreams/workers created (never partial like `15 de 56`).
3. If the user asked to dispatch immediately, run without `--dry-run` (passing `--folder <repo_folder_name>` and `--model Hydrogen` or `--model Neon` if specified). If the user did not ask to dispatch yet, present the created files and the exact command ready to run.

Available `gemini-dispatch` flags:

- `--folder <name>`: Folder name in Gemini desktop app (e.g., `kiwimanga_frontend`).
- `--model <Hydrogen|Neon>`: Target model selector.
- `--batch <text>`: Filter prompts whose `###` title contains `<text>`.
- `--start <N>` / `--limit <N>`: Slice prompt range (1-based) — **note:** `--limit` truncates the number of dispatched prompts; it is NOT a concurrency throttle.
- `--no-task-mode`: Keep Chat mode instead of switching to Task mode.
- `--dry-run`: Parse and preview without sending.

## Gotchas

- **15-session hard cap & `--limit` trap:** Gemini Desktop cannot run more than 15 sessions concurrently, and `--limit 15` only dispatches prompts 1..15 (ignoring 16+). Always pack `>15` batches into `<=15` sequential-batch workers so 100% of the work runs in one pass.
- **Four backticks are mandatory:** `gemini-dispatch` uses regex `^###\s+(?P<title>.+?)\n+````markdown\n(?P<body>.*?)\n```` `. Using 3 backticks causes `Nenhum prompt encontrado.`
- **GUI focus during live dispatch:** `gemini-dispatch` activates the Gemini macOS app and sends mouse clicks and `Cmd+V` / Enter keystrokes. Warn the user not to move the mouse or type while dispatch is running (usually 2 to 3 seconds per prompt).
- **Post-merge codegen:** Do not have two agents fight over shared generated files (e.g., `models.go`, `querier.go`). Instruct agents to validate their own scope and remind the user to run global codegen and full tests once after merging.
- **Do not over-split:** If a task has tight coupling across almost every file, keep it as 1 or 2 clean waves instead of forcing 3+ artificial parallel tasks.
