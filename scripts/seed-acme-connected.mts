import { database } from "./database";
import { legacyCapabilityCodes } from "../src/lib/domain/legacy-capability-codes";
import { acmeCases, acmeObjectives, acmeTechnologies } from "./acme-content";
import {
  assessmentValues,
  productiveHours,
} from "../src/lib/domain/workforce-assessment";
import { captureDataset } from "../src/lib/server/capture";
import { cycleSummary } from "../src/lib/domain/cycle-summary";
import { Prisma } from "../src/generated/prisma/client";
const client = database();
const id = (kind: string, key: string) => `acme-${kind}-${key}`;
try {
  const result = await client.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 7)`;
      const done = await tx.changeEvent.findFirst({
        where: {
          action: "acme.connected.imported",
          entityType: "PlanningCycle",
        },
      });
      const imported = await tx.changeEvent.findFirst({
        where: {
          entityType: "WorkforceAssessment",
          action: "assessment.imported",
        },
        orderBy: { createdAt: "asc" },
      });
      if (!imported) throw Error("Import the revised workforce source first");
      const source = await tx.workforceAssessment.findUniqueOrThrow({
        where: { id: imported.entityId },
      });
      const v = assessmentValues.parse(source.values);
      if (done) {
        if (
          !(await tx.changeEvent.findFirst({
            where: { action: "acme.option-links.corrected" },
          }))
        ) {
          let corrected = 0;
          for (const key of Object.keys(acmeCases))
            if (
              !(await tx.changeEvent.count({
                where: {
                  entityId: id("initiative", key),
                  action: "initiative.updated",
                },
              }))
            ) {
              await tx.initiative.update({
                where: { id: id("initiative", key) },
                data: {
                  technologies: {
                    disconnect: [
                      "varonis",
                      "cloudplatform",
                      "prompt",
                      "airs",
                    ].map((key) => ({ id: id("technology", key) })),
                  },
                },
              });
              corrected++;
            }
          await tx.changeEvent.create({
            data: {
              entityType: "PlanningCycle",
              entityId: done.entityId,
              action: "acme.option-links.corrected",
              details: {
                initiatives: corrected,
                notes:
                  "Unselected technology options remain linked to responsibilities; they are not mandatory initiative dependencies. Edited initiatives preserved.",
              },
            },
          });
        }
        let linked = 0;
        for (const r of v.roles.filter(
          (r) => r.incremental_annual_salary !== null,
        )) {
          const positions = await tx.position.findMany({
            where: { id: { startsWith: id("position", `${r.id}-`) } },
          });
          for (const p of positions) {
            const expected = new Prisma.Decimal(r.incremental_annual_salary!)
              .times(p.fte)
              .times(
                new Prisma.Decimal(1).plus(v.budget.incremental_benefits_rate),
              );
            if (
              p.annualSalary === null &&
              p.benefitsRate === null &&
              p.annualCost?.equals(expected) &&
              !(await tx.changeEvent.count({
                where: { entityId: p.id, action: "position.updated" },
              }))
            ) {
              await tx.position.update({
                where: { id: p.id },
                data: {
                  annualSalary: r.incremental_annual_salary,
                  benefitsRate: v.budget.incremental_benefits_rate,
                },
              });
              linked++;
            }
          }
        }
        if (linked)
          await tx.changeEvent.create({
            data: {
              entityType: "PlanningCycle",
              entityId: done.entityId,
              action: "acme.salary-inputs.linked",
              details: {
                positions: linked,
                notes:
                  "Attach supplied salary/benefit inputs only to untouched source positions whose existing loaded estimate matches exactly. No cost or user input replaced.",
              },
            },
          });
        return {
          created: false,
          cycleId: done.entityId,
          salaryInputsLinked: linked,
        };
      }
      const sourceLabel = `Program_Compass_Workforce_Spec.md / Seed.json; source ${source.sourceHash}. Reported/reconstructed inputs are unverified; proposed capability links require organization review. No staffing or maturity requirement has been validated.`;
      const sourceSection = (heading: string, next: string) =>
        source.sourceSpec.split(heading)[1]?.split(next)[0]?.trim() ?? "";
      // Preserve a complete pre-import cycle before adding linked records or context.
      const prior = await captureDataset(tx);
      const before = await tx.planningCycle.create({
        data: {
          id: id("cycle", "prior-workspace"),
          name: "Workspace before connected Acme import",
          asOf: new Date(),
          notes:
            "Preserved before importing Acme context, resources and planning relationships. Existing maturity observations remain unchanged.",
          dataset: prior as unknown as Prisma.InputJsonValue,
          summary: cycleSummary(prior) as unknown as Prisma.InputJsonValue,
        },
      });
      await tx.capabilitySnapshot.createMany({
        data: prior.capabilities.map((c) => ({
          cycleId: before.id,
          capabilityId: c.id,
          assessment: c as unknown as Prisma.InputJsonValue,
        })),
      });
      const capabilities = await tx.capability.findMany({
        select: { id: true, code: true },
      });
      const caps = (codes: readonly string[]) =>
        [
          ...new Set(
            codes.map((code) => {
              // The supplied source uses original catalogue codes. Preserve an
              // existing retired SOC identity; on fresh installs, its monitoring
              // responsibility belongs to Threat Detection & Monitoring.
              const c =
                (code === "RR.01"
                  ? capabilities.find((c) => c.code === "legacy-30:RR.01")
                  : undefined) ??
                capabilities.find(
                  (c) => c.code === (legacyCapabilityCodes[code] ?? code),
                );
              if (!c) throw Error(`Capability ${code} missing`);
              return c.id;
            }),
          ),
        ].map((id) => ({ id }));
      const pillars = await tx.pillar.findMany();
      const pillar = (key: string) => pillars.find((p) => p.key === key)!.id;
      const functions: Record<string, string> = {};
      for (const [key, name, p] of [
        ["leadership", "Enterprise security leadership", "grc"],
        ["secops", "Security Operations", "secops"],
        ["architecture", "Architecture", "sae"],
        ["engineering", "Engineering", "sae"],
        ["grc", "Governance, Risk & Compliance", "grc"],
      ]) {
        const f =
          (await tx.organizationalFunction.findFirst({
            where: { pillarId: pillar(p), name },
          })) ??
          (await tx.organizationalFunction.create({
            data: { id: id("function", key), name, pillarId: pillar(p) },
          }));
        functions[key] = f.id;
      }
      const profile = {
        mission:
          "Acme County: sustain essential county/public-safety services through centralized cybersecurity governance and distributed technical execution. Organizational context is reported, not independently verified.",
        sector:
          "Large local government with decentralized elected and departmental authority (reported/unverified).",
        criticalServices:
          "Sheriff; jail/detention; courts; district attorney; public defender; constables; juvenile justice; medical examiner/forensics; elections; emergency management; tax/finance; public health; HR; procurement and administration. Critical services operate 24/7/365; the internal cybersecurity team is not a 24/7 staffed SOC.",
        dependencies:
          "Hybrid on-premises, AWS Commercial/GovCloud, Azure, OCI, SaaS, AD and Entra ID. IT Operations administers general infrastructure/firewalls/IAM/patch deployment; application teams own code/remediation. MDR supplies continuous monitoring/initial investigation; IR services supply surge support. Internal team retains authority/context.",
        publicSafetyImpact:
          "Disruption or data compromise can affect justice, detention, emergency response, elections, tax/finance and services to vulnerable populations. These are planning consequences; no threat probability or quantified risk rating is asserted.",
        regulatoryDrivers:
          "Reported CJIS, HIPAA, PCI DSS, FERPA, Texas statutory and contractual drivers. Applicability and obligations require organizational review. NIST SP 800-53 is an alignment framework, not a universal legal requirement. No imported applicability, implementation, maturity or compliance score is inferred.",
        complexityNotes: `Reported/unverified: population ${v.organization.population.toLocaleString("en-US")}; users ${v.organization.users_min}–${v.organization.users_max} (planning ${v.organization.users_planning}); endpoints ${v.organization.endpoints}; servers ${v.organization.servers}; departments ${v.organization.departments_min}+; IT staff about ${v.organization.it_staff_estimate}; protected tax revenue USD ${v.organization.annual_tax_revenue}. Baseline 11 FTE is reconstructed; prior description cited 12: reconcile with HR. Current authorization/occupancy and actual productive capacity remain unknown. Preferred 17 is a capability-based proposal, not measured staffing need. ${sourceLabel}`,
      };
      const existingProfile = await tx.organizationProfile.findUnique({
        where: { id: "organization" },
      });
      if (!existingProfile)
        await tx.organizationProfile.create({ data: profile });
      else
        await tx.organizationProfile.update({
          where: { id: "organization" },
          data: Object.fromEntries(
            Object.entries(profile).filter(
              ([k]) => existingProfile[k as keyof typeof profile] === null,
            ),
          ),
        });
      const settings = await tx.applicationSettings.findUniqueOrThrow({
        where: { id: "application" },
      });
      if (!settings.currentAssessmentName)
        await tx.applicationSettings.update({
          where: { id: "application" },
          data: { currentAssessmentName: "Acme" },
        });
      const org = await tx.organization.findUniqueOrThrow({
        where: { id: "organization" },
      });
      if (!org.name)
        await tx.organization.update({
          where: { id: org.id },
          data: { name: "Acme County" },
        });
      for (const o of acmeObjectives)
        await tx.businessObjective.create({
          data: {
            id: id("objective", o.key),
            title: `Acme — ${o.title}`,
            rationale: `${o.rationale}\n\n${sourceLabel}`,
            priority: 4,
            capabilities: {
              create: caps(o.codes).map((c) => ({ capabilityId: c.id })),
            },
          },
        });
      for (const [key, title, scenario, objective, codes] of [
        [
          "availability",
          "Essential service disruption",
          "Operational disruption could interrupt justice, detention or emergency/county services. Internal response authority and provider coordination require continuity planning.",
          "continuity",
          ["RR.02", "RR.03"],
        ],
        [
          "architecture-debt",
          "Reactive delivery displaces strategic architecture",
          "Reactive project/vendor reviews and control upkeep could leave target architectures, lifecycle decisions and roadmaps underdeveloped. Capacity and backlog are unmeasured.",
          "architecture",
          ["ID.02", "GV.01"],
        ],
        [
          "application-exposure",
          "Unprioritized application security coverage",
          "Unknown application/API/pipeline coverage can leave delivery risks unprioritized. The assessment must establish inventory, coverage and workload before claiming a measured shortfall.",
          "applications",
          ["PR.12", "ID.02"],
        ],
        [
          "ai-adoption",
          "AI adoption outpaces governance and technical coverage",
          "AI/agent adoption can introduce data leakage, model/agent misuse and unclear governance. Adoption/exposure and provider contributions must determine sequencing.",
          "ai",
          ["PR.17", "GV.02"],
        ],
      ] as const)
        await tx.businessThreat.create({
          data: {
            id: id("threat", key),
            title: `Acme — ${title}`,
            scenario,
            basis: sourceLabel,
            likelihood: null,
            impact: null,
            objectives: {
              create: [{ objectiveId: id("objective", objective) }],
            },
            capabilities: {
              create: caps(codes).map((c) => ({ capabilityId: c.id })),
            },
          },
        });
      const rolePositions = new Map<string, string[]>();
      for (const r of v.roles) {
        const count = r.current_fte || r.additional_fte || r.conditional_fte;
        const caseText = acmeCases[r.id];
        const narrative = caseText
          ? `Strategic need\n${caseText.need}\n\nCurrent coverage and boundaries\n${caseText.coverage}\n\nProposed contribution\n${caseText.scope}\n\nAlternatives and deferral\n${caseText.alternatives}\n\nEvidence still needed\n${caseText.evidence}\n\nExpected decision outcome\n${caseText.outcome}\n\nPlanning status\nProposed, not approved. ${r.hiring_year ?? "Unscheduled"}; salary USD ${r.incremental_annual_salary ?? "unknown"} plus editable illustrative ${v.budget.incremental_benefits_rate * 100}% incremental benefits. Timing and 17-FTE target are subject to evidence. ${sourceLabel}`
          : r.conditional_fte
            ? `Conditional future position — not committed or scheduled.\n\nTrigger: ${r.hiring_trigger}.\n\nPurpose: ${r.justification}. Validate distinct demand, allocated internal/provider capacity, service impact, alternatives, funding and approval before promoting a proposal. This is outside the preferred 17-FTE target and supplies no actual capacity. ${sourceLabel}`
            : `Reconstructed baseline role, not verified authorized/filled/vacant headcount. ${r.justification}. Preserve the original SOF accountabilities and retained IT/application/provider boundaries. HR must reconcile the 11-versus-12 description and actual incumbency. No productive capacity or salary is inferred. ${sourceLabel}`;
        const positions: string[] = [];
        for (let i = 1; i <= Math.ceil(count); i++) {
          const positionId = id("position", `${r.id}-${i}`);
          positions.push(positionId);
          await tx.position.create({
            data: {
              id: positionId,
              title: count > 1 ? `${r.title} (${i} of ${count})` : r.title,
              pillarId:
                r.pillar === "Leadership"
                  ? null
                  : pillar(
                      r.pillar === "SecOps"
                        ? "secops"
                        : r.pillar === "SAE"
                          ? "sae"
                          : "grc",
                    ),
              // Baseline roles were never verified as filled or vacant: vacant is
              // provisional (no resource hours) and flagged for review.
              status: r.current_fte
                ? "vacant"
                : r.conditional_fte
                  ? "conditional"
                  : "proposed",
              statusReview: r.current_fte
                ? "Reconstructed baseline role. Authorization and occupancy were never verified; confirm Filled, Vacant or another status."
                : null,
              triggerCondition: r.conditional_fte ? r.hiring_trigger : null,
              fte: Math.min(1, count - i + 1),
              annualCost:
                r.incremental_annual_salary === null
                  ? null
                  : new Prisma.Decimal(r.incremental_annual_salary)
                      .times(Math.min(1, count - i + 1))
                      .times(
                        new Prisma.Decimal(1).plus(
                          v.budget.incremental_benefits_rate,
                        ),
                      ),
              annualSalary: r.incremental_annual_salary,
              benefitsRate:
                r.incremental_annual_salary === null
                  ? null
                  : v.budget.incremental_benefits_rate,
              currency: "USD",
              startYear: r.hiring_year,
              justification: narrative,
            },
          });
        }
        rolePositions.set(r.id, positions);
      }
      for (const r of v.roles)
        if (r.reports_to)
          await tx.position.updateMany({
            where: { id: { in: rolePositions.get(r.id) } },
            data: {
              managerPositionId: rolePositions.get(r.reports_to)?.[0] ?? null,
            },
          });
      const baseResponsibilities = [
        {
          key: "secops",
          title: "Security Operations — retained SOF",
          function: "secops",
          codes: ["DE.01", "DE.02", "RR.01", "RR.02"],
          body: sourceSection(
            "### Security Operations",
            "### Security Architecture",
          ),
          roles: ["ops-manager", "senior-analyst", "analyst"],
        },
        {
          key: "architecture",
          title: "Security Architecture — retained SOF",
          function: "architecture",
          codes: ["ID.02", "GV.01", "PR.13"],
          body: sourceSection(
            "### Security Architecture",
            "### Security Engineering",
          ),
          roles: ["architect", "principal"],
        },
        {
          key: "engineering",
          title: "Security Engineering — retained SOF",
          function: "engineering",
          codes: ["PR.03", "PR.04", "PR.09", "PR.13"],
          body: sourceSection("### Security Engineering", "### GRC"),
          roles: ["engineer", "cloud"],
        },
        {
          key: "grc",
          title: "Governance, Risk & Compliance — retained SOF",
          function: "grc",
          codes: ["GV.01", "GV.03", "ID.04"],
          body: source.sourceSpec.split("### GRC")[1]?.trim() ?? "",
          roles: ["grc-manager", "grc-senior", "grc-analyst"],
        },
      ];
      for (const r of baseResponsibilities)
        await tx.responsibility.create({
          data: {
            id: id("responsibility", r.key),
            title: `Acme — ${r.title}`,
            description: r.body,
            source: `Verbatim source SOF. These organizational accountabilities do not introduce GRC workflows in Program Compass. ${sourceLabel}`,
            functionId: functions[r.function],
            capabilities: { connect: caps(r.codes) },
            positions: {
              connect: r.roles
                .flatMap((key) => rolePositions.get(key) ?? [])
                .map((id) => ({ id })),
            },
          },
        });
      for (const [key, c] of Object.entries(acmeCases)) {
        const r = v.roles.find((r) => r.id === key)!;
        await tx.responsibility.create({
          data: {
            id: id("responsibility", key),
            title: `Acme — ${r.title} proposed service contribution`,
            description: `${c.scope}\n\n${c.coverage}\n\nEvidence and outcomes: ${c.evidence} ${c.outcome}`,
            source: sourceLabel,
            functionId:
              functions[
                key === "deputy"
                  ? "leadership"
                  : key === "principal"
                    ? "architecture"
                    : key === "ai-governance"
                      ? "grc"
                      : "engineering"
              ],
            capabilities: { connect: caps(c.codes) },
            positions: {
              connect: rolePositions.get(key)!.map((id) => ({ id })),
            },
          },
        });
        await tx.planningIssue.create({
          data: {
            id: id("issue", key),
            title: `Acme — ${r.title}: validate coverage and investment case`,
            description: c.need,
            source: sourceLabel,
            consequence: `${c.coverage}\n\nIf deferred: ${c.alternatives}\n\nEvidence: ${c.evidence}`,
            openedDate: new Date(`${v.effective_date}T00:00:00Z`),
            capabilities: { connect: caps(c.codes) },
          },
        });
        await tx.workActivity.create({
          data: {
            id: id("activity", key),
            title: `Acme — measure ${r.title} service demand`,
            workKey: id("unique-work", key),
            responsibilityId: id("responsibility", key),
            source: `Unmeasured planning collection record. ${c.evidence} ${sourceLabel}`,
            effectiveDate: new Date(`${v.effective_date}T00:00:00Z`),
            provisional: true,
            year: v.budget.fiscal_year,
            volume: null,
            frequency: null,
            hoursPerUnit: null,
            fixedHours: null,
            projectHours: null,
            growth: null,
            outsourcedHours: null,
            automatedHours: null,
            productiveHoursPerFte: productiveHours(v.capacity),
            workType: "change",
            capabilities: { connect: caps(c.codes) },
          },
        });
        await tx.workforceConstraint.create({
          data: {
            id: id("constraint", key),
            title: `Acme — proposed ${key === "principal" ? "protected strategic architecture" : "coverage and continuity"} decision`,
            responsibilityId: id("responsibility", key),
            kind: "continuity",
            minimumFte: r.additional_fte,
            minimumPeople: null,
            source: `Proposed capability/leadership allocation from the supplied role model; not a measured minimum or approved requirement. ${sourceLabel}`,
            consequence: c.need,
            alternatives: c.alternatives,
          },
        });
      }
      for (const t of acmeTechnologies) {
        await tx.technology.create({
          data: {
            id: id("technology", t.key),
            title: t.title,
            vendor: t.vendor,
            category:
              t.key === "mdr" ||
              t.key === "ir" ||
              t.key === "watchtower" ||
              t.key === "zayo"
                ? "Managed service"
                : "Security technology",
            description: `${t.scope}\n\nPlanning decision: validate existing coverage, operating responsibility, integration effort and alternatives before adding people or buying another platform. Capability links are proposed organizational planning drivers, not verified product coverage.`,
            source: `${t.status.toUpperCase()} in supplied technology context; deployment/entitlements and costs unverified. ${sourceLabel}`,
            alternatives:
              "Evaluate current licensed capabilities, optimization, managed services and overlap first. No vendor, acquisition or extra staffing is approved by this inventory entry.",
            state: t.status === "reported" ? "existing" : "proposed",
            deploymentState: t.status === "planned" ? "planned" : "unknown",
            decision:
              t.status === "reevaluate"
                ? "replacement"
                : t.status === "reported"
                  ? "inventory"
                  : "acquisition",
            deficiencyType: t.status === "reported" ? "none" : "technology",
            coveragePercent: null,
            utilizationPercent: null,
            annualLicenseCost: null,
            annualOperatingCost: null,
            implementationCost: null,
            capabilities: { connect: caps(t.codes) },
          },
        });
      }
      const techFor: Record<string, string[]> = {
        deputy: ["mdr", "ir", "watchtower"],
        principal: ["cloudplatform"],
        "appsec-senior": [],
        "ai-governance": ["onetrust-ai", "onetrust-trc", "onetrust-tprm"],
        cloud: ["purview", "varonis", "cloudplatform"],
        "ai-engineer": ["prompt", "airs", "onetrust-ai"],
      };
      for (const [key, c] of Object.entries(acmeCases)) {
        const r = v.roles.find((r) => r.id === key)!;
        await tx.initiative.create({
          data: {
            id: id("initiative", key),
            title: `Acme — ${r.title} capability proposal`,
            description: `${c.scope}\n\n${c.coverage}`,
            justification: `${c.need}\n\n${c.evidence}`,
            outcomes: c.outcome,
            deferral: c.alternatives,
            investmentState: "proposed",
            status: "planned",
            priority: 4,
            startDate: new Date(`${r.hiring_year}-01-01T00:00:00Z`),
            endDate: new Date(`${r.hiring_year}-12-31T00:00:00Z`),
            oneTimeCost: 0,
            recurringCost: 0,
            currency: "USD",
            capabilities: {
              create: caps(c.codes).map((c) => ({
                capabilityId: c.id,
                uplift: 0,
                rationale:
                  "Proposed organizational planning driver; no maturity uplift is asserted. Validate through assessment.",
              })),
            },
            issues: { connect: { id: id("issue", key) } },
            objectives: { connect: { id: id("objective", c.objective) } },
            positions: {
              connect: rolePositions.get(key)!.map((id) => ({ id })),
            },
            technologies: {
              connect: techFor[key]
                .filter(
                  (key) =>
                    acmeTechnologies.find((t) => t.key === key)?.status ===
                    "reported",
                )
                .map((key) => ({
                  id: id("technology", key),
                })),
            },
          },
        });
        // Zero initiative costs mean no separately estimated initiative overhead:
        // linked position costs are itemized once; unknown incremental tools stay excluded.
        for (const t of techFor[key])
          await tx.technology.update({
            where: { id: id("technology", t) },
            data: {
              responsibilities: { connect: { id: id("responsibility", key) } },
            },
          });
      }
      // Alternative AI products are options, not two selected acquisitions.
      await tx.technology.update({
        where: { id: id("technology", "prompt") },
        data: {
          alternativesFor: { connect: { id: id("technology", "airs") } },
        },
      });
      const latest = await tx.planningMethodVersion.findFirstOrThrow({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      const method = await tx.planningMethodVersion.create({
        data: {
          id: id("method", "planning-2027"),
          values: { ...(latest.values as object), planStartYear: 2027 },
          basis: `Acme planning horizon starts FY2027. Existing maturity/finance methods retained provisionally. Calendar-year/month-1 dates are illustrative annualization anchors, not verified county fiscal boundaries. ${sourceLabel}`,
          effectiveDate: new Date(`${v.effective_date}T00:00:00Z`),
          provisional: true,
        },
      });
      const scenarios = [
        {
          key: "preferred",
          title: "Acme — Preferred three-year proposal (17 FTE)",
          kind: "target-maturity",
          roles: v.scenarios.find((s) => s.id === "target_17")!
            .additional_role_ids,
          conditional: false,
          status: "proposed",
        },
        {
          key: "baseline",
          title: "Acme — Reconstructed working baseline (11 FTE)",
          kind: "existing-funding",
          roles: [] as string[],
          conditional: false,
          status: "reported",
        },
        {
          key: "immediate",
          title: "Acme — Immediate expansion proposal (14 FTE)",
          kind: "minimum-requirements",
          roles: v.scenarios.find((s) => s.id === "minimum_14")!
            .additional_role_ids,
          conditional: false,
          status: "proposed",
        },
        {
          key: "conditional-18-20",
          title: "Acme — Conditional 18–20: select justified positions",
          kind: "alternative-funding",
          roles: v.scenarios.find((s) => s.id === "target_17")!
            .additional_role_ids,
          conditional: true,
          status: "illustrative",
        },
        {
          key: "expanded-21-24",
          title: "Acme — Conditional 21–24: measured future requirements only",
          kind: "alternative-funding",
          roles: v.scenarios.find((s) => s.id === "target_17")!
            .additional_role_ids,
          conditional: true,
          status: "illustrative",
        },
      ];
      const existingDefault = await tx.planningScenario.findFirst({
        where: { isDefault: true },
      });
      for (const s of scenarios) {
        const scenarioId = id("scenario", s.key);
        await tx.planningScenario.create({
          data: {
            id: scenarioId,
            title: s.title,
            kind: s.kind,
            source: `${sourceLabel} Annualized reported baseline includes current personnel, tools and services; itemized baseline costs are excluded to prevent duplication. Selected additions are incremental. Initiative amounts contain no separately estimated overhead; staffing is itemized once. Tool proposals are unfunded options pending requirements and pricing, not assumed zero-cost acquisitions. Timing is illustrative, and 17 is not validated.`,
            methodVersionId: method.id,
            startYear: 2027,
            fiscalStartMonth: 1,
            currency: "USD",
            baselineAnnualCost: String(v.budget.security_total),
            baselineSource: `Reported FY${v.budget.fiscal_year} security budget USD ${v.budget.security_total}; independently unverified, including existing personnel/tool/service expenses. Existing benefits treatment unresolved.`,
            conditional: s.conditional,
            evidenceStatus: s.status,
            isDefault: s.key === "preferred" && !existingDefault,
          },
        });
        for (const r of v.roles.filter(
          (r) => r.additional_fte || r.conditional_fte,
        )) {
          const included = s.roles.includes(r.id);
          for (const positionId of rolePositions.get(r.id)!)
            await tx.scenarioItem.create({
              data: {
                id: id("item", `${s.key}-${positionId}`),
                title: `${r.title} — ${included ? "proposed phase" : "not committed"}`,
                scenarioId,
                positionId,
                included,
                startDate:
                  included && r.hiring_year
                    ? new Date(`${r.hiring_year}-01-01T00:00:00Z`)
                    : null,
                source: sourceLabel,
                deferral:
                  acmeCases[r.id]?.alternatives ??
                  r.hiring_trigger ??
                  r.justification,
              },
            });
          if (r.additional_fte)
            await tx.scenarioItem.create({
              data: {
                id: id("item", `${s.key}-initiative-${r.id}`),
                title: `${r.title} capability delivery`,
                scenarioId,
                initiativeId: id("initiative", r.id),
                included,
                startDate: included
                  ? new Date(`${r.hiring_year}-01-01T00:00:00Z`)
                  : null,
                endDate: included
                  ? new Date(`${r.hiring_year}-12-31T00:00:00Z`)
                  : null,
                source: `Illustrative delivery window, not approved hiring. ${sourceLabel}`,
                deferral: acmeCases[r.id].alternatives,
              },
            });
        }
        for (const t of acmeTechnologies)
          await tx.scenarioItem.create({
            data: {
              id: id("item", `${s.key}-technology-${t.key}`),
              title: `${t.title} — ${t.status === "reported" ? "covered by reported baseline" : "unfunded option"}`,
              scenarioId,
              technologyId: id("technology", t.key),
              included: false,
              source: sourceLabel,
              deferral:
                t.status === "reported"
                  ? "Existing reported cost is covered by the aggregate baseline once; itemized verification remains outstanding."
                  : "Not selected or costed. Validate requirements, overlap, alternatives and funding before inclusion.",
            },
          });
      }
      // Retain the former disconnected import as clearly labelled source assumptions.
      if (source.title === "Acme")
        await tx.workforceAssessment.update({
          where: { id: source.id },
          data: {
            title: "Acme — source assumptions (not a program assessment)",
          },
        });
      await tx.changeEvent.create({
        data: {
          entityType: "WorkforceAssessment",
          entityId: source.id,
          action: "acme.plan.linked",
          details: {
            name: "Acme",
            positionIds: [...rolePositions.values()].flat(),
            preferredScenarioId: id("scenario", "preferred"),
            sourceHash: source.sourceHash,
          },
        },
      });
      await tx.changeEvent.create({
        data: {
          entityType: "PlanningCycle",
          entityId: id("cycle", "baseline"),
          action: "acme.option-links.corrected",
          details: {
            notes:
              "Fresh import excludes unselected options from mandatory initiative dependencies.",
          },
        },
      });
      const dataset = await captureDataset(tx);
      const cycle = await tx.planningCycle.create({
        data: {
          id: id("cycle", "baseline"),
          name: "Acme",
          asOf: new Date(),
          notes:
            "Connected organizational assessment baseline: reported context, reconstructed staffing, proposed capabilities and resources, illustrative plans, unverified technology deployment/costs. Existing capability observations are preserved with their own provenance; this source supplies no new maturity ratings. Current Acme remains editable; this capture is immutable.",
          dataset: dataset as unknown as Prisma.InputJsonValue,
          summary: cycleSummary(dataset) as unknown as Prisma.InputJsonValue,
        },
      });
      await tx.capabilitySnapshot.createMany({
        data: dataset.capabilities.map((c) => ({
          cycleId: cycle.id,
          capabilityId: c.id,
          assessment: c as unknown as Prisma.InputJsonValue,
        })),
      });
      await tx.changeEvent.create({
        data: {
          entityType: "PlanningCycle",
          entityId: cycle.id,
          action: "acme.connected.imported",
          details: {
            sourceHash: source.sourceHash,
            beforeCycle: before.id,
            sourceModelId: source.id,
            objectives: acmeObjectives.length,
            technologies: acmeTechnologies.length,
            positions: 24,
            notes:
              "Created linked planning records and named global assessment. Existing ratings, people, accounts and records preserved; reruns do not overwrite edits.",
          },
        },
      });
      return {
        created: true,
        cycleId: cycle.id,
        name: cycle.name,
        positions: 24,
        technologies: acmeTechnologies.length,
      };
    },
    { timeout: 180000, maxWait: 10000 },
  );
  console.log(JSON.stringify(result));
} finally {
  await client.$disconnect();
}
