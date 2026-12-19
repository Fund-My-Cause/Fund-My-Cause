import React from "react";
import { render, screen } from "@testing-library/react";
import { CropTool } from "@/components/ui/CropTool";
import { CampaignPreview } from "@/components/ui/CampaignPreview";

jest.mock("react-image-crop", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  centerCrop: jest.fn((crop) => crop),
  makeAspectCrop: jest.fn(() => ({
    unit: "%",
    width: 90,
    height: 50,
    x: 5,
    y: 5,
  })),
}));

jest.mock("@/components/ui/ProgressBar", () => ({
  ProgressBar: () => <div />,
}));
jest.mock("@/components/ui/CountdownTimer", () => ({
  CountdownTimer: () => <div />,
}));

const previewData = {
  contractId: "contract",
  token: "XLM",
  title: "Forest campaign",
  description: "Protect the forest",
  goal: "100",
  deadline: "2030-01-01T00:00:00.000Z",
  minContribution: "1",
  imageUrl: "bafy-image-id",
  feeAddress: "",
  feeBps: "",
  creatorAddress: "",
};

describe("campaign image rendering", () => {
  it("renders crop input images with the supplied source and accessible text", () => {
    render(
      <CropTool
        imageSrc="blob:crop-preview"
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    expect(screen.getByRole("img", { name: "Crop preview" })).toHaveAttribute(
      "src",
      "blob:crop-preview",
    );
  });

  it("renders the campaign preview image from its IPFS identifier", () => {
    render(
      <CampaignPreview
        data={previewData}
        onEdit={jest.fn()}
        onDeploy={jest.fn()}
      />,
    );
    expect(
      screen.getByRole("img", { name: "Forest campaign" }),
    ).toHaveAttribute("src", "https://ipfs.io/ipfs/bafy-image-id");
  });

  it("renders the fallback hero image when no campaign image is provided", () => {
    render(
      <CampaignPreview
        data={{ ...previewData, imageUrl: "" }}
        onEdit={jest.fn()}
        onDeploy={jest.fn()}
      />,
    );
    expect(
      screen.getByRole("img", { name: "Forest campaign" }),
    ).toHaveAttribute("src");
  });
});
