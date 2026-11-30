import { test, expect } from "bun:test";
import { staffApplicationsOpen } from "./community-content";

test("La estructura de postulación no acepta solicitudes todavía", () => {
  expect(staffApplicationsOpen).toBe(false);
});