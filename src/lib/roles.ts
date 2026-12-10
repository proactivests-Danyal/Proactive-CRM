export type Role = "admin" | "estimator" | "project_manager" | "technician";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  estimator: "Estimator",
  project_manager: "Project manager",
  technician: "Technician",
};

export function homeFor(role: Role): string {
  return role === "technician" ? "/field/tickets" : "/dashboard";
}

/** Page-level access. The database (RLS) is the real gate; this keeps people out of screens that would show nothing. */
export function canAccess(role: Role, path: string): boolean {
  if (path.startsWith("/account")) return true;   // everyone can change their own password
  if (path.startsWith("/field")) return role === "technician";
  if (role === "technician") return false;
  if (path.startsWith("/admin")) return role === "admin";
  return true;
}

export const canEditDeals = (r: Role) => r === "admin" || r === "estimator";
export const canDispatch = (r: Role) => r === "admin" || r === "project_manager";
export const canSeeMoney = (r: Role) => r === "admin" || r === "estimator";
