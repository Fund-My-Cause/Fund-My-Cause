//! Event-family contract regressions complement the detailed snapshots.
#![cfg(test)]
#![allow(deprecated)]

use crowdfund::{
    CrowdfundContract, CrowdfundContractClient, EventInitialized, EVENT_SCHEMA_VERSION,
};
use soroban_sdk::{
    testutils::{Address as _, Events as _},
    Address, Env, Symbol, TryFromVal,
};

#[test]
fn initialization_emits_one_versioned_campaign_family_event() {
    let env = Env::default();
    env.mock_all_auths();
    let creator = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let token_id = env.register_stellar_asset_contract(token_admin);
    let id = env.register_contract(None, CrowdfundContract);
    let client = CrowdfundContractClient::new(&env, &id);
    client.initialize(
        &creator,
        &token_id,
        &1_000,
        &10_000,
        &100,
        &0,
        &soroban_sdk::String::from_str(&env, "Title"),
        &soroban_sdk::String::from_str(&env, "Description"),
        &None,
        &None,
        &None,
        &crowdfund::Category::Other,
        &None,
        &None,
    );

    let matching: Vec<_> = env
        .events()
        .all()
        .iter()
        .filter(|(address, topics, _)| {
            if *address != id || topics.len() != 2 {
                return false;
            }
            Symbol::try_from_val(&env, &topics.get(1).unwrap())
                .is_ok_and(|topic| topic == Symbol::new(&env, "initialized"))
        })
        .collect();
    assert_eq!(matching.len(), 1);
    let (_, _, data) = matching.first().unwrap();
    let event = EventInitialized::try_from_val(&env, data).unwrap();
    assert_eq!(event.creator, creator);
    assert_eq!(event.goal, 1_000);
    assert_eq!(event.schema_version, EVENT_SCHEMA_VERSION);
}
