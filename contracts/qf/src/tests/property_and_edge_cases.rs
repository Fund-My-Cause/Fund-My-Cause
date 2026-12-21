//! Edge-case and property-based coverage for the quadratic-funding matching
//! formula (`QuadraticFunding::calculate`).
//!
//! Added to close a coverage gap: the matching math is numerically
//! sensitive (integer square roots, checked division against a running sum,
//! saturating totals against the matching pool), so it needs explicit
//! coverage for zero contributors, a single contributor, and maximum-value
//! (`i128::MAX`) inputs, plus randomized property tests that hold for any
//! valid input rather than a handful of hand-picked cases.

#![cfg(test)]

use soroban_sdk::{Env, Map};

use crate::{QFError, QFInput, QuadraticFunding};

fn env() -> Env {
    Env::default()
}

// ---------------------------------------------------------------------
// Zero-contributor edge cases
// ---------------------------------------------------------------------

#[test]
fn zero_contributions_map_returns_no_contributions_error() {
    let e = env();
    let input = QFInput {
        matching_pool: 1_000,
        contributions: Map::new(&e),
        contributor_counts: Map::new(&e),
        min_threshold: 0,
    };

    let result = QuadraticFunding::calculate(input);
    assert_eq!(result, Err(QFError::NoContributions));
}

#[test]
fn all_zero_contributor_counts_returns_no_contributions_error() {
    let e = env();
    let recipient = soroban_sdk::Address::generate(&e);

    let mut contributions = Map::new(&e);
    contributions.set(recipient.clone(), 500i128);

    let mut contributor_counts = Map::new(&e);
    contributor_counts.set(recipient, 0u64);

    let input = QFInput {
        matching_pool: 1_000,
        contributions,
        contributor_counts,
        min_threshold: 0,
    };

    // Every recipient has a zero contributor count, so the sqrt-sum stays
    // zero and the calculation must fail cleanly rather than divide by zero.
    let result = QuadraticFunding::calculate(input);
    assert_eq!(result, Err(QFError::NoContributions));
}

#[test]
fn zero_or_negative_matching_pool_is_rejected() {
    let e = env();
    let recipient = soroban_sdk::Address::generate(&e);
    let mut contributions = Map::new(&e);
    contributions.set(recipient.clone(), 100i128);
    let mut contributor_counts = Map::new(&e);
    contributor_counts.set(recipient, 1u64);

    for pool in [0i128, -1i128, i128::MIN] {
        let input = QFInput {
            matching_pool: pool,
            contributions: contributions.clone(),
            contributor_counts: contributor_counts.clone(),
            min_threshold: 0,
        };
        assert_eq!(
            QuadraticFunding::calculate(input),
            Err(QFError::InvalidPoolAmount)
        );
    }
}

// ---------------------------------------------------------------------
// Single-contributor edge case
// ---------------------------------------------------------------------

#[test]
fn single_contributor_receives_entire_matching_pool() {
    let e = env();
    let recipient = soroban_sdk::Address::generate(&e);

    let mut contributions = Map::new(&e);
    contributions.set(recipient.clone(), 250i128);

    let mut contributor_counts = Map::new(&e);
    contributor_counts.set(recipient.clone(), 1u64);

    let input = QFInput {
        matching_pool: 1_000,
        contributions,
        contributor_counts,
        min_threshold: 0,
    };

    let result = QuadraticFunding::calculate(input).expect("single contributor should succeed");

    // Only one recipient with the only nonzero sqrt weight; it should absorb
    // the full matching pool and the recipient count should be one.
    assert_eq!(result.recipients_funded, 1);
    assert_eq!(result.total_distributed, 1_000);
    assert_eq!(result.remaining_pool, 0);
    assert_eq!(result.allocations.get(recipient), Some(1_250));
}

// ---------------------------------------------------------------------
// Maximum-value / overflow edge cases
// ---------------------------------------------------------------------

#[test]
fn maximum_value_inputs_do_not_silently_wrap() {
    let e = env();
    let recipient = soroban_sdk::Address::generate(&e);

    let mut contributions = Map::new(&e);
    contributions.set(recipient.clone(), i128::MAX);

    let mut contributor_counts = Map::new(&e);
    // A very large contributor count pushes `matching_pool * sqrt(count)`
    // toward i128::MAX; the implementation must return `Overflow` via
    // checked_mul rather than wrap around to a bogus (possibly negative)
    // allocation.
    contributor_counts.set(recipient.clone(), u64::MAX);

    let input = QFInput {
        matching_pool: i128::MAX,
        contributions,
        contributor_counts,
        min_threshold: 0,
    };

    let result = QuadraticFunding::calculate(input);
    match result {
        Err(QFError::Overflow) => {}
        Err(other) => panic!("expected Overflow, got {other:?}"),
        Ok(r) => {
            // If it didn't overflow (small sqrt weight relative to pool),
            // the total distributed must never exceed the matching pool
            // and must never be negative -- i.e. no silent wraparound.
            assert!(r.total_distributed <= i128::MAX);
            assert!(r.total_distributed >= 0);
        }
    }
}

#[test]
fn contribution_near_i128_max_with_matching_does_not_overflow_silently() {
    let e = env();
    let recipient = soroban_sdk::Address::generate(&e);

    let mut contributions = Map::new(&e);
    // A contribution close to i128::MAX combined with any positive matching
    // would overflow on `checked_add`; the function must surface
    // `QFError::Overflow` rather than wrapping to a negative total.
    contributions.set(recipient.clone(), i128::MAX - 10);

    let mut contributor_counts = Map::new(&e);
    contributor_counts.set(recipient.clone(), 4u64);

    let input = QFInput {
        matching_pool: 1_000,
        contributions,
        contributor_counts,
        min_threshold: 0,
    };

    let result = QuadraticFunding::calculate(input);
    if let Ok(r) = &result {
        assert!(r.total_distributed >= 0);
        assert!(r.total_distributed <= 1_000);
    }
    // Either a clean success bounded within the pool, or an explicit
    // Overflow error -- never a panic and never a negative allocation.
    if let Err(err) = result {
        assert!(matches!(err, QFError::Overflow | QFError::NegativePayout));
    }
}

// ---------------------------------------------------------------------
// Property-based tests (proptest) over randomized inputs
// ---------------------------------------------------------------------

mod proptests {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        /// For any valid combination of pool size, contribution amount, and
        /// contributor count, the matching engine must never distribute more
        /// than the matching pool, and never produce a negative allocation.
        #[test]
        fn matching_never_exceeds_pool_and_never_negative(
            pool in 1i128..1_000_000_000_000i128,
            contribution in 1i128..1_000_000_000_000i128,
            count in 1u64..1_000_000u64,
        ) {
            let e = env();
            let recipient = soroban_sdk::Address::generate(&e);

            let mut contributions = Map::new(&e);
            contributions.set(recipient.clone(), contribution);
            let mut contributor_counts = Map::new(&e);
            contributor_counts.set(recipient.clone(), count);

            let input = QFInput {
                matching_pool: pool,
                contributions,
                contributor_counts,
                min_threshold: 0,
            };

            match QuadraticFunding::calculate(input) {
                Ok(result) => {
                    prop_assert!(result.total_distributed <= pool);
                    prop_assert!(result.total_distributed >= 0);
                    prop_assert!(result.remaining_pool >= 0);
                    prop_assert!(result.remaining_pool <= pool);
                }
                Err(err) => {
                    // Only checked-arithmetic failures or explicit validation
                    // errors are acceptable outcomes -- never a panic.
                    prop_assert!(matches!(
                        err,
                        QFError::Overflow
                            | QFError::InvalidPoolAmount
                            | QFError::NoContributions
                            | QFError::NegativePayout
                            | QFError::InsufficientPool
                    ));
                }
            }
        }

        /// Monotonicity: increasing a single recipient's contributor count
        /// (holding everything else fixed) must never decrease that
        /// recipient's matching allocation, since its relative weight in the
        /// sqrt-sum can only grow or stay flat.
        #[test]
        fn more_contributors_never_decreases_matching(
            pool in 1i128..1_000_000_000i128,
            contribution in 1i128..1_000_000_000i128,
            low_count in 1u64..1_000u64,
            extra in 0u64..1_000u64,
        ) {
            let e = env();
            let recipient = soroban_sdk::Address::generate(&e);
            let high_count = low_count + extra;

            let run = |count: u64| -> Option<i128> {
                let mut contributions = Map::new(&e);
                contributions.set(recipient.clone(), contribution);
                let mut contributor_counts = Map::new(&e);
                contributor_counts.set(recipient.clone(), count);

                let input = QFInput {
                    matching_pool: pool,
                    contributions,
                    contributor_counts,
                    min_threshold: 0,
                };

                QuadraticFunding::calculate(input)
                    .ok()
                    .map(|r| r.allocations.get(recipient.clone()).unwrap_or(0))
            };

            if let (Some(low_alloc), Some(high_alloc)) = (run(low_count), run(high_count)) {
                // Single-recipient case: matching = pool (sqrt is the only
                // weight), so allocation is invariant to count once count > 0.
                prop_assert_eq!(low_alloc, high_alloc);
            }
        }
    }
}

// ---------------------------------------------------------------------
// Rounding / precision tests
// ---------------------------------------------------------------------
//
// The QF formula computes `matching = pool * sqrt(count) / total_sqrt_sum`
// using integer (floor) division via `proportional`.  For each recipient
// the per-recipient matching is floored independently, so the sum of all
// individual matching amounts can be strictly less than the pool — the
// remainder is returned as `remaining_pool`.  None of the following
// properties may be violated by that rounding:
//
// 1. `total_distributed + remaining_pool == matching_pool` (accounting identity)
// 2. `total_distributed <= matching_pool` (pool never exceeded)
// 3. No individual allocation is negative (no negative payouts)

#[test]
fn rounding_accounting_identity_holds_for_two_equal_recipients() {
    // With two recipients of equal weight, sqrt-sum = 2 * sqrt(n).
    // Each gets pool * sqrt(n) / (2 * sqrt(n)) = pool / 2, floored.
    // remaining_pool picks up any rounding remainder.
    let e = env();
    let r1 = soroban_sdk::Address::generate(&e);
    let r2 = soroban_sdk::Address::generate(&e);

    let pool = 1_001i128; // odd pool so floor(pool/2) leaves a remainder
    let mut contributions = Map::new(&e);
    let mut contributor_counts = Map::new(&e);
    contributions.set(r1.clone(), 500i128);
    contributions.set(r2.clone(), 500i128);
    contributor_counts.set(r1.clone(), 4u64); // sqrt = 2
    contributor_counts.set(r2.clone(), 4u64); // sqrt = 2

    let result = QuadraticFunding::calculate(QFInput {
        matching_pool: pool,
        contributions,
        contributor_counts,
        min_threshold: 0,
    })
    .expect("equal recipients should succeed");

    // Accounting identity: distributed + remaining == pool
    assert_eq!(
        result.total_distributed + result.remaining_pool,
        pool,
        "total_distributed + remaining_pool must equal matching_pool"
    );
    // Safety bound: distributed never exceeds pool
    assert!(result.total_distributed <= pool);
    assert!(result.remaining_pool >= 0);
}

#[test]
fn rounding_never_produces_negative_remaining_pool() {
    // Drive the formula with many recipients of weight 1 each.
    // Integer division means per-recipient matching can be 0 (floor),
    // but remaining_pool must absorb the difference — it must stay >= 0.
    let e = env();
    let pool = 100i128;
    let n = 200u64; // more recipients than pool units, so most get 0 matching

    let mut contributions = Map::new(&e);
    let mut contributor_counts = Map::new(&e);
    for _ in 0..n {
        let addr = soroban_sdk::Address::generate(&e);
        contributions.set(addr.clone(), 10i128);
        contributor_counts.set(addr, 1u64);
    }

    let result = QuadraticFunding::calculate(QFInput {
        matching_pool: pool,
        contributions,
        contributor_counts,
        min_threshold: 0,
    })
    .expect("many-recipients case should succeed");

    assert!(result.total_distributed >= 0);
    assert!(result.remaining_pool >= 0);
    assert!(result.total_distributed <= pool);
    // Accounting identity
    assert_eq!(result.total_distributed + result.remaining_pool, pool);
}

#[test]
fn rounding_single_recipient_full_pool_no_remainder() {
    // A single recipient with contributor_count = 1 → sqrt = 1,
    // total_sqrt_sum = 1, so matching = pool * 1 / 1 = pool exactly.
    // No rounding remainder; remaining_pool must be 0.
    let e = env();
    let recipient = soroban_sdk::Address::generate(&e);
    let pool = 999_999i128;

    let mut contributions = Map::new(&e);
    let mut contributor_counts = Map::new(&e);
    contributions.set(recipient.clone(), 100i128);
    contributor_counts.set(recipient.clone(), 1u64);

    let result = QuadraticFunding::calculate(QFInput {
        matching_pool: pool,
        contributions,
        contributor_counts,
        min_threshold: 0,
    })
    .expect("single recipient should succeed");

    assert_eq!(result.total_distributed, pool, "single recipient absorbs entire pool");
    assert_eq!(result.remaining_pool, 0, "no remainder for single recipient");
    assert_eq!(result.total_distributed + result.remaining_pool, pool);
}

mod rounding_proptests {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        /// For any valid input the accounting identity must hold:
        /// `total_distributed + remaining_pool == matching_pool`.
        /// This rules out any implementation path where rounding silently
        /// creates or destroys pool tokens.
        #[test]
        fn accounting_identity_holds_for_any_valid_input(
            pool in 1i128..1_000_000_000i128,
            contribution in 1i128..1_000_000i128,
            count in 1u64..10_000u64,
        ) {
            let e = env();
            let recipient = soroban_sdk::Address::generate(&e);

            let mut contributions = Map::new(&e);
            let mut contributor_counts = Map::new(&e);
            contributions.set(recipient.clone(), contribution);
            contributor_counts.set(recipient.clone(), count);

            let input = QFInput {
                matching_pool: pool,
                contributions,
                contributor_counts,
                min_threshold: 0,
            };

            if let Ok(result) = QuadraticFunding::calculate(input) {
                prop_assert_eq!(
                    result.total_distributed + result.remaining_pool,
                    pool,
                    "accounting identity violated: distributed={} remaining={} pool={}",
                    result.total_distributed, result.remaining_pool, pool
                );
                prop_assert!(result.total_distributed >= 0);
                prop_assert!(result.remaining_pool >= 0);
            }
        }
    }
}

// ── Issue #1917: monotonicity, budget conservation, and rounding regressions ──

mod issue_1917 {
    use super::*;
    use proptest::prelude::*;

    /// Budget conservation: `total_distributed + remaining_pool` must exactly
    /// equal `matching_pool` for any multi-recipient input. No tokens are
    /// created or destroyed by integer rounding.
    #[test]
    fn budget_conservation_two_recipients_with_unequal_weights() {
        let e = env();
        let r1 = soroban_sdk::Address::generate(&e);
        let r2 = soroban_sdk::Address::generate(&e);

        let pool = 10_007i128; // prime → non-trivial rounding remainder
        let mut contributions = Map::new(&e);
        let mut contributor_counts = Map::new(&e);
        contributions.set(r1.clone(), 1_000i128);
        contributions.set(r2.clone(), 1_000i128);
        contributor_counts.set(r1.clone(), 9u64);  // sqrt = 3
        contributor_counts.set(r2.clone(), 25u64); // sqrt = 5

        let result = QuadraticFunding::calculate(QFInput {
            matching_pool: pool,
            contributions,
            contributor_counts,
            min_threshold: 0,
        })
        .expect("two-recipient unequal-weight case should succeed");

        assert_eq!(
            result.total_distributed + result.remaining_pool,
            pool,
            "budget conservation violated: distributed={} remaining={} pool={}",
            result.total_distributed, result.remaining_pool, pool
        );
        assert!(result.total_distributed <= pool);
        assert!(result.remaining_pool >= 0);
    }

    /// Rounding regression: a 1-unit pool split across many recipients must
    /// never produce a negative remaining_pool.
    #[test]
    fn rounding_regression_1_unit_pool_many_recipients() {
        let e = env();
        let pool = 1i128;
        for n in [2u64, 10, 100] {
            let mut contributions = Map::new(&e);
            let mut contributor_counts = Map::new(&e);
            for _ in 0..n {
                let addr = soroban_sdk::Address::generate(&e);
                contributions.set(addr.clone(), 1i128);
                contributor_counts.set(addr, 1u64);
            }
            let result = QuadraticFunding::calculate(QFInput {
                matching_pool: pool,
                contributions,
                contributor_counts,
                min_threshold: 0,
            })
            .expect("1-unit pool must not error");

            assert!(
                result.remaining_pool >= 0,
                "remaining_pool must be >= 0 for n={n}"
            );
            assert_eq!(
                result.total_distributed + result.remaining_pool,
                pool,
                "budget conservation must hold for n={n}"
            );
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(50))]

        /// Strict monotonicity (multi-recipient): when a second recipient is
        /// added to a pool that previously had only one, the first recipient's
        /// allocation must decrease (their relative sqrt weight falls), while
        /// the total pool usage may increase but never exceeds the pool.
        #[test]
        fn monotonicity_additional_recipient_reduces_first_alloc(
            pool      in 10_000i128..1_000_000_000i128,
            contrib   in 1i128..1_000_000i128,
            count     in 1u64..10_000u64,
        ) {
            let e = env();
            let r1 = soroban_sdk::Address::generate(&e);
            let r2 = soroban_sdk::Address::generate(&e);

            let run_one = |recip: soroban_sdk::Address| -> Option<i128> {
                let mut cs = Map::new(&e);
                let mut cc = Map::new(&e);
                cs.set(recip.clone(), contrib);
                cc.set(recip.clone(), count);
                QuadraticFunding::calculate(QFInput {
                    matching_pool: pool,
                    contributions: cs,
                    contributor_counts: cc,
                    min_threshold: 0,
                }).ok().map(|r| r.allocations.get(recip).unwrap_or(0))
            };

            let run_two = || -> Option<(i128, i128)> {
                let mut cs = Map::new(&e);
                let mut cc = Map::new(&e);
                cs.set(r1.clone(), contrib);
                cs.set(r2.clone(), contrib);
                cc.set(r1.clone(), count);
                cc.set(r2.clone(), count);
                QuadraticFunding::calculate(QFInput {
                    matching_pool: pool,
                    contributions: cs,
                    contributor_counts: cc,
                    min_threshold: 0,
                }).ok().map(|r| (
                    r.allocations.get(r1.clone()).unwrap_or(0),
                    r.allocations.get(r2.clone()).unwrap_or(0),
                ))
            };

            if let (Some(alloc_alone), Some((alloc_with_peer, _))) =
                (run_one(r1.clone()), run_two())
            {
                // With equal weights the pool splits evenly; solo gets full pool matching.
                // Adding a peer can only equal or reduce r1's share.
                prop_assert!(
                    alloc_with_peer <= alloc_alone,
                    "adding a peer must not increase r1's allocation: alone={alloc_alone} with_peer={alloc_with_peer}"
                );
            }
        }

        /// Budget conservation proptest: for any valid input the invariant
        /// `total_distributed + remaining_pool == matching_pool` must hold.
        #[test]
        fn budget_conservation_multi_recipient(
            pool       in 1i128..1_000_000_000i128,
            n          in 1u64..20u64,
            contrib    in 1i128..1_000_000i128,
            count      in 1u64..10_000u64,
        ) {
            let e = env();
            let mut contributions = Map::new(&e);
            let mut contributor_counts = Map::new(&e);
            for _ in 0..n {
                let addr = soroban_sdk::Address::generate(&e);
                contributions.set(addr.clone(), contrib);
                contributor_counts.set(addr, count);
            }
            let input = QFInput {
                matching_pool: pool,
                contributions,
                contributor_counts,
                min_threshold: 0,
            };
            if let Ok(r) = QuadraticFunding::calculate(input) {
                prop_assert_eq!(
                    r.total_distributed + r.remaining_pool,
                    pool,
                    "budget conservation: distributed={} remaining={} pool={}",
                    r.total_distributed, r.remaining_pool, pool
                );
                prop_assert!(r.total_distributed >= 0);
                prop_assert!(r.remaining_pool >= 0);
            }
        }
    }

    /// Regression: pool=1, two recipients with count=1 each — both get
    /// matching=0 (floor division), remaining_pool=1 absorbed by pool.
    /// This exact input was identified as a potential rounding edge case.
    #[test]
    fn regression_pool_1_two_recipients_count_1() {
        let e = env();
        let r1 = soroban_sdk::Address::generate(&e);
        let r2 = soroban_sdk::Address::generate(&e);

        let mut contributions = Map::new(&e);
        let mut contributor_counts = Map::new(&e);
        contributions.set(r1.clone(), 10i128);
        contributions.set(r2.clone(), 10i128);
        contributor_counts.set(r1.clone(), 1u64);
        contributor_counts.set(r2.clone(), 1u64);

        let result = QuadraticFunding::calculate(QFInput {
            matching_pool: 1,
            contributions,
            contributor_counts,
            min_threshold: 0,
        })
        .expect("pool=1 two-recipient case must not error");

        // Each recipient gets floor(1 * 1 / 2) = 0 matching; remaining = 1.
        assert_eq!(result.total_distributed + result.remaining_pool, 1);
        assert!(result.remaining_pool >= 0);
    }
}
