# Seven Nigerian consumer rule candidates

Research retrieved on **16 November 2026**. These are proposals for **AI-generated, publisher-signed drafts**, not a lawyer's opinion, reviewed legal content, or predictions of litigation. No human vetting, publication, signing or transaction was performed by this research task.

## Which sources and scope can support the seven drafts?

### Takeaway

Seven narrow checks can be grounded in the official gazetted Federal Competition and Consumer Protection Act 2018 (Act No. 1 of 2019), hosted by FCCPC. Use the gazette for logic; the Commission's short public guide has some misleading summaries and apparent section-reference errors.

### Cited Findings

- The regulator publishes the original gazette and still describes FCCPA 2018 as the principal consumer-protection statute. Its scope in s.2 covers commercial activities within or having effect in Nigeria, with further extraterritorial categories. The document's commencement is 30 January 2019. [Official Act, pp.7–8](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf); [FCCPC statute library](https://fccpc.gov.ng/resources-library/fccpa/).
- FCCPC's current regulations page identifies the Consumer Protection Regulations 2026 and accompanying guidance as **exposure drafts**, with an April 2026 notice and comments due 4 May 2026. This research did not locate a final enacted version or an amendment changing the seven provisions below. That is an evidence limitation, not proof that no later instrument exists. [Official regulations library](https://fccpc.gov.ng/resources-library/regulations/); [April 2026 exposure notice](https://fccpc.gov.ng/wp-content/uploads/2026/04/FCCPC-Consumer-Protection-Exposure-Notice.pdf).
- The official public guide supports transparency, used-goods disclosure, records and advance-cancellation rights, but its summary under s.132 appears to repeat the plain-language rule rather than the warranty rule; it also labels trade-description law as s.166 whereas the gazette uses s.116. Its s.118 summary says records are supplied on request, while the gazette itself states the obligation without that condition. Do not turn those summaries into the decision table. [FCCPC public guide](https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/); [Official Act, ss.116, 118, 132](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf).
- The Act addresses regulated industries in ss.104–106. Sector rules, exemptions and contested jurisdiction should be lawyer-review issues rather than a universal declaration that every transaction is covered. [Official Act, Part XIII](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf).

### Inferences

- Recommended shared scope input: `consumer_transaction` with `covered`, `outside`, `uncertain`, phrased as commercial supply to a consumer in/affecting Nigeria, with no known special exemption or conflicting sector rule. An ordinary person's uncertainty must produce `REVIEW`, not silently become a negative answer.
- All candidate outcomes should say that the stated facts identify a requirement or gap **under this narrow provision**. They must not say that the entire transaction is lawful, that the person will win a case, or that the result binds a supplier or court.
- No names, addresses, receipt images or booking references need to enter the circuit. Questions about a receipt's fields concern **whether** information appears on the receipt, not collecting that information.
- The earlier unsolicited-goods candidate was dropped because no supporting provision was located in the inspected Nigerian FCCPA. Do not import South African CPA wording just because some Nigerian clauses resemble it.

### Gaps

- A Nigerian lawyer must check final 2026 regulations, notices, amendments, relevant case law and sector exemptions before any final/practitioner sign-off. This research established inspectable statutory text, not a complete current-law audit.
- The exact application of `consumer`, `undertaking`, mixed personal/business purchases, digital goods and foreign online sellers needs review. Limit the first drafts to ordinary domestic consumer goods/services transactions; uncertain cases go to `REVIEW`.

## What are the seven proposed executable rules?

### Takeaway

Use the following seven checks. The input categories and priority rows are implementation proposals; only the statutory propositions in each cited-finding item are statements about the source. Shared scope rows precede each table: scope `outside` → `OUTSIDE`; scope `uncertain` → `REVIEW`; all remaining rows assume scope `covered`.

### Cited Findings and proposed decision designs

#### C1 — Is the checkout price above the displayed price?

**Suggested id:** `consumer-displayed-price-nigeria`.

**Source rule:** Section 115(1)–(2) requires adequate displayed price information; s.115(3) prohibits charging above the displayed price, or above the lowest concurrently displayed price. The regulator has actually enforced this against a store charging more at checkout. [Official Act, s.115, gazette p.A61/PDF p.62](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf); [FCCPC enforcement notice, 17 February 2024](https://fccpc.gov.ng/fccpc-acts-on-deceptive-pricing-at-fast-moving-consumer-goods-store/).

**Narrow question:** Does this demanded checkout price conflict with the price-display requirement, on the prices you saw? This does not set a market price or assess whether a price is economically excessive.

**Finite facts:** shared scope; `adequate_display` = `yes/no/uncertain`; `charge_comparison` = `above/at_or_below/uncertain`, comparing like quantities and the same goods/services against the single displayed price or lowest concurrently displayed price.

**Priority rows:** inadequate display → `DISPLAY-GAP` (s.115(1)–(2)); uncertain display → `REVIEW`; demanded price above → `PRICE-GAP` (s.115(3)); uncertain comparison → `REVIEW`; otherwise → `NO-PRICE-GAP` (only this comparison).

**Open points:** stale versus concurrently displayed labels, genuine pricing errors, taxes, currency, discounts, bulk/unit prices, withdrawn offers and special-sector regulated prices. Do not invent an error exception absent from the inspected s.115 text. Legal review determines whether a label still applies.

**Boundary cases:** shelf ₦1,000 / till ₦1,200 → price gap; shelf ₦1,000 and ₦900 concurrently / till ₦950 → price gap; same two labels / till ₦900 → no comparison gap; no displayed price → display gap, not a declaration that the demanded amount is lawful; different package sizes → uncertain comparison/review.

#### C2 — Was used or reconditioned status conspicuously disclosed on the goods?

**Suggested id:** `consumer-used-goods-disclosure-nigeria`.

**Source rule:** Section 117 requires conspicuous, clear notice on offered/agreed/supplied goods that have been used or are second-hand, reconditioned, rebuilt or remade. [Official Act, s.117, gazette p.A62/PDF p.63](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf); [FCCPC public guide, used-goods disclosure](https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/).

**Narrow question:** Does the disclosed condition of these goods meet this notice requirement? It does not decide product quality, value, warranty or title.

**Finite facts:** shared scope; `goods_condition` = `used_or_reworked/new/uncertain`; `notice_on_goods` = `clear_conspicuous/missing_or_inadequate/uncertain`.

**Priority rows:** new goods → `NOT-TRIGGERED`; uncertain condition → `REVIEW`; missing/inadequate notice → `NOTICE-GAP`; uncertain notice → `REVIEW`; otherwise → `NOTICE-PRESENT`.

**Open points:** whether packaging, a shelf card or an online listing qualifies as applying notice to the goods; meaning of conspicuous; goods merely opened or displayed; seller's inaccurate claim of new condition. A verbal-only disclosure should not be automatically coded as adequate.

**Boundary cases:** refurbished phone with clear affixed refurbished notice → notice present; refurbished phone described orally but no notice → gap/needs lawyer confirmation of form; sealed genuinely new phone → not triggered; condition not established → review.

#### C3 — Does the written sale record contain the statutory minimum details?

**Suggested id:** `consumer-sales-record-nigeria`.

**Source rule:** Section 118 requires a written transaction record unless impracticable. It lists seller name, premises address, date, description, unit price, quantity, pre-tax total, applicable tax and tax-inclusive total. No buyer name is listed. [Official Act, s.118, gazette pp.A62–A63/PDF pp.63–64](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf); [FCCPC public guide, sales records](https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/).

**Narrow question:** Is this record missing information required by s.118? Do not request the actual names, addresses or amounts as on-chain inputs.

**Finite facts:** shared scope; `impracticability_claim` = `no/yes/uncertain`; `written_record` = `provided/missing/uncertain`; `minimum_details` = `complete/incomplete/uncertain`. Question help enumerates all nine categories; alternatively use separate yes/no/unknown fields if the owner wants a finer explanation.

**Priority rows:** claimed/uncertain impracticability → `REVIEW` (avoid self-certifying an exception); missing written record → `RECORD-GAP`; uncertain existence → `REVIEW`; incomplete details → `DETAILS-GAP`; uncertain details → `REVIEW`; otherwise → `DETAILS-PRESENT`.

**Open points:** impracticability; electronic receipts; tax-free sales and zero/not-applicable tax representation; whether quantity/unit-price fields fit each service; source guide's request qualifier versus statute's unqualified wording. Do not make a consumer request a prerequisite without the lawyer's instruction.

**Boundary cases:** a normal shop transaction with no written record → gap; receipt with only total and date → details gap; complete receipt for tax-free sale with appropriate tax indication → details present if lawyer approves category mapping; street sale with impracticability disputed → review.

#### C4 — Can a cancellation fee be charged after the beneficiary's death or hospitalisation?

**Suggested id:** `consumer-booking-cancellation-fee-nigeria`.

**Source rule:** Section 120 permits advance cancellation subject to reasonable fees; subsection (3) forbids a fee where inability to honour the booking/order is caused by death or hospitalisation of its beneficiary. [Official Act, s.120, gazette p.A63/PDF p.64](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf); [FCCPC public guide, cancellation](https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/).

**Narrow question:** Does the specific no-cancellation-fee protection in s.120(3) apply? It does not quantify refunds or approve ordinary cancellation charges.

**Finite facts:** shared scope; `advance_booking_or_order` = `yes/no/uncertain`; `beneficiary_event` = `death/hospitalisation/neither/uncertain`; `event_prevents_performance` = `yes/no/uncertain`. Beneficiary means the person for whom, or for whose benefit, the booking/order was made, not automatically the payer.

**Priority rows:** no advance booking/order → `OUTSIDE-CHECK`; uncertain booking → `REVIEW`; neither qualifying event → `OTHER-CANCELLATION-REVIEW`; uncertain event → `REVIEW`; causal inability unknown → `REVIEW`; no causal inability → `OTHER-CANCELLATION-REVIEW`; otherwise → `NO-CANCELLATION-FEE` (s.120(3)).

**Open points:** proof, death/hospitalisation of a relative versus actual beneficiary, partial-group reservations, scope of an order, special travel-sector rules, deposits versus cancellation fees. Reasonableness under s.120(2) is not computable from a few booleans and is left out.

**Boundary cases:** hotel reservation for a hospitalised beneficiary unable to attend → no fee; payer hospitalised but beneficiary can attend → causal/beneficiary question must be reviewed; change of mind → ordinary cancellation review, never an automatic permission to charge any fee; minor illness without hospitalisation → other rights may apply, but not established here.

#### C5 — Were unexamined goods rejected for mismatch within a reasonable time?

**Suggested id:** `consumer-unexamined-goods-return-nigeria`.

**Source rule:** Section 122(b) provides a return/full-refund route for goods not examined before delivery and rejected within reasonable time because they do not match description/sample or the type/quality contemplated. It is not a universal change-of-mind rule. [Official Act, s.122(b), gazette p.A64/PDF p.65](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf); [FCCPC public guide, returns](https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/).

**Narrow question:** Do these stated facts identify the unexamined-goods return route? The rule does not determine what is reasonable time; that classification needs legal review where disputed.

**Finite facts:** shared scope; `delivered_goods` = `yes/no/uncertain`; `opportunity_before_delivery` = `none/had_opportunity/uncertain`; `mismatch` = `yes/no/uncertain`; `rejection_time` = `reasonable/not_reasonable/uncertain`, explicitly a reviewed legal classification rather than an invented fixed number of days.

**Priority rows:** no delivered goods → `OUTSIDE-CHECK`; uncertain delivery → `REVIEW`; opportunity existed → `OTHER-RETURN-RIGHTS`; opportunity uncertain → `REVIEW`; no mismatch → `OTHER-RETURN-RIGHTS`; mismatch uncertain → `REVIEW`; disputed/unknown time → `REVIEW`; time not reasonable → `OTHER-RETURN-RIGHTS`; otherwise → `RETURN-REFUND-ROUTE` (s.122(b)).

**Open points:** digital display versus actual opportunity to examine; rejected delivery versus returning accepted goods; condition after use; precise timing; burden of proof; seller terms and sector exceptions. The site's generic broad return summary cannot replace the subsection's conditions.

**Boundary cases:** wrong model received in an unexamined online order, prompt rejection accepted as reasonable → identified route; same model, pure change of mind → no route established here; pre-delivery inspection available → other-return-rights outcome; three weeks elapsed and reasonableness disputed → review, not a fabricated 14/30-day cut-off.

#### C6 — Was a risk, indemnity or liability term brought to the consumer's attention in time?

**Suggested id:** `consumer-risk-term-notice-nigeria`.

**Source rule:** Section 128 covers risk/liability limitations, consumer risk assumptions, indemnities and factual acknowledgements; notice must be conspicuous and comprehension opportunity must precede entry or expected consideration. This does not validate terms prohibited by s.129. [Official Act, ss.128–129, gazette pp.A68–A69/PDF pp.69–70](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf); [FCCPC public guide, certain terms](https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/).

**Narrow question:** Is a required pre-transaction notice step missing? It does not certify fairness, enforceability or consent to the term.

**Finite facts:** shared scope; `covered_term` = `yes/no/uncertain`; `attention_notice` = `conspicuous/inadequate_or_absent/uncertain`; `opportunity_before_commitment` = `adequate/not_adequate/uncertain`.

**Priority rows:** no covered term → `NOT-TRIGGERED`; uncertain term → `REVIEW`; inadequate/absent notice → `NOTICE-GAP`; unknown notice → `REVIEW`; opportunity inadequate → `TIMING-GAP`; unknown opportunity → `REVIEW`; otherwise → `NOTICE-STEPS-PRESENT` (not term validity).

**Open points:** conspicuousness, scrollwrap/clickwrap, what constitutes adequate opportunity, literacy, payment-before-contract sequence, language, and whether s.129 prohibits the actual term regardless of notice.

**Boundary cases:** unexpected indemnity first shown after payment → timing/notice gap; clearly highlighted before transaction with adequate opportunity → notice steps present only; ordinary terms with no listed risk/acknowledgement provision → not triggered; tiny text with disputed conspicuousness → review.

#### C7 — Does the three-month defective-goods return remedy apply?

**Suggested id:** `consumer-defective-goods-return-nigeria`.

**Source rule:** Section 132(2) provides the three-month return route for failure to meet s.131(1) standards, without penalty and at supplier risk/expense, followed by repair, replacement or refund. The text does not expressly give the consumer the choice between these remedies. [Official Act, ss.131–132, gazette p.A70/PDF p.71](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf); [NAN interview reported by Nairametrics, 30 June 2022](https://nairametrics.com/2022/06/30/fccpc-explains-how-nigerian-consumers-can-legally-seek-redress-from-supermarkets-for-poor-goods/); [Legal500 corroboration, 2026](https://www.legal500.com/intelligence/nigeria/consumer-protection/regulatory-framework-for-consumer-protection-in-nigeria%3B-the-way-forward-in-protecting-the-rights-of-consumers-in-nigeria).

**Narrow question:** Does the stated return satisfy this statutory route? Avoid the title “Am I entitled to an immediate cash refund?” and avoid a six-month threshold copied from another jurisdiction.

**Finite facts:** shared scope; `delivered_goods` = `yes/no/uncertain`; `fails_general_standards` = `yes/no/uncertain`; `return_within_three_months` = `yes/no/uncertain`. Help for standards refers to normal-purpose suitability, working quality/absence of defects, reasonable durability and applicable sector standards. Help for date says calendar months, subject to lawyer confirmation of legal counting rules.

**Priority rows:** no delivery → `OUTSIDE-CHECK`; uncertain delivery → `REVIEW`; no standards failure → `OTHER-REMEDIES`; uncertain failure → `REVIEW`; return outside period → `OTHER-REMEDIES`; timing uncertain → `REVIEW`; otherwise → `RETURN-REMEDY-ROUTE` (repair/replace/refund, not guaranteed consumer-selected refund).

**Open points:** legal month-counting and boundary inclusion; evidence and cause of defects; misuse; digital goods/services; whether repaired goods have another period; who selects remedy; contractual warranties and other rights after three months. Absence of this route must never be labelled “no legal remedy”.

**Boundary cases:** goods failing ordinary quality requirements, returned after two months → route identified; return after four months → other remedies review, not all rights extinguished; calendar-boundary day disputed → review; unsatisfactory service rather than goods → scope/other provision (s.130), not this route; consumer-caused damage disputed → review.

### Inferences

- Each table ends in a covering outcome and therefore can be encoded without unexplained gaps. Every unknown category used by a legally significant fact should route to `REVIEW` unless an earlier decisive scope/no-trigger fact makes that question irrelevant.
- The questionnaire can expose commercial and consumer-side wording over the same bits, provided both are in the signed document. Do not phrase intended future notices or future return as a completed act if a permanent record is sold.
- Add one explicit `CURRENT-LAW` open point to every draft plus the candidate-specific points. Exhaustive circuit verification proves consistency with the drafted table, not accuracy of the law or facts.

### Gaps

- These are decision designs, not compiled YAML; the coordinator must still encode facts, outcomes, reasons, source basis strings and wordings, check row reachability and compile every input.
- The lawyer should approve labels such as “gap”, “route identified” and “notice steps present”, along with question phrasing and unknown handling. None of these drafts is ready for practitioner certification without that review.

## What should block final sign-off or be shown at publication?

### Takeaway

Publish only as explicitly labelled drafts through the application's publisher path until the human lawyer approves the final text and logic. The draft review pack should expose scope assumptions, every-case tables and the source discrepancies above.

### Cited Findings

- The gazette supplies distinct narrower rules, rather than a single promise of consumer recovery: pricing s.115, condition notice s.117, records s.118, cancellation s.120, returns s.122, notice s.128 and warranty remedy s.132. [Official Act](https://fccpc.gov.ng/wp-content/uploads/2022/07/FCCPA-2018.pdf).
- The FCCPC 2026 instruments were still presented as drafts on the official library when retrieved. A draft instrument must not be used as an enacted legal basis merely because its year is current. [Official regulations library](https://fccpc.gov.ng/resources-library/regulations/).

### Inferences

- Preserve the exact signed label: **Draft rule, not reviewed by a lawyer. Do not rely on it.** State the publisher identity rather than calling the content lawyer-certified.
- Lawyer review should be recorded for the exact rule hash, every wording and every priority row. A requested correction changes the draft's hash and, after tape-out, needs a new circuit/registration and supersession of the earlier draft; a hosted wording patch cannot silently correct immutable logic.
- A hackathon demonstration can show all seven drafts without claiming they settle live disputes. Reviews/certificates must not imply verification of receipt authenticity, dates, goods' condition or human consent.

### Gaps

- No human sign-off, live deployment addresses, gas/cost approval or authority to sign as a lawyer was supplied to this researcher. These notes authorise no mainnet send.
