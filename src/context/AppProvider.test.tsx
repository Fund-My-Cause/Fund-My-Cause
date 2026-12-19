import { act, render, renderHook, screen } from "@testing-library/react";
import {
  AppProvider,
  useAuth,
  useCampaignDraft,
  useTheme,
} from "./AppProvider";

describe("AppProvider", () => {
  it("composes auth, theme, and campaign draft providers", () => {
    function Consumer() {
      const auth = useAuth();
      const theme = useTheme();
      const draft = useCampaignDraft();
      return (
        <div>
          <span>{auth.isAuthenticated ? auth.user?.name : "Guest"}</span>
          <span>{theme.theme}</span>
          <span>{draft.draft.title || "Untitled"}</span>
        </div>
      );
    }

    render(
      <AppProvider>
        <Consumer />
      </AppProvider>,
    );

    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(screen.getByText("light")).toBeInTheDocument();
    expect(screen.getByText("Untitled")).toBeInTheDocument();
  });

  it("updates and resets the campaign draft and toggles the theme", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AppProvider>{children}</AppProvider>
    );
    const { result: draft } = renderHook(() => useCampaignDraft(), { wrapper });
    const { result: theme } = renderHook(() => useTheme(), { wrapper });

    act(() => {
      draft.current.updateDraft({ title: "Community garden", goal: 2500 });
      theme.current.toggleTheme();
    });

    expect(draft.current.draft).toEqual({
      title: "Community garden",
      description: "",
      goal: 2500,
    });
    expect(theme.current.theme).toBe("dark");

    act(() => draft.current.resetDraft());
    expect(draft.current.draft).toEqual({
      title: "",
      description: "",
      goal: 0,
    });
  });
});
