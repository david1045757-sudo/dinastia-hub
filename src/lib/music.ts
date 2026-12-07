export const MUSIC_LIMIT = 5;
export function canManageMusic(slug?: string) {
  return slug === "administrador" || slug === "dueno";
}
export function shuffledCycle<T>(tracks: readonly T[], random = Math.random): T[] {
  const result = [...tracks];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i]; const b = result[j];
    if (a !== undefined && b !== undefined) { result[i] = b; result[j] = a; }
  }
  return result;
}
export function nextInCycle<T>(queue: T[]): T | null {
  return queue.shift() ?? null;
}