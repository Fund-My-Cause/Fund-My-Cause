import { useThemeStore } from "../useThemeStore";
import { useWalletStore } from "../useWalletStore";
import { selectIsDarkTheme, selectTheme } from "../uiSlice";

describe("shared UI and wallet slices", () => {
  it("exposes theme state through stable selectors", () => {
    const originalTheme = useThemeStore.getState().theme;
    useThemeStore.getState().setTheme("dark");
    expect(selectTheme(useThemeStore.getState())).toBe("dark");
    expect(selectIsDarkTheme(useThemeStore.getState())).toBe(true);
    useThemeStore.getState().setTheme(originalTheme);
  });

  it("keeps wallet connection state shared through its store", () => {
    const original = useWalletStore.getState().address;
    useWalletStore.setState({ address: "GSHAREDSTATE" });
    expect(useWalletStore.getState().address).toBe("GSHAREDSTATE");
    useWalletStore.setState({ address: original });
  });

  it("notifies subscribers when shared wallet state changes", () => {
    const listener = jest.fn();
    const unsubscribe = useWalletStore.subscribe(listener);
    useWalletStore.setState({ address: "GSUBSCRIBED" });
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    useWalletStore.setState({ address: null });
  });
});
