import { act, renderHook } from "@testing-library/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAdvancedSearch } from "@/hooks/useAdvancedSearch";
import type { Campaign } from "@/types/campaign";

jest.mock("next/navigation");

jest.mock("@packages/shared-utils", () => ({
  useDebouncedValue: (value: string) => value,
}));

jest.mock("@/services/search.service", () => ({
  advancedSearch: jest.fn((_campaigns, filters) => ({
    items: [],
    total: filters.query,
  })),
  getSearchSuggestions: jest.fn(() => []),
  getRecommendations: jest.fn(() => []),
  loadPreferences: jest.fn(() => ({ categories: [], recentSearches: [] })),
  savePreferences: jest.fn(),
  recordSearch: jest.fn((_query, preferences) => preferences),
  recordCategoryView: jest.fn((_category, preferences) => preferences),
}));

const campaigns = [] as Campaign[];

describe("useAdvancedSearch query synchronization", () => {
  let params: URLSearchParams;
  let router: { replace: jest.Mock };

  beforeEach(() => {
    params = new URLSearchParams("q=initial");
    router = { replace: jest.fn() };
    (useRouter as jest.Mock).mockReturnValue(router);
    (useSearchParams as jest.Mock).mockReturnValue(params);
  });

  it("uses the latest typed query immediately and debounces it into navigation", () => {
    const { result } = renderHook(() => useAdvancedSearch(campaigns));
    act(() => result.current.setInputValue("new query"));

    expect(result.current.searchResult.total).toBe("new query");
    expect(router.replace).toHaveBeenCalledWith("/campaigns?q=new+query", {
      scroll: false,
    });
  });

  it("records a changed URL query once without changing on unrelated renders", () => {
    const { rerender } = renderHook(() => useAdvancedSearch(campaigns));
    const { recordSearch } = jest.requireMock("@/services/search.service");
    expect(recordSearch).not.toHaveBeenCalled();

    params = new URLSearchParams("q=updated");
    (useSearchParams as jest.Mock).mockReturnValue(params);
    rerender();
    expect(recordSearch).toHaveBeenCalledTimes(1);
    expect(recordSearch).toHaveBeenCalledWith("updated", expect.any(Object));
    rerender();
    expect(recordSearch).toHaveBeenCalledTimes(1);
  });
});
