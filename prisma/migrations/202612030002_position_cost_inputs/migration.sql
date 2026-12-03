ALTER TABLE "Position" ADD COLUMN "annualSalary" DECIMAL(16,2), ADD COLUMN "benefitsRate" DECIMAL(7,4);
ALTER TABLE "Position" ADD CONSTRAINT "Position_salary_inputs" CHECK (("annualSalary" IS NULL OR "annualSalary" >= 0) AND ("benefitsRate" IS NULL OR "benefitsRate" BETWEEN 0 AND 3));
