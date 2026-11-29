import { describe, expect, test } from "bun:test";
import { homeStatus } from "./home-status";
import type { MtaServerStatus } from "./mtaApi";

function status(online: boolean, is_open: boolean, players_online: number, max_players: number) {
  return { online, is_open, players_online, max_players } as MtaServerStatus;
}

describe("Inicio: estado y ocupación", () => {
  test("online no depende de estar abierto", () => {
    expect(homeStatus(status(true, false, 0, 150)).online).toBe(true);
    expect(homeStatus(status(true, false, 0, 150)).open).toBe(false);
  });
  test("online y abierto se muestran por separado", () => {
    expect(homeStatus(status(true, true, 0, 150))).toMatchObject({ online: true, open: true });
  });
  test("offline no depende de estar abierto", () => {
    expect(homeStatus(status(false, true, 0, 150)).online).toBe(false);
  });
  test("0 de 150 equivale al 0%", () => {
    expect(homeStatus(status(true, true, 0, 150)).percentage).toBe(0);
  });
  test("75 de 150 equivale al 50%", () => {
    expect(homeStatus(status(true, true, 75, 150)).percentage).toBe(50);
  });
  test("150 de 150 equivale al 100%", () => {
    expect(homeStatus(status(true, true, 150, 150)).percentage).toBe(100);
  });
  test("la barra nunca supera 100%", () => {
    expect(homeStatus(status(true, true, 170, 150)).percentage).toBe(100);
  });
  test("sin capacidad no divide por cero", () => {
    expect(homeStatus(status(true, true, 5, 0)).percentage).toBe(0);
  });
});