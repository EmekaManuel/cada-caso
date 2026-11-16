# Cada Caso browser screenshots

Captured from the real static build in headless Google Chrome against a **local X Layer fork**, on 16 November 2026. The wallet provider forwards to an impersonated throwaway test account. These images do not show a mainnet deployment or a real lawyer certification.

Phone width: **390 px**. Desktop width: **1440 px**. Images show the full page; the viewport heights were 844 and 1000 px. All six states passed horizontal-overflow checks at both widths.

| Screen | Phone | Desktop |
|---|---|---|
| Home | [Open](home-phone.png) | [Open](home-desktop.png) |
| A question | [Open](question-phone.png) | [Open](question-desktop.png) |
| A result | [Open](result-phone.png) | [Open](result-desktop.png) |
| Verification in progress | [Open](verify-in-progress-phone.png) | [Open](verify-in-progress-desktop.png) |
| Payment | [Open](payment-phone.png) | [Open](payment-desktop.png) |
| Certificate | [Open](certificate-phone.png) | [Open](certificate-desktop.png) |

Reproduce after building with `npm run test:web:local -- --screenshots`.
The screenshot run slows only rendering yields, so both widths can capture actual intermediate counts. It does not invent or interpolate case checks.

The publisher statement and the test-deployment label are preserved. The fixture certificate fits one A4 page under the print stylesheet; the test label remains visible in print.
