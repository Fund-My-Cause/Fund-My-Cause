/**
 * Gamification types and interfaces for Fund My Cause.
 * Defines achievement, leaderboard, referral, and challenge structures.
 */

/**
 * Achievement badge types
 */
export enum AchievementType {
  // Contribution achievements
  FIRST_CONTRIBUTION = "first_contribution",
  SUPER_SUPPORTER = "super_supporter",
  MEGA_DONOR = "mega_donor",
  CONSISTENT_CONTRIBUTOR = "consistent_contributor",

  // Social achievements
  SOCIAL_BUTTERFLY = "social_butterfly",
  VIRAL_SHARER = "viral_sharer",
  REFERRAL_CHAMPION = "referral_champion",

  // Engagement achievements
  CAMPAIGN_COMPLETIONIST = "campaign_completionist",
  MILESTONE_HUNTER = "milestone_hunter",
  COMMUNITY_SUPPORTER = "community_supporter",

  // Special achievements
  EARLY_BIRD = "early_bird",
  GOAL_CRUSHER = "goal_crusher",
  TRENDING_BACKER = "trending_backer",
}

/**
 * Achievement tier (rarity)
 */
export enum AchievementTier {
  COMMON = "common",
  UNCOMMON = "uncommon",
  RARE = "rare",
  EPIC = "epic",
  LEGENDARY = "legendary",
}

/**
 * Single achievement earned by a user
 */
export interface Achievement {
  id: string;
  type: AchievementType;
  tier: AchievementTier;
  title: string;
  description: string;
  icon: string;
  earnedAt: number; // Unix timestamp
  isNFT?: boolean;
  nftContractId?: string;
  nftTokenId?: string;
  unlockedPercentage?: number; // 0-100, percentage of users with this achievement
}

/**
 * User achievement progress
 */
export interface AchievementProgress {
  type: AchievementType;
  title: string;
  description: string;
  progress: number; // Current progress
  required: number; // Required to unlock
  isUnlocked: boolean;
  unlockedAt?: number;
  icon: string;
  tier: AchievementTier;
}

/**
 * User gamification profile
 */
export interface GamificationProfile {
  address: string;
  achievements: Achievement[];
  totalPoints: number;
  contributionStreak: number;
  lastContributionDate?: number;
  referralCode: string;
  referralsCount: number;
  leaderboardRank?: number;
  level: number; // 1-100, increases with points
  badge?: string; // Current badge/title
}

/**
 * Leaderboard entry
 */
export interface LeaderboardEntry {
  rank: number;
  address: string;
  displayName?: string;
  totalPoints: number;
  contributionCount: number;
  level: number;
  achievements: number; // Count of achievements
  badge?: string;
}

/**
 * User contribution record for leaderboard.
 * Distinct from the shared ContributionRecord in @fund-my-cause/types
 * which represents contract-level contribution data.
 */

/**
 * Referral information
 */
export interface Referral {
  referrerAddress: string;
  refereeAddress: string;
  referralCode: string;
  createdAt: number;
  firstContributionAt?: number;
  rewardClaimed: boolean;
  rewardAmount: number; // In stroops
}

/**
 * Referral reward tier
 */
export interface ReferralRewardTier {
  name: string;
  requiredReferrals: number;
  rewardAmount: number; // In stroops
  bonus: number; // Bonus multiplier (e.g., 1.5 = 50% bonus)
}

/**
 * Challenge/competition
 */

/**
 * Challenge leaderboard entry
 */

/**
 * User streak information
 */

/**
 * Milestone celebration
 */

/**
 * Achievement unlocked event
 */
export interface AchievementUnlockedEvent {
  achievement: Achievement;
  unlockedAt: number;
  userLevel: number;
  pointsEarned: number;
  milestone: boolean; // First time this tier has been reached
}

/**
 * Leaderboard filter options
 */

/**
 * Social share configuration
 */

/**
 * Gamification statistics
 */

/**
 * User profile with gamification data
 */

/**
 * Basic referral info for display
 */

/**
 * Notification for gamification events
 */
