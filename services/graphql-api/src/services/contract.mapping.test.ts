import { describe, expect, it } from "vitest";
import { ContractService } from "./contract.js";

describe("ContractService mapping regressions (#1868)", () => {
  it("maps fetched contract fields, optional platform configuration, and stroop timestamps", async () => {
    const service = new ContractService({
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    });
    const info = {
      creator: "GCREATOR",
      token: "native",
      goal: 900n,
      deadline: 1_800_000_000n,
      min_contribution: 2n,
      max_contribution: 80n,
      title: "Community garden",
      description: "A shared growing space",
      status: "Active",
      category: "Charity",
      has_platform_config: false,
      platform_fee_bps: 125,
      platform_address: "GPLATFORM",
    };
    const stats = {
      total_raised: 300n,
      gross_raised: 315n,
      goal: 900n,
      soft_cap: 0n,
      stretch_goal: 0n,
      progress_bps: 3333,
      contributor_count: 4,
      average_contribution: 75n,
      largest_contribution: 150n,
    };
    const view = async <T>(_id: string, method: string): Promise<T> =>
      (method === "get_campaign_info" ? info : stats) as T;
    Object.assign(service, { view });

    const campaign = await service.getCampaign("CAMP123");

    expect(campaign).toMatchObject({
      id: "CAMP123",
      contractId: "CAMP123",
      title: "Community garden",
      description: "A shared growing space",
      creator: "GCREATOR",
      goal: 900n,
      raised: 300n,
      deadline: new Date(Number(info.deadline) * 1000).toISOString(),
      status: "Active",
      category: "Charity",
      minContribution: 2n,
      maxContribution: 80n,
      totalContributors: 4,
      token: "native",
      hasRBACEnabled: false,
    });
    expect(campaign?.platformFeeBps).toBeUndefined();
    expect(campaign?.createdAt).toEqual(expect.any(String));
    expect(campaign?.updatedAt).toEqual(expect.any(String));
  });

  it("includes platform fee mapping when the contract enables platform configuration", async () => {
    const service = new ContractService({
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    });
    const view = async <T>(_id: string, method: string): Promise<T> =>
      (method === "get_campaign_info"
        ? {
            creator: "GCREATOR",
            token: "native",
            goal: 10n,
            deadline: 1n,
            min_contribution: 1n,
            max_contribution: 5n,
            title: "Configured",
            description: "Configured campaign",
            status: "Paused",
            category: "Other",
            has_platform_config: true,
            platform_fee_bps: 250,
            platform_address: "GPLATFORM",
          }
        : {
            total_raised: 0n,
            gross_raised: 0n,
            goal: 10n,
            soft_cap: 0n,
            stretch_goal: 0n,
            progress_bps: 0,
            contributor_count: 0,
            average_contribution: 0n,
            largest_contribution: 0n,
          }) as T;
    Object.assign(service, { view });

    await expect(service.getCampaign("CAMP456")).resolves.toMatchObject({
      status: "Paused",
      hasRBACEnabled: true,
      platformFeeBps: 250,
    });
  });
});
