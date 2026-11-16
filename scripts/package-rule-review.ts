// Package only the authored drafts and review material. No wallet, credentials or fork signatures.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = resolve('.'), build = join(root, 'build/ng-common-2026');
const batch = JSON.parse(readFileSync(join(build, 'batch.json'), 'utf8'));
if (batch.count !== 20 || batch.lawyerReviewed || batch.published) throw new Error('Expected the compiled, unreviewed 20-rule batch. Run npm run rules:build first.');
const folder = join(build, 'lawyer-review');
rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true });
for (const row of batch.rules) {
  if (!/^[a-z0-9-]+$/.test(row.id) || !row.draft) throw new Error('Invalid draft entry');
  const dir = join(folder, row.id); mkdirSync(dir);
  const current = readFileSync(row.source, 'utf8').trimEnd();
  if (current !== readFileSync(join(build, row.id, 'source.rule.yaml'), 'utf8').trimEnd()) throw new Error('Source changed since compilation: ' + row.id);
  for (const name of ['source.rule.yaml', 'every-case.md', 'certified-document.json']) copyFileSync(join(build, row.id, name), join(dir, name));
}
const rewriteLinks = (text: string) => text
  .replaceAll(root + '/rules/drafts/ng-common-2026/', './')
  .replace(/\.\/([a-z0-9-]+)\.rule\.yaml/g, './$1/source.rule.yaml')
  .replaceAll(root + '/research_notes/Common Nigerian legal rule drafts/', './research-notes/')
  .replaceAll(root + '/docs/RULE-FORMAT.md', './RULE-FORMAT.md')
  .replaceAll(root + '/engine/src/publication.ts', './publication.ts');
writeFileSync(join(folder, 'LEGAL-REVIEW.md'), rewriteLinks(readFileSync('reports/Common Nigerian legal rule drafts.md', 'utf8')));
mkdirSync(join(folder, 'research-notes'));
for (const name of ['consumer', 'employment', 'business-privacy']) writeFileSync(join(folder, 'research-notes', name + '.md'), rewriteLinks(readFileSync('research_notes/Common Nigerian legal rule drafts/' + name + '.md', 'utf8')));
copyFileSync('docs/RULE-FORMAT.md', join(folder, 'RULE-FORMAT.md'));
copyFileSync('engine/src/publication.ts', join(folder, 'publication.ts'));
copyFileSync('LICENSE-CC-BY-4.0.txt', join(folder, 'LICENSE-CC-BY-4.0.txt'));
copyFileSync('LICENSE', join(folder, 'LICENSE'));
writeFileSync(join(folder, 'README.md'), '# Twenty Nigerian draft rules for legal review\n\n'
  + 'Draft rule, not reviewed by a lawyer. Do not rely on it.\n\n'
  + 'Prepared by the Cada Caso team with AI research and drafting assistance. These are publisher drafts for a hackathon demonstration. None has been published on mainnet or certified by a lawyer.\n\n'
  + 'Start with [the legal review guide](./LEGAL-REVIEW.md). For each rule, read its scope and open points, then check the questions, result explanations, priority rows and statutory basis in its every-case document. Record corrections in the source YAML, with the current legal source and reason for each change. Return the edited files for recompilation. Review the Chinese auxiliary translation separately; the canonical rule is English.\n\n'
  + 'Every circuit matches its authored table across all ' + batch.totalEncodings.toLocaleString('en-GB') + ' input encodings. That establishes implementation consistency, not legal correctness. The historical filename certified-document.json contains the canonical draft document; it does not establish lawyer certification or an on-chain signature.\n\n'
  + batch.rules.map((r: any, i: number) => `${i + 1}. **${r.title}** — [source](./${r.id}/source.rule.yaml), [every case](./${r.id}/every-case.md); ${r.openPoints} review points.\n`).join('')
  + '\nRule and documentation material: CC BY 4.0, attribution to Cada Caso. The included publication.ts reference code is MIT. The Cada Caso name and brand are not licensed for reuse.\n');
copyFileSync('rules/drafts/ng-common-2026/translations.json', join(folder, 'translations.json'));
const zip = join(build, 'nigerian-rules-lawyer-review.zip');
execFileSync('python3', ['-c', 'import pathlib,sys,zipfile\nfolder=pathlib.Path(sys.argv[1])\nwith zipfile.ZipFile(sys.argv[2],"w",zipfile.ZIP_DEFLATED) as archive:\n for path in sorted(folder.rglob("*")):\n  if path.is_file(): archive.write(path,"nigerian-rules-lawyer-review/"+str(path.relative_to(folder)))', folder, zip]);
console.log('Review pack: ' + zip);
