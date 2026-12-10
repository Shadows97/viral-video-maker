/** Freine les essais de mot de passe : 5 échecs par adresse sur 15 minutes. */
export class LoginThrottle {
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 15 * 60 * 1000,
  ) {}

  private recent(client: string, now: number): number[] {
    const list = (this.failures.get(client) || []).filter((at) => now - at < this.windowMs);
    if (list.length > 0) this.failures.set(client, list);
    else this.failures.delete(client);
    return list;
  }

  isBlocked(client: string, now = Date.now()): boolean {
    return this.recent(client, now).length >= this.maxFailures;
  }

  recordFailure(client: string, now = Date.now()): void {
    this.failures.set(client, [...this.recent(client, now), now]);
  }

  reset(client: string): void {
    this.failures.delete(client);
  }
}
