# Information architecture

Desktop support begins at 1280 px. Navigation is defined once in src/lib/navigation.ts. Framework Alignment is removed; /compliance and /api/alignment return 404.

| Group      | Destination                     | Route                  |
| ---------- | ------------------------------- | ---------------------- |
| Overview   | Overview                        | /                      |
| Assessment | Capabilities                    | /capabilities          |
| Assessment | Responsibilities & deficiencies | /capabilities/planning |
| Strategy   | Objectives                      | /objectives            |
| Strategy   | Roadmap                         | /roadmap               |
| Strategy   | Five-year plan & funding        | /roadmap/plan          |
| Resources  | Workforce                       | /workforce             |
| Resources  | Workload & capacity             | /workforce/planning    |
| Resources  | Technology                      | /technology            |
| Reporting  | Reports                         | /reports               |
| Reporting  | Data export & restore           | /reports/data          |
| Footer     | How to use                      | /guide                 |
| Footer     | Settings                        | /settings              |

All 13 destinations are direct. Longest matching path owns the active state; pillar/cycle scope stays in the URL. /context redirects to /objectives; /risks redirects to capability planning. Workforce shows positions, teams and ownership, without employees or the duplicate source model. The capability panel retains Assessment, Deficiencies and Improvements tabs and established saves/retry.
