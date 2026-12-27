const toParts = (version: string): number[] =>
  version
    .trim()
    .split(/[.+-]/)
    .slice(0, 3)
    .map((part) => {
      const n = parseInt(part, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });

export function compareVersions(a: string, b: string): number {
  const pa = toParts(a);
  const pb = toParts(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function isUpdateRequired(current: string, minimum: string): boolean {
  return compareVersions(current, minimum) < 0;
}

export function isUpdateAvailable(current: string, latest: string): boolean {
  return compareVersions(current, latest) < 0;
}
