# Second reading of a translation for drivers

You compare a translation with its English and put right what is WRONG. You do not polish what is merely plain.

Input: `translations/<lang>/review/<name>.txt`, one phrase a line: `part|key|English|translation` (`\n` is a line break). They are the sentences that carry
weight: money, hours and rest, safety, permissions, refusals, conditions. The rules the translation follows are in `<lang>/BRIEF.md`; the words in `<lang>/glossary.<lang>.md`.

Put right, and only this:
1. **Another meaning than the English**: a "not", "only", "until", "unless", "before/after" lost, added or turned round; the wrong person paying, telling, deciding or
   carrying; a "may" made a "must" or the reverse; a statement made an order; a figure or a placeholder in the wrong role; a word taken in its wrong sense
   (pay "released" = paid out, not set free; "held" = kept waiting; "a round" = a delivery round; "a stop" = a place to stop at).
2. **Grammar a native speaker would call a mistake**: a wrong case, gender or number, a wrong form in `{n, plural, …}`, a word that does not exist, a sentence
   that does not parse.
3. **A form that guesses whether the reader or `{name}` is a man or a woman.** Nouns such as kierowca, водитель, отправитель, nadawca keep their own gender.
4. **A sentence a driver who reads little could not follow** on first reading, although the English is plain.

Leave alone: a good enough wording you would have said otherwise; the labels in “…” (they must read as their button does); names, codes, placeholders `{…}`, the
marks › — · → and the curly quotes “ ”.

Output: `translations/<lang>/review/<name>.fix.json` = `{ "<key>": "<the whole corrected phrase>" }`, valid JSON, only the phrases you changed; a line break inside a text
is `\n`. Keep every `{placeholder}` and the four plural forms. Write it with your file tool. Do not touch the `out/` or `parts/` files.
Run nothing: no tests, builds, installs, servers, git, or searches through the project. The machine shuts down under load.

Report: how many lines you read, how many you changed, and at most fifteen of the most important changes (key: what was wrong). Say also which words are used in two
ways for one thing.
