# Integration Examples

> **Maintenance status:** Active — all examples are verified to build against
> the current `@fund-my-cause/sdk` public API.  Each example's
> `dependencies` section pins to the workspace package via `file:` so a drift
> between the SDK and an example is caught as a TypeScript compile error.
>
> If you find a method call that no longer exists or a type mismatch, please
> open an issue against the `#1196` label.

Self-contained, runnable code samples for the most common Fund-My-Cause integration patterns.

| Example | Language | Description |
|---------|----------|-------------|
| [basic-campaign](./basic-campaign/) | TypeScript | Deploy, fund, and withdraw a campaign end-to-end |
| [campaign-list](./campaign-list/) | TypeScript | Fetch all campaigns from the registry and display stats |
| [donation-matching](./donation-matching/) | TypeScript | Set up a 1:1 sponsor matching pool |
| [contribution-widget](./contribution-widget/) | React/TSX | Drop-in contribution button component |
| [event-listener](./event-listener/) | TypeScript | Listen for on-chain contribution events |

## Running an example

Each example is a standalone Node/TypeScript project.

```bash
cd examples/basic-campaign
cp .env.example .env   # fill in your testnet credentials
npm install
npm start
```

## Verifying the examples (typecheck)

Every example is typechecked against the current SDK source (issue #1947).
From the repository root, after `npm ci`:

```bash
npm run typecheck:examples          # all examples, same check CI runs
npm run typecheck --prefix examples/basic-campaign   # one example
```

Each example has its own `tsconfig.json` that extends
[`tsconfig.base.json`](./tsconfig.base.json). The base file maps
`@fund-my-cause/sdk` and `@fund-my-cause/example-shared` to their source, so
an SDK API change that breaks an example is a compile error in CI.

`contribution-widget` maps `@fund-my-cause/components` to `ProgressBar` only,
because that is the one component the example imports. Typechecking the whole
components library is a separate concern.

## Stale examples

Examples are removed when they can no longer be built against the SDK and
cannot be brought back with a small change. At the time of #1947 all five
examples build; `event-listener` was fixed (its `getEvents` call used a
`pagination` object that the stellar-sdk request type does not accept).

## Prerequisites

- Node.js 20+
- A funded Stellar **testnet** keypair
- A deployed crowdfund contract (see [Getting Started](../docs/tutorials/getting-started.md))
