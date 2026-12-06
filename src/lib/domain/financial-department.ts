import { z } from "zod";

/** Financial configuration is independent of Workforce's OrganizationalFunction teams. */
export const defaultFinancialDepartment = {
  id: "it-security",
  name: "IT Security",
} as const;
export const financialDepartmentSchema = z
  .object({
    id: z.literal(defaultFinancialDepartment.id),
    name: z.literal(defaultFinancialDepartment.name),
  })
  .strict();
export type FinancialDepartment = z.infer<typeof financialDepartmentSchema>;
export function financialDepartmentConfiguration(
  value: unknown,
): FinancialDepartment {
  return financialDepartmentSchema.parse(value ?? defaultFinancialDepartment);
}
export function financialDepartmentLabel(
  id: string | null | undefined,
  department?: FinancialDepartment,
): string {
  return id && department?.id === id ? department.name : "Not recorded";
}
