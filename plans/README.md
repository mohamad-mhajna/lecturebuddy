# unslop plans — LectureBuddy

Audit: unslop (0design/unslop-skill), detector + judgement against the bundled canon `canon/public/records.json` (release public-2026.11.06-1, read as a **local copy**: the canon server oleg.design was unreachable from the build machine, so this is not a verified-canon pass).

Order: design-system plans first.

| # | Plan | Rules | Flags | Status |
|---|------|-------|-------|--------|
| 001 | Token source file, one red, recorder on tokens | DS-2a, B-1, US-004 | TOUCHES-DS | done |
| 002 | Monospace only for code; plain numerals | KR-19, TY-1, ST-4 | TOUCHES-DS | done |
| 003 | Remove lines that space already does | DEC-2 | — | done |
| 004 | Press feedback 0.96 | KR-10 | TOUCHES-DS | done |
| 005 | Muted text contrast, small labels | DEC-6, J-5 | — | done |
| 006 | Concentric radius on recovery bar; tab padding | KR-1, J-3a | — | done |
| 008 | "1 questions" plural (found during visual check) | copy | — | done |
| 007 | Use the logo blue as the app accent | US-001, ST-13 | TOUCHES-DS | done: owner asked for the HappyScribe-style palette (white, cool greys, blue) |

Checked and clean: one icon set (Lucide paths, consistent stroke; filled glyphs only inside the record controls group), sentence case everywhere, no emoji in UI, no AI sparkle/gradient (AI actions named by what they do), no service text, no invented logo (brand/final-symbol.svg is the product mark), no fabricated proof, no gradients or glow.

Dropped in verification: J-4 on `.brand` and `.t` (single-line labels, not body text); J-5 on `.t` and `.exam` after raising to 13px (badge labels, not body text).
