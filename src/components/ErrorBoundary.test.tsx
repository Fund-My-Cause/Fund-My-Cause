import { fireEvent, render, screen } from "@testing-library/react";
import ErrorBoundary from "./ErrorBoundary";

describe("ErrorBoundary", () => {
  afterEach(() => jest.restoreAllMocks());

  it("renders the supplied message and reference digest, then invokes retry", () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const reset = jest.fn();
    const error = Object.assign(new Error("Request failed"), {
      digest: "req-42",
    });

    render(
      <ErrorBoundary
        error={error}
        reset={reset}
        title="Campaign unavailable"
        description="Try again shortly."
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Campaign unavailable");
    expect(screen.getByText("Try again shortly.")).toBeInTheDocument();
    expect(screen.getByText("Reference: req-42")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(error);
  });

  it("uses the default copy and omits an absent digest", () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    render(<ErrorBoundary error={new Error("failure")} reset={jest.fn()} />);

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(
      screen.getByText("An unexpected error occurred. Please try again."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Reference:/)).not.toBeInTheDocument();
  });
});
