# Rule file format (`rule/1`)

One rule is one YAML file. The engine knows nothing about any area of law. Run it with
`node engine/cli.ts compile <file> --out build` (needs `npm install` and `npm run setup:synth` once).
Worked example, kept permanently as a test fixture: `rules/fixtures/library-late-fee.rule.yaml` (invented content).

## What a rule contains

| Section | Purpose |
|---|---|
| `id`, `title`, `area`, `jurisdiction`, `jurisdiction_code`, `description`, `sources` | Identity. Shown on pages and in the every-case document. `jurisdiction` is display text. **`jurisdiction_code` is a canonical code, ISO 3166-2 where one exists (`NG-LA` for Lagos State), else ISO 3166-1 (`NG`); `ZZ` for test data.** The sign-off hashes the code, so two rules for the same place always match; the display text comes from the certified document. |
| `status`, `status_note` | `fixture`, `placeholder`, `draft` or `final`. **Signed content** in `rule-hash/2`. The compiler also adds `draft` and the exact `draftLabel`. Final rules require no open points; drafts can be published only through `--publish-draft --as publisher`, with their label preserved. Fixtures and placeholders require a local test fork. |
| `facts` | The inputs, defined once. `yes_no` (1 bit, fixed values no/yes) or `choice` (2 or more values, coded 0, 1, 2 in the order written, in as many bits as needed). |
| `outcomes`, `reasons` | What the rule can answer, and why. Any number. The engine adds INVALID-INPUT to both. |
| `rows` | The logic. Priority-ordered: **the first row whose `when` is true decides**. Every row needs `outcome`, `reason` and `basis` (the "basis claimed", printed in the review document). |
| `wordings` | One or more question sets over the **same facts**. Each question names a fact, gives its text and maps every value of the fact to the answer text shown. Order of questions and answers is the order written. A wording may invert a fact (see the fixture's "Was the library open?"). |
| `open_points` | Unresolved questions, each optionally tied to rows or facts. Printed in the review document. **Not hashed.** Open points block final sign-off; explicitly labelled publisher drafts may retain them. |

## The `when:` language

```
always                                 every case that reaches this row
some_fact                              a yes/no fact on its own means "yes"
colour = red       colour != red
colour in [red, green]     colour not in [red]
not (a and b) or c                     not binds tightest, then and, then or
```
Ids are lowercase letters, digits and underscores. In YAML, put text containing a comma in quotes when it sits inside `{ }`.

## What the compiler refuses

- A valid case that no row decides (the usual fix is a final `when: always` row).
- A row that never decides anything: its condition can never be true, or every case it matches is already decided by earlier rows.
- Unknown facts, values, outcomes or reasons; duplicate ids; a missing `basis`; unknown fields.
- A wording that leaves out a fact, or leaves a value without answer text, or gives two answers the same text.
- More than 24 input bits (16.7M cases, still checked exhaustively in about six seconds).
It warns about an outcome or reason no row produces. Overlaps (a row that also matches cases decided earlier) are allowed, because the first match decides, and are printed per row so the lawyer can confirm them.

## INVALID-INPUT (engine rule, applies to every rule)

Unused encodings, such as a spare code of a multiple-choice fact, return the outcome **INVALID-INPUT** with its own reason code. A malformed input never produces a legal outcome. The engine puts the all-ones code in each output field out of reach of real codes: outcome field of `outcomeBits` bits holds real outcomes `0..n-1` and INVALID-INPUT is `2^outcomeBits - 1`, and the same for the reason field. A consumer therefore needs only "outcome field is all ones" to refuse. The certificate desk must refuse to issue for that outcome. The app never produces these inputs.

## Circuit layout (what the chain evaluates)

- Input bits: facts in the order written, each in its own bit field, **least significant bit first** (TAP-02 packing). A `yes_no` fact is 1 bit, 1 = yes.
- Output bits: outcome code in the low `outcomeBits`, reason code above it.
- Combinational only: NAND gates, no LATCH, no REF.

## The rule hash and the table digest

- **Table digest** (fully specified in `docs/TABLE-DIGEST.md`): keccak-256 over the circuit's output word for every input from 0 to 2^nIn - 1, in order, each as `ceil(nOut/8)` little-endian bytes, nothing else. It needs only the netlist plus `nIn` and `nOut`, so anyone can recompute it from what the chain stores. Invalid-input patterns are included.
- **Rule hash**: one keccak-256 over a canonical JSON document containing identity, facts (with value order), outcomes, reasons, every row with its basis and canonical condition, the bit layout, the table digest, **every wording**, status, review note, draft flag and exact draft label (`rule-hash/2`). Strings are NFC-normalised, keys sorted, wordings sorted by id. Spacing in `when:`, the order wordings are listed in and `open_points` do **not** change it; any change to question text, answer text or order, a basis, a label or the logic **does**. The exact document is written to `certified-document.json` next to the compiled rule.
- The circuit is **not** inside the rule hash, but the sign-off names the circuit ID next to the hash, and **the check that binds them runs against the netlist read back from the chain, never the local build** (`engine/src/verify.ts`, browser-safe): the document hashes to the signed rule hash, its sizes match `circuitInfo`, and the circuit run on every input reproduces the document's table digest. The web app's "verify this rule" button and the signing tool both run this same function.

## Outputs of a compile (`build/<id>/`)

`compiled.json` (manifest: hashes, `jurisdictionCode` and `jurisdictionHash`, netlist, layout including `factWidths` and `outcomeBits` (both signed by the lawyer), outcomes, reasons, wordings, stats, signable), `every-case.md` (the lawyer's document), `every-case.json` (same data for the web page), `certified-document.json`, `rule.v` (the Verilog handed to TapeSynth).

## How the circuit is checked

The Verilog is generated from the rows, so it works at any width (TapeSynth's own PLA input stops at 16 inputs, and above 16 its checker samples at random, which is not accepted here). TapeSynth (Yosys + ABC, pinned in `scripts/setup-tapesynth.sh`) returns a NAND netlist. The engine then simulates that netlist with its **own** bit-parallel TAP-02 simulator on **every** input, for every rule, and compares it with the table computed by the engine from the rows. Any difference aborts the compile. The digest is also recomputed by a separate Python script (`scripts/check-digest.py`) that shares no code with the engine. The simulator is itself tested against TAP-02's published vectors, including the real on-chain popcount circuit.

## Publishing a draft

Use `engine/signoff-cli.ts prepare` or `sign` with `--publish-draft --as publisher` and the usual document, compiled manifest, chain, circuit, registry and effective-date options. This bypasses only the draft status and unresolved open points. The circuit must be built, verified exhaustively, read back from the chain and matched to the signed document. `sign` resolves the actual wallet and checks its current publisher approval in the registry before asking for `SIGN`. `--yes` is restricted to `--test-only`.

The EIP-712 sign-off also includes `bool draft` and `string draftLabel`; registration rejects practitioner drafts, empty/oversized draft labels and labels on non-drafts. The immutable registry fields are returned by `check()` and `certificate()` after the signer is revoked or the rule replaced. Public verification compares these fields to the document. Consumers requiring lawyer certification must require `signerKind == 0` and `draft == false`.
