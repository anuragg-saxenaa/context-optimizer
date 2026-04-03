import { createServer, ServerRequest, ServerResponse } from 'http';
import { compressor, type CompressionResult } from './compressor.js';
import { Deduplicator } from './deduplicator.js';
import { Auditor } from './auditor.js';
import { randomUUID } from 'crypto';

export interface ProxyConfig {
  port: number;
  upstreamUrl: string;
  auditor: Auditor;
}

export class ProxyServer {
  private dedup = new Deduplicator();

  constructor(private config: ProxyConfig) {}

  start(): void {
    const server = createServer((req: ServerRequest, res: ServerResponse) => {
      // Only intercept POST requests (API calls)
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        });
        res.end();
        return;
      }

      if (req.method !== 'POST') {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const json = JSON.parse(body);
          const result = this.processPayload(json);
          this.config.auditor.log({
            requestId: randomUUID(),
            originalTokens: result.originalTokens,
            compressedTokens: result.compressedTokens,
            savingsRatio: result.savingsRatio,
            dedupHits: this.dedup.stats().dedupHits,
            compressionOps: result.operations,
            messageCount: Array.isArray(json.messages) ? json.messages.length : 0,
          });

          // Forward compressed payload upstream
          const postData = JSON.stringify(json);
          const url = new URL(this.config.upstreamUrl);
          const proxyReq = this.upstreamRequest(url, postData, res);
          proxyReq.write(postData);
        } catch (err) {
          res.writeHead(400);
          res.end('Invalid JSON');
        }
      });
    });

    server.listen(this.config.port, () => {
      console.log(`[context-optimizer] Proxy running on http://localhost:${this.config.port}`);
      console.log(`[context-optimizer] Forwarding to ${this.config.upstreamUrl}`);
    });
  }

  private processPayload(json: Record<string, unknown>): CompressionResult {
    this.dedup.newTurn();

    const messages = json.messages as { role: string; content: string }[] | undefined;
    if (!Array.isArray(messages)) {
      return { original: '', compressed: '', originalTokens: 0, compressedTokens: 0, savingsRatio: 0, operations: [] };
    }

    const compressedMessages = messages.map(msg => {
      const content = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
      const result = this.compressAndDedup(content);
      return { ...msg, content: result };
    });

    json.messages = compressedMessages;

    const originalTokens = messages.reduce((s, m) => {
      const c = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
      return s + Math.ceil(c.length / 4);
    }, 0);
    const compressedTokens = compressedMessages.reduce((s, m) => {
      const c = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
      return s + Math.ceil(c.length / 4);
    }, 0);

    return {
      original: JSON.stringify(messages),
      compressed: JSON.stringify(compressedMessages),
      originalTokens,
      compressedTokens,
      savingsRatio: originalTokens > 0 ? (originalTokens - compressedTokens) / originalTokens : 0,
      operations: ['proxy_compression'],
    };
  }

  private compressAndDedup(content: string): string {
    const deduped = this.dedup.process(content);
    if (deduped === null) return '[see prior turn — unchanged]';
    const result = compressor(deduped);
    return result.compressed;
  }

  private upstreamRequest(url: URL, body: string, res: ServerResponse): ReturnType<typeof import('http').request> {
    const options = {
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };

    const protocol = url.protocol === 'https:' ? import('https') : import('http');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (protocol as any).request(options, (upstreamRes: { pipe: (r: ServerResponse) => void }) => {
      upstreamRes.pipe(res);
    });
  }
}

function compressor(text: string): CompressionResult {
  // Lazy import to avoid circular deps
  const mod = require('./compressor.js');
  return mod.compress(text);
}
