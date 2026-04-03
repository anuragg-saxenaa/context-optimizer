import { createHash } from 'crypto';

export interface DedupEntry {
  hash: string;
  content: string;
  turnIndex: number;
  modified: boolean;
}

export class Deduplicator {
  private seen = new Map<string, DedupEntry>();
  private turnCount = 0;

  /**
   * Call at the start of each new agent turn.
   */
  newTurn(): void {
    this.turnCount++;
  }

  /**
   * Returns the deduped content (or null if unchanged since last seen).
   */
  process(content: string, filePath?: string): string | null {
    const hash = this.hash(content);
    const key = filePath || hash;

    const existing = this.seen.get(key);
    if (existing && existing.hash === hash) {
      return null; // unchanged — skip re-embedding
    }

    this.seen.set(key, { hash, content, turnIndex: this.turnCount, modified: false });
    return content;
  }

  /**
   * Mark a file as modified (forces re-inclusion next time).
   */
  markModified(filePath: string, content: string): void {
    const hash = this.hash(content);
    this.seen.set(filePath, { hash, content, turnIndex: this.turnCount, modified: true });
  }

  private hash(content: string): string {
    return createHash('sha256').update(content).digest('hex').slice(0, 16);
  }

  stats(): { totalEntries: number; dedupHits: number } {
    const dedupHits = [...this.seen.values()].filter(e => e.turnIndex < this.turnCount && !e.modified).length;
    return { totalEntries: this.seen.size, dedupHits };
  }
}
