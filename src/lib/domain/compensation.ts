import { Prisma } from "../../generated/prisma/browser";
import { z } from "zod";

export const jobGradeInput = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_-]{0,19}$/),
    annualSalary: z.number().finite().min(0).max(1e10).multipleOf(0.01),
    sortOrder: z.number().int().min(0).max(10000),
  })
  .strict();
export type JobGradeView = z.infer<typeof jobGradeInput> & {
  revision: string;
  positionCount: number;
};

/** Round each annual line once, then sum the displayed lines. */
export function positionCompensation(
  salary: number | string,
  fte: number | string,
) {
  const base = new Prisma.Decimal(salary).times(fte);
  const annualSalary = base.toDecimalPlaces(2);
  const insurance = new Prisma.Decimal(9800).times(fte).toDecimalPlaces(2);
  const retirement = annualSalary.times("0.13").toDecimalPlaces(2);
  const fica = annualSalary.times("0.0765").toDecimalPlaces(2);
  return {
    annualSalary: annualSalary.toNumber(),
    insurance: insurance.toNumber(),
    retirement: retirement.toNumber(),
    fica: fica.toNumber(),
    annualCost: annualSalary
      .plus(insurance)
      .plus(retirement)
      .plus(fica)
      .toNumber(),
  };
}
