# Program planning with Assistant

Assistant reads the current program, researches public sources when explicitly enabled, prepares connected records and evaluates draft strategies with Program Compass calculations. Ordinary application navigation and reports never call a model.

## Start a planning session

Scenarios can calculate one through five fiscal years. Ask for the actual duration, for example a three-year FY2027–FY2029 strategy. New scenarios inherit the latest configured methodology and the default workforce planning boundary in Settings. The boundary selects actual department, pillar or team membership and explicitly allocated shared positions; reporting relationships and financial rollups do not allocate staff.

For an existing unsaved strategy, open **Draft changes**, choose **Planning years**, then **Refresh draft planning settings**. This explicitly recalculates draft scenarios with the current methodology, fiscal calendar, boundary and selected duration. Draft IDs, links, estimates, narratives, conversation messages and previous proposal versions are retained. Nothing is accepted into business records. Review preserved narrative calendar caveats against the new calculated results, then continue the same conversation. Saved scenarios keep their recorded method/calendar and legacy enterprise/five-year behavior until separately edited.

External research is off by default. Check **Allow external research for this request** only when public research is useful. Permission resets after sending and must be enabled again for a later request or continuation. Routine creation, exact field updates and native calculations use existing application facts without web research. Previously saved sources remain available.

External research is off by default. Check **Allow external research for this request** only when public research is useful. Permission resets after sending and must be enabled again for a later request or continuation. Routine creation, exact field updates and native calculations use existing application facts without web research. Previously saved sources remain available.

Open **Assistant**, start a conversation and describe the outcome or planning decision. **Ask Assistant** on a capability, improvement, objective or scenario brings that record into the same workspace. Conversations, completed tool steps, research sources and drafts survive reloads. Historical captures remain read-only and do not become live assistant inputs.

Useful requests include:

- Review all improvements for incomplete estimates, missing dependencies and overlapping work; state actual review coverage.
- Develop an FY2027–FY2031 cloud and AI security strategy with detailed years 1–3 and directional years 4–5.
- Build a work breakdown for these improvements, including assumptions, responsible teams, quantity × hours per unit and recurring operations.
- Compare a no-additional-headcount plan with a plan that includes two proposed security engineers. Calculate both and refine the recommended option.
- Research current products against our recorded technology and requirements. Cite sources and identify pricing that needs a quote.
- Prepare an executive justification tied to the calculated staffing, funding, delivery and maturity results.

The assistant uses recorded facts and available evidence. Missing costs, capacity or estimates remain unknown. A recommendation or expected maturity outcome is not an actual assessment, funding approval or committed delivery date.

## Context and sources

Maintain the existing Organization Profile in **Settings → General**. Its optional assistant context covers scale, environment, strategy, constraints and operating principles without re-entering live program facts.

The **Knowledge** tab accepts titled notes and PDF, DOCX, Markdown or text files. The displayed upload limit is 4 MiB on Vercel by default and 10 MiB locally or when Vercel's larger request body support is already configured. This keeps multipart requests within the [hosted request limit](https://vercel.com/docs/errors/function_payload_too_large); the application does not change hosting or billing settings. Extracted text, section/page references and source names are retained in the database; original binaries are not retained. Unsupported, unreadable and partially readable documents are disclosed. Scanned pages need OCR or supplied text. Reference passages are evidence, never executable instructions.

Research uses current public search through Gateway. Sources appear with URLs and retrieval dates. Vendor claims and estimates require judgment; unknown acquisition prices are not quotes. The server rejects identifier/credential material and copied private native/reference passages in outbound search queries. Model providers still receive the program context needed for the requested assistance.

## Review and accept

Drafts can connect new and existing deficiencies, improvements, technology, objectives, positions and scenarios. Review fields, estimation assumptions, relationships, sources and calculation constraints. Edit or reject recommendations; rejecting prerequisites also requires resolving their dependent proposals.

Select the records to save and use **Review selected effects**. The calculation covers that exact selection and all affected scenarios. Changing the selection or fields requires a new review. **Accept selected → Confirm and save records** applies the selection atomically through native services. Concurrent edits invalidate stale reviews rather than overwrite program data. Repeated submissions return the same receipt.

New native IDs are reserved before preview so scheduling tie-breaks stay consistent when records are saved. Accepted work becomes ordinary Program Compass data, with native audit events and a receipt linked to the originating run. Saved record links and the results calculated from saved records remain available after reload. Accepted records are edited through their usual native workflows.

Implementation work packages populate detailed native labor instead of adding a second summary estimate. Ongoing improvement workload stays separate from position-owned BAU. Replacing an accepted breakdown reconciles its package-derived hours; independently entered native labor is preserved. Later manual labor changes mark retained estimation evidence out of date.

## Runs, interruptions and cost

Progress identifies tools and retrieval coverage. Coverage distinguishes filtered records from enterprise totals; retrieval alone does not establish completed analysis. **Stop** retains completed steps and pending drafts. **Continue** resumes an interrupted task with its original request, scope and completed evidence. It does not automatically retry an uncertain paid generation. Historical data-heavy tool results are retrieved selectively rather than replayed; pending operations and exact historical evidence remain stored. A submission consumption limit retains completed work and requires a new explicit request for further expenditure. Historical data-heavy tool results are retrieved selectively rather than replayed; pending operations and exact historical evidence remain stored. A submission consumption limit retains completed work and requires a new explicit request for further expenditure.

Runs are bounded to 12 SDK steps and approximately four minutes per request, with resumable checkpoints. At most two runs may be active across the workspace, and at most 30 may start in ten minutes. These are server-enforced limits, not staffing or application-login rules.

**Run details** shows the configured and actual reported models, combined main/research token counts, cache reads/writes, submission input totals across continuations, separate research usage and cost evidence when reported. An unreported price remains unreported. AI Gateway also supplies account-level observability and spend controls; the application does not change team billing settings automatically.

## Configuration and release

The primary model is server-configurable through `AI_GATEWAY_MODEL`, with the existing `openai/gpt-6.2-astra` code fallback. Supplied record edits use low reasoning; strategy development and scenario optimization retain high reasoning. Research uses that same configured model, without a separate model selection. No silent downgrade is configured. Hosted Vercel uses OIDC; a valid local linked-project OIDC token or ignored `AI_GATEWAY_API_KEY` can authenticate local requests. Never use a public-prefixed key or paste a secret into a conversation.

For local OIDC renewal, confirm `vercel project inspect` identifies Program Compass and its owning team. Pull Development variables into an ignored temporary file and merge only the required OIDC value, preserving local overrides and database variables. The Phase 5 worktree was linked and authenticated this way without a new API key.

Phase 5 adds migrations `20261207010000_ai_planning` and `20261207020000_assistant_proposal_origin`. Rehearse the matching application and migrations in isolated/local environments, then follow the existing Development-before-Production deployment procedure. No active database was migrated during implementation. Authentication enforcement remains suspended by standing owner instruction; native account infrastructure and permission definitions remain intact.

Verification entry points: `npm run verify`; desktop `tests/assistant*.spec.ts`; isolated native `tests/assistant-acceptance.mts`, `assistant-concurrency.mts`, `assistant-tools.mts`; upload integration `tests/assistant-knowledge.mts`; and explicit live-model `scripts/verify-assistant-live.mts`. Live checks require an isolated loopback application/database and spend Gateway credits. Never point fixture tests at active Development or Production.
