# Contributing

Thanks for helping. The most useful things you can send are **real-world price strings that parse wrong**, new currency symbols, and tests.

## Setup

```sh
git clone https://github.com/victor-studios/parse-price.git
cd parse-price
npm install
npm test
```

Before you open a pull request, run the checks CI runs:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

`npm run format` fixes formatting.

## Reporting a string that parses wrong

Open a bug report with the exact text (copy it from the page so invisible characters survive), what you expected, and what you got. Say which locale or country the page was for. Please do not paste whole pages or anything containing personal data or order numbers.

## Adding a currency symbol

Symbols live in [`src/currencies.ts`](src/currencies.ts).

1. Add a rule to `SYMBOL_RULES`:

   ```ts
   { symbol: "Kč", codes: ["CZK"], word: true, insensitive: true },
   ```

   - `codes`: every ISO 4217 code the symbol is used for. Put the most common first; it becomes the default when the symbol is ambiguous.
   - `word: true` for letter abbreviations, so the symbol does not match inside longer words.
   - `insensitive: true` only if the symbol is really written in mixed case in the wild.

2. Add a row to the "parsePrice: currency" table in `test/parse.test.ts`, and a "does not read ordinary words as currencies" case if the symbol is made of Latin letters.
3. Link a source in the pull request (for example the CLDR entry, a central bank page, or a public shop page that shows the format).

Short Latin abbreviations are risky: one- and two-letter symbols collide with ordinary words. If you want to add one, explain in the PR why it will not misfire.

## Changing the number rules

The separator logic is deliberately small. If you change it:

- add the cases that motivated the change to `test/parse.test.ts`,
- run the property test with a few seeds and more runs: `FUZZ_SEED=1 FUZZ_RUNS=5000 npm test`,
- if a rule is a judgement call (like "three digits after a single separator means grouping"), document it in the README under "Limits you should know about".

When writing tests or source, write invisible and look-alike characters as escapes (`\u00a0`, `\u2212`), never as literal characters, so reviewers can see them.

## Code style

TypeScript strict, no runtime dependencies. Keep the public API small. Add a line under "Unreleased" in `CHANGELOG.md`.

By contributing you agree that your contribution is licensed under the MIT licence of this project. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Response times

This project is maintained by a small team. We aim to reply to every issue and pull request within 7 days, often sooner; a full review of a larger change can take longer. Small, focused pull requests with a test are the quickest to review and merge. For a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.
