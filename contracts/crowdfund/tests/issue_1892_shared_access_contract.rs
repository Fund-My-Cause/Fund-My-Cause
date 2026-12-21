//! Contract-level regression coverage for shared stored-role authorization.
#![cfg(test)]

use crowdfund::ContractError;
use soroban_sdk::{testutils::Address as _, Address, Env};

mod common;
use common::setup;

#[test]
fn admin_authorization_uses_stored_admin_and_maps_missing_role() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000, 10_000, None);
    let allowed = Address::generate(&env);
    assert!(c.client.try_add_to_allowlist(&allowed).is_ok());

    let fresh_env = Env::default();
    fresh_env.mock_all_auths();
    let fresh_id = fresh_env.register_contract(None, crowdfund::CrowdfundContract);
    let fresh_client = crowdfund::CrowdfundContractClient::new(&fresh_env, &fresh_id);
    let stranger = Address::generate(&fresh_env);
    assert_eq!(
        fresh_client.try_add_to_allowlist(&stranger),
        Err(Ok(ContractError::InvalidAddress))
    );
}
