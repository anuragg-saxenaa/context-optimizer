import { estimateTokens } from './tokenizer.js';

export interface Chunk {
  index: number;
  content: string;
  tokens: number;
  priority: 'high' | 'medium' | 'low';
}

/**
 * Chunks context by token thresholds, prioritizing recent/relevant content.
 */
export class Chunker {
  constructor(
    private maxTokens: number = 8000,
    private recentBias: number = 1.5
  ) {}

  /**
   * Split messages into chunks respecting token limit.
   * Recent messages get priority boost (multiplied by recentBias).
   */
  chunk(messages: { role: string; content: string; timestamp?: number }[]): Chunk[] {
    const chunks: Chunk[] = [];
    let current = '';
    let currentTokens = 0;
    let index = 0;

    // Sort by recency — assume later messages are more recent
    const sorted = [...messages].reverse();

    for (const msg of sorted) {
      const msgTokens = estimateTokens(`${msg.role}: ${msg.content}`);

      if (currentTokens + msgTokens > this.maxTokens && current.length > 0) {
        chunks.push({ index: index++, content: current.trim(), tokens: currentTokens, priority: 'medium' });
        current = '';
        currentTokens = 0;
      }

      current += `${msg.role}: ${msg.content}\n\n`;
      currentTokens += msgTokens;
    }

    if (current.trim().length > 0) {
      chunks.push({ index: index, content: current.trim(), tokens: currentTokens, priority: 'high' });
    }

    return chunks;
  }

  /**
   * Estimate how much of the context budget is used.
   */
  utilization(messages: { role: string; content: string }[]): number {
    const total = messages.reduce((sum, m) => sum + estimateTokens(`${m.role}: ${m.content}`), 0);
    return Math.min(total / this.maxTokens, 1.0);
  }
}
