import { describe, expect, it } from "vitest";
import { parseAmount, parsePrice } from "../src/index.js";

describe("multipliers", () => {
  it.each([
    ["$1.2M", 1_200_000],
    ["$3k", 3000],
    ["5k €", 5000],
    ["500K€", 500_000],
    ["€1.5bn", 1_500_000_000],
    ["$5B", 5_000_000_000],
    ["USD 5M", 5_000_000],
    ["$4.35k", 4350],
    ["($2M)", -2_000_000],
    ["-$2M", -2_000_000],
    ["2 items 5k €", 5000],
    ["$5K-$10K", 5000],
  ])("reads %s as %d", (text, amount) => expect(parseAmount(text)).toBe(amount));

  it("keeps the digits as written in raw", () => expect(parsePrice("$1.2M")?.raw).toBe("1.2"));

  it.each([
    ["4K TV $300", 300],
    ["4K TV 300 €", 300],
    ["3M tape $5", 5],
    ["iPhone 16 128GB $799", 799],
    ["5kr", 5],
    ["1299Kč", 1299],
    ["$5 M", 5],
    ["5M", 5],
    ["$9.99/month", 9.99],
  ])("does not multiply %s", (text, amount) => expect(parseAmount(text)).toBe(amount));
});

describe("cents", () => {
  it.each([
    ["99¢", 0.99],
    ["50 ¢", 0.5],
    ["Price 99¢ each", 0.99],
  ])("reads %s as %d", (text, amount) => {
    expect(parsePrice(text)).toMatchObject({ amount, currency: "USD", currencyAmbiguous: true });
  });

  it("reads only a sign after the number as cents", () => {
    expect(parsePrice("¢1,200")).toMatchObject({ amount: 1200, currency: null });
    expect(parsePrice("GH¢12.00")).toMatchObject({ amount: 12, currency: "GHS" });
  });
});

describe("a code next to a dollar sign", () => {
  it.each([
    ["$1,250 JMD", "JMD"],
    ["JMD $1,250", "JMD"],
    ["MOP$1,250", "MOP"],
    ["$1,250 UYU", "UYU"],
    ["TTD$1,250", "TTD"],
  ])("%s is %s", (text, currency) => {
    expect(parsePrice(text)).toMatchObject({ amount: 1250, currency, currencyAmbiguous: false });
  });
});

describe("local symbols", () => {
  it.each([
    ["Ksh 1,250.00", 1250, "KES"],
    ["1.200.000đ", 1_200_000, "VND"],
    ["KD 1.250", 1.25, "KWD"],
    ["1.250 د.ك", 1.25, "KWD"],
    ["1,250.00 ر.ق", 1250, "QAR"],
    ["EC$5", 5, "XCD"],
    ["J$500", 500, "JMD"],
    ["Bs. 50", 50, "BOB"],
    ["1 250 FCFA", 1250, "XOF"],
    ["1 250 F CFA", 1250, "XOF"],
  ])("reads %s", (text, amount, currency) => {
    expect(parsePrice(text)).toMatchObject({ amount, currency });
  });

  it("does not find them inside words", () => {
    expect(parsePrice("3 đĩa 50 €")).toMatchObject({ amount: 50, currency: "EUR" });
    expect(parsePrice("SCONTO DA 50 €")).toMatchObject({ amount: 50, currency: "EUR" });
  });
});
