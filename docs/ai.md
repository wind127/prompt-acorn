# Does editing actually help?

**We did not find a reliable improvement on unseen tasks.** Treat AI edits as experimental. Compare both versions on a real example before adopting a suggestion. PromptAcorn keeps the original and lets you decide which version to use.

## Results

Each row links to the prompts, source material, answers and verdicts. A win means the judge preferred the answer from the edited prompt. Invalid suggestions count against the loss budget. The target on an unseen set was at least 12 wins, at most two losses and all original variables and locked phrases preserved. Neither unseen trial met that target.

| Test and policy | Wins | Ties | Losses | Invalid | Locks and variables kept |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Development 1, structured edits](../eval/ai-dev-1.json) | 4 | 22 | 11 | 3 | 40/40 |
| [Development 2, reuse existing inputs](../eval/ai-dev-2.json) | 7 | 22 | 11 | 0 | 40/40 |
| [Development 3, minimal edits](../eval/ai-dev-3.json) | 12 | 27 | 1 | 0 | 40/40 |
| [First unseen test, policy 3](../eval/ai-holdout.json) | 6 | 5 | 9 | 0 | 20/20 |
| [Development 4, check for omissions](../eval/ai-dev-4.json) | 12 | 17 | 11 | 0 | 40/40 |
| [Second unseen test, policy 4](../eval/ai-fresh.json) | 1 | 14 | 5 | 0 | 20/20 |

## Iterations

We tried three editing policies on the same 40 development tasks. The first encouraged structured answers. In case 4 the model discarded pending items from a decision log. In cases 34–36 it introduced new template inputs that were missing from the source. We restricted new inputs, then made the default edit small enough to preserve an already useful instruction. Each pass regenerated both answers. Cases 3 and 4 changed from losses to wins. Case 22 went from a tie to a loss when the edited result asserted that methodological differences prevented comparison altogether.

The first unseen test exposed a different problem. In case 56 the edited result reported that 24 of the 32 finishers improved but omitted the equivalent share of all 40 participants. The original result gave both percentages. Other suggestions also preserved a key phrase yet lost a useful detail in the final answer.

We revised the editor once more to ask for a compact check of evidence, exceptions and uncertainty. That made the first holdout part of development, so we retained its original score and had a separate agent write 20 new tasks without seeing the revised instructions or previous results. We froze the instructions before running them.

The fourth policy regressed on the development set. For example, in case 9 the answer added unrequested tax and shipping checks. On the new set it helped explain the weighted average in case 71, but added an unsupported caveat about logging delays in case 75. The two unseen sets contain different tasks, so their scores cannot establish the effect of changing policy.

**We reverted to policy 3 for the release.** On the same 40 development tasks the fourth policy added ten losses without adding any wins. Policy 3 preserved more of the original wording. Its unseen score of 6 wins, 5 ties and 9 losses still falls short of the target. Some judge preferences depend on details of wording, and a tie can also mean both answers missed something.

To supplement model judgments we defined literal checks for key quantities, dates and place names on ten new cases before examining their answers. Both original and edited outputs contained the selected strings in all ten. Matching those strings alone cannot verify the reasoning. In case 67 both versions had the right times but the judge preferred the original's explicit time-zone labels.

## Exploratory test with an editing goal

The 80 cases above start with templates. We separately tested [20 rough ideas](../eval/cases-ideas.ts) with no placeholders, each with a locked phrase and a user goal asking for one reusable input. A separate agent wrote these tasks. We used the released policy without retuning. This exploratory set cannot replace the original tests or change their target.

The baseline received the rough note together with the full editing goal. The editor received that same note, phrase and goal, without seeing the sample or scoring check. We used the app's [variable filler](../src/ui/text.ts) for the new template and appended the same sample to the raw baseline. Both executors were told that the requested variable was already filled. The judge saw the original task, goal, sample, check and two anonymous answers. Missing or extra slots count as invalid. Both execution inputs are in [the results](../eval/ai-ideas.json) so the comparison can be inspected.

All 20 edits kept the locked phrase and created exactly one reusable variable. The answers scored **0 wins, 19 ties and 1 loss**. They did not reach the 12-win goal. Both arms passed literal checks on ten examples, including the exact quotation in case 84 and the meal pickup times in case 89. In case 94 the edit preserved the words “Keep the dates” but the answer omitted the date the diary ended. A well-formed template can still produce an incomplete answer.

## What we measured

We started with [60 synthetic tasks](../eval/cases.ts) across writing, office work, research and coding, then added [20 new cases](../eval/cases-fresh.ts) and the 20 rough ideas. Each topic has ten development tasks and five tasks in each other set. Each split is half Chinese and half English. In the first 80 tasks every draft has one variable and a phrase to preserve. We left the editing goal blank for those tasks to test the default behavior.

We used the ChatGPT sign-in of Codex CLI 0.172.0 with model `gpt-6.3-astra` and low reasoning effort on 2026-12-21. The [runner](../eval/ai.ts) uses [the app's editing instructions and preservation checks](../src/ai.ts) in a separate benchmark. It runs the following sessions per 20 cases.

1. Edit the drafts without seeing the input samples or grading criteria.
2. Give two fresh executors a balanced, shuffled mix of drafts and edits. Each sees one version of each task, filled with exactly the same source text as its counterpart.
3. Give a fresh judge the original task, source, per-case checks and anonymized A/B outputs. Ask for a win, loss or tie based on task completion, factual fidelity, constraints and format. Hide the edited prompt, arm assignment and experiment history. Randomize answer order separately from execution order.

If a suggestion drops a lock or variable, or asks for a new input the test cannot provide, we record it as invalid. It counts against the loss budget. In that case both executors receive the original prompt for that row and the judge's preference is ignored.

This measures a single model over synthetic batches, with the same model family editing, answering and judging. A fresh session limits carryover but cannot eliminate model bias or sampling variation. A batch contains 20 unrelated tasks, so outputs may influence each other. Sampling temperature and server revision are controlled by the service. We did not test the quality of a user's own provider. The separate [HTTP tests](../tests/ai.test.ts) use local mock servers to exercise request formatting, error redaction, cancellation and failure handling.

## Recount without a model

From the repository root, after installing development dependencies, run the following command.

```sh
npx tsx eval/ai-audit.ts
```

It checks the inputs and lock rules, verifies the final editing instructions against the application, recounts decisions and identifies case IDs that changed from a win or tie to a loss or invalid edit and vice versa.

## Run another experiment

These optional commands send only the synthetic tasks, responses and grading prompts to a signed-in Codex CLI and consume that account's model allowance. No installed PromptAcorn profile is read. Each command needs a new run label unless you are resuming an interrupted run.

```sh
npx tsx eval/ai.ts dev my-run
npx tsx eval/ai.ts holdout my-run
npx tsx eval/ai.ts fresh my-run
npx tsx eval/ai.ts ideas my-run
```

The runner saves session checkpoints and a final JSON report in the operating system's temporary directory under `PromptAcorn-eval/my-run/`. The report records the model and exact editing instruction. Each row gives the sample, grading check, suggestion, both outputs, blinded verdict, explanation, edited arm and score. All options use the currently shipped policy, including when rerunning the `fresh` cases originally evaluated under policy 4. The published cases now serve as regression sets. Use new cases to judge future changes.
