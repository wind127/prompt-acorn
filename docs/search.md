# Finding a prompt from the words you remember

A draft starts with “把会议记录变成待办，别猜负责人”. Its author later renames it and rewrites the prompt to produce a table. A search for **别猜** still finds that prompt, with the original line as evidence. The selected result opens the current version.

The source build compares the strongest matching revision with the title, current text, first draft, tags and group. An exact phrase in an older revision can outrank a passing mention in the current prompt. Equal matches prefer a current field, then the newest matching revision. The result includes the matching excerpt. Open **Version history** to read the earlier text.

Search and highlighting use the same whitespace and lowercase rules. A query such as `keep lines` also highlights those words across a line break. The detail view retains the original spacing.

## What changed after the first run

Sorting all matches by edit time put the intended result in the first three for **51 of 100** synthetic tasks. Newer prompts often mentioned the same phrase in a long example. The library now prefers an exact field match, then a prefix. Within each tier a phrase in a shorter field ranks higher. Recent edits break ties. The same fixture reached **100 of 100** after the change.

| Searchable fields | Ordering | Target first | Target in first three | Target absent | Other results in first three¹ |
| --- | --- | ---: | ---: | ---: | ---: |
| Title and current text | Recent first | 7 | 21 | 60 | 198 |
| Title and current text | Ranked | 40 | 40 | 60 | 179 |
| All fields and revisions | Recent first | 17 | 51 | 0 | 198 |
| All fields and revisions | Ranked | 100 | 100 | 0 | 149 |

¹ Total across all 100 searches. Each task names one intended result. Other prompts can contain the same literal phrase, and the app still lists them.

## How to reproduce

Run `npm ci` and `npm run bench` with Node.js 22.17 or later. The benchmark builds two temporary SQLite databases and never opens a personal library. Use `npm run bench -- --save` to refresh [the recorded measurements](../eval/search-results.json). The command exits with an error if fewer than 95 targets appear in the first three results or the full-library 95th percentile exceeds 150 ms.

The [fixture](../eval/search.ts) has 10,000 synthetic prompts and 3,298 prior versions. It includes 50 Chinese and 50 English queries. Twenty tasks each target a title, current text, original wording, older revision, or tag and group metadata. Each task adds zero to five more recent examples containing the phrase. The rest of the library contains repeated project-report templates. For the title-and-text comparison the script clears metadata and history and replaces the original with the current text.

With the same ranking rule, indexing the original and earlier revisions recovered all 40 targets in those two categories. Searching tags and groups recovered another 20. The fixture deliberately includes these cases. Its mix of queries and the result after tuning on the same examples cannot predict success rates on personal collections.

## Timing and limits

On 2026-12-21, Windows x64 build 22631, Ryzen 5 4600H, Node.js 22.17.1 and SQLite 3.50.0, the full-library search took **26.84 ms** at the median, **38.71 ms** at the 95th percentile and **79.80 ms** at the maximum. Each observation covers one synchronous `Library.list` call with snippet generation and sorting on the open database. The benchmark excludes process startup, communication with the window and rendering.

Search uses case-insensitive literal substrings with whitespace collapsed. It supports short CJK fragments and punctuation. It does not infer synonyms or correct typos. SQLite scans normalized text to handle even a two-character fragment. Large histories and general queries returning thousands of results can be slower than the targeted searches measured here.

## Data checks

Run `npm test` for the [library tests](../tests/library.test.ts) and other app checks. The storage tests cover saved drafts after a forced writer exit, rollback on a failed write, Unicode round trips, restoration of earlier text, invalid backup rejection, repeat imports and divergent edits under the same ID. JSON backups preserve all versions. Markdown exports provide a readable copy. Both contain private prompt text and should be stored accordingly.
