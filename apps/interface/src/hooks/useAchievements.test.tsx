import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";
import { useAchievements } from "@/hooks/useAchievements";

jest.mock("@fm/shared-utils", () => ({
  computeAchievementStats: jest.fn(() => ({
    total: 0,
    unlocked: 0,
    percentage: 0,
  })),
  buildReferralCode: jest.fn(() => "REF-CODE"),
}));

describe("useAchievements", () => {
  it("returns achievement data and resolves loading state", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => useAchievements({ userAddress: "GABC" }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.achievements).toHaveLength(2);
    expect(result.current.achievements[0].title).toBe("First Step");
    expect(result.current.progressData).toHaveLength(3);
    expect(result.current.profile?.address).toBe("GABC");
    queryClient.clear();
  });

  it("does not start requests without a user address", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useAchievements({}), { wrapper });
    expect(result.current.achievements).toEqual([]);
    expect(result.current.progressData).toEqual([]);
    expect(result.current.profile).toBeNull();
    expect(result.current.error).toBeNull();
    queryClient.clear();
  });
});
