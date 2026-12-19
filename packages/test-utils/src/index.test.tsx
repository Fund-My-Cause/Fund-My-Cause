import * as React from "react";
import { screen } from "@testing-library/react";
import {
  composeProviders,
  createMockRouter,
  createMockWallet,
  renderWithProviders,
  type ProviderComponent,
} from "./index";

function Labelled(name: string): ProviderComponent {
  return ({ children }) => <div data-testid={name}>{children}</div>;
}

describe("renderWithProviders", () => {
  it("renders the element inside providers, outermost first", () => {
    const Outer = Labelled("outer");
    const Inner = Labelled("inner");

    renderWithProviders(<span>content</span>, { providers: [Outer, Inner] });

    const outer = screen.getByTestId("outer");
    expect(outer.querySelector('[data-testid="inner"]')).not.toBeNull();
    expect(screen.getByText("content").parentElement).toBe(
      screen.getByTestId("inner"),
    );
  });

  it("renders without any providers", () => {
    renderWithProviders(<p>plain</p>);

    expect(screen.getByText("plain")).toBeTruthy();
  });
});

describe("composeProviders", () => {
  it("returns a component that passes children through", () => {
    const Composed = composeProviders([]);
    const { container } = renderWithProviders(
      <Composed>
        <i>child</i>
      </Composed>,
    );

    expect(container.querySelector("i")?.textContent).toBe("child");
  });
});

describe("createMockRouter", () => {
  it("provides mock navigation functions", () => {
    const router = createMockRouter();

    router.push("/campaigns");

    expect(router.push).toHaveBeenCalledWith("/campaigns");
    expect(vi.isMockFunction(router.replace)).toBe(true);
  });

  it("applies overrides", () => {
    const push = vi.fn();

    expect(createMockRouter({ push }).push).toBe(push);
  });
});

describe("createMockWallet", () => {
  it("defaults to a disconnected wallet", () => {
    const wallet = createMockWallet();

    expect(wallet.address).toBeNull();
    expect(wallet.isSigning).toBe(false);
  });

  it("applies overrides", () => {
    const wallet = createMockWallet({ address: "GABC", isSigning: true });

    expect(wallet.address).toBe("GABC");
    expect(wallet.isSigning).toBe(true);
  });
});
