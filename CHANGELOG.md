# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.0] - 2027-01-02

### Added

- Multipliers next to a currency: `$1.2M` is 1200000 and `5k €` is 5000. They used to read 1.2 and 5.
- Cents: `99¢` is 0.99. It used to read 99 with no currency.
- Local symbols for more than 30 currencies, among them `Ksh`, `đ`, `FCFA`, `J$`, `EC$`, `KD`, `د.ك` and `ر.ق`.

### Fixed

- `$1,250 JMD`, `MOP$1,250` and the same for other dollar and peso currencies were reported as USD although the text names the currency. `candidates` for `$` now lists all currencies written with that sign.

## [0.2.0] - 2026-12-16

### Added

- Currency symbols `RD$` (DOP), `Fr.` and `fr.` (CHF), `DH` (MAD or AED) and `Dhs` (AED).

### Fixed

- `KWD 1.250` and the like now read 1.25 for the three-decimal currencies KWD, BHD, OMR, TND and JOD, when the currency is not a guess.
- A minus after the amount followed by a space and a word or a currency (`5,00- total`, `12.50- EUR`) and a spaced trailing minus (`5.00 -`) are now read as negative.

- A spaced hyphen between a label and a price (`Total - $25.00`, `Pro plan - $9.99/month`) is no longer read as a minus sign.
- An en dash before an amount (`–$5`) and a minus that closes it (`5.00-`, `1.234,50 -€`) are now read as negative. Ranges (`5.00-10.00`, `$10 – $20`) and the Dutch `€ 5,-` are not.
- `Pack of 3 R 20` now reads 20 ZAR: when a number on each side of a symbol is equally close, the one after a leading symbol wins.

### Changed

- Installing from GitHub (`npm install github:victor-studios/parse-price`) now builds the package through a `prepare` script, so the install is no longer empty.
- Release workflow that publishes to npm with trusted publishing (OIDC) and provenance. See RELEASING.md.
- `savings()` throws a `TypeError` unless both arguments are finite numbers; it used to return `NaN` or `Infinity`.

## [0.1.0] - 2026-12-15

### Added

- `parsePrice`: amount, ISO 4217 currency code, symbol as written, candidate codes and an ambiguity flag.
- `parseAmount`: amount only.
- `savings`: discount between two totals.
- Decimal-separator detection for dot, comma, space, apostrophe and Indian grouping; non-Latin digits; negative and accounting-bracket amounts.
- Options `decimalSeparator` and `preferredCurrencies`.
- ESM and CommonJS builds with type definitions.
