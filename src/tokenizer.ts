/**
 * Simple character-based token estimator.
 * Conservative UTF-8 estimate: ~4 chars per token for English text.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function estimateMessagesTokens(messages: { role: string; content: string }[]): number {
  return messages.reduce((sum, m) => sum + estimateTokens(`${m.role}: ${m.content}`), 0);
}
