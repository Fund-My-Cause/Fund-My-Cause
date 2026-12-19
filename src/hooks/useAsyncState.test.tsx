import { act, renderHook, waitFor } from "@testing-library/react";
import { useAsyncState } from "./useAsyncState";

describe("useAsyncState", () => {
  it("runs immediately and exposes the resolved value", async () => {
    const load = jest.fn().mockResolvedValue("campaigns");
    const { result } = renderHook(() =>
      useAsyncState(load, { immediate: true }),
    );

    await waitFor(() => expect(result.current.status).toBe("success"));
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.data).toBe("campaigns");
    expect(result.current.isSuccess).toBe(true);
  });

  it("normalizes rejected non-Error values and reset restores initial data", async () => {
    const load = jest.fn().mockRejectedValue("network unavailable");
    const { result } = renderHook(() =>
      useAsyncState(load, { initialData: "cached" }),
    );

    await act(async () => {
      await result.current.run();
    });

    expect(result.current.status).toBe("error");
    expect(result.current.data).toBeNull();
    expect(result.current.error).toEqual(new Error("network unavailable"));

    act(() => result.current.reset());
    expect(result.current.status).toBe("idle");
    expect(result.current.data).toBe("cached");
    expect(result.current.error).toBeNull();
  });
});
