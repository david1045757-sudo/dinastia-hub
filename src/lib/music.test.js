import { describe, test, expect } from "bun:test";
import { MUSIC_LIMIT, canManageMusic, shuffledCycle, nextInCycle, prepareMusicCycle } from "./music";

describe("Música: reglas", () => {
  test("prepara al entrar y reutiliza el mismo orden sin repetir ni recargar", async () => {
    let reads = 0;
    const prepare = prepareMusicCycle(async () => { reads++; return [1, 2, 3]; }, () => 0);
    const arrival = prepare();
    expect(reads).toBe(1);
    expect(prepare()).toBe(arrival);
    const queue = await arrival;
    expect(queue).toEqual([2, 3, 1]);
    expect(nextInCycle(queue)).toBe(2);
    expect(await prepare()).toBe(queue);
    expect(nextInCycle(queue)).toBe(3);
    expect(nextInCycle(queue)).toBe(1);
    expect(nextInCycle(await prepare())).toBeNull();
    expect(reads).toBe(1);
  });
  test("una carga fallida permite reintentar la preparación", async () => {
    let reads = 0;
    const prepare = prepareMusicCycle(async () => {
      if (++reads === 1) throw new Error("sin conexión");
      return [1];
    });
    await expect(prepare()).rejects.toThrow("sin conexión");
    expect(await prepare()).toEqual([1]);
    expect(reads).toBe(2);
  });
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