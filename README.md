# Once Decided

[Watch the 74-second walkthrough](https://drive.google.com/file/d/1kD6gCnY1BL4ht5kY3H23LrKBGFwSdyA8/view) · [Download the working demo](https://github.com/ambrosinistefan8-stack/once-decided-contextcon/archive/refs/heads/main.zip). Extract the ZIP first, then open index.html. No sign-in or installation is needed for the offline review.

**One local comparison and a separate Meko follow-up · 30 December 2026**

A vacancy advertised on three sites can be a single opening. A single ad can also offer three jobs. How does an export handle that distinction when the next coding session receives a written rule?

| Claude Code session | Decision available | Synthetic cases passed |
| --- | --- | ---: |
| [Before](export-before.cjs) | Export contract without ADR-001 | 6 of 16 |
| [After](export-after.cjs) | ADR-001 supplied directly as text | 16 of 16 |

Ten cases changed from failing to passing. All six cases that passed originally still passed. For example, the first export counted three copies of one vacancy as three openings. The second counted one. Both correctly counted three openings advertised in one notice.

## Separate follow-up · Can another client recover the same rule?

**The [third Claude Code export](export-retrieved.cjs) passed 16 of 16 cases.** The rule for this third session came through Meko. The first two scores above concern the earlier direct-text comparison. Both routes produced working code on the saved cases. A single trial per route cannot establish causality or estimate a general improvement.

1. Codex wrote [ADR-001](ADR-001.md). The original second session received that decision directly as text. An initial attempt to configure Meko stopped before the transfer. Its temporary access was revoked.
2. For the successful test the operator verified a fresh, empty datapack in the Meko portal. One SDK client opened a conversation and stored the rule with one `memory_add` call.
3. A separate SDK client opened a new conversation and called `memory_search` once in that same datapack. The operator compared the recovered text against all 1,699 original bytes. The files matched. The portal displayed one memory and the operator revoked the temporary key.
4. A local script passed the export contract and the recovered text to a fresh Claude Code 2.1.318 session via standard input. It used no tools or prior session. The SDK clients handled the network transfer. The same local reviewer then tested the third export independently.

The [redacted transfer record](meko-evidence.json) contains six UTC events, file digests and the follow-up instructions. The [handoff summary](handoff.json) and [measurement report](report.js) link this evidence to the three outputs. The offline reviewer checks the recorded digests, event sequence and prompt reconstruction. The event record comes from the operator. A local replay cannot independently authenticate the provider or repeat the original model sessions. Private logs, credentials, account identifiers and datapack identifiers are excluded.

The [separate connector](connector/) is for a new, authorised SDK run. The normal viewer and tests work offline without an account.

## A 60-second walkthrough

1. Extract the entire ZIP into one folder. Open [index.html](index.html). Start at **The missing shift**. Ads A and B share a verified day listing. C lacks a reference. Only one position can be confirmed and the total is unknown.
2. Choose **Restore reference L-43**. In this hypothetical scenario a second original confirms an evening position. The local reference result changes immediately. The saved export scores stay fixed.
3. Compare **Three ads, one opening** with **One ad, three openings**. The numbers in the lower strip jump directly to any of the sixteen cases.
4. Open **Agent handoff** to inspect the two SDK clients, the separate third export and the SHA-256 digests of the measured files.

The viewer works offline with plain HTML, CSS and JavaScript. For an optional local web preview use Node.js 24 or newer from the extracted folder.

~~~sh
node serve.cjs
~~~

Open [the case inspector](http://127.0.0.1:5865/#case/shift) or [the handoff record](http://127.0.0.1:5865/#handoff). The server binds only to loopback. Stop it with Ctrl+C. Pass a different local port as the first argument if needed.

## Decision and measurement

The [interface contract](CONTRACT.md) specifies the input and output without teaching the rule. The [sixteen synthetic cases](fixtures.cjs) contain hand-written targets, including whitespace, punctuation, crossed employer references, multiple positions and conflicting counts. The [reference function](decision.js) explains the decision for each group. The reviewer checks the reference against the same targets as the exports.

The reviewer runs each export in a separate Node process. For each case it compares the confirmed count, unresolved ad IDs in their original order, and the exact total or null. Mutation, a malformed return or a thrown exception fails that case. Multiple discrepancies count as one failing case.

### Check the archived results offline

These optional commands run the saved JavaScript locally. They require no npm packages, login, model or Meko call. Use Node.js 24 or newer and preserve original file bytes so the digests match.

~~~sh
node review.cjs --check --require-both
node --test test.cjs
~~~

The first command checks all three modules against the archived report without rewriting it. Ten listed mismatches for the first export are expected. A successful check means the measurements were reproduced. For a modified copy, `node review.cjs` writes a new report. Reload the viewer after a rebuild.

## Boundaries

- All employers, references and ads are synthetic. Verification is an input assertion. The decision applies to one snapshot at a time.
- The reference accepts up to 10,000 rows with unique nonempty ad IDs and counts within JavaScript’s safe integer range. It rejects duplicate IDs, excessively large snapshots and unsafe accumulated sums. Null means a count is missing. A non-positive or fractional count invalidates its group.
- Additional reference checks cover 100 repeat-count combinations, reversed input order, the 10,000-row bound and the what-if example. These checks do not affect either export score.
- The reviewer is for trusted, inspected project files only. Subprocess timeouts and Node permissions offer limited isolation. Do not use it to run arbitrary uploads.

## Credits

Stefan Ambrosini’s project for ContextCon, Coding Agents and ADLC. OpenAI Codex assisted with the decision, synthetic cases, integration, reviewer, explanatory text and interactive viewer. Claude Code produced the three saved export implementations.
