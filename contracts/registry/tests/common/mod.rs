//! Shared test setup for the registry integration test suite.
//!
//! Lives under `tests/common/mod.rs` (not `tests/common.rs`) so cargo treats
//! it as a shared module rather than its own top-level integration-test
//! binary — `tests/admin.rs`, `tests/lookup.rs`, and
//! `tests/privilege_escalation.rs` all pull it in via `mod common;`.
//!
//! ## Issue #1918 — consolidated fixtures
//!
//! Previously `tests/admin.rs` and `tests/privilege_escalation.rs` each
//! declared their own `deploy` / `deploy_and_init` helpers, leading to drift
//! between files and duplicate boilerplate in every test.  All shared setup
//! now lives here so changes to the deployment pattern propagate everywhere.

#![cfg(test)]
#![allow(dead_code)]
// Test harness still uses the deprecated `register_contract` /
// `register_stellar_asset_contract` helpers; migrating them is separate work.
#![allow(deprecated)]

use soroban_sdk::{testutils::Address as _, Address, Env};

use registry::{CampaignStatus, RegistryContract, RegistryContractClient};

// ── Deployment helpers ────────────────────────────────────────────────────────

/// Deploy a fresh registry contract and return its client.
/// The contract is **not** initialised — callers must call `initialize` themselves.
pub fn deploy(env: &Env) -> RegistryContractClient {
    let id = env.register_contract(None, RegistryContract);
    RegistryContractClient::new(env, &id)
}

/// Deploy and initialise a registry with `mock_all_auths` active.
/// Returns the client and the admin address.
///
/// This variant enables `mock_all_auths` **before** `initialize` so both the
/// admin's own auth and any further calls in the test are automatically
/// satisfied unless the test overrides auth mocking itself.
pub fn deploy_and_init(env: &Env) -> (RegistryContractClient, Address) {
    env.mock_all_auths();
    let client = deploy(env);
    let admin = Address::generate(env);
    client.initialize(&admin);
    (client, admin)
}

/// Deploy and initialise a registry **without** pre-enabling `mock_all_auths`.
///
/// Use this variant when a test needs fine-grained control over auth mocking
/// (e.g. privilege-escalation tests that must NOT mock auth for specific calls).
/// The caller is responsible for calling `env.mock_all_auths()` before any call
/// that requires auth.
pub fn deploy_and_init_no_mock(env: &Env) -> (RegistryContractClient, Address) {
    let client = deploy(env);
    let admin = Address::generate(env);
    env.mock_all_auths();          // needed for `initialize` itself
    client.initialize(&admin);
    (client, admin)
}

// ── Scenario helpers ──────────────────────────────────────────────────────────

/// Register `n` unique campaigns and return their addresses.
pub fn register_n_campaigns(
    env: &Env,
    client: &RegistryContractClient,
    n: usize,
) -> Vec<Address> {
    (0..n)
        .map(|_| {
            let c = Address::generate(env);
            client.register(&c);
            c
        })
        .collect()
}

/// Register `n` campaigns with `status` and return their addresses.
pub fn register_n_with_status(
    env: &Env,
    client: &RegistryContractClient,
    n: usize,
    status: &CampaignStatus,
) -> Vec<Address> {
    (0..n)
        .map(|_| {
            let c = Address::generate(env);
            client.register_with_status(&c, status);
            c
        })
        .collect()
}

/// Register `n` campaigns with `category` and return their addresses.
pub fn register_n_with_category(
    env: &Env,
    client: &RegistryContractClient,
    n: usize,
    category: u32,
) -> Vec<Address> {
    (0..n)
        .map(|_| {
            let c = Address::generate(env);
            client.register_with_category(&c, &category);
            c
        })
        .collect()
}

/// Assert that only `expected` addresses appear in the global registry list.
pub fn assert_list_exact(
    client: &RegistryContractClient,
    expected_len: u32,
    msg: &str,
) {
    assert_eq!(client.list(&0, &1000).len(), expected_len, "{msg}");
}

/// Assert the count of campaigns for a given status.
pub fn assert_status_count(
    client: &RegistryContractClient,
    status: &CampaignStatus,
    expected: u32,
    msg: &str,
) {
    assert_eq!(
        client.list_by_status(status, &0, &1000).len(),
        expected,
        "{msg}"
    );
}
