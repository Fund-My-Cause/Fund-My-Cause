#![no_std]
#![warn(clippy::pedantic, clippy::nursery, clippy::suspicious, clippy::perf)]
#![allow(clippy::module_name_repetitions)]

mod access_control;
mod error;
pub mod events;
mod issuance;
pub mod math;
mod validation;

#[cfg(any(test, feature = "testutils"))]
pub mod test_utils;

pub use access_control::AccessControl;
pub use error::{AchievementsError, CommonError};
pub use events::EVENT_SCHEMA_VERSION;
pub use events::{topics, EventEmitter};
pub use issuance::IssuanceValidator;
pub use math::{
    apply_bps, apply_bps_saturating, proportional, ratio_bps, BASIS_POINTS_MAX, REWARD_DIVISOR,
};
pub use validation::{
    validate_amount_range, validate_deadline, validate_goal, validate_positive_amount,
};
