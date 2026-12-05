# Data model

prisma/schema.prisma is authoritative; ARCHITECTURE documents relationships, formulas and module ownership. Capability contains its current nullable assessment. Shared deficiencies, improvements, technology, positions, teams, BAU, workload and scenarios use stable FKs and unique joins. Login User is separate from planning Position.

Framework/requirement/mapping tables, Person, legacy position/scale/component fields and the duplicate WorkforceAssessment model are retired by guarded migration 202612040007. Earlier applied migrations remain unchanged. Current workforce configuration moves to ApplicationSettings. Initiative labor references an optional position or an explicit whole-team estimate; duplicate titles do not merge identities.

See RESET_REVIEW for the destructive boundary and PROJECT_STATUS for actual execution state.
