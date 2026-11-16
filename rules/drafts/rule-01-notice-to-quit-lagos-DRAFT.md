# Rule 01 (DRAFT, not certified): Is this notice to quit valid? Lagos State

**Status:** AI-drafted on 16 November 2026 for review by a qualified Lagos lawyer. Not legal advice and not to be shown to the public as certified until a lawyer has reviewed, corrected and signed it.

**Sources used:** secondary only (law-firm articles and a section reprint, listed at the end). I have not read the official gazetted text. The reviewing lawyer should check every section reference against Tenancy Law of Lagos State 2011 (Cap. T1, Laws of Lagos State 2015).

**Wording in this file:** the receiving side (the tenant). The serving side's wording over the same inputs will be supplied separately.

## What the rule answers

A tenant in Lagos State has received a notice to quit. On the facts they give, does the notice appear to meet the Tenancy Law's requirements?

It does not answer whether the landlord has good reason, whether rent is owed, or what a court will do. It checks the notice only.

## Outcomes

| Code | Shown to the user |
|---|---|
| OUT | This check does not cover your premises. A different law applies. |
| NOT-REQUIRED | The law does not require a notice to quit in your situation. The landlord needs only a 7-day notice of intention to recover possession before going to court, so a flaw in the notice to quit is unlikely to protect you. |
| DEFECTIVE | On the facts you gave, this notice does not appear to meet the law's requirements. A landlord relying on it risks having the court case struck out. |
| APPEARS-VALID | On the facts you gave, this notice appears to meet the law's requirements. The landlord must still serve a 7-day notice after it expires and obtain a court order. Nobody may remove you without one. |
| INVALID-INPUT | Not a legal outcome. Returned only for answer encodings the app never produces. No certificate may be issued for it. |

Every outcome also carries a reason code (R0 to R10 below) so the user sees why.

## Questions and encoding

16 input bits. Multiple-choice questions are encoded as bits by the app.

| # | Question as the user sees it | Bits |
|---|---|---|
| Q1 | Is the property in Ikoyi, Victoria Island, Apapa or Ikeja GRA, or is it school housing for staff or students, an emergency shelter, or a hospital or care facility? | 1 |
| Q2 | Was your tenancy for a fixed period (for example "one year from 1 January") that has already ended, with no rent accepted by the landlord for any period after it ended? | 1 |
| Q3 | How is your rent set? At will (no fixed period) / monthly / quarterly / half-yearly / yearly | 3 |
| Q4 | Do you owe rent of at least six months (if monthly) or at least one year (if quarterly or half-yearly)? | 1 |
| Q5 | Does your written agreement say how much notice must be given to end the tenancy? No / Yes, and this notice gives at least that much / Yes, and this notice gives less | 2 |
| Q6 | Counting from the day you received the notice to the day it tells you to leave, how long is it? Under 1 week / 1 week or more / 1 month or more / 3 months or more / 6 months or more | 3 |
| Q7 | Is the notice in writing? | 1 |
| Q8 | Is it signed by the landlord, or by an agent or lawyer acting for the landlord? | 1 |
| Q9 | Does it clearly identify the property and state the date you must leave? | 1 |
| Q10 | Was it delivered to you, to an adult living at the property, or fixed to the property? | 1 |
| Q11 | Is the date you must leave on or after the day your current rent period ends? | 1 |

## Logic, in priority order

The first row that matches decides. Together the rows cover all 65,536 input combinations.

| Order | Condition | Outcome | Reason | Basis claimed |
|---|---|---|---|---|
| 0 | Q3, Q5 or Q6 holds an unused encoding (three spare values of Q3, one of Q5, three of Q6) | INVALID-INPUT | R0 | not a legal row |
| 1 | Q1 = yes | OUT | R1 | s.1 exclusions |
| 2 | Q2 = yes | NOT-REQUIRED | R2 | s.13(5) |
| 3 | Q3 = monthly and Q4 = yes | NOT-REQUIRED | R3 | s.13(2) |
| 4 | Q3 = quarterly or half-yearly and Q4 = yes | NOT-REQUIRED | R3 | s.13(3) |
| 5 | Q7 = no | DEFECTIVE | R4 | notice must be written |
| 6 | Q8 = no | DEFECTIVE | R5 | must be issued by landlord or authorised agent |
| 7 | Q9 = no | DEFECTIVE | R6 | must be unambiguous |
| 8 | Q10 = no | DEFECTIVE | R7 | service provisions |
| 9 | Q5 = "yes, gives less" | DEFECTIVE | R8 | agreed period binds |
| 10 | Q5 = "no" and Q6 is shorter than: at will 1 week; monthly 1 month; quarterly 3 months; half-yearly 3 months; yearly 6 months | DEFECTIVE | R8 | s.13(1) |
| 11 | Q3 = quarterly, half-yearly or yearly and Q11 = no | DEFECTIVE | R9 | s.13(4) |
| 12 | anything else | APPEARS-VALID | R10 | |

Row 0 comes first so that a malformed input can never produce a legal outcome.

## Points for the reviewing lawyer

These are the places I am unsure of or where sources disagree. Please correct the table where needed.

1. **Is the 2011 Law still in force on the date you sign?** Sources from mid-2026 say the Tenancy and Recovery of Premises Bill 2025 was still at committee stage. The Bill would change the arrears thresholds (two months for monthly, three months for quarterly and half-yearly). If it has passed, this rule needs a new version.
2. **Q1 exclusions.** I have the four areas from secondary sources and the premises types from memory of s.1. Please confirm the full list, and whether business premises are within the Law.
3. **Row 2 and holding over.** Sources disagree. Most say s.13(5) means no quit notice after a fixed term ends. One law firm says a tenant holding over is still entitled to a quit notice. I have limited row 2 to cases where no rent was accepted after expiry. Is that the right line, and what tenancy arises if rent was accepted?
4. **Yearly tenant in arrears.** I found lapse provisions only for monthly (six months) and quarterly or half-yearly (one year). Is there truly none for yearly tenants?
5. **Row 9, agreed periods.** Sources say the agreed period overrides s.13(1), even when shorter than the statutory default. Confirm.
6. **Q8, agent authority.** Must an agent or solicitor have written authority from the landlord at the time of issue? If so the question needs splitting, and the tenant often cannot know the answer.
7. **Q10, service.** Please supply the exact permitted modes and section numbers. Is registered post or courier valid under the 2011 Law?
8. **Row 11, timing.** s.13(4) is reported as allowing notice for quarterly, half-yearly and yearly tenants to end "on or after" the expiry of the tenancy rather than on the anniversary. Does a notice ending before the current term expires fail? What is the rule for monthly tenants and tenants at will, which I have left unconstrained?
9. **Strict or substantial compliance.** One source cites authority that a notice which substantially achieves its purpose is valid. If so, Q9 is a judgment call and the DEFECTIVE wording should be softened.
10. **How to count the period.** Clear days? Is the day of service excluded? Q6 depends on it.
11. **Tenancy type.** s.13(6) is reported as fixing the type by when rent is paid or demanded. Is Q3's wording right for a tenant who pays yearly under a document calling the tenancy something else?
12. **Rent accepted after the notice.** A 2026 summary says the Supreme Court held this does not by itself invalidate the notice, so I have left it out. Confirm.
13. **Outcome wording.** Are you comfortable with "appears defective" and "appears valid", and what disclaimer do you want on the certificate?
14. **The catch-all row.** Row 12 returns APPEARS-VALID for every combination the earlier rows don't catch. Please look at what falls into it in the every-case document and confirm nothing there should be DEFECTIVE.

## Sources

- Section 13 reprint: https://www.lawglobalhub.com/section-13-tenancy-law-of-lagos-state-2011/
- Sabi Law on s.13(1) to (5): https://sabilaw.org/six-6-months-notice-to-quit-a-privilege-not-a-right/
- Legal500 on the 2025 Bill and its status: https://www.legal500.com/intelligence/nigeria/real-estate-and-construction/new-lagos-state-tenancy-bill-what-every-landlord-agent-tenant-should-know-in-2026
- OAL review of the Bill: https://oal.law/review-of-the-lagos-state-tenancy-and-recovery-of-premises-draft-bill-2025/
- Resolution Law on excluded areas: https://www.resolutionlawng.com/tenancy-agreement-in-nigeria/
- 1st Attorneys on features of a valid notice: https://1stattorneys.com/articles/2025/11/03/notice-to-quit-in-nigeria-legal-requirements-judicial-interpretation-and-the-road-to-lawful-eviction/
- LawHaven on defects and holding over: https://lawhavensolicitors.com/what-to-do-when-you-receive-a-quit-notice/
- LegalDoc on notice periods and the two-notice sequence: https://legaldoc.ng/articles/property-law/quit-notice-in-nigeria-exactly-how-many-days-your-landlord-must-give-you-by-tenancy-type
- Pegasus Reporters, 12 Nov 2026, on s.13(5): https://www.pegasusreporters.com/2026/11/12/section-13-and-the-six-month-notice-the-myth-many-lagos-tenants-and-landlords-still-believe-by-florence-adewale-esq/
