//! # Shared Error Code Mapping
//!
//! This document maps shared `CommonError` variants and their contract-specific
//! implementations across the Fund-My-Cause smart contracts.
//!
//! Each contract maintains its own `#[contracterror] ContractError` enum to preserve
//! stable on-chain error discriminants (since Soroban error codes are part of the
//! on-chain interface and renumbering would break compatibility). This mapping shows
//! how the shared base errors from `common::CommonError` are composed into each
//! contract's error space via `From<common::CommonError> for ContractError` impls.

use soroban_sdk::contracterror;

// ============================================================================
// SHARED BASE ERRORS (common::CommonError)
// ============================================================================
// Source: contracts/common/src/error.rs
// All contracts implement From<CommonError> to map these variants into their
// contract-specific error space.

/// Shared base error variants (from common/src/error.rs)
#[derive(Copy, Clone, Debug)]
pub enum CommonErrorMapping {
    /// Caller is not authorized to perform this operation.
    Unauthorized = 1,
    /// Requested item was not found.
    NotFound = 2,
    /// Provided input failed validation.
    InvalidInput = 3,
    /// Contract or resource has already been initialized.
    AlreadyInitialized = 4,
    /// Resource already exists.
    AlreadyExists = 5,
    /// Contract has not been initialised yet; required storage key is absent.
    NotInitialized = 6,
    /// Operation blocked because the contract is paused.
    Paused = 7,
    /// Arithmetic overflow detected.
    Overflow = 8,
}

// ============================================================================
// CROWDFUND CONTRACT ERROR MAPPING
// ============================================================================
// Source: contracts/crowdfund/src/errors.rs

/// Crowdfund contract error code mappings
#[derive(Copy, Clone, Debug)]
pub struct CrowdfundErrorMapping;

impl CrowdfundErrorMapping {
    /// Map from CommonError to crowdfund ContractError
    pub const MAPPING: &'static [(&'static str, u32)] = &[
        ("CommonError::Unauthorized → ContractError::Unauthorized", 33),
        ("CommonError::NotFound → ContractError::NotFound", 59),
        ("CommonError::AlreadyInitialized → ContractError::AlreadyInitialized", 1),
        ("CommonError::AlreadyExists → ContractError::InvalidGoal", 12),
        ("CommonError::InvalidInput → ContractError::InvalidInput", 58),
        ("CommonError::NotInitialized → ContractError::InvalidAddress", 70),
        ("CommonError::Paused → ContractError::CampaignPaused", 11),
        ("CommonError::Overflow → ContractError::Overflow", 6),
    ];

    /// Domain-specific error codes (non-overlapping with common variants)
    pub const DOMAIN_ERRORS: &'static [(&'static str, u32)] = &[
        ("CampaignEnded", 2),
        ("CampaignStillActive", 3),
        ("GoalNotReached", 4),
        ("GoalReached", 5),
        ("NotActive", 7),
        ("InvalidFee", 8),
        ("BelowMinimum", 9),
        ("InvalidDeadline", 10),
        ("InvalidGoal", 12),
        ("TokenNotAccepted", 13),
        ("ExceedsMaximum", 14),
        ("NotWhitelisted", 15),
        ("Blacklisted", 16),
        ("InvalidDelegation", 17),
        ("DelegationNotFound", 18),
        ("InvalidTemplate", 19),
        ("VotingEnded", 20),
        ("InvalidRecurringPlan", 21),
        ("RefundLimitExceeded", 22),
        ("VestingNotComplete", 23),
        ("EmergencyLocked", 24),
        ("RateLimitExceeded", 25),
        ("MessageTooLong", 26),
        ("StringEmpty", 27),
        ("StringTooLong", 28),
        ("AmountNotPositive", 29),
        ("SelfFeeAddress", 30),
        ("GoalOverflow", 31),
        ("InsufficientFunds", 32),
        ("InvalidRateLimit", 34),
        ("MultiSigNotMet", 35),
        ("ProposalNotFound", 36),
        ("AlreadyVoted", 37),
        ("NoRewardsConfigured", 38),
        ("NotCreator", 39),
        ("MilestoneNotFound", 40),
        ("MilestoneAlreadyReached", 41),
        ("VerificationNotApproved", 42),
        ("DisputeNotFound", 43),
        ("DisputeAlreadyVoted", 44),
        ("DisputeVotingEnded", 45),
        ("AnalyticsNotAvailable", 46),
        ("GovernanceProposalNotFound", 47),
        ("GovernanceAlreadyVoted", 48),
        ("GovernanceVotingEnded", 49),
        ("GovernanceNotEnoughApprovals", 50),
        ("GovernanceTimelockPending", 51),
        ("GovernanceNotGovernor", 52),
        ("GovernanceProposalNotReady", 53),
        ("GovernanceAlreadyExecuted", 54),
        ("GovernanceEmergencyPaused", 55),
        ("ReentrancyDetected", 56),
        ("EmergencyPauseActive", 57),
        ("WrongCampaignState", 65),
        ("DeadlineNotReached", 66),
        ("NoContributionToRefund", 67),
        ("InvalidInitParams", 68),
        ("AlreadyWithdrawn", 69),
        ("NothingToRefund", 71),
        ("NotPaused", 72),
        ("MetadataTooLong", 73),
        ("InvalidMetadata", 74),
        ("ContributorCapExceeded", 61),
        ("StreamNotConfigured", 62),
        ("StreamNotYetClaimable", 63),
        ("StreamFullyClaimed", 64),
    ];
}

// ============================================================================
// ACHIEVEMENTS CONTRACT ERROR MAPPING
// ============================================================================
// Source: contracts/achievements/src/errors.rs

/// Achievements contract error code mappings
#[derive(Copy, Clone, Debug)]
pub struct AchievementsErrorMapping;

impl AchievementsErrorMapping {
    /// Map from CommonError to achievements ContractError
    pub const MAPPING: &'static [(&'static str, u32)] = &[
        ("CommonError::Unauthorized → ContractError::Unauthorized", 1),
        ("CommonError::NotFound → ContractError::NotFound", 2),
        ("CommonError::AlreadyInitialized → ContractError::AlreadyInitialized", 3),
        ("CommonError::AlreadyExists → ContractError::AlreadyExists", 4),
        ("CommonError::InvalidInput → ContractError::InvalidInput", 5),
        ("CommonError::NotInitialized → ContractError::NotInitialized", 6),
        ("CommonError::Paused → ContractError::Paused", 7),
        ("CommonError::Overflow → ContractError::Overflow", 8),
    ];
}

// ============================================================================
// REGISTRY CONTRACT ERROR MAPPING
// ============================================================================
// Source: contracts/registry/src/errors.rs

/// Registry contract error code mappings
#[derive(Copy, Clone, Debug)]
pub struct RegistryErrorMapping;

impl RegistryErrorMapping {
    /// Map from CommonError to registry ContractError
    pub const MAPPING: &'static [(&'static str, u32)] = &[
        ("CommonError::Unauthorized → ContractError::Unauthorized", 1),
        ("CommonError::NotFound → ContractError::NotFound", 2),
        ("CommonError::AlreadyInitialized → ContractError::AlreadyInitialized", 3),
        ("CommonError::AlreadyExists → ContractError::AlreadyExists", 4),
        ("CommonError::InvalidInput → ContractError::InvalidInput", 5),
        ("CommonError::NotInitialized → ContractError::NotInitialized", 6),
        ("CommonError::Paused → ContractError::Paused", 7),
        ("CommonError::Overflow → ContractError::Overflow", 8),
    ];
}

// ============================================================================
// QF CONTRACT ERROR MAPPING
// ============================================================================
// Source: contracts/qf/src/lib.rs

/// QF contract error code mappings (read-only contract with no overlaps)
#[derive(Copy, Clone, Debug)]
pub struct QfErrorMapping;

impl QfErrorMapping {
    /// Map from CommonError to QF QFError
    /// QF is a pure computation contract with no storage or auth,
    /// so it rarely uses CommonError variants, but they're mapped for consistency.
    pub const MAPPING: &'static [(&'static str, u32)] = &[
        ("CommonError::Unauthorized → QFError::InvalidInput", 1),
        ("CommonError::NotFound → QFError::InvalidInput", 1),
        ("CommonError::AlreadyInitialized → QFError::InvalidInput", 1),
        ("CommonError::AlreadyExists → QFError::InvalidInput", 1),
        ("CommonError::InvalidInput → QFError::InvalidInput", 1),
        ("CommonError::NotInitialized → QFError::InvalidInput", 1),
        ("CommonError::Paused → QFError::InvalidInput", 1),
        ("CommonError::Overflow → QFError::Overflow", 2),
    ];
}

// ============================================================================
// VERIFICATION CHECKLIST
// ============================================================================

/// Verifies no overlaps in error codes across contracts
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verify_crowdfund_no_overlaps() {
        let all_codes: Vec<u32> = CrowdfundErrorMapping::MAPPING
            .iter()
            .chain(CrowdfundErrorMapping::DOMAIN_ERRORS.iter())
            .map(|(_, code)| *code)
            .collect();
        
        let mut sorted = all_codes.clone();
        sorted.sort();
        
        for i in 0..sorted.len() - 1 {
            assert_ne!(sorted[i], sorted[i + 1], 
                "Duplicate error code {} found", sorted[i]);
        }
    }

    #[test]
    fn verify_common_error_coverage() {
        // Verify all 8 CommonError variants are mapped in each contract
        assert_eq!(CrowdfundErrorMapping::MAPPING.len(), 8, 
            "Crowdfund should map all 8 CommonError variants");
        assert_eq!(AchievementsErrorMapping::MAPPING.len(), 8,
            "Achievements should map all 8 CommonError variants");
        assert_eq!(RegistryErrorMapping::MAPPING.len(), 8,
            "Registry should map all 8 CommonError variants");
        assert_eq!(QfErrorMapping::MAPPING.len(), 8,
            "QF should map all 8 CommonError variants");
    }
}
