import { describe, test, expect } from "bun:test";
import { MUSIC_LIMIT, canManageMusic, shuffledCycle, nextInCycle } from "./music";

describe("Música: reglas", () => {
  test("máximo cinco espacios", () => expect(MUSIC_LIMIT).toBe(5));
  test("Administrador puede gestionar", () => expect(canManageMusic("administrador")).toBe(true));
  test("Dueño puede gestionar", () => expect(canManageMusic("dueno")).toBe(true));
  test("ningún otro rango puede gestionar", () => {
    for (const slug of [undefined, "usuario", "soporte", "moderador"]) expect(canManageMusic(slug)).toBe(false);
  });
  test("aleatorio independiente del orden de subida", () => {
    expect(shuffledCycle([1,2,3,4,5], () => 0)).toEqual([2,3,4,5,1]);
  });
  for (const size of [0,1,2,3,4,5]) test(`ciclo de ${size} sin repetir y sin reiniciar`, () => {
    const original = Array.from({ length: size }, (_, i) => i + 1);
    const queue = shuffledCycle(original);
    const heard = Array.from({ length: size }, () => nextInCycle(queue));
    expect(heard.sort()).toEqual(original);
    expect(nextInCycle(queue)).toBeNull();
    expect(nextInCycle(queue)).toBeNull();
  });
});