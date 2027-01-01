import { ISO_CODES, SYMBOL_RULES, type SymbolRule, THREE_DECIMAL_CURRENCIES } from "./currencies.js";

export interface ParsePriceOptions {
  /**
   * Force the decimal separator instead of guessing. Use this when you know the
   * page's locale, e.g. "," for German or "." for US English.
   */
  decimalSeparator?: "." | ",";
  /**
   * ISO codes to prefer when a symbol is ambiguous, in order. With `["CAD"]`,
   * "$5" resolves to CAD; with `["SEK"]`, "5 kr" resolves to SEK.
   */
  preferredCurrencies?: readonly string[];
}

export interface ParsedPrice {
  /** The amount in major units, negative for "-$5" or "($5)". */
  amount: number;
  /**
   * ISO 4217 code, or null when the text names no currency. For an ambiguous
   * symbol this is the conventional default (USD for "$"); check `currencyAmbiguous`.
   */
  currency: string | null;
  /** The currency symbol or code exactly as it appeared, or null. */
  symbol: string | null;
  /** Every ISO code the symbol can mean. Empty when no currency was found. */
  candidates: readonly string[];
  /** True when `currency` is a best guess among several `candidates`. */
  currencyAmbiguous: boolean;
  /** The number exactly as it appeared in the (normalised) text, e.g. "1.234,56", or "1.2" for "$1.2M". */
  raw: string;
}

/**
 * Read a price from messy page text: "$1,234.56", "1.234,56 €", "£ 99",
 * "CHF 1'234.50", "₹1,23,456.00", "Total: R$ 2.500,00".
 * Returns the amount and, where it can be told, the currency. Null if the text has no number.
 */
export function parsePrice(text: string, options: ParsePriceOptions = {}): ParsedPrice | null {
  if (typeof text !== "string" || text.length === 0) return null;
  const clean = normalise(text);

  const numbers = findNumbers(clean);
  if (numbers.length === 0) return null;
  const currencies = findCurrencies(clean);

  const picked = pick(clean, numbers, currencies);
  if (!picked) return null;
  const { number, currency, touching } = picked;

  const candidates = currency?.codes ?? [];
  // "$5.00 CAD" or "CAD$5": an ISO code elsewhere in the text settles an ambiguous symbol.
  const stated =
    candidates.length > 1
      ? currencies.find((c) => c.codes.length === 1 && candidates.includes(c.codes[0] ?? ""))?.codes[0]
      : undefined;
  const preferred = stated ?? options.preferredCurrencies?.find((code) => candidates.includes(code));
  const resolved = preferred ?? candidates[0] ?? null;
  const ambiguous = candidates.length > 1 && preferred === undefined;

  // "KWD 1.250" is one and a quarter dinars: these currencies have three decimal places.
  const threeDecimals = resolved !== null && !ambiguous && THREE_DECIMAL_CURRENCIES.has(resolved);
  const decimal =
    options.decimalSeparator ?? (threeDecimals && /^\d+\.\d{3}$/.test(number.text) ? "." : undefined);
  const written = toNumber(number.text, decimal);
  if (written === null) return null;
  // "$1.2M" and "99¢". A multiplier away from a currency is something else, such as "4K TV".
  const value = shift(written, currency?.cents ? -2 : touching ? number.exponent : 0);
  if (!Number.isFinite(value)) return null;
  const negative = isNegative(clean, number, currency);

  return {
    amount: negative && value !== 0 ? -value : value,
    currency: resolved,
    symbol: currency?.text ?? null,
    candidates,
    currencyAmbiguous: ambiguous,
    raw: number.text,
  };
}

/** Like {@link parsePrice} but returns just the number, or null. */
export function parseAmount(text: string, options: ParsePriceOptions = {}): number | null {
  return parsePrice(text, options)?.amount ?? null;
}

/** The discount between two totals, rounded to cents. Never negative. */
export function savings(before: number, after: number): number {
  if (
    typeof before !== "number" ||
    typeof after !== "number" ||
    !Number.isFinite(before) ||
    !Number.isFinite(after)
  ) {
    throw new TypeError("savings(before, after) needs two finite numbers");
  }
  return Math.max(0, Math.round((before - after) * 100) / 100);
}

// ---------------------------------------------------------------------------
// Normalisation

/** Code points of the digit zero in scripts that have their own decimal digits. */
const DIGIT_ZEROS = [
  0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0x0ed0,
  0x0f20, 0x1040, 0x17e0, 0xff10,
];

/** Bidi marks, zero-width characters and soft hyphens that sit invisibly inside formatted prices. */
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\u061c\u00ad\ufeff]/g;
/** Every space-like character becomes a plain space. */
const SPACES = /[\s\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g;
const NON_ASCII_DIGIT =
  /[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f\u0e50-\u0e59\u0ed0-\u0ed9\u0f20-\u0f29\u1040-\u1049\u17e0-\u17e9\uff10-\uff19]/g;

function normalise(text: string): string {
  return text
    .replace(INVISIBLE, "")
    .replace(SPACES, " ")
    .replace(NON_ASCII_DIGIT, (ch) => {
      const cp = ch.charCodeAt(0);
      for (const zero of DIGIT_ZEROS) {
        if (cp >= zero && cp <= zero + 9) return String(cp - zero);
      }
      return ch;
    })
    .replace(/[\uff0c]/g, ",")
    .replace(/[\uff0e]/g, ".");
}

// ---------------------------------------------------------------------------
// Finding numbers and currencies

interface Span {
  text: string;
  start: number;
  end: number;
}
interface NumberSpan extends Span {
  /** Power of ten of a multiplier straight after the digits: 6 for "1.2M". `end` is after the multiplier. */
  exponent: number;
}
interface CurrencySpan extends Span {
  codes: readonly string[];
  cents: boolean;
}

/** Lower-case "m" is left out, because it is also metres. */
const MULTIPLIER = /^(?:([kK])|M|(B|bn))(?![\p{L}\p{N}])/u;

/**
 * Either groups of three joined by spaces or apostrophes with an optional decimal
 * part ("1 234,56", "1'234.50"), or digits joined by "." and "," ("1.234,56").
 * A space only joins when exactly three digits follow, so "2 12.00" stays two numbers.
 * A bare leading point is accepted too: "$.99".
 */
const NUMBER =
  /\d{1,3}(?:[ '\u2019\u02bc]\d{3}(?!\d))+(?:[.,\u066b]\d+)?|\d+(?:[.,\u066b\u066c]\d+)*|(?<![\d.,])\.\d+/g;

function findNumbers(clean: string): NumberSpan[] {
  const out: NumberSpan[] = [];
  for (const m of clean.matchAll(NUMBER)) {
    const start = m.index;
    const end = start + m[0].length;
    // "20%" is a rate, not a price.
    if (/^ ?[%\u066a\uff05]/.test(clean.slice(end, end + 2))) continue;
    const multiplier = MULTIPLIER.exec(clean.slice(end, end + 3));
    out.push({
      text: m[0],
      start,
      end: end + (multiplier?.[0].length ?? 0),
      exponent: multiplier ? (multiplier[1] ? 3 : multiplier[2] ? 9 : 6) : 0,
    });
  }
  return out;
}

const LETTER = /\p{L}/u;
const RULES_BY_LENGTH: readonly SymbolRule[] = [...SYMBOL_RULES].sort(
  (a, b) => b.symbol.length - a.symbol.length,
);

function findCurrencies(clean: string): CurrencySpan[] {
  const out: CurrencySpan[] = [];
  const taken: boolean[] = [];
  const claim = (start: number, end: number): boolean => {
    for (let i = start; i < end; i++) if (taken[i]) return false;
    for (let i = start; i < end; i++) taken[i] = true;
    return true;
  };

  // ISO codes first: "USD", "CHF". Uppercase whole words only.
  for (const m of clean.matchAll(/[A-Z]{3}/g)) {
    const start = m.index;
    const end = start + 3;
    if (!ISO_CODES.has(m[0])) continue;
    if (isLetter(clean[start - 1]) || isLetter(clean[end])) continue;
    // "USD$" and similar are handled by the symbol pass touching the code.
    if (claim(start, end)) out.push({ text: m[0], start, end, codes: [m[0]], cents: false });
  }

  const lower = clean.toLowerCase();
  for (const rule of RULES_BY_LENGTH) {
    const haystack = rule.insensitive ? lower : clean;
    const needle = rule.insensitive ? rule.symbol.toLowerCase() : rule.symbol;
    let from = 0;
    for (;;) {
      const start = haystack.indexOf(needle, from);
      if (start === -1) break;
      const end = start + needle.length;
      from = start + 1;
      // "¢1,200" is not cents.
      if (rule.cents && !/\d ?$/.test(clean.slice(0, start))) continue;
      if (rule.word) {
        // Letter-like symbols must stand alone: "kr" yes, "krona" or "Nkr" no.
        if (isLetter(clean[start - 1])) continue;
        if (isLetter(needle[needle.length - 1]) && isLetter(clean[end])) continue;
      }
      const letterBefore = isLetter(clean[start - 1]) && !taken[start - 1];
      const letterAfter = isLetter(clean[end]) && !taken[end];
      if (rule.decorated && (letterBefore || letterAfter)) {
        // "BR$", "$b": some other currency's sign. Report the whole token, guess nothing.
        let s = start;
        let e = end;
        while (isLetter(clean[s - 1]) && !taken[s - 1]) s--;
        while (isLetter(clean[e]) && !taken[e]) e++;
        if (claim(start, end)) {
          claim(s, start);
          claim(end, e);
          out.push({ text: clean.slice(s, e), start: s, end: e, codes: [], cents: false });
        }
        continue;
      }
      if (claim(start, end)) {
        out.push({
          text: clean.slice(start, end),
          start,
          end,
          codes: rule.codes,
          cents: rule.cents === true,
        });
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

function isLetter(ch: string | undefined): boolean {
  return ch !== undefined && LETTER.test(ch);
}

/** Characters allowed between a number and the currency that belongs to it. */
const GLUE = /^[\s.:()\-\u2212+]*$/;
const MAX_GAP = 4;

function pick(
  clean: string,
  numbers: NumberSpan[],
  currencies: CurrencySpan[],
): { number: NumberSpan; currency: CurrencySpan | null; touching: boolean } | null {
  const first = numbers[0];
  if (!first) return null;
  if (currencies.length === 0) return { number: first, currency: null, touching: false };

  // Prefer the number that sits right next to a currency: "2 x $5.00" is 5, not 2.
  let best: { number: NumberSpan; currency: CurrencySpan; gap: number } | null = null;
  for (const number of numbers) {
    for (const currency of currencies) {
      const between =
        currency.end <= number.start
          ? clean.slice(currency.end, number.start)
          : currency.start >= number.end
            ? clean.slice(number.end, currency.start)
            : null;
      if (between === null || between.length > MAX_GAP || !GLUE.test(between)) continue;
      // On a tie, a symbol written before its number wins: in "3 R 20" the 20 is the price.
      const better =
        !best ||
        between.length < best.gap ||
        (between.length === best.gap &&
          currency.end <= number.start &&
          best.currency.start >= best.number.end);
      if (better) best = { number, currency, gap: between.length };
    }
  }
  if (best) return { number: best.number, currency: best.currency, touching: true };

  // No currency touches a number ("Total (EUR): 12,00"): first number, first currency.
  // A lone capital "R" far from the number is more likely a word than rand.
  return { number: first, currency: currencies.find((c) => c.text !== "R") ?? null, touching: false };
}

function isNegative(clean: string, number: Span, currency: CurrencySpan | null): boolean {
  let before = clean.slice(0, number.start);
  let after = clean.slice(number.end);
  let rawAfter = after;
  if (currency && currency.end <= number.start && GLUE.test(clean.slice(currency.end, number.start))) {
    // "-$5", "$-5", "($5)": look on both sides of the leading symbol.
    const inner = clean.slice(currency.end, number.start);
    if (/[-\u2212\u2013]/.test(inner)) return true;
    before = clean.slice(0, currency.start);
  } else if (currency && currency.start >= number.end && GLUE.test(clean.slice(number.end, currency.start))) {
    // "1.234,50 -€": a minus between the number and its symbol.
    if (/[-\u2212]/.test(clean.slice(number.end, currency.start))) return true;
    after = clean.slice(currency.end);
    rawAfter = after;
  }
  // A minus that closes the amount: "5.00-", "5,00- total", "5.00 -", "5.00 €-".
  // Never when another number follows ("5.00-10.00", "5 - 3", "$10 - $20").
  const trailing = /^( ?)[-\u2212](.*)$/su.exec(rawAfter);
  if (trailing) {
    const spaced = trailing[1] === " ";
    const rest = trailing[2] ?? "";
    const next = rest.trimStart();
    if (!/^(?:\p{Sc}{1,3}|[A-Z]{3})?\s*\d/u.test(next)) {
      // At the end, or before a currency sign.
      if (/^\p{Sc}{0,3}\s*$/u.test(next) || /^\p{Sc}/u.test(next)) return true;
      // Touching the number and followed by a space: "5,00- total". A spaced
      // hyphen before a word ("5,00 - Rabatt") is more likely a separator.
      if (!spaced && /^\s/.test(rest)) return true;
    }
  }
  const rawBefore = before;
  // A currency sign this library does not know may still sit between the sign and the number.
  before = before
    .trimEnd()
    .replace(/\p{Sc}{1,3}$/u, "")
    .trimEnd();
  after = after
    .trimStart()
    .replace(/^\p{Sc}{1,3}/u, "")
    .trimStart();

  // Accounting style: (5.00) or ($5.00) or (5,00 €).
  // A few non-digit characters may sit before the closing bracket: "(0,73 $MX)".
  if (before.endsWith("(") && /^[^\d()]{0,8}\)/.test(after)) return true;

  const sign = before[before.length - 1];
  if (sign !== "-" && sign !== "\u2212" && sign !== "\u2013") return false;
  // "Total - $25.00": a hyphen or en dash with a space on each side after a word is a separator, not a sign.
  if (
    sign !== "\u2212" &&
    /\s/.test(before[before.length - 2] ?? "") &&
    /\s/.test(rawBefore[before.length] ?? "") &&
    /[\p{L}\p{N}%)]$/u.test(before.slice(0, -1).trimEnd())
  ) {
    return false;
  }
  // "10-20" and "10 - 20 €" are ranges, not negatives.
  const prior = before.slice(0, -1).trimEnd();
  return !/\d$/.test(prior);
}

// ---------------------------------------------------------------------------
// Turning the matched text into a number

function toNumber(raw: string, forced?: "." | ","): number | null {
  let num = raw.replace(/[ '\u2019\u02bc]/g, "");

  if (/[\u066b\u066c]/.test(num)) {
    // Arabic separators are unambiguous: U+066B is decimal, U+066C groups thousands.
    num = num.replace(/[\u066c,]/g, "").replace(/\u066b/g, ".");
    return finite(num);
  }

  const decimal = forced ?? guessDecimalSeparator(num);
  if (decimal) {
    const thousands = decimal === "." ? "," : ".";
    num = num.split(thousands).join("");
    const last = num.lastIndexOf(decimal);
    if (last !== -1) {
      // Only the last one is the decimal point; earlier ones can only be grouping.
      num = `${num.slice(0, last).split(decimal).join("")}.${num.slice(last + 1)}`;
    }
  } else {
    num = num.replace(/[.,]/g, "");
  }
  return finite(num);
}

/** Multiply by a power of ten through the decimal text, so that 4.35 with two places stays 435. */
function shift(value: number, exponent: number): number {
  if (exponent === 0) return value;
  const [digits, own = "0"] = String(value).split("e");
  return Number(`${digits}e${Number(own) + exponent}`);
}

function finite(num: string): number | null {
  const value = Number(num);
  return Number.isFinite(value) ? value : null;
}

function guessDecimalSeparator(num: string): "." | "," | null {
  const lastDot = num.lastIndexOf(".");
  const lastComma = num.lastIndexOf(",");
  if (lastDot === -1 && lastComma === -1) return null;

  // Both present: whichever comes last is the decimal separator, unless it repeats ("1,234.567.890").
  if (lastDot !== -1 && lastComma !== -1) {
    const sep = lastDot > lastComma ? "." : ",";
    return count(num, sep) > 1 ? null : sep;
  }

  const sep = lastDot !== -1 ? "." : ",";
  const idx = Math.max(lastDot, lastComma);
  // "1.234.567" or "1,23,456": a repeated separator groups thousands.
  if (count(num, sep) > 1) return null;

  const before = num.slice(0, idx);
  const digitsAfter = num.length - idx - 1;
  if (digitsAfter !== 3) return sep;
  // Exactly three digits after a single separator: "12,800" is thousands,
  // but "0.125" and "1234.567" cannot be grouping.
  if (before.length > 3 || before.length === 0 || /^0/.test(before)) return sep;
  return null;
}

function count(text: string, ch: string): number {
  return text.split(ch).length - 1;
}
