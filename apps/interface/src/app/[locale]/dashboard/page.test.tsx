import { render, screen } from "@testing-library/react";
import DashboardPage from "./page";
import { useWallet } from "@/hooks/useWallet";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/hooks/useWallet");
jest.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ addNotification: jest.fn() }),
}));
jest.mock("@/hooks/useCampaign", () => ({
  useCampaign: () => ({ info: null, stats: null, loading: false, error: null }),
}));
jest.mock("@/components/layout/Navbar", () => ({
  Navbar: () => <nav>Navbar</nav>,
}));
jest.mock("@/components/WalletGuard", () => ({
  WalletGuard: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@/components/ui/EmptyState", () => ({
  EmptyState: ({ title }: { title: string }) => <div>{title}</div>,
  NoDashboardCampaignsIllustration: () => null,
}));
jest.mock("@/components/ui/ProgressBar", () => ({ ProgressBar: () => null }));
jest.mock("@/components/ui/DeadlineExtensionModal", () => ({
  DeadlineExtensionModal: () => null,
}));
jest.mock("@/components/ui/CancelCampaignModal", () => ({
  CancelCampaignModal: () => null,
}));
jest.mock("@/lib/soroban", () => ({
  buildWithdrawTx: jest.fn(),
  buildCancelTx: jest.fn(),
  buildPauseTx: jest.fn(),
  buildUnpauseTx: jest.fn(),
  buildUpdateMetadataTx: jest.fn(),
  submitSignedTx: jest.fn(),
}));

describe("DashboardPage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    (useWallet as jest.Mock).mockReturnValue({
      address: "wallet-1",
      signTx: jest.fn(),
      networkMismatch: false,
    });
  });

  it("renders loading dashboard sections before campaign identifiers load", () => {
    render(<DashboardPage />);
    expect(
      screen.getByRole("heading", { name: "My Dashboard" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "My Campaigns" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Campaigns I’ve Backed" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("No campaigns yet")).not.toBeInTheDocument();
  });

  it("shows empty states when the wallet has no campaigns", async () => {
    render(<DashboardPage />);
    expect(await screen.findByText("No campaigns yet")).toBeInTheDocument();
    expect(
      screen.getByText(/You haven't backed any campaigns yet/),
    ).toBeInTheDocument();
  });

  it("shows an error when campaign registry data is malformed", async () => {
    window.localStorage.setItem("fmc:campaigns", "invalid-json");
    render(<DashboardPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to load campaigns.",
    );
  });
});
