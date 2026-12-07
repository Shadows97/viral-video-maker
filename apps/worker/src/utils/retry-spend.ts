/** Coût des relances : tout sauf la première génération de chaque scène. */
export function retrySpendUsd(logs: Array<{ sceneId: string | null; costUsd: number }>): number {
  const seen = new Set<string>();
  let total = 0;
  for (const log of logs) {
    const key = log.sceneId || '';
    if (seen.has(key)) total += log.costUsd;
    else seen.add(key);
  }
  return total;
}
