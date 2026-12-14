import { describe, expect, it } from "vitest";
import { parseAmount, parsePrice } from "../src/index.js";

/** Small seeded PRNG (mulberry32) so a failure can be reproduced from the seed. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEED = Number(process.env.FUZZ_SEED ?? 20261215);
const RUNS = Number(process.env.FUZZ_RUNS ?? 300);

const LOCALES = [
  "en-US",
  "en-GB",
  "en-CA",
  "en-AU",
  "en-IN",
  "en-ZA",
  "en-IE",
  "en-NZ",
  "en-SG",
  "de-DE",
  "de-CH",
  "de-AT",
  "fr-FR",
  "fr-CH",
  "fr-CA",
  "fr-BE",
  "es-ES",
  "es-MX",
  "es-AR",
  "it-IT",
  "it-CH",
  "pt-BR",
  "pt-PT",
  "nl-NL",
  "nl-BE",
  "sv-SE",
  "nb-NO",
  "da-DK",
  "fi-FI",
  "pl-PL",
  "cs-CZ",
  "sk-SK",
  "hu-HU",
  "ro-RO",
  "bg-BG",
  "el-GR",
  "tr-TR",
  "ru-RU",
  "uk-UA",
  "ja-JP",
  "ko-KR",
  "zh-CN",
  "zh-TW",
  "th-TH",
  "vi-VN",
  "id-ID",
  "ms-MY",
  "hi-IN",
  "bn-BD",
  "ar-SA",
  "ar-EG",
  "ar-AE",
  "fa-IR",
  "he-IL",
];

/** Currencies with two decimal places, and with none. Three-decimal currencies are tested separately. */
const TWO_DECIMALS = [
  "USD",
  "EUR",
  "GBP",
  "CHF",
  "CAD",
  "AUD",
  "INR",
  "BRL",
  "PLN",
  "SEK",
  "ZAR",
  "MXN",
  "TRY",
  "AED",
];
const NO_DECIMALS = ["JPY", "KRW", "VND"];

function pickFrom<T>(items: readonly T[], next: () => number): T {
  return items[Math.floor(next() * items.length)] as T;
}

/** Amounts spread over magnitudes, in minor units so the expected value is exact. */
function randomMinor(next: () => number): number {
  const digits = 1 + Math.floor(next() * 9);
  return Math.floor(next() * 10 ** digits);
}

describe("property: Intl.NumberFormat output round-trips", () => {
  it(`amount survives every locale, display style and sign (seed ${SEED})`, () => {
    const next = rng(SEED);
    let checked = 0;
    for (let i = 0; i < RUNS; i++) {
      const minor = randomMinor(next);
      const negative = next() < 0.25;
      for (const locale of LOCALES) {
        const two = next() < 0.75;
        const currency = pickFrom(two ? TWO_DECIMALS : NO_DECIMALS, next);
        const value = (negative ? -1 : 1) * (two ? minor / 100 : minor);
        const currencyDisplay = pickFrom(["symbol", "narrowSymbol", "code"] as const, next);
        const currencySign = pickFrom(["standard", "accounting"] as const, next);
        const text = new Intl.NumberFormat(locale, {
          style: "currency",
          currency,
          currencyDisplay,
          currencySign,
        }).format(value);

        const parsed = parsePrice(text);
        const context = `${locale} ${currency} ${currencyDisplay} ${currencySign} ${value} → ${JSON.stringify(text)}`;
        expect(parsed, context).not.toBeNull();
        expect(parsed?.amount, context).toBe(value === 0 ? 0 : value);
        if (currencyDisplay === "code") {
          expect(parsed?.currency, context).toBe(currency);
        } else if (parsed?.currency != null) {
          // A symbol may be ambiguous, but the true currency must be among the candidates.
          expect(parsed.candidates, context).toContain(currency);
        }
        checked++;
      }
    }
    expect(checked).toBe(RUNS * LOCALES.length);
  });

  it("plain decimal formatting round-trips when there are at most two decimals", () => {
    const next = rng(SEED + 1);
    for (let i = 0; i < RUNS; i++) {
      const value = randomMinor(next) / 100;
      for (const locale of LOCALES) {
        const text = new Intl.NumberFormat(locale, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(value);
        expect(parseAmount(text), `${locale} ${value} → ${JSON.stringify(text)}`).toBe(value);
      }
    }
  });
});

describe("property: arbitrary input", () => {
  const ALPHABET = [
    ..."0123456789",
    ..."0123456789",
    ...".,' -+()%$€£¥₹",
    "\u00a0",
    "\u202f",
    "\u2212",
    "\u066b",
    "\u066c",
    "٣",
    "۷",
    "USD",
    "EUR",
    "kr",
    "R",
    "Rs",
    "CHF",
    " ",
    "x",
    "Total",
    "\n",
    "\u200f",
  ];

  it("never throws and returns null or a finite number", () => {
    const next = rng(SEED + 2);
    for (let i = 0; i < 20000; i++) {
      const length = Math.floor(next() * 24);
      let text = "";
      for (let j = 0; j < length; j++) text += pickFrom(ALPHABET, next);
      const parsed = parsePrice(text);
      if (parsed === null) continue;
      expect(Number.isFinite(parsed.amount), JSON.stringify(text)).toBe(true);
      expect(Object.is(parsed.amount, -0), JSON.stringify(text)).toBe(false);
      expect(parsed.raw.length, JSON.stringify(text)).toBeGreaterThan(0);
      expect(
        parsed.currency === null
          ? parsed.candidates.length === 0
          : parsed.candidates.includes(parsed.currency),
      ).toBe(true);
      expect(parsed.currencyAmbiguous && parsed.candidates.length < 2).toBe(false);
    }
  });

  it("text without digits is always null", () => {
    const next = rng(SEED + 3);
    const letters = [..."abcXYZ $€.,-()' %", "USD", "kr"];
    for (let i = 0; i < 5000; i++) {
      let text = "";
      for (let j = 0; j < Math.floor(next() * 20); j++) text += pickFrom(letters, next);
      expect(parsePrice(text), JSON.stringify(text)).toBeNull();
    }
  });

  it("a known price is unchanged by surrounding words", () => {
    const next = rng(SEED + 4);
    const before = ["", "Total: ", "Order total ", "Subtotal\n", "Price ", "Now only "];
    const after = ["", " incl. VAT", " each", "\n", " (tax included)", " per month"];
    const prices: [string, number, string][] = [
      ["$1,234.56", 1234.56, "USD"],
      ["1.234,56 €", 1234.56, "EUR"],
      ["CHF 1'234.50", 1234.5, "CHF"],
      ["₹1,23,456.00", 123456, "INR"],
      ["12,50 zł", 12.5, "PLN"],
    ];
    for (let i = 0; i < 500; i++) {
      const [text, amount, code] = pickFrom(prices, next);
      const full = pickFrom(before, next) + text + pickFrom(after, next);
      expect(parsePrice(full), JSON.stringify(full)).toMatchObject({ amount, currency: code });
    }
  });
});
