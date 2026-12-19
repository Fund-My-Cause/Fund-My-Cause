import {
  MAX_BIO_LENGTH,
  MAX_SOCIAL_LINKS,
  validateBio,
  validateSocialLinks,
} from "../profileValidation";

describe("profile validation helpers", () => {
  it("accepts bios up to the limit and rejects longer bios", () => {
    expect(validateBio("a".repeat(MAX_BIO_LENGTH))).toBe(true);
    expect(validateBio("a".repeat(MAX_BIO_LENGTH + 1))).toBe(false);
  });

  it("accepts zero through the maximum number of valid social links", () => {
    const links = Array.from(
      { length: MAX_SOCIAL_LINKS },
      (_, index) => `https://example.com/${index}`,
    );
    expect(validateSocialLinks([])).toBe(true);
    expect(validateSocialLinks(links)).toBe(true);
  });

  it("rejects too many links and malformed URLs", () => {
    expect(
      validateSocialLinks(
        Array.from(
          { length: MAX_SOCIAL_LINKS + 1 },
          () => "https://example.com",
        ),
      ),
    ).toBe(false);
    expect(validateSocialLinks(["not a url"])).toBe(false);
  });
});
