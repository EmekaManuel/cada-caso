# Project notes for Claude

Read `docs/DECISIONS.md` (product decisions and ground rules) and `docs/TAPEOUT.md` (confirmed on-chain facts) before doing any work. Stage plan and ground rules are in the owner's brief; stages stop for review. Mainnet sends only after the owner sees the call and cost; the owner signs with their own keystore.

## Git
The owner wants work pushed to GitHub as it is built: `origin` is the private repo `EmekaManuel/rule-certificates`, branch `main`. After each stage or meaningful chunk of work, run the tests, commit with a message that says what and why, and push. Keep the repo private unless the owner says otherwise (it holds an unreviewed AI draft and working notes). Never commit keystores, keys, `.env` files, `spike/state.mainnet.env`, `build/`, `node_modules/` or `tools/` (all ignored). Scan for private strings before the first push of any new file type.

## Contracts and tools (stage 4)
`contracts/` is a Foundry project (submodules: OpenZeppelin v5.4.0, forge-std). `forge test` runs on a fork of live X Layer. `engine/signoff-cli.ts` is the lawyer's signing tool (verify / prepare / sign); `engine/src/verify.ts` is the single check it and the web app share. Nothing is deployed. The deploy script (`contracts/script/Deploy.s.sol`) reads ADMIN and TREASURY from `.env`, refuses Anvil/Hardhat default addresses and needs `CONFIRM=<code>` to deploy. Read `docs/CONTRACTS.md` before changing contract behaviour.
