# SPEC.md — context-optimizer

## 1. Concept & Vision

CLI proxy sitting between AI coding agents (Claude Code, Cursor, Windsurf) and the model API. Applies lossless compression to tool responses before they hit the context window — strips redundant JSON keys, normalizes whitespace, converts verbose error stacks to semantic summaries, replaces raw file diffs with concise change descriptors. Implements deduplication across conversation turns. Outputs JSONL audit of compression ratio achieved, token savings per request, and optimization recommendations.

## 2. Design Language

- **Aesthetic**: Terminal-first, developer-focused. Clean monospace output with color-coded compression stats.
- **Colors**: Green = compressed/saved, Cyan = dedup hit, Yellow = normalized, Blue = info, Red = warning
- **Typography**: CLI output only, monospace
- **Motion**: Instant — compression happens inline on each proxy request

## 3. Architecture

```
Agent → context-optimizer (proxy) → [compress + dedup] → Model API
                    ↓
             JSONL audit log (~/.context-optimizer/audit.jsonl)
```

## 4. Features & Interactions

### Core Features

- **LLM proxy mode**: Acts as local proxy server (default port 8080), intercepts API requests/responses
- **Tool response compression**: Strips redundant JSON keys, normalizes whitespace, truncates verbose error stacks to semantic summaries
- **Diff condensation**: Replaces raw unified diffs with concise change descriptors (e.g., "src/auth.ts: +23 -8 lines")
- **Turn deduplication**: Tracks file reads per conversation turn; skips re-embedding unchanged file content in subsequent turns
- **Context chunking**: Groups content by token thresholds, prioritizes recent/relevant context
- **JSONL audit**: Logs compression ratio, token savings, optimization suggestions per request

### CLI Commands

- `proxy` — Start the proxy server (default port 8080)
- `compress` — One-shot compression of a JSON payload
- `audit` — Read and summarize audit log
- `stats` — Show aggregate compression statistics

## 5. Component Inventory

| Component | Responsibility |
|-----------|----------------|
| `cli.ts` | Commander.js CLI entry |
| `proxy-server.ts` | HTTP proxy intercepting model API calls |
| `compressor.ts` | Lossless compression: strip, normalize, summarize |
| `deduplicator.ts` | Turn-level content deduplication |
| `chunker.ts` | Token-threshold context chunking |
| `auditor.ts` | JSONL log writer/reader |
| `tokenizer.ts` | Char-to-token estimation |

## 6. Technical Approach

- **Language**: TypeScript (ESM)
- **HTTP proxy**: Built-in Node.js http module
- **Storage**: JSONL audit at `~/.context-optimizer/audit.jsonl`
- **Deduplication**: In-memory Map with conversation window tracking
- **Build**: TypeScript → `dist/`, entry `dist/cli.js`
- **Dependencies**: commander, zod, typescript

## 7. Pain Solved

> *"Stop losing 40-80% of your agent's context window to bloated tool responses"* — r/AI_Agents March 2026

Before: 70% of context window wasted on redundant tool output, duplicate file reads, verbose diffs
After: Lossless compression + dedup = 40-80% more effective context window, same information, half the tokens
