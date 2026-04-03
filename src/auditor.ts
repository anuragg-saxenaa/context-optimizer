import { appendFileSync, readFileSync, existsSync } from 'fs';
import { mkdirSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

export interface AuditEntry {
  timestamp: string;
  requestId: string;
  originalTokens: number;
  compressedTokens: number;
  savingsRatio: number;
  dedupHits: number;
  compressionOps: string[];
  messageCount: number;
}

export class Auditor {
  private logPath: string;

  constructor(logDir?: string) {
    const dir = logDir || join(homedir(), '.context-optimizer');
    mkdirSync(dir, { recursive: true });
    this.logPath = join(dir, 'audit.jsonl');
  }

  log(entry: Omit<AuditEntry, 'timestamp'>): void {
    const full: AuditEntry = { timestamp: new Date().toISOString(), ...entry };
    appendFileSync(this.logPath, JSON.stringify(full) + '\n');
  }

  readAll(): AuditEntry[] {
    if (!existsSync(this.logPath)) return [];
    const raw = readFileSync(this.logPath, 'utf-8');
    return raw.split('\n').filter(Boolean).map(l => JSON.parse(l) as AuditEntry);
  }

  summarize(lastN?: number): {
    totalRequests: number;
    avgSavingsRatio: number;
    totalTokensSaved: number;
    totalTokensOriginal: number;
  } {
    const entries = this.readAll().slice(-(lastN ?? 1000));
    if (entries.length === 0) return { totalRequests: 0, avgSavingsRatio: 0, totalTokensSaved: 0, totalTokensOriginal: 0 };
    const avgSavingsRatio = entries.reduce((s, e) => s + e.savingsRatio, 0) / entries.length;
    const totalTokensOriginal = entries.reduce((s, e) => s + e.originalTokens, 0);
    const totalTokensSaved = entries.reduce((s, e) => s + (e.originalTokens - e.compressedTokens), 0);
    return { totalRequests: entries.length, avgSavingsRatio, totalTokensSaved, totalTokensOriginal };
  }
}
