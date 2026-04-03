#!/usr/bin/env node
import { Command } from 'commander';
import { compress } from './compressor.js';
import { Auditor } from './auditor.js';
import { ProxyServer } from './proxy-server.js';
import { Chunker } from './chunker.js';
import { readFileSync } from 'fs';

const program = new Command();

program
  .name('context-optimizer')
  .description('CLI proxy that compresses tool responses and deduplicates context for AI coding agents')
  .version('0.1.0');

program
  .command('proxy')
  .description('Start the context-optimizing proxy server')
  .requiredOption('-u, --upstream <url>', 'Upstream model API URL (e.g., https://api.openai.com/v1/chat/completions)')
  .option('-p, --port <port>', 'Proxy listen port', '8080')
  .action(async (opts) => {
    const auditor = new Auditor();
    const server = new ProxyServer({
      port: parseInt(opts.port),
      upstreamUrl: opts.upstream,
      auditor,
    });
    server.start();
  });

program
  .command('compress')
  .description('One-shot compression of a JSON payload')
  .argument('<file>', 'JSON file to compress (use - for stdin)')
  .action((file) => {
    const input = file === '-' ? readFileSync(0, 'utf-8') : readFileSync(file, 'utf-8');
    const json = JSON.parse(input);
    const text = typeof json === 'string' ? json : JSON.stringify(json);
    const result = compress(text);
    console.log('=== Compression Result ===');
    console.log(`Original tokens: ${result.originalTokens}`);
    console.log(`Compressed tokens: ${result.compressedTokens}`);
    console.log(`Savings: ${(result.savingsRatio * 100).toFixed(1)}%`);
    console.log(`Operations: ${result.operations.join(', ') || 'none'}`);
    console.log('\n--- Compressed Output ---');
    console.log(result.compressed);
  });

program
  .command('audit')
  .description('Summarize compression audit log')
  .option('-n, --last <n>', 'Show last N entries', '100')
  .action((opts) => {
    const auditor = new Auditor();
    const summary = auditor.summarize(parseInt(opts.last));
    console.log('=== context-optimizer Audit Summary ===');
    console.log(`Total requests: ${summary.totalRequests}`);
    console.log(`Avg savings ratio: ${(summary.avgSavingsRatio * 100).toFixed(1)}%`);
    console.log(`Total tokens original: ${summary.totalTokensOriginal}`);
    console.log(`Total tokens saved: ${summary.totalTokensSaved}`);
    if (summary.totalTokensOriginal > 0) {
      const pct = (summary.totalTokensSaved / summary.totalTokensOriginal * 100).toFixed(1);
      console.log(`Overall reduction: ${pct}%`);
    }
  });

program
  .command('stats')
  .description('Show aggregate statistics across all sessions')
  .action(() => {
    const auditor = new Auditor();
    const summary = auditor.summarize();
    const entries = auditor.readAll().slice(-20);
    console.log('=== context-optimizer Stats ===');
    console.log(`Total requests: ${summary.totalRequests}`);
    console.log(`Avg compression ratio: ${(summary.avgSavingsRatio * 100).toFixed(1)}%`);
    console.log(`Total tokens saved: ${summary.totalTokensSaved}`);
    console.log('\n--- Recent Requests ---');
    for (const e of entries.reverse()) {
      console.log(`  ${e.timestamp} | ${(e.savingsRatio * 100).toFixed(0)}% saved | ${e.originalTokens}t → ${e.compressedTokens}t | ${e.compressionOps.join(', ')}`);
    }
  });

program
  .command('chunk')
  .description('Show how context would be chunked by token threshold')
  .argument('<file>', 'JSON file with messages array')
  .option('--max-tokens <n>', 'Max tokens per chunk', '8000')
  .action((file, opts) => {
    const input = readFileSync(file, 'utf-8');
    const json = JSON.parse(input);
    const messages: { role: string; content: string }[] = json.messages || json;
    const chunker = new Chunker(parseInt(opts.maxTokens));
    const chunks = chunker.chunk(messages);
    console.log(`=== Chunker Output (max ${opts.maxTokens} tokens/chunk) ===`);
    console.log(`Total chunks: ${chunks.length}`);
    for (const c of chunks) {
      console.log(`\n--- Chunk ${c.index} [${c.tokens}t, ${c.priority}] ---`);
      console.log(c.content.slice(0, 500) + (c.content.length > 500 ? '...' : ''));
    }
    const util = chunker.utilization(messages);
    console.log(`\nContext utilization: ${(util * 100).toFixed(1)}%`);
  });

program.parse();
