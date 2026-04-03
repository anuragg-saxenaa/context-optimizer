# context-optimizer

> CLI proxy that compresses tool responses and deduplicates context for AI coding agents.

## The Problem

AI coding agents burn 40-80% of their context window on bloated tool responses, duplicate file reads, and verbose diffs — before any useful generation even starts.

## What It Does

- **Lossless compression**: Strips redundant JSON keys, normalizes whitespace, condenses error stacks, replaces verbose unified diffs with concise change descriptors
- **Turn deduplication**: Tracks which files were read each turn; skips re-embedding unchanged content
- **Context chunking**: Groups messages by token thresholds with recency prioritization
- **JSONL audit**: Logs compression ratio, token savings, and optimization suggestions per request

## Install

```bash
npm install -g context-optimizer
```

## Usage

### Start the proxy (recommended use)

```bash
context-optimizer proxy \
  --upstream https://api.openai.com/v1/chat/completions \
  --port 8080
```

Then configure your AI agent to use `http://localhost:8080` as its API endpoint.

### One-shot compression

```bash
context-optimizer compress input.json
```

### Audit log summary

```bash
context-optimizer audit --last 50
```

### Context chunking preview

```bash
context-optimizer chunk session.json --max-tokens 6000
```

## Architecture

```
Agent → context-optimizer (port 8080) → [compress + dedup] → Model API
                    ↓
             ~/.context-optimizer/audit.jsonl
```

## Audit Fields

Each JSONL entry records:
- `timestamp` — ISO 8601
- `originalTokens` / `compressedTokens` — before/after token counts
- `savingsRatio` — percentage saved
- `dedupHits` — number of dedup skips
- `compressionOps` — list of operations applied

## Complements

- **[agent-xray](https://github.com/anuragg-saxenaa/agent-xray)** — measures what you're burning
- **context-optimizer** — prevents the burn

## License

MIT
