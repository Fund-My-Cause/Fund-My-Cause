import type { Campaign } from "../packages/types/src/campaign";

export interface UserFixture {
  address: string;
  displayName: string;
  avatarUri: string;
  bio: string;
  socialLinks: string[];
  achievements: never[];
  totalPoints: number;
  contributionStreak: number;
  referralCode: string;
  referralsCount: number;
  level: number;
}

/** Shape of the deterministic E2E campaign (see createE2ETestCampaign). */
export interface E2ETestCampaign {
  id: string;
  contractId: string;
  title: string;
  description: string;
  creator: string;
  goal: number;
  goalXlm: number;
  raised: number;
  raisedXlm: number;
  deadline: number;
  status: string;
  category: string;
  token: string;
  minContribution: number;
  minContributionXlm: number;
  totalContributors: number;
  percentageFunded: number;
  daysRemaining: number;
  image: string | null;
  videoUrl: string | null;
  platformFeeBps: number;
  hasRBACEnabled: boolean;
  createdAt: string;
  updatedAt: string;
  donationAmount: string;
  expectedRaisedAfterDonation: number;
  expectedProgressAfterDonation: number;
}

/** Shape of the intentionally invalid campaign form payload. */
export interface InvalidCampaignPayload {
  contractId: string;
  token: string;
  title: string;
  description: string;
  goal: string;
  minContribution: string;
  deadline: string;
  videoUrl: string;
  feeBps: string;
}

export interface TransactionFixture {
  txHash: string;
  contributor: string;
  amountXlm: number;
  timestamp: string;
  campaignId: string;
  campaignTitle: string;
  status: string;
}

/** Creates a fresh, deterministic campaign fixture with optional overrides. */
export function createCampaignFixture(
  overrides: Partial<Campaign> = {},
): Campaign {
  return {
    id: "campaign-test-001",
    contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
    title: "Clean Water Campaign",
    description: "Provide reliable access to clean water.",
    creator: "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN",
    goal: 1000,
    raised: 450,
    deadline: "2027-12-31T23:59:59.000Z",
    status: "Active",
    token: "native",
    ...overrides,
  };
}

/** Creates a fresh profile/gamification user fixture with optional overrides. */
export function createUserFixture(
  overrides: Partial<UserFixture> = {},
): UserFixture {
  return {
    address: "GUSER0000000000000000000000000000000000000000000000000",
    displayName: "Test User",
    avatarUri: "",
    bio: "Test user bio",
    socialLinks: [],
    achievements: [],
    totalPoints: 100,
    contributionStreak: 1,
    referralCode: "FMTEST123",
    referralsCount: 0,
    level: 1,
    ...overrides,
  };
}

/** Creates a fresh transaction-history fixture with optional overrides. */
export function createTransactionFixture(
  overrides: Partial<TransactionFixture> = {},
): TransactionFixture {
  return {
    txHash: "test-transaction-hash",
    contributor: "GUSER0000000000000000000000000000000000000000000000000",
    amountXlm: 10,
    timestamp: "2026-01-15T12:00:00.000Z",
    campaignId: "campaign-test-001",
    campaignTitle: "Clean Water Campaign",
    status: "Confirmed",
    ...overrides,
  };
}

/**
 * Deterministic campaign used exclusively by E2E tests. Replaces the former
 * `e2e/fixtures/test-campaign.json`; values are static to prevent flakiness.
 */
export function createE2ETestCampaign(
  overrides: Partial<E2ETestCampaign> = {},
): E2ETestCampaign {
  return {
    id: "CTESTCAMPAIGN111111111111111111111111111111111111111111",
    contractId: "CTESTCAMPAIGN111111111111111111111111111111111111111111",
    title: "E2E Test Campaign — Clean Water Initiative",
    description:
      "A deterministic, seeded campaign used exclusively by E2E tests. Static values prevent flakiness across runs.",
    creator: "GCREATOR111111111111111111111111111111111111111111111",
    goal: 10000000000,
    goalXlm: 1000,
    raised: 3000000000,
    raisedXlm: 300,
    deadline: 9999999999,
    status: "ACTIVE",
    category: "Environment",
    token: "CTOKEN11111111111111111111111111111111111111111111111",
    minContribution: 10000000,
    minContributionXlm: 1,
    totalContributors: 12,
    percentageFunded: 30.0,
    daysRemaining: 365,
    image: null,
    videoUrl: null,
    platformFeeBps: 250,
    hasRBACEnabled: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    donationAmount: "10",
    expectedRaisedAfterDonation: 310,
    expectedProgressAfterDonation: 31.0,
    ...overrides,
  };
}

/**
 * Deliberately invalid campaign payload used to exercise form validation.
 * Replaces the former `e2e/fixtures/test-campaign-invalid.json`.
 */
export function createInvalidCampaignPayload(
  overrides: Partial<InvalidCampaignPayload> = {},
): InvalidCampaignPayload {
  return {
    contractId: "INVALID_CONTRACT_ID",
    token: "   ",
    title:
      "E2E Campaign Test with an extremely long title that exceeds the maximum limit of one hundred characters to trigger validation error",
    description: "",
    goal: "-100",
    minContribution: "200",
    deadline: "2020-01-01",
    videoUrl: "http://not-secure.com",
    feeBps: "15000",
    ...overrides,
  };
}
