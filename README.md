# parse-price

[![CI](https://github.com/victor-studios/parse-price/actions/workflows/ci.yml/badge.svg)](https://github.com/victor-studios/parse-price/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@victor-studios/parse-price)](https://www.npmjs.com/package/@victor-studios/parse-price)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/victor-studios/parse-price/badge)](https://scorecard.dev/viewer/?uri=github.com/victor-studios/parse-price)

Turn `"1.234,56 €"`, `"CHF 1'234.50"` or `"₹1,23,456"` into a number and a currency code. The decimal separator is worked out from the text itself, so you do not need to know the page's locale.

- Understands comma and dot decimals, dot/comma/space/apostrophe grouping, Indian lakh grouping, non-Latin digits (Arabic, Persian, Devanagari, Bengali, Thai, fullwidth and more) and the invisible characters `Intl.NumberFormat` puts in its output.
- Returns the ISO 4217 code where it can be told, the symbol as written, and whether the symbol was ambiguous (`$`, `¥`, `kr`).
- Short and small amounts: `$1.2M`, `5k €`, `€1.5bn` and `99¢`.
- Negative amounts: `-$5`, `$-5`, `−5,00 €`, `–$5`, `5.00-`, `($5.00)`. A hyphen or en dash with a space on each side after a word (`Total - $25`, `10 - 20`) is a separator, not a minus.
- Picks the number next to the currency: `"2 x $5.00"` is 5, `"Save 20% — now $15"` is 15.
- TypeScript, ESM and CommonJS, zero dependencies.

## Install

```sh
npm install @victor-studios/parse-price
```

## Quick start

```ts
import { parseAmount, parsePrice } from "@victor-studios/parse-price";

parsePrice("Total: 1.234,56 €");
// {
//   amount: 1234.56,
//   currency: "EUR",
//   symbol: "€",
//   candidates: ["EUR"],
//   currencyAmbiguous: false,
//   raw: "1.234,56"
// }

parseAmount("CHF 1'234.50"); // 1234.5
parseAmount("₹1,23,456.00"); // 123456
parseAmount("1 234,56 zł"); // 1234.56
parseAmount("($5.00)"); // -5
parseAmount("Free"); // null
```

CommonJS works too: `const { parsePrice } = require("@victor-studios/parse-price");`

## A real example: reading an order total in a content script

```ts
import { parsePrice, savings } from "@victor-studios/parse-price";

function readTotal(): number | null {
  const el = document.querySelector("[data-testid='order-total'], .order-total, #total");
  return el?.textContent ? (parsePrice(el.textContent)?.amount ?? null) : null;
}

const before = readTotal(); // "Order total: 1.299,00 €"  → 1299
// ...the shopper applies a code such as EXAMPLE10...
const after = readTotal(); //  "Order total: 1.169,10 €"  → 1169.1

if (before !== null && after !== null) {
  console.log(`saved ${savings(before, after)}`); // saved 129.9
}
```

## Tricky formats

| Text | `amount` | `currency` | Why |
| --- | --- | --- | --- |
| `$1,234.56` | 1234.56 | USD (ambiguous) | Both separators present: the last one is the decimal. |
| `1.234,56 €` | 1234.56 | EUR | Same rule, other way round. |
| `1 234,56 €` | 1234.56 | EUR | A space (plain, no-break, narrow or thin) groups when exactly three digits follow. |
| `CHF 1'234.50` | 1234.5 | CHF | Swiss apostrophe grouping, straight or typographic. |
| `₹1,23,456.00` | 123456 | INR | Indian lakh grouping. |
| `¥12,800` | 12800 | JPY (ambiguous) | One separator, three digits after it: grouping. |
| `12,50 zł` | 12.5 | PLN | One separator, two digits after it: decimal. |
| `0,125` | 0.125 | none | A leading zero cannot be a thousands group. |
| `€ 5,-` | 5 | EUR | Dutch/German "no cents" dash. |
| `١٬٢٣٤٫٥٦ ر.س` | 1234.56 | SAR | Arabic-Indic digits and separators. |
| `2 x $5.00` | 5 | USD (ambiguous) | The number touching the currency wins. |
| `Pack of 3 R 20` | 20 | ZAR | Both numbers touch a symbol equally; the one after a leading symbol wins. |
| `$5.00 CAD` | 5 | CAD | An ISO code in the text settles an ambiguous symbol. |
| `$1.2M` | 1200000 | USD (ambiguous) | `k`, `M`, `B` or `bn` straight after the number, next to a currency. |
| `99¢` | 0.99 | USD (ambiguous) | Cents are returned in major units. |
| `(5,00 €)` | -5 | EUR | Accounting brackets. |

## API

### `parsePrice(text, options?) → ParsedPrice | null`

Returns `null` when the text contains no usable number.

```ts
interface ParsedPrice {
  amount: number;                 // major units; negative for "-$5" or "($5)"
  currency: string | null;        // ISO 4217 code, or null if the text names none
  symbol: string | null;          // the symbol or code as written: "€", "US$", "kr", "CHF"
  candidates: readonly string[];  // every code the symbol can mean
  currencyAmbiguous: boolean;     // true when `currency` is the default pick among several
  raw: string;                    // the number as written: "1.234,56"
}
```

Options:

| Option | Meaning |
| --- | --- |
| `decimalSeparator: "." \| ","` | Skip the guess when you know the locale. |
| `preferredCurrencies: string[]` | ISO codes that win when a symbol is ambiguous, in order. `["CAD"]` makes `"$5"` Canadian. |

### `parseAmount(text, options?) → number | null`

Just the amount.

### `savings(before, after) → number`

`before - after`, rounded to two decimals, never negative. Throws a `TypeError` unless both arguments are finite numbers (a `NaN` from a failed parse would otherwise pass through as a result).

## Currency detection

- **ISO codes** (`USD`, `CHF`, `AED`, ...) must be uppercase whole words. `"all 5 items"` is not Albanian lek.
- **Unambiguous symbols**: `€ ₹ ₽ ₺ ₴ ₪ ₫ ฿ ₱ ₦ zł Kč Ft RM Rp R$ RD$ Fr. US$ CA$ A$ NZ$ HK$ S$ NT$ MX$ CN¥ JP¥` and others. The full table is in [`src/currencies.ts`](src/currencies.ts).
- **Ambiguous symbols** return the conventional default and set `currencyAmbiguous`: `$` → USD, `¥` → JPY, `£` → GBP, `kr` → SEK, `Rs` → INR, `DH` → MAD. Use `preferredCurrencies`, or the page's own currency metadata, when it matters.
- A dollar or yen sign decorated with letters this library does not know (`$U`, `BR$`) is reported as `symbol` with `currency: null` rather than guessed as USD.

## Limits you should know about

- **`1.234` and `1,234` are read as 1234.** A single separator followed by exactly three digits is treated as grouping, because on real shop pages that is far more common than a three-decimal price.
- **Except for three-decimal currencies.** When the currency is KWD, BHD, OMR, TND or JOD (three minor units in [ISO 4217](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml)) and is not a guess, a single `.` followed by three digits is a decimal point: `"KWD 1.250"` is 1.25. A comma before three digits stays grouping (`"KWD 12,500"` is 12500), and an ambiguous symbol such as `﷼` does not trigger it unless `preferredCurrencies` or an ISO code in the text settles it. IQD and LYD also have three minor units but are left out, because their prices are usually whole numbers with a `.` for thousands. `decimalSeparator` always wins.
- **A trailing minus is a sign only when nothing numeric follows.** `"5,00-"`, `"5.00 -"`, `"12.50- EUR"` and `"5,00- total"` are negative. `"5 - 3"`, `"5.00-10.00"` and `"$10 - $20"` are not. A spaced hyphen followed by a word (`"5,00 - Rabatt"`) is read as a separator, not a sign.
- **`Fr.` and `DH` are abbreviations, and also other things.** `Fr.`/`fr.` (with the period, case as written) is read as CHF, following the CLDR narrow symbol; German also uses `Fr.` for "Frau" and "Freitag", so a date such as `"Fr. 13.12."` will be reported as CHF. `FR` without a period is not matched, because CLDR uses it for the Rwandan franc. `DH` (any case) is ambiguous between MAD and AED and defaults to MAD; `Dhs` is read as AED. `SFr.` and `$U` are not recognised yet.
- **Amounts are JavaScript numbers.** That is fine for display and comparison; for accounting, convert to integer minor units yourself. `raw` gives you the original digits.
- **One price per call.** With several prices in the text you get the first one that sits next to a currency. Pass the smallest element you can.
- **Multipliers count only next to a currency.** `k`, `K`, `M`, `B` and `bn` must touch the number: `"$3k"` is 3000, `"4K TV $300"` is 300 and `"$5 M"` is 5. Lower-case `m`, `million` and the Japanese `万` are not read.
- **British pence are not read.** `"99p"` is 99 with no currency, because `1080p` looks the same.
- **Some local symbols are left out** because they are also ordinary words or letters, such as `K`, `L`, `P`, `Q`, `DA` and `DT`. These return the amount with `currency: null`.
- It does not read spelled-out amounts ("twenty dollars"), ranges as ranges, or cryptocurrencies.
- It does not convert between currencies.

## Testing

`npm test` runs the example tables and a seeded property test that formats random amounts with `Intl.NumberFormat` in 54 locales (symbol, narrow symbol, code; standard and accounting sign) and checks that every one parses back to the same amount. Reproduce a failure with `FUZZ_SEED=<seed> npm test`; run longer with `FUZZ_RUNS=5000`.

## How it compares

- **[price-parser](https://github.com/scrapinghub/price-parser)** (Python, from Zyte) is the closest equivalent and the more battle-tested of the two. It returns a `Decimal` instead of a float, takes a separate `currency_hint` string, and handles oddities this library does not, such as a euro sign used as the decimal separator. It reports the currency symbol as it appears in the text; it is Python only. If you scrape in Python, use it.
- **[currency.js](https://github.com/scurker/currency.js)** is for money arithmetic and formatting without float errors. It accepts strings, but you tell it the `separator` and `decimal`; it does not work them out. It pairs well with this library: parse here, calculate there.
- **[accounting.js](https://github.com/openexchangerates/accounting.js)** has `unformat()`, which takes the decimal separator as an argument rather than detecting it, and does not report a currency.
- **`Intl.NumberFormat`** formats numbers for any locale but has no parse method.

## Related

[coupon-field-finder](https://github.com/victor-studios/coupon-field-finder) (find the coupon box and order total on a checkout page); [affiliate-stand-down](https://github.com/victor-studios/affiliate-stand-down) (detect affiliate referrals in a browser extension).

## Contributing

New symbols, failing real-world strings and locale fixes are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE) © Victor Studios

Built by [Victor Studios](https://github.com/victor-studios). Documentation: [victor-studios.github.io/open-source](https://victor-studios.github.io/open-source/packages/parse-price).
