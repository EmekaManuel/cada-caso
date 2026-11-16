# rule-certificates (working name)

Work in progress. A lawyer writes a small rule for one legal question as a decision table; the rule is compiled to a logic circuit, reviewed case by case, signed off, and published on X Layer. Anyone can check an answer for free. A professional can pay for a certificate that names the certifying lawyer and can be re-checked by anyone.

**Nothing here is legal content or legal advice.** `rules/fixtures/` holds invented test rules. `rules/drafts/` holds an AI draft that no lawyer has reviewed.

- Product decisions and ground rules: [docs/DECISIONS.md](docs/DECISIONS.md)
- Confirmed on-chain facts and how each was confirmed: [docs/TAPEOUT.md](docs/TAPEOUT.md)
- Rule file format: [docs/RULE-FORMAT.md](docs/RULE-FORMAT.md), canonical table digest: [docs/TABLE-DIGEST.md](docs/TABLE-DIGEST.md)

## Run it

```
npm install --ignore-scripts
npm run setup:synth                 # fetches and builds TapeSynth at a pinned commit (needs git, node 24)
npm test
node engine/cli.ts compile rules/fixtures/library-late-fee.rule.yaml --out build
```

Status: stage 1 (protocol check) and stage 3 (rule engine) done; stage 2 (mainnet spike, `spike/`) prepared and waiting to be signed; contracts, web app and DeWEB publishing not started.
