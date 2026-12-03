export type CabinetRole = "teacher" | "student";

export function routeRole(path: string): CabinetRole | undefined {
  if (path === "/teacher") return "teacher";
  if (path === "/work" || path === "/profile") return "student";
}

export function cabinetRole(path: string, selected: CabinetRole | undefined, hasTeacher: boolean): CabinetRole {
  return routeRole(path) ?? selected ?? (hasTeacher ? "teacher" : "student");
}

export const cabinetStorage = {
  profiles: "chemistry.school.profiles.v1",
  teacher: "chemistry.school.teacher.v1",
  tabRole: "chemistry.school.tab-role.v1",
  tabStudent: "chemistry.school.tab-student.v1",
} as const;
