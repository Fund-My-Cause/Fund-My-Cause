# Dependency triage: `cargo deny` and `cargo audit`

This document describes how findings from `cargo deny check` (CI job
`cargo-deny` in `.github/workflows/security-audit.yml`) and `cargo audit` are
triaged. Configuration lives in [`deny.toml`](../deny.toml) and
[`.cargo/audit.toml`](../.cargo/audit.toml). Issue #1950.

## What each check covers

| Check | Config | Fails the build when |
| ----- | ------ | -------------------- |
| `licenses` | `deny.toml` `[licenses]` | a crate's license expression is not satisfied by the allow list |
| `advisories` | `deny.toml` `[advisories]` | a crate has a RustSec advisory or is yanked |
| `bans` | `deny.toml` `[bans]` | a crate appears at a second version that is not listed in `skip`, or a wildcard version is used |
| `sources` | `deny.toml` `[sources]` | a crate comes from a registry or git source other than crates.io |

`cargo audit` checks the same RustSec advisory database and is kept as a
separate weekly and per-PR job.

## Severity and response

Targets follow [SECURITY.md](../SECURITY.md): critical advisories within 7
days, everything else within 30 days.

| Finding | Typical response |
| ------- | ---------------- |
| Advisory with a fixed version | Upgrade the crate (or its parent). This is the default; do not ignore. |
| Advisory with no fix, not reachable from contract code | Document an exception (below) with a reason and an expiry date. |
| Advisory in a crate reachable from `contracts/` | Treat as critical. Fix or hold the release. |
| Yanked crate | Upgrade or pin to a non-yanked version. |
| Unexpected license | Check the license text. If it is permissive, add it to `allow` in a separate PR with a note. If not, replace the dependency. |
| New duplicate version | Unify the dependency tree first. Only add to `skip` when unification is not possible in the current release, and say why. |
| Unknown registry or git source | Remove the dependency or move it to crates.io. Do not add the source to `allow-git` without security review. |

## Adding an exception

1. Add the entry in `deny.toml` (`[advisories] ignore` or `[bans] skip`) **and**
   in `.cargo/audit.toml` for advisories.
2. Give a `reason` that names the advisory ID, why it is not exploitable here,
   and when it will be revisited.
3. Add a row to the table below in the same PR.
4. Request review from a maintainer. Exceptions are security decisions, so do not merge one without a second reviewer.

### Active exceptions

| Kind | Id or crate | Reason | Revisit by |
| ---- | ----------- | ------ | ---------- |
| duplicate version | see `[bans] skip` in `deny.toml` | baseline from the initial audit of the soroban/arkworks/wasm trees | next Soroban SDK upgrade |

No advisory exceptions are active.

## Running the checks locally

```bash
cargo install --locked cargo-deny cargo-audit   # once
cargo deny check                                  # licenses, advisories, bans, sources
cargo audit                                       # advisory database only
```

`cargo deny` reads `deny.toml` from the repository root. Run it from the root
so the workspace lockfile (`Cargo.lock`) is the one being checked.
