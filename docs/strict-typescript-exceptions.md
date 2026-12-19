# Strict TypeScript: scope and documented exceptions (#1939)

`services/**`, `packages/**` and `sdks/**` now enable `strict`,
`noUncheckedIndexedAccess` and `noImplicitOverride` in their own
`tsconfig.json` files (the interface app is unchanged).

## Current status

| Workspace | `tsc --noEmit` | Notes |
| --- | --- | --- |
| `packages/shared-utils` | passes | |
| `packages/rpc-client` | passes | |
| `packages/types` | passes | `rootDir` removed (noEmit) so cross-package imports typecheck |
| `services/indexer` | passes | missing imports for config/repository/migrations restored |
| `services/monitoring-service` | passes | test code opts out of `noUncheckedIndexedAccess` in `jest.config.js` |
| `services/graphql-api` | **fails** | see blocker 1 |
| `sdks/js` | **fails** | see blocker 2 |

## Documented exceptions

1. **Test code (`monitoring-service`)** – ts-jest type-checks `__tests__/*.test.ts`
   with the service tsconfig. Fixture indexing (`results[0].x`) is idiomatic in
   tests, so `noUncheckedIndexedAccess` is disabled for the jest transform only.
2. **`services/graphql-api` – missing modules.** `src/resolvers/campaign.ts`
   imports `../validation/index.js` and `../validation/campaign.js`, which do not
   exist in the repository (no history either). `src/services/dataloader.ts`
   calls `ContractService` methods (`getCampaignContributors`,
   `getCampaignContributions`, `getCampaignUpdates`, `getCampaignMilestones`,
   `getUserContributions`) that are not implemented. These need product decisions
   (validation rules, contract read APIs) and are tracked as follow-up work.
   The graphql-api typecheck remains red until they land.
3. **`sdks/js` – project boundaries.** The SDK imports `@fund-my-cause/types` and
   `@fund-my-cause/shared-utils` by path, which trips `rootDir` (TS6059). Its
   `package.json` `main` points at `dist/index.js`, so removing `rootDir` would
   change the published layout. The proper fix is TypeScript project references
   (or consuming built packages); it is not done here.
