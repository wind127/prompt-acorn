# PromptAcorn 1.0 release plan

The goal is to find a useful, approved prompt from a fragment of the original thought after its wording has changed. Support Windows x64 first. No login or network needed to save, search or reuse prompts.

1. Establish a search baseline and a 40/20 split for AI experiments. Keep validation cases out of tuning.
2. Verify SQLite history, backup and additive restore. Build a shortcut capture window, a searchable library and editable templates.
3. Check protected words, variables and side-by-side results. Compare changes against the baseline and retain failures.
4. Exercise the packaged desktop in isolated profiles. Capture the actual UI with synthetic notes. Check keyboard use, text contrast and bilingual copy.
5. Publish source, bilingual documentation, portable ZIP, checksums and demo. Download the public artifact and test again.

Targets: 95% top-three retrieval over 100 fixed searches among 10,000 notes, search p95 ≤150 ms, warm shortcut p95 ≤300 ms, prepared capture ≤5 seconds. Aim for ≥12 wins and ≤2 losses on 20 held-out AI comparisons with every protected string intact. Record coverage gaps separately. Saved-data loss, secret exposure and unrequested transfers block release.

## Desktop design

Ink #173832, pine #123E35, paper #FAF9F4, mist #E5F2E9, amber #DC6A26. Nunito Sans for Latin labels and text, Microsoft YaHei for Chinese. Left align the working text.

    collection tree | searchable original words | working copy + temporary inputs
    shortcut window | one thought               | save and return
    refinement      | current instructions      | editable suggestion

The first sketch used a repeated grid of prompt cards. A reading pane keeps the original fragment in view alongside a full-length template, with fewer clicks. Reserve the illustrated oak grove for the navigation rail and the empty state. Use warm highlights for matched phrases and distinguish template fields with braces.
