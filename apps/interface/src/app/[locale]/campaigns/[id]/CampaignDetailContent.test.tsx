/* eslint-disable @next/next/no-img-element -- test fixtures intentionally render a plain <img> */
import { fireEvent, render, screen } from "@testing-library/react";
import { CampaignDetailContent } from "./CampaignDetailContent";
import { useCampaign } from "@/hooks/useCampaign";
import { useWallet } from "@/hooks/useWallet";

jest.mock("@/hooks/useCampaign");
jest.mock("@/hooks/useWallet");
jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    <img {...props} />
  ),
}));
jest.mock("next/dynamic", () => () => () => <div>Lazy campaign tab</div>);
jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    ({ retry: "Retry", dataUnavailable: "Campaign data unavailable" })[key] ??
    key,
}));
jest.mock("@/components/campaign-detail/ContributorList", () => ({
  ContributorList: () => <div>Contributors tab</div>,
}));
jest.mock("@/components/ui/EmbedCodeGenerator", () => ({
  EmbedCodeGenerator: () => <div>Embed tab</div>,
}));
jest.mock("@/components/ui/ProgressBar", () => ({
  ProgressBar: () => <div>Progress</div>,
}));
jest.mock("@/components/ui/CountdownTimer", () => ({
  CountdownTimer: () => <div>Countdown</div>,
}));
jest.mock("@/components/ui/ShareButton", () => ({
  ShareButton: () => <button>Share campaign</button>,
}));
jest.mock("@/components/ui/SimilarCampaigns", () => ({
  SimilarCampaigns: () => null,
}));
jest.mock("@/components/ui/VideoPlayer", () => ({ VideoPlayer: () => null }));
jest.mock("@/components/ui/FAQAccordion", () => ({ FAQAccordion: () => null }));
jest.mock("@/components/ui/TeamMemberCard", () => ({
  TeamMemberCard: () => null,
}));
jest.mock("@/components/campaign/TeamManagement", () => ({
  TeamManagement: () => null,
}));
jest.mock("@/components/ui/TrustSignals", () => ({ TrustSignals: () => null }));
jest.mock("@/components/ui/Confetti", () => ({ Confetti: () => null }));
jest.mock("@/components/ui/GoalSuccessModal", () => ({
  GoalSuccessModal: () => null,
}));
jest.mock("@/components/ui/GoalSuccessBadge", () => ({
  GoalSuccessBadge: () => null,
}));
jest.mock("@/components/ui/ShareModal", () => ({ ShareModal: () => null }));
jest.mock("@/components/ui/PausedBanner", () => ({ PausedBanner: () => null }));
jest.mock("@/lib/lazy-components", () => ({
  LazyCampaignAnalytics: () => <div>Analytics tab</div>,
}));
jest.mock("@fund-my-cause/components", () => ({
  CampaignDetailSkeleton: () => <div role="status">Loading campaign</div>,
}));

const mockUseCampaign = useCampaign as jest.Mock;
const mockUseWallet = useWallet as jest.Mock;

describe("CampaignDetailContent", () => {
  beforeEach(() => {
    mockUseWallet.mockReturnValue({ address: undefined });
    mockUseCampaign.mockReturnValue({
      loading: true,
      info: null,
      stats: null,
      error: null,
      refresh: jest.fn(),
      applyOptimisticContribution: jest.fn(),
      rollbackOptimistic: jest.fn(),
    });
  });

  it("shows the loading skeleton while campaign data loads", () => {
    render(<CampaignDetailContent contractId="contract-1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading campaign");
  });

  it("shows a retry action when campaign data cannot load", () => {
    const refresh = jest.fn();
    mockUseCampaign.mockReturnValue({
      loading: false,
      info: null,
      stats: null,
      error: "Network error",
      refresh,
      applyOptimisticContribution: jest.fn(),
      rollbackOptimistic: jest.fn(),
    });
    render(<CampaignDetailContent contractId="contract-1" />);
    expect(screen.getByText("Network error")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
