import { describe, expect, it } from "vitest";
import { parseAmount, parsePrice, savings } from "../src/index.js";

/** One test per row, named after the input. (`it.each` titles would treat "$1" as a placeholder.) */
function cases<T extends readonly [string, ...unknown[]]>(rows: T[], check: (...row: T) => void): void {
  for (const row of rows) it(`${JSON.stringify(row[0])} → ${String(row[1])}`, () => check(...row));
}

describe("parseAmount: formats from the original test suite", () => {
  cases(
    [
      ["$1,234.56", 1234.56],
      ["1.234,56 €", 1234.56],
      ["£ 99", 99],
      ["CHF 1'234.50", 1234.5],
      ["₹1,23,456.00", 123456],
      ["¥12,800", 12800],
      ["12,50 zł", 12.5],
      ["1 234,56 €", 1234.56],
      ["Total: R$ 2.500,00", 2500],
      ["-$5.00", -5],
    ],
    (text, expected) => {
      expect(parseAmount(text)).toBe(expected);
    },
  );
  it("returns null without digits", () => {
    expect(parseAmount("Free")).toBeNull();
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("€")).toBeNull();
  });
});

describe("parseAmount: locale formats", () => {
  cases(
    [
      // English-style
      ["$0.99", 0.99],
      ["$1,000", 1000],
      ["$1,000,000.00", 1000000],
      ["USD 12", 12],
      ["1234.5", 1234.5],
      ["$.99 off", 0.99], // no leading zero
      ["$.125", 0.125],
      ["No.5 costs $3", 3],
      // German, Spanish, Italian, Dutch, Portuguese, Turkish: dot groups, comma decimal
      ["1.234,56", 1234.56],
      ["1.234.567,89 €", 1234567.89],
      ["9,99 €", 9.99],
      ["€ 9,99", 9.99],
      ["1234,56 €", 1234.56],
      ["₺1.250,00", 1250],
      ["12,5", 12.5],
      // French, Swedish, Polish, Czech, Russian: space groups (plain, no-break, narrow no-break, thin)
      ["1 234,56", 1234.56],
      ["1\u00a0234,56 €", 1234.56],
      ["1\u202f234,56 €", 1234.56],
      ["1\u2009234,56 €", 1234.56],
      ["12 345 678,90 Kč", 12345678.9],
      ["1 299 kr", 1299],
      ["2 500 ₽", 2500],
      // Swiss: apostrophe groups (straight and typographic)
      ["CHF 1'234'567.50", 1234567.5],
      ["1\u2019234.50 CHF", 1234.5],
      ["Fr. 12.\u2013", 12],
      // Indian lakh and crore grouping
      ["₹1,23,456", 123456],
      ["₹12,34,56,789.50", 123456789.5],
      ["Rs. 4,999", 4999],
      // Zero-decimal currencies
      ["¥1,234", 1234],
      ["￥12,800", 12800],
      ["₩15,000", 15000],
      ["1.500 ₫", 1500],
      ["Rp 150.000", 150000],
      // Dutch and German "no cents" dash
      ["€ 5,-", 5],
      ["1.234,- €", 1234],
      // Other
      ["R 1 299,99", 1299.99],
      ["RM1,299.00", 1299],
      ["S/ 1,250.50", 1250.5],
      ["฿1,250.00", 1250],
      ["1 250,00 zł", 1250],
      ["12 990 Ft", 12990],
      ["AED 1,049.00", 1049],
    ],
    (text, expected) => {
      expect(parseAmount(text)).toBe(expected);
    },
  );
});

describe("parseAmount: the three-digit rule", () => {
  cases(
    [
      ["1,234", 1234], // grouping
      ["1.234", 1234], // grouping
      ["12.345", 12345],
      ["123,456", 123456],
      ["0.125", 0.125], // a leading zero cannot be a thousands group
      ["0,125", 0.125],
      ["1234.567", 1234.567], // four digits before the separator: not grouping
      ["1.23", 1.23],
      ["1.2345", 1.2345],
      ["1,234.567.890", 1234567890], // repeated last separator: all grouping
    ],
    (text, expected) => {
      expect(parseAmount(text)).toBe(expected);
    },
  );
  it("can be overridden when the locale is known", () => {
    expect(parseAmount("1,234", { decimalSeparator: "," })).toBe(1.234);
    expect(parseAmount("1.234", { decimalSeparator: "." })).toBe(1.234);
    expect(parseAmount("1.234", { decimalSeparator: "," })).toBe(1234);
    expect(parseAmount("1,234.56", { decimalSeparator: "." })).toBe(1234.56);
    expect(parseAmount("1.234,56", { decimalSeparator: "," })).toBe(1234.56);
    expect(parseAmount("1 234", { decimalSeparator: "," })).toBe(1234);
    expect(parseAmount("KWD 1.250", { decimalSeparator: "." })).toBe(1.25);
  });
});

describe("parseAmount: three-decimal currencies", () => {
  cases(
    [
      ["KWD 1.250", 1.25],
      ["1.250 KWD", 1.25],
      ["BHD 0.500", 0.5],
      ["OMR 12.345", 12.345],
      ["TND 7.900", 7.9],
      ["JOD 1.000", 1],
      ["KWD 1,250.500", 1250.5], // both separators: the last one is decimal, as before
      ["KWD 12,500", 12500], // a comma before three digits stays grouping
      ["KWD 1.250.000", 1250000], // a repeated "." groups thousands
      ["KWD 12.50", 12.5],
      ["USD 1.250", 1250], // other currencies keep the three-digit rule
      ["IQD 25.000", 25000], // three minor units in ISO 4217, but left out on purpose
      ["1.250", 1250], // no currency
    ],
    (text, expected) => {
      expect(parseAmount(text)).toBe(expected);
    },
  );
  it("only when the currency is not a guess", () => {
    // "﷼" can mean SAR, IRR, OMR, QAR or YER.
    expect(parseAmount("﷼ 1.250")).toBe(1250);
    expect(parseAmount("﷼ 1.250", { preferredCurrencies: ["OMR"] })).toBe(1.25);
    expect(parseAmount("﷼ 1.250 OMR")).toBe(1.25);
  });
  it("lets decimalSeparator win", () => {
    expect(parseAmount("KWD 1.250", { decimalSeparator: "," })).toBe(1250);
  });
});

describe("parseAmount: non-Latin digits", () => {
  cases(
    [
      ["١\u066c٢٣٤\u066b٥٦ ر.س", 1234.56], // Arabic-Indic digits and separators
      ["۱۲\u066c۵۰۰ ﷼", 12500], // Persian
      ["₹१,२३,४५६.००", 123456], // Devanagari
      ["৳১,২৩৪.৫০", 1234.5], // Bengali
      ["฿๑,๒๕๐", 1250], // Thai
      ["￥１２\uff0c８００", 12800], // fullwidth
    ],
    (text, expected) => {
      expect(parseAmount(text)).toBe(expected);
    },
  );
});

describe("parseAmount: negatives", () => {
  cases(
    [
      ["-$5.00", -5],
      ["\u2212€3", -3], // U+2212 minus
      ["\u2212 € 3,50", -3.5],
      ["$-5.00", -5],
      ["-5,00 €", -5],
      ["($5.00)", -5],
      ["(5,00 €)", -5],
      ["( 12.50 )", -12.5],
      ["-CHF 12.50", -12.5],
      ["Discount: -£10.00", -10],
      ["\u200f-١٢\u066b٥٠ ر.س", -12.5], // right-to-left mark before the sign
      ["-0.00", 0],
      ["(0,73 $MX)", -0.73], // French accounting format
      ["5,00-", -5], // trailing minus
      ["5.00 -", -5],
      ["12.50- EUR", -12.5],
      ["12.50 - EUR", -12.5],
      ["5,00- total", -5],
      ["5.00\u2212", -5], // U+2212 minus
      ["5.00 \u2212 USD", -5],
      ["$5.00 -", -5],
      ["-¤12.00", -12], // a sign we do not know still does not hide the minus
    ],
    (text, expected) => {
      const got = parseAmount(text);
      expect(got).toBe(expected);
      expect(Object.is(got, -0)).toBe(false);
    },
  );
  it("does not treat a range or a hyphenated label as negative", () => {
    expect(parseAmount("10-20 €")).toBe(20); // the number next to the currency wins
    expect(parseAmount("$10 - $20")).toBe(10);
    expect(parseAmount("Sub-total 5.00")).toBe(5);
    expect(parseAmount("(incl. tax) 5.00")).toBe(5);
    expect(parseAmount("5 - 3")).toBe(5);
    expect(parseAmount("5.00 - 3.00")).toBe(5);
    expect(parseAmount("5.00 -3.00")).toBe(5);
    expect(parseAmount("5.00 \u2212 3")).toBe(5);
    expect(parseAmount("$10-$20")).toBe(10);
    expect(parseAmount("5,00 - Rabatt")).toBe(5); // a spaced hyphen before a word is a separator
    expect(parseAmount("5.00-x")).toBe(5);
    expect(parseAmount("€ 5,-")).toBe(5);
  });
  it("reads an en dash or minus sign before an amount as a minus", () => {
    expect(parseAmount("\u2013$5")).toBe(-5);
    expect(parseAmount("\u20135,00 €")).toBe(-5);
    expect(parseAmount("Discount: \u2013$5.00")).toBe(-5);
    expect(parseAmount("\u2212$5")).toBe(-5);
    expect(parseAmount("Total \u2013 $25.00")).toBe(25); // spaced after a word: a separator
    expect(parseAmount("$10 \u2013 $20")).toBe(10); // a range
  });
  it("reads a minus that closes the amount as a minus", () => {
    expect(parseAmount("5.00-")).toBe(-5);
    expect(parseAmount("5,00- €")).toBe(-5);
    expect(parseAmount("1.234,50 -€")).toBe(-1234.5);
    expect(parseAmount("12,50\u2212")).toBe(-12.5);
    expect(parseAmount("$5.00-")).toBe(-5);
    expect(parseAmount("5.00-10.00")).toBe(5); // a range
    expect(parseAmount("€ 5,-")).toBe(5); // the Dutch "no cents" dash
    expect(parseAmount("5 - 6")).toBe(5);
  });
  it("does not read a spaced hyphen between a label and a price as a minus", () => {
    expect(parseAmount("Total - $25.00")).toBe(25);
    expect(parseAmount("Pro plan - $9.99/month")).toBe(9.99);
    expect(parseAmount("Price - 12,50 €")).toBe(12.5);
    expect(parseAmount("Total: - $5")).toBe(-5); // after a colon it is still a sign
    expect(parseAmount("- 5 €")).toBe(-5);
  });
});

describe("parsePrice: which number", () => {
  it("prefers the price after a symbol written before its number when both sides tie", () => {
    expect(parsePrice("Pack of 3 R 20")).toMatchObject({ amount: 20, currency: "ZAR" });
    expect(parsePrice("2 x $5.00")?.amount).toBe(5);
  });
  it("prefers the number next to the currency", () => {
    expect(parsePrice("2 x $5.00")?.amount).toBe(5);
    expect(parsePrice("Order #1042 total: 59,90 €")?.amount).toBe(59.9);
    expect(parsePrice("3 items, EUR 12.00")?.amount).toBe(12);
  });
  it("takes the first price when there are several", () => {
    expect(parsePrice("Was $20.00 now $15.00")?.amount).toBe(20);
  });
  it("skips percentages", () => {
    expect(parsePrice("Save 20% today: 15.00")?.amount).toBe(15);
    expect(parsePrice("20 % off, now 15,00 €")?.amount).toBe(15);
    expect(parsePrice("20%")).toBeNull();
  });
  it("does not glue a quantity to a price", () => {
    expect(parsePrice("Qty 2 12.00")?.amount).toBe(2);
    expect(parsePrice("2 $12.00")?.amount).toBe(12);
    expect(parsePrice("12.50 100")?.amount).toBe(12.5);
  });
  it("reports the number as written", () => {
    expect(parsePrice("Total: 1.234,56 €")?.raw).toBe("1.234,56");
    expect(parsePrice("1\u00a0234,56 €")?.raw).toBe("1 234,56");
  });
});

describe("parsePrice: currency", () => {
  cases(
    [
      ["1.234,56 €", "EUR", "€"],
      ["EUR 5", "EUR", "EUR"],
      ["5.00 USD", "USD", "USD"],
      ["CHF 1'234.50", "CHF", "CHF"],
      ["₹1,23,456", "INR", "₹"],
      ["R$ 2.500,00", "BRL", "R$"],
      ["US$ 10", "USD", "US$"],
      ["CA$10.00", "CAD", "CA$"],
      ["C$ 10", "CAD", "C$"],
      ["A$10", "AUD", "A$"],
      ["NZ$10", "NZD", "NZ$"],
      ["HK$88", "HKD", "HK$"],
      ["S$ 12.90", "SGD", "S$"],
      ["NT$1,200", "TWD", "NT$"],
      ["MX$250", "MXN", "MX$"],
      ["CN¥88", "CNY", "CN¥"],
      ["JP¥1,200", "JPY", "JP¥"],
      ["12,50 zł", "PLN", "zł"],
      ["1 299 Kč", "CZK", "Kč"],
      ["12 990 Ft", "HUF", "Ft"],
      ["₺99,90", "TRY", "₺"],
      ["99,90 TL", "TRY", "TL"],
      ["₪49.90", "ILS", "₪"],
      ["฿1,250", "THB", "฿"],
      ["₫150.000", "VND", "₫"],
      ["₱499.00", "PHP", "₱"],
      ["₦5,000", "NGN", "₦"],
      ["₴1 200", "UAH", "₴"],
      ["1 200 грн", "UAH", "грн"],
      ["2 500 ₽", "RUB", "₽"],
      ["2 500 руб.", "RUB", "руб"],
      ["RM 49.90", "MYR", "RM"],
      ["Rp 150.000", "IDR", "Rp"],
      ["S/ 35.00", "PEN", "S/"],
      ["R 199,00", "ZAR", "R"],
      ["1,200円", "JPY", "円"],
      ["88元", "CNY", "元"],
      ["15,000원", "KRW", "원"],
      ["د.إ 1,049", "AED", "د.إ"],
      ["RD$ 1,250.00", "DOP", "RD$"],
      ["RD$1,500.00", "DOP", "RD$"],
      ["Fr. 12.50", "CHF", "Fr."],
      ["12.50 Fr.", "CHF", "Fr."],
      ["fr. 12.50", "CHF", "fr."],
      ["150 Dhs", "AED", "Dhs"],
    ],
    (text, code, symbol) => {
      const p = parsePrice(text);
      expect(p?.currency).toBe(code);
      expect(p?.symbol).toBe(symbol);
      expect(p?.currencyAmbiguous).toBe(false);
      expect(p?.candidates).toEqual([code]);
    },
  );

  it("returns no currency when the text names none", () => {
    expect(parsePrice("1,234.56")).toEqual({
      amount: 1234.56,
      currency: null,
      symbol: null,
      candidates: [],
      currencyAmbiguous: false,
      raw: "1,234.56",
    });
  });

  it("marks ambiguous symbols and gives the conventional default", () => {
    const dollar = parsePrice("$5.00");
    expect(dollar?.currency).toBe("USD");
    expect(dollar?.currencyAmbiguous).toBe(true);
    expect(dollar?.candidates).toContain("CAD");

    const yen = parsePrice("¥1,200");
    expect(yen?.currency).toBe("JPY");
    expect(yen?.candidates).toEqual(["JPY", "CNY"]);
    expect(yen?.currencyAmbiguous).toBe(true);

    const kr = parsePrice("1 299 kr");
    expect(kr?.candidates).toEqual(["SEK", "NOK", "DKK", "ISK"]);
    expect(kr?.currencyAmbiguous).toBe(true);
  });

  it("resolves ambiguity with preferredCurrencies", () => {
    expect(parsePrice("$5.00", { preferredCurrencies: ["CAD"] })).toMatchObject({
      currency: "CAD",
      currencyAmbiguous: false,
    });
    expect(parsePrice("129,00 kr.", { preferredCurrencies: ["EUR", "DKK"] })?.currency).toBe("DKK");
    // a preference that is not a candidate is ignored
    expect(parsePrice("$5.00", { preferredCurrencies: ["EUR"] })).toMatchObject({
      currency: "USD",
      currencyAmbiguous: true,
    });
    // and never overrides an explicit currency
    expect(parsePrice("5.00 €", { preferredCurrencies: ["USD"] })?.currency).toBe("EUR");
  });

  it("lets an ISO code in the text settle an ambiguous symbol", () => {
    expect(parsePrice("$5.00 CAD")).toMatchObject({ currency: "CAD", symbol: "$", currencyAmbiguous: false });
    expect(parsePrice("CAD$5.00")?.currency).toBe("CAD");
    expect(parsePrice("AUD $12.00")?.currency).toBe("AUD");
    // an unrelated code does not
    expect(parsePrice("$5.00 (approx. EUR 4.60)")).toMatchObject({
      currency: "USD",
      currencyAmbiguous: true,
    });
  });

  it("finds a currency that does not touch the number", () => {
    expect(parsePrice("Total (EUR): 12,00")).toMatchObject({ amount: 12, currency: "EUR" });
  });

  it("reports a decorated sign it does not know without guessing", () => {
    expect(parsePrice("BR$ 10,00")).toMatchObject({
      amount: 10,
      currency: null,
      symbol: "BR$",
      candidates: [],
    });
    expect(parsePrice("$U 1.250")).toMatchObject({ amount: 1250, currency: null, symbol: "$U" });
    expect(parsePrice("12,00 $US")).toMatchObject({ amount: 12, currency: "USD", symbol: "$US" });
  });

  it("does not read ordinary words as currencies", () => {
    expect(parsePrice("all 5 items")?.currency).toBeNull();
    expect(parsePrice("try 3 more")?.currency).toBeNull();
    expect(parsePrice("5 krona")?.currency).toBeNull();
    expect(parsePrice("USDT 5")?.currency).toBeNull();
    expect(parsePrice("5 lei")?.currency).toBe("RON");
    expect(parsePrice("Toys R Us: 12.00")?.currency).toBeNull();
    expect(parsePrice("Total 5")?.currency).toBeNull();
    expect(parsePrice("SFr. 12.50")?.currency).toBeNull(); // not added: no source found
    expect(parsePrice("Frankfurt 12.50")?.currency).toBeNull();
    expect(parsePrice("FR 12.50")?.currency).toBeNull(); // CLDR fr uses "FR" for the Rwandan franc
    expect(parsePrice("DHL 12.50")?.currency).toBeNull();
    expect(parsePrice("ADHD kit 12.50")?.currency).toBeNull();
    expect(parsePrice("Dhsomething 5")?.currency).toBeNull();
  });

  it("reads DH as Moroccan or UAE dirham", () => {
    expect(parsePrice("100 DH")).toMatchObject({
      amount: 100,
      currency: "MAD",
      symbol: "DH",
      candidates: ["MAD", "AED"],
      currencyAmbiguous: true,
    });
    expect(parsePrice("Dh 25")).toMatchObject({ currency: "MAD", currencyAmbiguous: true });
    expect(parsePrice("100 DH", { preferredCurrencies: ["AED"] })?.currency).toBe("AED");
  });
});

describe("robustness", () => {
  it("handles non-string and odd input without throwing", () => {
    // @ts-expect-error deliberate wrong type
    expect(parsePrice(null)).toBeNull();
    // @ts-expect-error deliberate wrong type
    expect(parsePrice(42)).toBeNull();
    expect(parsePrice("   ")).toBeNull();
    expect(parsePrice(".,.,")).toBeNull();
    expect(parseAmount("9".repeat(400))).toBeNull(); // overflows to Infinity
    expect(parseAmount("1e5")).toBe(1);
  });
  it("is fast on long input", () => {
    const long = `${"lorem ipsum 12 ".repeat(20000)} total $9.99`;
    const t = performance.now();
    expect(parsePrice(long)?.amount).toBe(9.99);
    expect(performance.now() - t).toBeLessThan(2000);
  });
});

describe("savings", () => {
  it("computes the discount without going negative", () => {
    expect(savings(100, 79.99)).toBe(20.01);
    expect(savings(50, 60)).toBe(0);
    expect(savings(0.3, 0.1)).toBe(0.2);
  });
  it("throws a TypeError for anything but two finite numbers", () => {
    expect(savings(10, 4)).toBe(6);
    expect(savings(4, 10)).toBe(0);
    expect(() => savings(Number.NaN, 1)).toThrow(TypeError);
    expect(() => savings(1, Number.POSITIVE_INFINITY)).toThrow(TypeError);
    expect(() => savings(null as unknown as number, 1)).toThrow(TypeError);
    expect(() => savings("10" as unknown as number, 1)).toThrow(TypeError);
  });
});
