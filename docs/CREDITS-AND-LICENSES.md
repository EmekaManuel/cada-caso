# Credits and licences

Audit date: **16 November 2026**. Scope: the current static site, engine, contracts, build/synthesis/signing/test tools, supplied brand assets and copied test vectors. Exact npm versions and all optional/transitive entries are in [DEPENDENCIES.md](DEPENDENCIES.md); the local TapeSynth pin is `020d201256cd0ada394bc6b554a8f5bd68520bef`.

## Conclusion for the code we ship

Every npm package instance contributing bytes to `app.js` declares **MIT or ISC**, both of which permit use, modification, distribution and commercial use provided their copyright/licence notices are retained. The build now retains legal comments and publishes [complete npm notices](licenses/shipped-npm.txt) as `third-party-licenses.txt`, a relative static file. There are **seven package instances**, including nested copies of noble hashes; none is omitted because it shares a name with another version.

| Included in the browser bundle | Exact version | Licence | Permission / condition |
|---|---|---|---|
| viem | 2.21.0 | MIT | Permits this use; retain notice |
| abitype | 1.0.5 | MIT | Permits this use; retain notice |
| @noble/curves | 1.4.0 | MIT | Permits this use; retain notice |
| @noble/hashes (top-level) | 1.8.0 | MIT | Permits this use; retain notice |
| @noble/hashes (curves dependency) | 1.4.0 | MIT | Permits this use; retain notice |
| @noble/hashes (viem dependency) | 1.4.0 | MIT | Permits this use; retain notice |
| yaml | 2.9.1 | ISC | Permits this use; retain notice |

The inventory is derived from esbuild's **emitted bytes**, not just package.json: packages imported by viem but removed by tree shaking are not described as shipped. There are no CDNs, downloaded fonts, UI kits, wallet graphics, analytics or server-side libraries in the shipped site. A wallet provider is needed only for paid/owner actions; free checks require none.

## Build, synthesis, contracts and tests

| Tool/library | Version / pin / evidence | Licence | Does it permit our use? |
|---|---|---|---|
| TapeSynth | `020d201256cd0ada394bc6b554a8f5bd68520bef`; @tapesynth/core and @tapesynth/synth 0.1.0 | [MIT](licenses/tapesynth-MIT.txt) | Yes; retain notices if redistributing its code. Runs locally, not in the site |
| YoWASP Yosys | @yowasp/yosys 0.70.1258; installed package/README | [ISC](https://github.com/YoWASP/yosys/blob/develop/LICENSE.txt) | Yes at the package level; composite binary caveat below |
| Yosys | Supplied inside YoWASP; exact internal revision not established by the npm metadata | [ISC](https://github.com/YosysHQ/yosys/blob/main/COPYING) | Yes for its own code; retain notices if redistributed |
| Berkeley ABC | Invoked by TapeSynth/Yosys; exact embedded revision not established | [UC Berkeley permissive licence](https://github.com/berkeley-abc/abc/blob/master/copyright.txt) | Yes: use/copy/modify/distribute for any purpose, with its notice and disclaimers retained |
| TypeScript | 5.9.3 in the pinned synthesis install | Apache-2.0 | Yes; retain licence/notices and mark modifications when redistributing |
| esbuild | 0.24.0 for this frontend; synthesis workspace versions listed in inventory | MIT | Yes; build tool, not included in site |
| OpenZeppelin Contracts | 5.4.0, `c64a1edb67b6e3f4a15cca8909c9482ad33a02b0` | [MIT](licenses/openzeppelin-MIT.txt) | Yes; linked Solidity components and source retain notices |
| forge-std | v1.17.0, `f3dae6e6ee381f25eb6a246f7da9b85c91a68219` | [MIT](licenses/forge-std-MIT.txt) OR [Apache-2.0](licenses/forge-std-Apache-2.0.txt) | Yes; MIT option permits this use; test/script library, not production contract logic |
| Foundry: forge, cast, anvil | Installed CLI; not vendored, version not pinned by this repository | [MIT OR Apache-2.0](https://github.com/foundry-rs/foundry) | Yes; local compile, signing, fork and test tools |
| Solidity compiler | 0.8.28 in foundry.toml | [GPL-3.0](https://github.com/ethereum/solidity/blob/v0.8.28/LICENSE.txt) | Yes for compilation. We do not redistribute the compiler or link its code into the contracts; compiler use does not make its output GPL |
| puppeteer-core | 23.9.0 | Apache-2.0 | Yes; local browser-test driver only |
| Google Chrome | Existing installed macOS application; not version-pinned | Google Chrome terms; Chromium code has BSD and component licences | Running the installed browser for tests is allowed under its terms; it is not included or redistributed by this project |
| Node.js | 24.12.0 observed; repository requires 24+ | [MIT plus bundled component notices](https://github.com/nodejs/node/blob/v24.12.0/LICENSE) | Yes for local use; no runtime binary redistributed |
| npm | Existing CLI, not pinned | [Artistic-2.0](https://github.com/npm/cli/blob/latest/LICENSE) plus dependency notices | Yes for package installation; not redistributed |
| Git | Existing system tool | GPL-2.0 | Yes for cloning/checking out dependencies; not redistributed |
| Bash | Existing system tool | GPL-3.0-or-later upstream; macOS 3.2 uses GPL-2.0-or-later | Yes for executing scripts; no shell binary redistributed |
| Python 3 | Existing system tool | PSF-2.0 and Python component notices | Yes for fixture helpers, digest oracle and local serving; not redistributed |
| curl and macOS/POSIX utilities | Existing tools used by setup/rehearsal helpers; not vendored | curl licence; macOS utilities' BSD/GPL component licences | Local execution only; no utility binaries included |

The full npm install has **127 app lock entries** and **311 TapeSynth lock entries**, including platform-specific optional binaries and six workspace links. The empty TapeKit workspace link is not built or imported by Cada Caso. Other TapeSynth workspace packages and their server/web/test dependencies are installed by its workspace setup but are not part of our shipped frontend. The inventory labels these cases explicitly.

## Conditions for every npm licence in the inventory

| Licence expression | Permits our use? | Conditions when redistributing its code/content |
|---|---|---|
| MIT, ISC, 0BSD | Yes | Keep copyright/licence text where the licence requires it; 0BSD has no attribution condition |
| BSD-2-Clause, BSD-3-Clause | Yes | Retain copyright, licence and disclaimers; BSD-3 also bars endorsement using contributors' names |
| Apache-2.0 | Yes | Keep licence, relevant NOTICE content and attribution; mark changes. Includes patent terms |
| CC-BY-4.0 | Yes | Attribute author/source/licence and identify changes; this is a synthesis-workspace data dependency, not site code |
| (MIT OR WTFPL) | Yes, choosing MIT | Apply the MIT notice requirement |
| (BSD-2-Clause OR MIT OR Apache-2.0) | Yes, choosing MIT | Apply the MIT notice requirement |

These are permission grants for this use, not transfers of ownership. We claim no ownership of upstream code. The retained notices and the original authors' grants are the basis for including third-party components in a submission.

## Protocol, specifications, artwork and rule content

| Source | Included / relied on | Licence and permission |
|---|---|---|
| TapeOut Protocol | Deployed factory, processor, container and store interfaces; no upstream contract bytecode/source copied into our frontend | Runtime contract interaction, not redistribution. Fees and admin/upgrade dependencies are documented in [TAPEOUT.md](TAPEOUT.md) |
| TAPs | TAP-02 semantics; unchanged `assets/tap-02/vectors.json` copied into tests at `527477e` | [CC0-1.0 for specs, vectors and supporting files](licenses/TAPs-license.txt); example code separately MIT. Permits reuse. Vector SHA-256 is recorded in [vectors README](../engine/test/vectors/README.md) |
| TapeKit | Specification used for our independent publish/read-back tools; planned external gateway. Source read at `37c617e` | [Code MIT](licenses/TapeKit-MIT.txt), [spec CC0](licenses/TapeKit-spec-CC0.txt); both permit this use. No TapeKit JS is bundled into Cada Caso |
| Newsreader / Production Type | Outlined wordmark in the supplied SVG/PNG artwork | [OFL-1.1](licenses/newsreader-OFL-1.1.txt); permits use in artwork/documents. The site ships no font files or modified font family |
| Brand mark and banners | Supplied by the owner in `brand/`, used under the owner's instruction | Owner-supplied original artwork; provenance/creator agreement beyond that instruction is not independently documented here |
| System serif/sans/monospace stacks | Fonts already available on the visitor's device | No font binary is distributed or fetched; no redistribution licence needed for CSS family names |
| Library fixture and legal drafts | Invented test policy and AI-drafted Lagos/NDPC placeholders | Not copied from a purchased legal rule library. Draft legal correctness and source-material provenance require professional review; no lawyer endorsement claimed |
| Our own code | Engine, verifier, web app, independent tools and contracts | **MIT** ([LICENSE](../LICENSE)); Solidity files carry MIT SPDX declarations |
| Our rule files and documentation | `rules/`, `docs/`, README, published certified rule documents | **CC BY 4.0** ([text](../LICENSE-CC-BY-4.0.txt)). Not a statement that any rule is correct or reviewed |
| Name and brand | "Cada Caso", "CASO", `brand/` | **Not licensed for reuse** ([LICENSING.md](../LICENSING.md), [brand/NOTICE.md](../brand/NOTICE.md)) |

## Items that remain unclear

1. **Composite YoWASP binary provenance.** Its npm package declares ISC and its own README confirms it, but the installed archive contains WebAssembly binaries and vendor resources without a complete per-component bill of materials or internal source pins. Yosys and ABC's primary licences permit local use; this audit has not independently verified every embedded component or rebuilt the binary. **Do not describe that entire binary as conclusively audited.** It is a downloaded local synthesis tool; no WASM, vendor resources or synthesizer code is included in `web/dist` or committed as our work.
2. **Submission rights beyond code licences.** The hackathon's exact current terms and the owner's title/agreements for supplied artwork and AI drafts are not stored in this repository. The open-source grants permit the documented use; that is not evidence of exclusive ownership or an independently completed event-terms review.
3. **Original project licence: resolved 2026-11-16.** MIT for code, CC BY 4.0 for rule files and documentation, name and brand not licensed. See [LICENSING.md](../LICENSING.md). The MIT copyright line reads "the Cada Caso authors"; the owner may want a legal name there.

These qualifications do not hide a known incompatible licence in the shipped npm code. All seven emitted package instances have their full notices preserved. Regenerate the inventory after any dependency, compiler or bundle change; review new declarations and emitted inputs before making a new rights claim.
