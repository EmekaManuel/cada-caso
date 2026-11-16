# Rule 02 (DRAFT, not certified): Must this organisation register with the Nigeria Data Protection Commission, and at which level?

**Status:** AI-drafted on 16 November 2026 for review by a qualified Nigerian lawyer. Not legal advice and not to be shown to the public as certified until a lawyer has reviewed, corrected and signed it.

**Jurisdiction code:** NG (federal).

**Sources used:** secondary (law-firm and compliance articles) plus search extracts of the Commission's Guidance Notice. I have not read the full official text of the Nigeria Data Protection Act 2023, the Guidance Notice on Registration of Data Controllers and Data Processors of Major Importance (14 February 2024, updated 2025), or the General Application and Implementation Directive 2025 (GAID, effective 19 September 2025). The reviewing lawyer should check every reference against those texts.

**Wording in this file:** one wording, addressed to the organisation ("your organisation").

## What the rule answers

On the facts given, is the organisation a data controller or data processor "of major importance" that must register with the Commission, and if so in which of the three levels?

It does not answer what the organisation must do after registering (audits, data protection officer, breach reporting), what fee applies, or whether any particular processing is lawful.

## Outcomes

| Code | Shown to the user |
|---|---|
| INVALID-INPUT | Not a legal outcome. Returned only for answer encodings the app never produces. No certificate may be issued for it. |
| OUTSIDE | On the facts you gave, the Nigeria Data Protection Act does not apply to this processing, so no registration arises under it. |
| NOT-REQUIRED | On the facts you gave, your organisation is not a data controller or processor of major importance and is not required to register. The Act's other duties still apply. |
| REGISTER-UHL | On the facts you gave, your organisation must register at the Ultra-High Level. |
| REGISTER-EHL | On the facts you gave, your organisation must register at the Extra-High Level. |
| REGISTER-OHL | On the facts you gave, your organisation must register at the Ordinary-High Level. |

Every outcome carries a reason code (R0 to R8).

## Questions and encoding

9 input bits, 512 combinations. Q3 uses all four values of its two bits, so this rule has no unused encodings; row 0 exists for consistency and decides no cases.

| # | Question as the user sees it | Bits |
|---|---|---|
| Q1 | Does your organisation process personal data and do at least one of these: operate or reside in Nigeria, process the data in Nigeria, or process the data of people who are in Nigeria? | 1 |
| Q2 | Does your organisation keep, or have access to, a filing system (paper or digital) used to process personal data? | 1 |
| Q3 | In any six-month period, how many people's personal data does your organisation process? 200 or fewer / more than 200 but fewer than 1,000 / 1,000 to 5,000 / more than 5,000 | 2 |
| Q4 | Does your organisation provide commercial ICT services on digital devices that have storage and belong to someone else? | 1 |
| Q5 | Does your organisation process personal data as an organisation or service provider in any of these sectors: financial, communication, health, education, insurance, export and import, aviation, tourism, oil and gas, electric power? | 1 |
| Q6 | Is your organisation any of these: a commercial bank, a telecommunications company, an insurance company, a multinational company, an electricity distribution company, an oil and gas company, a developer or owner of a public social media or email app, a maker of communication devices, a payment gateway provider, or a fintech? | 1 |
| Q7 | Is your organisation any of these: a federal or state ministry, department or agency, a microfinance bank, a mortgage bank, a higher institution, or a hospital providing secondary or tertiary care? | 1 |
| Q8 | Is your organisation any of these: a small or medium enterprise, a primary or secondary school, a primary health centre, or an agent, contractor or vendor dealing with people on behalf of an organisation described in the previous two questions? | 1 |

## Logic, in priority order

The first row that matches decides.

| Order | Condition | Outcome | Reason | Basis claimed |
|---|---|---|---|---|
| 0 | unused encoding (none exist in this rule) | INVALID-INPUT | R0 | not a legal row |
| 1 | Q1 = no | OUTSIDE | R1 | NDPA s.2 (scope) |
| 2 | Q2 = no | NOT-REQUIRED | R2 | Guidance Notice para 1 (filing system condition) |
| 3 | Q3 = "200 or fewer" and Q4 = no and Q5 = no and Q6 = no and Q7 = no | NOT-REQUIRED | R3 | Guidance Notice para 1(a) to (c); NDPA s.65 |
| 4 | Q6 = yes | REGISTER-UHL | R4 | Guidance Notice para 2 and 3 (listed types) |
| 5 | Q3 = "more than 5,000" | REGISTER-UHL | R5 | Guidance Notice para 2 (volume) |
| 6 | Q7 = yes | REGISTER-EHL | R6 | Guidance Notice para 2 and 3 (listed types) |
| 7 | Q3 = "1,000 to 5,000" | REGISTER-EHL | R7 | Guidance Notice para 2 (volume) |
| 8 | anything else | REGISTER-OHL | R8 | Guidance Notice para 2; NDPA s.44 |

What falls into row 8 (the catch-all), stated plainly so it can be checked:
- more than 200 but fewer than 1,000 people, with no listed type from Q6 or Q7;
- 200 or fewer people, but designated through Q4 (ICT services) or Q5 (listed sector), with no listed type from Q6 or Q7.

Q8 never changes the result in this draft. It is kept so the lawyer can decide whether it should (see point 5).

## Points for the reviewing lawyer

1. **Which instrument governs.** GAID 2025 is reported to restate the designation and tiers in Article 8 and to have displaced the 2019 Regulation. Is the Guidance Notice still operative alongside it, and do they differ anywhere?
2. **Boundaries.** Sources say "more than 200", "over 1,000 but less than 5,000" and "over 5,000". Where do exactly 200, exactly 1,000 and exactly 5,000 fall? I have put exactly 1,000 and exactly 5,000 in the Extra-High Level and exactly 200 below the threshold.
3. **Row 3, listed types with small numbers.** I treat a Q6 or Q7 organisation as designated even with 200 or fewer data subjects and no sector or ICT trigger. Is that right, or does designation always need one of para 1(a) to (c)?
4. **Row 8, sector-designated with small numbers.** An organisation in a listed sector with 200 or fewer data subjects and no listed type lands in the Ordinary-High Level. Confirm the level.
5. **Q8.** The Ordinary-High Level list (SMEs, schools, primary health centres, agents and vendors) currently has no effect. Should an SME with 200 or fewer data subjects and no other trigger register? I have assumed not.
6. **Priority between type and volume.** A microfinance bank (Q7) processing more than 5,000 people's data goes to Ultra-High under row 5. A fintech (Q6) processing 300 goes to Ultra-High under row 4. Confirm both.
7. **"Fintech".** Is it defined? Does a crypto exchange, wallet provider or token project count, and is that affected by the Central Bank's 5 November 2026 rules on virtual asset operators?
8. **"Multinational".** Is it defined, and does it need any Nigerian presence beyond Q1?
9. **Q1 scope.** Please correct the wording against s.2 of the Act, including the position of foreign organisations targeting people in Nigeria and any excluded processing (personal or household use, and the public-interest exemptions).
10. **Counting data subjects.** Are employees counted? Is the six-month window rolling? Are wallet addresses or on-chain identifiers personal data for this count?
11. **Q4.** What does "commercial ICT services on any digital device which has storage capacity and belongs to another individual" cover in practice (device repair, cloud hosting, managed IT)?
12. **Controller or processor.** The rule treats both the same. Confirm.
13. **Fees.** Sources conflict: ₦250,000 / ₦100,000 / ₦10,000 in the Guidance Notice, against ₦500,000 to ₦1,000,000 and ₦100,000 to ₦250,000 reported under GAID. Fees are left out of the outcomes for that reason. Should they be added once confirmed?
14. **Timing.** Registration is reported as due within six months of becoming of major importance (s.44), renewed annually. Should the outcome text say so?
15. **Outcome wording.** Are you comfortable with "must register" and what disclaimer do you want on the certificate?

## Sources

- NDPC Guidance Notice (updated copy): https://ndpc.gov.ng/wp-content/uploads/2025/07/Updated-Guidance-Notice-on-Registtration-2024.pdf
- Andersen on the Guidance Notice: https://ng.andersen.com/ndpc-issues-guidance-notice-on-the-registration-of-data-controllers-and-processors-of-major-importance/
- Afriwise guide to registration: https://www.afriwise.com/blog/a-guide-on-the-registration-of-data-controllers-and-data-processors-of-major-importance-with-the-nigeria-data-protection-commission
- Mandel Solicitors on categories and deadlines: https://mandelsolicitors.com/how-to-register-as-a-data-controller-or-data-processor-with-the-nigeria-data-protection-commission/
- Legal500 on GAID 2025 tiers and fees: https://www.legal500.com/intelligence/nigeria/privacy/unlocking-gaid-2025-answers-to-all-your-burning-questions
- O3 Legal on GAID and the 200-person line: https://o3legal.com/briefing-data-protection-audit-returns
- DLA Piper, registration in Nigeria: https://dlapiperdataprotection.com/?c=NG&t=registration
- NDPR Toolkit 2026 guide (tiers and listed types): https://ndprtoolkit.com.ng/blog/ndpc-registration-guide-2026/
