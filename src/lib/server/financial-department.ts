import "server-only";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import {
  financialDepartmentConfiguration,
  type FinancialDepartment,
} from "@/lib/domain/financial-department";
import { HttpError } from "./errors";
export async function loadFinancialDepartment(
  tx: Prisma.TransactionClient = db(),
): Promise<FinancialDepartment> {
  const settings = await tx.applicationSettings.findUnique({
    where: { id: "application" },
    select: { financialDepartment: true },
  });
  return financialDepartmentConfiguration(settings?.financialDepartment);
}
export function financialDepartmentForWrite(
  id: string | null | undefined,
  department: FinancialDepartment,
): string {
  if (id && id !== department.id)
    throw new HttpError(400, "Select the configured financial department");
  return department.id;
}
