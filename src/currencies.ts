/**
 * Active ISO 4217 currency codes. Only uppercase, whole-word matches count,
 * so "all 5 items" or "try 3" never read as ALL or TRY.
 */
export const ISO_CODES: ReadonlySet<string> = new Set(
  (
    "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD " +
    "CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD " +
    "GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT " +
    "LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR " +
    "NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP " +
    "STN SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF " +
    "YER ZAR ZMW ZWG"
  ).split(" "),
);

/**
 * Currencies whose ISO 4217 minor unit is 3, where "1.250" can mean one and a
 * quarter. Source: ISO 4217 list one, published by SIX as maintenance agency,
 * https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml
 * IQD and LYD also have 3 minor units there but are left out: their prices are
 * usually whole numbers written with a "." thousands separator.
 */
export const THREE_DECIMAL_CURRENCIES: ReadonlySet<string> = new Set(["BHD", "JOD", "KWD", "OMR", "TND"]);

export interface SymbolRule {
  /** The text to look for. */
  symbol: string;
  /** ISO codes this symbol can mean. The first is the conventional default. */
  codes: readonly string[];
  /** Letter-like symbols ("kr", "Rs") must not touch other letters. */
  word?: boolean;
  /** Match regardless of case. */
  insensitive?: boolean;
  /**
   * A bare sign that other currencies decorate with letters ("RD$", "$b", "BR$").
   * When letters touch it and no longer rule matched, the currency is reported as unknown
   * instead of guessed.
   */
  decorated?: boolean;
}

const DOLLAR = ["USD", "CAD", "AUD", "NZD", "MXN", "SGD", "HKD", "ARS", "CLP", "COP", "TWD"] as const;

/**
 * Currency symbols and local abbreviations. Country-prefixed forms ("US$", "CA$")
 * are listed so they win over the bare symbol; the matcher tries longer symbols first.
 */
export const SYMBOL_RULES: readonly SymbolRule[] = [
  // Prefixed dollars and other disambiguated forms.
  { symbol: "US$", codes: ["USD"] },
  { symbol: "CA$", codes: ["CAD"] },
  { symbol: "C$", codes: ["CAD"], word: true },
  { symbol: "AU$", codes: ["AUD"] },
  { symbol: "A$", codes: ["AUD"], word: true },
  { symbol: "NZ$", codes: ["NZD"] },
  { symbol: "HK$", codes: ["HKD"] },
  { symbol: "S$", codes: ["SGD"], word: true },
  { symbol: "NT$", codes: ["TWD"] },
  { symbol: "MX$", codes: ["MXN"] },
  { symbol: "R$", codes: ["BRL"], word: true },
  // CLDR es-DO: https://github.com/unicode-org/cldr-json/blob/main/cldr-json/cldr-numbers-full/main/es-DO/currencies.json
  { symbol: "RD$", codes: ["DOP"], word: true },
  { symbol: "CN¥", codes: ["CNY"] },
  { symbol: "JP¥", codes: ["JPY"] },
  // French puts the country after the sign: "12,00 $US".
  { symbol: "$US", codes: ["USD"] },
  { symbol: "$CA", codes: ["CAD"] },
  { symbol: "$AU", codes: ["AUD"] },
  { symbol: "$NZ", codes: ["NZD"] },
  { symbol: "$MX", codes: ["MXN"] },
  { symbol: "$HK", codes: ["HKD"] },
  // Single symbols.
  { symbol: "$", codes: DOLLAR, decorated: true },
  { symbol: "€", codes: ["EUR"] },
  { symbol: "£", codes: ["GBP", "EGP", "LBP", "GIP", "FKP", "SHP", "SYP"], decorated: true },
  { symbol: "¥", codes: ["JPY", "CNY"], decorated: true },
  { symbol: "￥", codes: ["JPY", "CNY"] },
  { symbol: "円", codes: ["JPY"] },
  { symbol: "元", codes: ["CNY"] },
  { symbol: "₹", codes: ["INR"] },
  { symbol: "₨", codes: ["PKR", "LKR", "NPR", "MUR", "SCR", "INR"] },
  { symbol: "₩", codes: ["KRW", "KPW"] },
  { symbol: "원", codes: ["KRW"] },
  { symbol: "￦", codes: ["KRW"] },
  { symbol: "₽", codes: ["RUB"] },
  { symbol: "₺", codes: ["TRY"] },
  { symbol: "₴", codes: ["UAH"] },
  { symbol: "₪", codes: ["ILS"] },
  { symbol: "₫", codes: ["VND"] },
  { symbol: "฿", codes: ["THB"] },
  { symbol: "₱", codes: ["PHP"] },
  { symbol: "₦", codes: ["NGN"] },
  { symbol: "₵", codes: ["GHS"] },
  { symbol: "₡", codes: ["CRC"] },
  { symbol: "₲", codes: ["PYG"] },
  { symbol: "₸", codes: ["KZT"] },
  { symbol: "₮", codes: ["MNT"] },
  { symbol: "₼", codes: ["AZN"] },
  { symbol: "₾", codes: ["GEL"] },
  { symbol: "₭", codes: ["LAK"] },
  { symbol: "৳", codes: ["BDT"] },
  { symbol: "﷼", codes: ["SAR", "IRR", "OMR", "QAR", "YER"] },
  { symbol: "د.إ", codes: ["AED"] },
  { symbol: "ر.س", codes: ["SAR"] },
  // Letter abbreviations.
  { symbol: "zł", codes: ["PLN"], word: true, insensitive: true },
  { symbol: "Kč", codes: ["CZK"], word: true, insensitive: true },
  { symbol: "kr", codes: ["SEK", "NOK", "DKK", "ISK"], word: true, insensitive: true },
  { symbol: "Ft", codes: ["HUF"], word: true },
  { symbol: "lei", codes: ["RON", "MDL"], word: true, insensitive: true },
  { symbol: "лв", codes: ["BGN"], word: true, insensitive: true },
  { symbol: "руб", codes: ["RUB"], word: true, insensitive: true },
  { symbol: "грн", codes: ["UAH"], word: true, insensitive: true },
  { symbol: "Rs", codes: ["INR", "PKR", "LKR", "NPR", "MUR", "SCR"], word: true },
  { symbol: "RM", codes: ["MYR"], word: true },
  { symbol: "Rp", codes: ["IDR"], word: true },
  { symbol: "TL", codes: ["TRY"], word: true },
  { symbol: "S/", codes: ["PEN"], word: true },
  // Swiss franc, CLDR narrow symbol: "Fr." in de, de-CH, it-CH, gsw, rm; "fr." in fr and fr-CH.
  // https://github.com/unicode-org/cldr-json/blob/main/cldr-json/cldr-numbers-full/main/de-CH/currencies.json
  // https://github.com/unicode-org/cldr-json/blob/main/cldr-json/cldr-numbers-full/main/fr-CH/currencies.json
  // Case-sensitive and only with the period: CLDR fr uses "FR" for the Rwandan franc.
  { symbol: "Fr.", codes: ["CHF"], word: true },
  { symbol: "fr.", codes: ["CHF"], word: true },
  // Moroccan dirham "DH": Bank Al-Maghrib, e.g.
  // https://www.bkam.ma/fr/Billets-et-monnaies/Billets-et-pieces-en-circulation/Billets-en-circulation/Serie-2023/Billet-de-100-dh
  // UAE dirham "Dh" and "Dhs": https://u.ae/en/information-and-services/finance-and-investment/the-uae-national-currency
  { symbol: "Dhs", codes: ["AED"], word: true, insensitive: true },
  { symbol: "DH", codes: ["MAD", "AED"], word: true, insensitive: true },
  { symbol: "R", codes: ["ZAR"], word: true },
];
