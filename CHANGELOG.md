# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-15

### Added

- `parsePrice`: amount, ISO 4217 currency code, symbol as written, candidate codes and an ambiguity flag.
- `parseAmount`: amount only.
- `savings`: discount between two totals.
- Decimal-separator detection for dot, comma, space, apostrophe and Indian grouping; non-Latin digits; negative and accounting-bracket amounts.
- Options `decimalSeparator` and `preferredCurrencies`.
- ESM and CommonJS builds with type definitions.
