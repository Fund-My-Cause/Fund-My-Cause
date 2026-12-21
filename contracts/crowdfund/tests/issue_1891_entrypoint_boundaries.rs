//! Regression coverage for the public entrypoint behavior touched by the
//! crowdfund module split in issue #1891.
#![cfg(test)]

use soroban_sdk::{testutils::Address as _, Address, Env};

use crowdfund::ContractError;

mod common;
use common::setup;

#[test]
fn public_entrypoints_preserve_boundary_errors() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000, 100, None);
    let stranger = Address::generate(&env);

    assert_eq!(
        c.client.try_contribute(&stranger, &99, &c.token_id, &None),
        Err(Ok(ContractError::BelowMinimum))
    );
    assert_eq!(
        c.client.try_contribute(&stranger, &0, &c.token_id, &None),
        Err(Ok(ContractError::BelowMinimum))
    );
    assert_eq!(
        c.client.try_refund_single(&stranger),
        Err(Ok(ContractError::NoContributionToRefund))
    );
    assert_eq!(
        c.client.try_withdraw(),
        Err(Ok(ContractError::CampaignStillActive))
    );
}
