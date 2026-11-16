import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const FIXTURE = resolve(ROOT, 'rules/fixtures/library-late-fee.rule.yaml');
export const fixtureText = () => readFileSync(FIXTURE, 'utf8');
/** A tiny valid rule to mutate in tests. Subject deliberately unrelated to the fixture. */
export const MINI = `
format: rule/1
id: mini
status: fixture
status_note: test
title: Mini
area: Testing
jurisdiction: Nowhere
jurisdiction_code: ZZ
facts:
  - { id: a, label: Fact A, kind: yes_no }
  - { id: b, label: Fact B, kind: yes_no }
  - { id: c, label: Colour, kind: choice, values: [ { id: red, label: Red }, { id: green, label: Green }, { id: blue, label: Blue } ] }
outcomes:
  - { id: yes, label: Yes }
  - { id: no, label: No }
reasons:
  - { id: r1, label: Reason one }
  - { id: r2, label: Reason two }
rows:
  - { id: R1, when: "a and b", outcome: yes, reason: r1, basis: test }
  - { id: R2, when: "c = blue", outcome: no, reason: r2, basis: test }
  - { id: R3, when: always, outcome: no, reason: r1, basis: test }
wordings:
  - id: w1
    title: W1
    audience: tests
    questions:
      - { fact: a, text: Is A true?, answers: { yes: "Yes", no: "No" } }
      - { fact: b, text: Is B true?, answers: { yes: "Yes", no: "No" } }
      - { fact: c, text: Which colour?, answers: { red: Red, green: Green, blue: Blue } }
`;
export const replaceIn = (text: string, from: string, to: string) => { if (!text.includes(from)) throw new Error('test setup: pattern not found: ' + from); return text.replace(from, to); };
