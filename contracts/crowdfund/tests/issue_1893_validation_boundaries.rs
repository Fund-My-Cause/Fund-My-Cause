//! Boundary regressions for shared generic campaign validation.
#![cfg(test)]

use crowdfund::{Category, ContractError, CrowdfundContract, CrowdfundContractClient};
use soroban_sdk::{testutils::Ledger, Env};

#[test]
fn initialize_preserves_validation_boundary_errors() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(100);
    let id = env.register_contract(None, CrowdfundContract);
    let client = CrowdfundContractClient::new(&env, &id);
    let creator = soroban_sdk::Address::generate(&env);
    let token = soroban_sdk::Address::generate(&env);
    let title = soroban_sdk::String::from_str(&env, "Boundary");
    let description = soroban_sdk::String::from_str(&env, "Validation boundary test");

    let init = |goal: i128, deadline: u64, min: i128, max: i128| {
        client.try_initialize(
            &creator,
            &token,
            &goal,
            &deadline,
            &min,
            &max,
            &title,
            &description,
            &None,
            &None,
            &None,
            &Category::Other,
            &None,
            &None,
        )
    };
    assert_eq!(init(1, 101, 0, 0), Ok(Ok(())));

    let invalid_env = Env::default();
    invalid_env.mock_all_auths();
    invalid_env.ledger().set_timestamp(100);
    let invalid_id = invalid_env.register_contract(None, CrowdfundContract);
    let invalid_client = CrowdfundContractClient::new(&invalid_env, &invalid_id);
    let invalid_creator = soroban_sdk::Address::generate(&invalid_env);
    let invalid_token = soroban_sdk::Address::generate(&invalid_env);
    assert_eq!(
        invalid_client.try_initialize(
            &invalid_creator,
            &invalid_token,
            &1,
            &100,
            &0,
            &0,
            &soroban_sdk::String::from_str(&invalid_env, "Boundary"),
            &soroban_sdk::String::from_str(&invalid_env, "Validation boundary test"),
            &None,
            &None,
            &None,
            &Category::Other,
            &None,
            &None
        ),
        Err(Ok(ContractError::InvalidDeadline))
    );
}
