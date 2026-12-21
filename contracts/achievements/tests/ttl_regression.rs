//! Storage lifetime regression coverage for achievement entries (#1902).
#![cfg(test)]

mod common;

use achievements::ContractError;
use common::deploy_and_init;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    Address, Env, String,
};

#[test]
fn achievement_entry_remains_readable_after_ledger_advances() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);
    let user = Address::generate(&env);

    client.unlock_achievement(&user, &2, &String::from_str(&env, "ttl-regression"));
    let before = env.ledger().sequence();
    env.ledger().set_sequence_number(before + 100);

    assert_eq!(client.get_achievements(&user).len(), 1);
    assert_eq!(client.get_points(&user), 150);
}

#[test]
fn legacy_instance_data_survives_large_ledger_advance() {
    // The existing instance storage entry remains readable after ledger
    // advancement while the contract instance remains live.
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);
    let user = Address::generate(&env);
    client.unlock_achievement(&user, &2, &String::from_str(&env, "still-live"));

    env.ledger()
        .set_sequence_number(env.ledger().sequence() + 100);
    assert_eq!(
        client.try_unlock_achievement(&user, &2, &String::from_str(&env, "again")),
        Err(Ok(ContractError::AchievementAlreadyUnlocked))
    );
}
