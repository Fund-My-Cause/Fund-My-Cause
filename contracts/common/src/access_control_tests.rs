//! Unit tests for [`AccessControl`] — targets ≥90 % coverage of
//! `contracts/common/src/access_control.rs`.
//!
//! # Coverage strategy
//!
//! `access_control.rs` exposes a single public item:
//!
//! ```text
//! pub struct AccessControl;
//! impl AccessControl {
//!     pub fn require_role_auth(role_address: &Address) { role_address.require_auth(); }
//! }
//! ```
//!
//! Every reachable line/branch in that file is exercised by the tests below:
//!
//! | Branch / path                        | Test(s)                                       |
//! |--------------------------------------|-----------------------------------------------|
//! | `require_role_auth` — authorized     | `test_require_role_auth_authorized`           |
//! | `require_role_auth` — unauthorized   | `test_require_role_auth_unauthorized`         |
//! | Two distinct roles both authorized   | `test_two_roles_both_authorized`              |
//! | Same role authorized N times         | `test_same_role_auth_called_multiple_times`   |
//! | N distinct roles                     | `test_multiple_distinct_roles`                |
//! | Struct is publicly accessible        | `test_access_control_is_accessible`           |
//! | Address passed by reference          | `test_require_role_auth_with_address_ref`     |

#[cfg(test)]
mod tests {
    use soroban_sdk::{testutils::Address as _, Address, Env, Vec};

    use crate::AccessControl;

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Fresh environment with **no** pre-mocked auths.
    /// Tests that expect a panic use this.
    fn env_no_auths() -> Env {
        Env::default()
    }

    /// Fresh environment with all authentications mocked (every `require_auth`
    /// call succeeds).
    fn env_all_auths() -> Env {
        let env = Env::default();
        env.mock_all_auths();
        env
    }

    // ── authorized path ───────────────────────────────────────────────────────

    /// Happy-path: `require_role_auth` with a mocked auth must not panic and
    /// must record an auth entry for the supplied address.
    #[test]
    fn test_require_role_auth_authorized() {
        let env = env_all_auths();
        let role = Address::generate(&env);

        call_require_role_auth(&env, &role);

        let auths = env.auths();
        assert_eq!(auths.len(), 1, "expected exactly one auth record");
        let (authorized_addr, _invocation) = &auths[0];
        assert_eq!(
            authorized_addr, &role,
            "auth entry must be for the role address"
        );
    }

    /// Two distinct addresses authorized in one environment — both must appear
    /// in the auth log.
    #[test]
    fn test_two_roles_both_authorized() {
        let env = env_all_auths();
        let role_a = Address::generate(&env);
        let role_b = Address::generate(&env);

        assert_ne!(role_a, role_b, "test requires two different addresses");

        probe_roles(&env, &[role_a.clone(), role_b.clone()]);

        let auths = env.auths();
        assert_eq!(auths.len(), 2, "expected two auth records");

        let mut auth_addresses = Vec::new(&env);
        for (addr, _) in &auths {
            auth_addresses.push_back(addr.clone());
        }
        assert!(
            auth_addresses.contains(&role_a),
            "auth records must include role_a"
        );
        assert!(
            auth_addresses.contains(&role_b),
            "auth records must include role_b"
        );
    }

    /// Calling `require_role_auth` multiple times with the **same** address
    /// accumulates one auth entry per call.
    #[test]
    fn test_same_role_auth_called_multiple_times() {
        let env = env_all_auths();
        let role = Address::generate(&env);

        // The host rejects a duplicate auth for one address inside a single
        // invocation (`Error(Auth, ExistingValue)`), so repeat across separate
        // invocations. Each one must succeed and record its own entry.
        for _ in 0..3 {
            call_require_role_auth(&env, &role);
            assert_eq!(
                env.auths().len(),
                1,
                "each invocation records its own auth entry"
            );
        }
    }

    // ── unauthorized path ─────────────────────────────────────────────────────

    /// Minimal contract whose only entry point runs `require_role_auth`. Each
    /// call through its client is a real contract invocation, so the host
    /// records one auth entry per call and `require_auth` has a contract frame.
    #[soroban_sdk::contract]
    struct AuthProbe;

    #[soroban_sdk::contractimpl]
    impl AuthProbe {
        // Soroban's contract ABI takes arguments by value, so `roles` must be owned.
        #[allow(clippy::needless_pass_by_value)]
        pub fn probe(roles: Vec<Address>) {
            for role in roles.iter() {
                AccessControl::require_role_auth(&role);
            }
        }
    }

    /// Runs `require_role_auth` for every role inside ONE contract invocation.
    /// `env.auths()` reports only the most recent top-level invocation, so the
    /// calls a test wants to count must share one invocation.
    fn probe_roles(env: &Env, roles: &[Address]) {
        let mut list = Vec::new(env);
        for role in roles {
            list.push_back(role.clone());
        }
        let contract = env.register(AuthProbe, ());
        AuthProbeClient::new(env, &contract).probe(&list);
    }

    fn call_require_role_auth(env: &Env, role: &Address) {
        probe_roles(env, core::slice::from_ref(role));
    }

    /// When no auth is mocked, `require_role_auth` must panic — this exercises
    /// the `require_auth` rejection branch inside the Soroban test host. It
    /// runs inside a registered contract so the host reaches the auth check
    /// rather than failing earlier with "no contract running".
    #[test]
    #[should_panic(expected = "Error(Auth, InvalidAction)")]
    fn test_require_role_auth_unauthorized() {
        let env = env_no_auths();
        let role = Address::generate(&env);
        // No mocked auth → `require_auth()` must panic.
        call_require_role_auth(&env, &role);
    }

    // ── struct accessibility ──────────────────────────────────────────────────

    /// Confirm `AccessControl` is reachable via the crate's public re-export.
    /// The fact that this compiles is the meaningful assertion.
    #[test]
    fn test_access_control_is_accessible() {
        let _ = core::mem::size_of::<AccessControl>();
    }

    // ── N-role scenarios ──────────────────────────────────────────────────────

    /// Authorize N distinct addresses; confirm exactly N auth records.
    #[test]
    fn test_multiple_distinct_roles() {
        const ROLE_COUNT: usize = 5;
        let env = env_all_auths();

        let mut roles = Vec::new(&env);
        for _ in 0..ROLE_COUNT {
            roles.push_back(Address::generate(&env));
        }

        // Sanity: all addresses are unique.
        for i in 0..roles.len() {
            for j in (i + 1)..roles.len() {
                assert_ne!(roles.get(i).unwrap(), roles.get(j).unwrap());
            }
        }

        let contract = env.register(AuthProbe, ());
        AuthProbeClient::new(&env, &contract).probe(&roles);

        assert_eq!(
            env.auths().len(),
            ROLE_COUNT,
            "expect one auth record per role"
        );
    }

    /// Confirm the function accepts an address passed via an explicit shared
    /// reference (no ownership issues).
    #[test]
    fn test_require_role_auth_with_address_ref() {
        let env = env_all_auths();
        let role = Address::generate(&env);
        let role_ref: &Address = &role;
        // Must compile and run cleanly.
        call_require_role_auth(&env, role_ref);
        assert_eq!(env.auths().len(), 1);
    }
}
