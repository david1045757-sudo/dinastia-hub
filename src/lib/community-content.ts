export interface CommunityRule {
  id: string;
  title: string;
  body: string;
}

export const regulationSections: { id: string; title: string; rules: CommunityRule[] }[] = [
  { id: "general", title: "Normativa general", rules: [] },
  { id: "roleplay", title: "Normativa de roleplay", rules: [] },
  { id: "facciones", title: "Normativa de facciones", rules: [] },
  { id: "staff", title: "Normativa del staff", rules: [] },
];

// Scaffold only: no submission service or acceptance policy has been defined.
export const staffApplicationsOpen = false;

export const staffApplicationSections = [
  { id: "identidad", title: "Identidad", fields: [
    { id: "personaje", label: "Nombre del personaje e ID", kind: "text" },
    { id: "discord", label: "Usuario de Discord", kind: "text" },
  ] },
  { id: "trayectoria", title: "Experiencia y disponibilidad", fields: [
    { id: "experiencia", label: "Experiencia en roleplay y equipos de staff", kind: "textarea" },
    { id: "disponibilidad", label: "Horario disponible y zona horaria", kind: "text" },
  ] },
  { id: "motivacion", title: "Motivación", fields: [
    { id: "motivacion", label: "¿Por qué quieres formar parte del staff?", kind: "textarea" },
  ] },
] as const;