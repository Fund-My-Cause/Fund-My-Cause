import { fireEvent, render, screen } from "@testing-library/react";
import { CampaignsView, type CampaignFilters } from "./CampaignsView";
import type { Campaign } from "@/types/campaign";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
jest.mock("@/components/ui/CampaignCard", () => ({
  CampaignCard: ({ campaign }: { campaign: Campaign }) => (
    <article>{campaign.title}</article>
  ),
}));
jest.mock("@/components/ui/ShareModal", () => ({
  ShareModal: ({ campaignTitle }: { campaignTitle: string }) => (
    <div>Sharing {campaignTitle}</div>
  ),
}));
jest.mock("@/components/ui/EmptyState", () => ({
  EmptyState: ({
    title,
    action,
  }: {
    title: string;
    action: { label: string; onClick: () => void };
  }) => (
    <section>
      <h2>{title}</h2>
      <button onClick={action.onClick}>{action.label}</button>
    </section>
  ),
  NoCampaignsIllustration: () => null,
}));
jest.mock("@/lib/lazy-components", () => ({ LazyPledgeModal: () => null }));

const campaign: Campaign = {
  id: "campaign-1",
  contractId: "contract-1",
  title: "Clean water",
  description: "Water for everyone",
  creator: "creator",
  raised: 25,
  goal: 100,
  deadline: new Date(Date.now() + 86_400_000).toISOString(),
  status: "Active",
  token: "XLM",
};

const defaultFilters: CampaignFilters = {
  filter: "all",
  sort: "recent",
  category: "",
  query: "",
  page: 1,
  goalMin: "",
  goalMax: "",
  dateFrom: "",
  dateTo: "",
};

function renderView(
  overrides: Partial<React.ComponentProps<typeof CampaignsView>> = {},
) {
  const props: React.ComponentProps<typeof CampaignsView> = {
    paginated: [campaign],
    filtered: [campaign],
    categories: [],
    filters: defaultFilters,
    filterTabs: [{ label: "All", value: "all" }],
    inputValue: "",
    showAdvanced: false,
    hasAdvanced: false,
    currentPage: 1,
    totalPages: 1,
    selectedCount: 0,
    pledge: null,
    pledgeTitle: "",
    shareTarget: null,
    onSearchChange: jest.fn(),
    onCategoryChange: jest.fn(),
    onSortChange: jest.fn(),
    onFilterTabChange: jest.fn(),
    onToggleAdvanced: jest.fn(),
    onGoalMinChange: jest.fn(),
    onGoalMaxChange: jest.fn(),
    onDateFromChange: jest.fn(),
    onDateToChange: jest.fn(),
    onApplyAdvanced: jest.fn(),
    onClearAdvanced: jest.fn(),
    onClearFilters: jest.fn(),
    onPageChange: jest.fn(),
    onPledge: jest.fn(),
    onShare: jest.fn(),
    onClosePledge: jest.fn(),
    onCloseShare: jest.fn(),
    onClearComparison: jest.fn(),
    t: (key) =>
      ({
        noResults: "No campaigns",
        clearFilters: "Clear filters",
        found: "1 campaign",
        foundPlural: "campaigns",
        searchPlaceholder: "Search campaigns",
        sortNewest: "Newest",
        sortMostFunded: "Most funded",
        selected: "Selected",
        compare: "Compare",
        clear: "Clear",
        previous: "Previous",
        next: "Next",
        page: "Page",
      })[key] ?? key,
    ...overrides,
  };
  return { ...render(<CampaignsView {...props} />), props };
}

describe("CampaignsView", () => {
  it("renders campaigns and forwards search input", () => {
    const { props } = renderView();
    expect(screen.getByText("Clean water")).toBeInTheDocument();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Search campaigns" }),
      { target: { value: "water" } },
    );
    expect(props.onSearchChange).toHaveBeenCalledWith("water");
  });

  it("shows the empty state and clears filters", () => {
    const { props } = renderView({ filtered: [], paginated: [] });
    expect(
      screen.getByRole("heading", { name: "No campaigns" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(props.onClearFilters).toHaveBeenCalledTimes(1);
  });

  it("shows pagination and advances to the next page", () => {
    const { props } = renderView({ totalPages: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(props.onPageChange).toHaveBeenCalledWith(2);
  });

  it("shows comparison and share states", () => {
    const { props } = renderView({
      selectedCount: 2,
      shareTarget: { id: campaign.id, title: campaign.title },
    });
    expect(screen.getByText("Sharing Clean water")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Compare" })).toHaveAttribute(
      "href",
      "/compare",
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(props.onClearComparison).toHaveBeenCalledTimes(1);
  });
});
