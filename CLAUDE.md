# Project notes for Claude

Read `docs/DECISIONS.md` (product decisions and ground rules) and `docs/TAPEOUT.md` (confirmed on-chain facts) before doing any work. Stage plan and ground rules are in the owner's brief; stages stop for review. Mainnet sends only after the owner sees the call and cost; the owner signs with their own keystore.

## Git
The owner wants work pushed to GitHub as it is built: `origin` is the private repo `EmekaManuel/rule-certificates`, branch `main`. After each stage or meaningful chunk of work, run the tests, commit with a message that says what and why, and push. Keep the repo private unless the owner says otherwise (it holds an unreviewed AI draft and working notes). Never commit keystores, keys, `.env` files, `spike/state.mainnet.env`, `build/`, `node_modules/` or `tools/` (all ignored). Scan for private strings before the first push of any new file type.
