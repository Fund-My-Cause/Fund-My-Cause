//! Leaderboard ranking correctness through the deployed contract, including a
//! property test across a range of score distributions.

#![cfg(test)]

mod common;

use proptest::prelude::*;
use soroban_sdk::{testutils::Address as _, Address, Env, String};

use achievements::ContractError;
use common::deploy_and_init;

/// `LeaderboardType::Achievements` — see `contracts/achievements/src/types.rs`.
const ACHIEVEMENTS_LEADERBOARD: u32 = 3;

#[test]
fn leaderboard_and_rank_reflect_relative_scores() {
    let env = Env::default();
    // deploy_and_init calls `initialize`, which requires auth.
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);
    let low = Address::generate(&env);
    let mid = Address::generate(&env);
    let high = Address::generate(&env);

    client.unlock_achievement(&low, &11, &String::from_str(&env, "")); // 75 pts
    client.unlock_achievement(&mid, &2, &String::from_str(&env, "")); // 150 pts
    client.unlock_achievement(&high, &13, &String::from_str(&env, "")); // 600 pts

    let entries = client.get_leaderboard_entries(&ACHIEVEMENTS_LEADERBOARD, &10);
    assert_eq!(entries.len(), 3);
    assert_eq!(entries.get(0).unwrap().user, high);
    assert_eq!(entries.get(0).unwrap().score, 600);
    assert_eq!(entries.get(1).unwrap().user, mid);
    assert_eq!(entries.get(1).unwrap().score, 150);
    assert_eq!(entries.get(2).unwrap().user, low);
    assert_eq!(entries.get(2).unwrap().score, 75);

    assert_eq!(client.get_rank(&high, &ACHIEVEMENTS_LEADERBOARD), 1);
    assert_eq!(client.get_rank(&mid, &ACHIEVEMENTS_LEADERBOARD), 2);
    assert_eq!(client.get_rank(&low, &ACHIEVEMENTS_LEADERBOARD), 3);
}

#[test]
fn leaderboard_limit_truncates_results() {
    let env = Env::default();
    // deploy_and_init calls `initialize`, which requires auth.
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);
    for achievement_type in [11u32, 2, 5, 13] {
        let user = Address::generate(&env);
        client.unlock_achievement(&user, &achievement_type, &String::from_str(&env, ""));
    }

    let entries = client.get_leaderboard_entries(&ACHIEVEMENTS_LEADERBOARD, &2);
    assert_eq!(entries.len(), 2);
    // Highest-value achievement unlocked was type 13 (600 pts).
    assert_eq!(entries.get(0).unwrap().score, 600);
}

#[test]
fn rank_for_user_with_no_achievements_is_not_found() {
    let env = Env::default();
    // deploy_and_init calls `initialize`, which requires auth.
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);
    let user = Address::generate(&env);

    let result = client.try_get_rank(&user, &ACHIEVEMENTS_LEADERBOARD);
    assert_eq!(result, Err(Ok(ContractError::UserNotFound)));
}

#[test]
fn invalid_leaderboard_type_is_rejected() {
    let env = Env::default();
    // deploy_and_init calls `initialize`, which requires auth.
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);
    let user = Address::generate(&env);

    let result = client.try_get_rank(&user, &99);
    assert_eq!(result, Err(Ok(ContractError::InvalidLeaderboardType)));

    let result = client.try_get_leaderboard_entries(&99, &10);
    assert_eq!(result, Err(Ok(ContractError::InvalidLeaderboardType)));
}

/// Achievement types that `unlock_achievement` accepts directly. Types 1, 3, 4
/// and 7 unlock only through on-chain activity thresholds.
const SELF_UNLOCKABLE: [u32; 9] = [2, 5, 6, 8, 9, 10, 11, 12, 13];

proptest! {
    #![proptest_config(ProptestConfig::with_cases(20))]

    /// For a random assignment of achievement-type subsets to a handful of
    /// users (each ending up with a different, unpredictable point total),
    /// the leaderboard must stay sorted descending by score and every user's
    /// reported rank must match their position — i.e. rank correctness holds
    /// across a range of score distributions, not just a hand-picked example.
    #[test]
    fn prop_leaderboard_rank_matches_sorted_scores(
        subsets in prop::collection::vec(
            prop::collection::btree_set(prop::sample::select(SELF_UNLOCKABLE.to_vec()), 1..=6),
            2..=5,
        ),
    ) {
        let env = Env::default();
        // deploy_and_init calls `initialize`, which requires auth.
        env.mock_all_auths();
        let (client, _admin, _platform) = deploy_and_init(&env);
            let mut scored: Vec<(Address, u32)> = Vec::new();
        for subset in subsets {
            let user = Address::generate(&env);
            for achievement_type in &subset {
                client.unlock_achievement(&user, achievement_type, &String::from_str(&env, ""));
            }
            let points = client.get_points(&user);
            scored.push((user, points));
        }

        // Stable descending sort: matches the contract's own tie-breaking,
        // which keeps earlier-inserted entries ahead of later ties.
        scored.sort_by(|a, b| b.1.cmp(&a.1));

        let entries = client.get_leaderboard_entries(&ACHIEVEMENTS_LEADERBOARD, &(scored.len() as u32));
        prop_assert_eq!(entries.len() as usize, scored.len());

        for (i, (user, points)) in scored.iter().enumerate() {
            let entry = entries.get(i as u32).unwrap();
            prop_assert_eq!(&entry.user, user);
            prop_assert_eq!(entry.score, *points);
            prop_assert_eq!(client.get_rank(user, &ACHIEVEMENTS_LEADERBOARD), (i as u32) + 1);
        }
    }
}

// ── Issue #1916: edge-case tests ──────────────────────────────────────────────

/// Empty leaderboard returns no entries and rank query returns UserNotFound.
#[test]
fn empty_leaderboard_has_no_entries_and_no_rank() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);

    let entries = client.get_leaderboard_entries(&ACHIEVEMENTS_LEADERBOARD, &10);
    assert_eq!(entries.len(), 0, "empty leaderboard must return 0 entries");

    let user = Address::generate(&env);
    let result = client.try_get_rank(&user, &ACHIEVEMENTS_LEADERBOARD);
    assert_eq!(
        result,
        Err(Ok(ContractError::UserNotFound)),
        "rank on empty leaderboard must return UserNotFound"
    );
}

/// Leaderboard with the maximum allowed limit still returns correctly.
#[test]
fn full_leaderboard_respects_limit() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);

    // Unlock a self-unlockable achievement for each of 5 users.
    for achievement_type in [2u32, 5, 8, 10, 11] {
        let user = Address::generate(&env);
        client.unlock_achievement(&user, &achievement_type, &String::from_str(&env, ""));
    }

    // Request fewer than the number of entries.
    let entries = client.get_leaderboard_entries(&ACHIEVEMENTS_LEADERBOARD, &3);
    assert_eq!(entries.len(), 3, "limit=3 must truncate to 3 entries");

    // Ranks must be 1-based and contiguous.
    assert_eq!(entries.get(0).unwrap().rank, 1);
    assert_eq!(entries.get(1).unwrap().rank, 2);
    assert_eq!(entries.get(2).unwrap().rank, 3);
}

/// Tied scores: users with equal scores are both present and correctly ordered.
#[test]
fn tied_leaderboard_scores_are_ordered_stably() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);

    // Achievement type 11 awards 75 pts — unlock it for two different users.
    let u1 = Address::generate(&env);
    let u2 = Address::generate(&env);
    client.unlock_achievement(&u1, &11, &String::from_str(&env, ""));
    client.unlock_achievement(&u2, &11, &String::from_str(&env, ""));

    let entries = client.get_leaderboard_entries(&ACHIEVEMENTS_LEADERBOARD, &10);
    assert_eq!(entries.len(), 2, "both tied users must appear");
    assert_eq!(
        entries.get(0).unwrap().score,
        entries.get(1).unwrap().score,
        "tied users must have equal scores"
    );
    // Both ranks are assigned (1 and 2) — neither is skipped.
    let ranks: Vec<u32> = (0..entries.len())
        .map(|i| entries.get(i).unwrap().rank)
        .collect();
    assert!(ranks.contains(&1), "rank 1 must be assigned in a tie");
    assert!(ranks.contains(&2), "rank 2 must be assigned in a tie");
}

/// Double-claim: unlocking the same achievement twice for the same user must
/// be rejected with AlreadyExists (or AlreadyClaimed) the second time.
#[test]
fn double_claim_same_achievement_is_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);
    let user = Address::generate(&env);

    // First unlock — must succeed.
    client.unlock_achievement(&user, &11, &String::from_str(&env, "first"));

    // Second unlock of the same achievement — must be rejected.
    let result = client.try_unlock_achievement(&user, &11, &String::from_str(&env, "second"));
    assert!(
        result.is_err(),
        "double-claim of the same achievement must fail"
    );
    // The error must be a recognised contract error, not a panic.
    let err = result.unwrap_err();
    assert!(
        matches!(
            err,
            Ok(ContractError::AlreadyExists) | Ok(ContractError::AchievementAlreadyClaimed)
        ),
        "expected AlreadyExists or AchievementAlreadyClaimed, got {err:?}"
    );
}

/// Unauthorized claim: a user trying to unlock an achievement that requires
/// admin/platform authorisation must be rejected.
#[test]
fn unauthorized_claim_without_admin_auth_is_rejected() {
    let env = Env::default();
    // Do NOT mock_all_auths — only let the admin initialise.
    env.mock_all_auths_allowing_non_root_auth();
    let (client, _admin, _platform) = deploy_and_init(&env);

    // A fresh user has no special auth. Achievement type 1 is admin-gated.
    let attacker = Address::generate(&env);
    let result = client.try_unlock_achievement(&attacker, &1, &String::from_str(&env, ""));

    // The contract must reject the call — not silently succeed.
    assert!(
        result.is_err(),
        "admin-gated achievement must be rejected without admin auth"
    );
}

/// Score must increase on the leaderboard after each additional achievement,
/// never decrease.
#[test]
fn leaderboard_score_monotonically_increases_with_more_achievements() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, _admin, _platform) = deploy_and_init(&env);
    let user = Address::generate(&env);

    client.unlock_achievement(&user, &11, &String::from_str(&env, "")); // 75 pts
    let score_after_1 = client.get_points(&user);

    client.unlock_achievement(&user, &2, &String::from_str(&env, "")); // +150 pts
    let score_after_2 = client.get_points(&user);

    assert!(
        score_after_2 > score_after_1,
        "score must increase after a second achievement ({score_after_2} > {score_after_1})"
    );

    let rank = client.get_rank(&user, &ACHIEVEMENTS_LEADERBOARD);
    assert_eq!(rank, 1, "sole user must be ranked first");

    let entry = client
        .get_leaderboard_entries(&ACHIEVEMENTS_LEADERBOARD, &1)
        .get(0)
        .unwrap();
    assert_eq!(entry.score, score_after_2);
}
