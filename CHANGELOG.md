# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- A spaced hyphen between a label and a price (`Total - $25.00`, `Pro plan - $9.99/month`) is no longer read as a minus sign.
- An en dash before an amount (`–$5`) and a minus that closes it (`5.00-`, `1.234,50 -€`) are now read as negative. Ranges (`5.00-10.00`, `$10 – $20`) and the Dutch `€ 5,-` are not.
- `Pack of 3 R 20` now reads 20 ZAR: when a number on each side of a symbol is equally close, the one after a leading symbol wins.

### Changed

- `savings()` throws a `TypeError` unless both arguments are finite numbers; it used to return `NaN` or `Infinity`.

## [0.1.0] - 2026-12-15

### Added

- `parsePrice`: amount, ISO 4217 currency code, symbol as written, candidate codes and an ambiguity flag.
- `parseAmount`: amount only.
- `savings`: discount between two totals.
- Decimal-separator detection for dot, comma, space, apostrophe and Indian grouping; non-Latin digits; negative and accounting-bracket amounts.
- Options `decimalSeparator` and `preferredCurrencies`.
- ESM and CommonJS builds with type definitions.
