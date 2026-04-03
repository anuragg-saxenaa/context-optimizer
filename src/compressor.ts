import { estimateTokens } from './tokenizer.js';

export interface CompressionResult {
  original: string;
  compressed: string;
  originalTokens: number;
  compressedTokens: number;
  savingsRatio: number;
  operations: string[];
}

/**
 * Applies lossless (or near-lossless) compression to tool response text.
 */
export function compress(text: string): CompressionResult {
  const originalTokens = estimateTokens(text);
  const operations: string[] = [];
  let result = text;

  // 1. Strip redundant JSON keys (e.g., __typename, id fields that are noise)
  const before = result;
  result = result.replace(/"__typename"\s*:\s*"[^"]*"\s*,?\s*/g, '');
  result = result.replace(/"(id|uid|guid|version)"\s*:\s*(["{][^}]+[}"]|"[^"]*")\s*,?\s*(?="[\w"]+\s*:)/g, '');
  if (result !== before) operations.push('strip_meta_fields');

  // 2. Normalize whitespace
  before = result;
  result = result.replace(/\n\s*\n\s*\n+/g, '\n\n').replace(/[ \t]+/g, ' ').trim();
  if (result !== before) operations.push('normalize_whitespace');

  // 3. Condense verbose error stacks to semantic summaries
  before = result;
  result = result.replace(
    /((?:Error|TypeError|SyntaxError|RangeError)[^\n]*\n\s*at [^\n]*(?:\n\s*at [^\n]*){2,})/g,
    (match) => {
      const lines = match.split('\n');
      return `${lines[0]}\n  [stack trace: ${lines.length - 1} frames condensed]`;
    }
  );
  if (result !== before) operations.push('condense_error_stacks');

  // 4. Replace verbose file diffs with concise descriptors
  before = result;
  result = result.replace(
    /([+-]{3} [^\n]+\n[+-][^\n]+\n(?:[+-][^\n]*\n){3,})/g,
    (match) => {
      const lines = match.split('\n').filter(l => l.length > 0);
      const plus = lines.filter(l => l.startsWith('+')).length;
      const minus = lines.filter(l => l.startsWith('-')).length;
      return `[diff: ${plus} additions, ${minus} deletions]`;
    }
  );
  if (result !== before) operations.push('condense_diffs');

  // 5. Collapse repeated patterns in tool responses
  before = result;
  result = result.replace(/(["'][\w-]+["']\s*:\s*["'][^"']+["']\s*,\s*){5,}/g, (match) => {
    const items = match.split(',').filter(Boolean).slice(0, 3);
    return items.join(', ') + ` [+${match.split(',').length - 3} more]`;
  });
  if (result !== before) operations.push('collapse_repeated_entries');

  const compressedTokens = estimateTokens(result);
  const savingsRatio = originalTokens > 0 ? (originalTokens - compressedTokens) / originalTokens : 0;

  return {
    original: text,
    compressed: result,
    originalTokens,
    compressedTokens,
    savingsRatio,
    operations,
  };
}
