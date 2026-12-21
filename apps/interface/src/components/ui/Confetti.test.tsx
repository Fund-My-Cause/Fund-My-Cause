import { render, screen } from "@testing-library/react";
import { Confetti } from "./Confetti";

describe("Confetti", () => {
  it("renders the requested number of decorative pieces", () => {
    const { container } = render(<Confetti count={4} />);
    expect(container.querySelector("[aria-hidden='true']")).toBeInTheDocument();
    expect(
      container.querySelectorAll("[aria-hidden='true'] span"),
    ).toHaveLength(4);
  });

  it("applies generated animation and position styles to each piece", () => {
    const { container } = render(<Confetti count={2} />);
    const pieces = container.querySelectorAll("[aria-hidden='true'] span");
    expect(pieces[0]).toHaveStyle({
      position: "absolute",
      top: "0px",
      animationName: "confetti-fall",
    });
    expect((pieces[0] as HTMLElement).style.getPropertyValue("--rot")).toMatch(
      /^\d+(\.\d+)?deg$/,
    );
  });
});
