# Adding exercises

Every exercise lives in a JSON file under `content/exercises/`. You can add files or exercises without touching code:

1. Create or extend a file:
   ```json
   {
     "pack": { "id": "my_pack_v1", "description": "…", "copyright_policy": "Original content. No operational ETS item copied." },
     "exercises": [ { … }, { … } ]
   }
   ```
2. Run `npm run validate:content`. Fix every `✗`; review every `!` warning.
3. Restart the server. Valid exercises are imported, changed ones are updated, and removed ones are deactivated (their history is kept).

The schemas are in `shared/schema.ts` and the checks in `shared/validate.ts`. The fields below are the ones you need to write.

## Common fields

| Field | Rule |
|---|---|
| `id` | lowercase snake_case, unique across the whole bank (prefix by section: `r_`, `l_`, `s_`, `w_`) |
| `section`, `task_type` | must match (e.g. `reading` + `complete_the_words`) |
| `difficulty` | `A1 A2 B1 B2 B2-C1 C1 C1-C2 C2` — also sets the default item difficulty for projections and module selection |
| `source_type` | `ets_format_synthetic` for original content; `ets_official` only for material you are licensed to use |
| `source_reference` | optional free text |
| `b` | optional difficulty override in logits (−3…3) |
| `drill_seconds` | optional training time limit override (20–1800) |

Multiple-choice questions (all reading and listening sets) use this shape:

```json
{ "id": "q1", "stem": "…", "options": ["…","…","…","…"], "answer_index": 2,
  "skill": "detail", "explanation": "One sentence that justifies the key.", "highlight": "word (vocabulary questions in reading only)" }
```

- `skill` is one of: `purpose main_idea detail inference vocabulary rhetorical_function organization reference speaker_intent next_action pragmatic_response attitude`.
- Options are shuffled automatically when the bank is loaded. Don't refer to "option B" in explanations; quote the option text instead.

## Per task

**complete_the_words**
- Fields: `topic`, `passage`.
- Write a single paragraph of 70–100 words.
- Gaps are computed for you: words 2, 4, 6 … from the second word of sentence 2, ten in total.
- Every one of those ten words must be letters only and at least 2 letters long. No numbers, hyphens, apostrophes or one-letter words such as "a" or "I". If the validator complains, rephrase.

**read_in_daily_life**
- Fields: `stimulus` and 2–3 `questions`.
- `stimulus` is `{ format, title?, meta?: [{label,value}], body? | messages?: [{sender,time?,text}] | table?: {columns,rows}, footer? }`, 15–150 words.
- `format` is one of: `notice email text_messages schedule menu form webpage advertisement invoice social_post memo`.

**read_academic_passage**
- Fields: `title`, `discipline`, `passage` (paragraphs separated by a blank line, about 200 words), exactly 5 `questions`.

**listen_choose_response**
- Fields: `audio` (exactly one segment `{speaker, voice: female|male|neutral, text}`), `options` (4), `answer_index`, `skill`, `explanation`.

**conversation / announcement / academic_talk**
- All three have `context` (the line shown on screen) and `audio` (segments) plus a question list:

| Task | Audio | Questions |
|---|---|---|
| conversation | exactly 2 speakers, at least 4 turns | 2 |
| announcement | 40–85 words | 2 |
| academic_talk | 100–250 words, plus a `title` field | 4 |

**listen_and_repeat**
- Fields: `scenario`, `speaker_voice`, exactly 7 `items` `{index 1..7, text, response_seconds 8..12}`.
- Lengths and response windows must not decrease from one item to the next.
- Aim for roughly 5–8 syllables for the first item, rising to 20–29 for the last.

**take_an_interview**
- Fields: `scenario`, `interviewer_voice`, `response_seconds: 45`, exactly 4 `questions`.
- Question levels go `personal_experience → preference → general_opinion → policy_opinion`.

**build_a_sentence**
```json
{ "context": "What did the interviewer ask you?",
  "frame": ["She asked", null, null, null, null, "."],
  "answer": ["what", "I", "found", "most challenging"],
  "alternatives": [],
  "distractors": ["did I find"],
  "full_response": "She asked what I found most challenging.",
  "pattern": "embedded_questions",
  "explanation": "…" }
```
- `frame` mixes fixed text with `null` slots. The number of slots must equal the number of answer chunks.
- `full_response` must equal frame + answer exactly. The validator rebuilds it, removing the space before punctuation.
- List every other genuinely correct order in `alternatives`; each must use the same chunks.
- At most 2 distractors; a distractor must not also be an answer chunk. A distractor is a string, or an object `{ "text": "had I found", "trap": "embedded_inversion", "why": "one line saying why it is wrong" }`.
- `pattern` is one of: `embedded_questions noun_complement_clauses relative_clauses verb_complement_patterns modals_and_tense conditionals passives comparatives coordination_and_subordination`.

**write_an_email**
- Fields: `time_limit_seconds: 420`, `scenario`, `recipient_name`, `recipient_role`, `subject`, 2–4 `requirements`, `exemplar`, `exemplar_label`.

**academic_discussion**
- Fields: `time_limit_seconds: 600`, `course`, `professor {name, prompt}`, exactly 2 `students {name, text}`, `exemplar` (at least 100 words), `exemplar_label`.

## Rating difficulty

`difficulty` is the level needed for full marks, not the level of the topic. The tag `"hard"` is refused below C1; use `"annotated"` for an exercise with full trap annotations at a lower level.

**Complete the Words:** rate the gaps. Gaps on *the, of, from, is, that* are B2 at most, however learned the subject. The six ETS practice tests checked in December 2026 put about 40 % of their gaps on such words. For a C2 paragraph, write sentence 2 onward so that the short grammatical words fall on the odd positions and rare content words on the even ones (the gaps): "A **handful**, however, **lurch** forward **abruptly** after **lying** dormant…". Check that no other word of the same length fits. `tests/topBank.test.ts` allows one very common word per 10 gaps.

**Everything else:** have someone rate it without seeing the label.

## Traps and reasoning (multiple-choice Reading and Listening)

Optional on any multiple-choice question; **required on every question of an exercise tagged `"hard"`** (only multiple-choice Reading and Listening tasks, Complete the Words, which has no traps, and Build a Sentence — see below — can carry this tag). For Listen and Choose a Response the two fields sit at the top level, next to `options`.

| Field | Content |
|---|---|
| `traps` | 4 entries aligned with `options`. The answer's entry is `null`; each distractor has `{ "trap": <type>, "why": "one line saying why it is wrong" }`. |
| `reasoning` | 1–3 steps `{ "quote": "words copied from the text or script", "step": "what they show" }` leading to the answer. |

Trap types (internal taxonomy, not an ETS classification): `word_echo` (reuses the text's words with another meaning), `true_but_irrelevant`, `too_extreme` (always, only, entirely where the text is nuanced), `reversal` (cause and effect swapped, negation turned around), `partial_scope` (only part of the text — main-idea questions), `outside_knowledge` (true in the world, not said in the text), `wrong_referent` (it, this, they), `distorted_detail` (number, date or actor swapped), `wrong_attribution` (a view given to the wrong person), `time_shift` (was true, no longer is), and for Listening only `literal_not_intent` and `superseded_info` (information the speaker corrected later).

The validator checks that the answer carries no trap, every distractor has one with a `why`, two distractors of a question never share a trap, Listening-only traps stay in Listening, and every reasoning quote appears in the passage, stimulus or audio script. When options are shuffled at load time, each trap moves with its option.

### Writing C2 academic passages

Bank: `content/exercises/reading-c2.json`. Keep the C2 label for passages at this level; a clear, well-signposted text with hard vocabulary is C1 or C1-C2.

- **Passage:** 200–230 words, about 24 words per sentence, Flesch-Kincaid grade about 14 on average. ETS gives 10.5–20 for its more complex texts. The index is only a guide: the difficulty should come from qualified claims, concessions and an implied author position.
- **Structure:** a claim, an objection that changes its scope, then a limit on that objection. The last sentence should matter for at least one question.
- **Questions:** at most one detail question. Ask what follows, what a remark is for, what someone would accept, or which finding would count against a view.
- **Distractors:** each is right about part of the passage and wrong on one point (scope, direction, holder of the view). No option can be removed on common sense alone.
- `tests/c2Reading.test.ts` checks the sentence length, the question mix and the option lengths: the key must be neither the longest nor the shortest option too often.

### Writing hard Listening sets

Scripts are read once by TTS, so write them as speech: hesitations (um, well), restarts and reformulations, and no punctuation or capitals that point at the answer.

- **Listen and Choose a Response:** the answer is never a plain yes or no. Vary the mechanism (implicit polite refusal, answer by a question, irony made clear by context, nuanced agreement or disagreement). The three distractors are `literal_not_intent`, `word_echo` (the same words, or words close to the ear: contract/contact, later/latter) and `true_but_irrelevant`. Read without the prompt, the distractors must sound like natural replies too: no absurd sentences, and give one of them the same indirect shape as the answer when it would otherwise stand out.
- **Conversations and announcements:** at least one turn in each script — a speaker corrects himself, a plan changes at the end, the decisive point comes after "but" or "actually", a number or a room is changed. Ask about the final version (with a `superseded_info` distractor), the speaker's intention or the next action.
- **Academic talks:** a theory, its nuance, then a reported objection, with a digression that carries tempting details. At least two of the four questions are about attribution (who thinks what), the professor's attitude or the function of an example.
- **Before committing:** answer every question from the script alone, then from the options alone (rewrite any option that can be guessed), and check that the key is not systematically the longest or the only hedged option. `tests/hardListening.test.ts` checks the volumes, the trap mix and the length and hedge limits.

## Grammar traps (hard Build a Sentence)

Build a Sentence items can also carry the `"hard"` tag (bank: `content/exercises/writing-build-hard.json`, 80 items), or `"annotated"` when they are below C1. On such an item:

- every distractor is an object with `trap` and `why`, at least one distractor is required (the bank uses two), and two distractors never share a trap;
- `explanation` states the rule in one sentence;
- each distractor must be wrong in every slot, with any combination of the other chunks;
- the context sentence must not give the structure away.

Grammar trap types (internal taxonomy of errors typical of French speakers, not an ETS classification): `embedded_inversion`, `negative_inversion_missing`, `verb_complement_calque`, `preposition_calque`, `tense_since_for`, `perfect_with_past_marker`, `future_in_time_clause`, `mixed_conditional_error`, `article_generic`, `uncountable_plural`, `relative_pronoun`, `comparative_form`, `word_order`, `quantifier`, `gerund_infinitive_meaning`, `subjunctive_mandative`, `reported_speech`, `cleft_emphasis`. They are refused on multiple-choice questions, and the multiple-choice traps are refused here.

Before adding hard items, run three checks by hand: list every grammatical order of the same chunks (add it to `alternatives`, or rewrite the item if there are too many); place each distractor in every slot and make sure no sentence comes out correct; solve each item from the context and the shuffled chunks alone and rewrite it if you do not reach the key.

When a learner places an annotated distractor, the attempt records its trap: it counts in the trap profile and the error profile exactly like a multiple-choice trap, and the correction shows "Trap: <type>" with the why.

## Expert space

An exercise tagged `"expert"` belongs to the Expert space of its section (files `content/exercises/*-expert.json`). It is longer and harder than the test on purpose, so it has its own limits:

| Task | Expert format |
|---|---|
| complete_the_words | 100–160 words, `"gap_count": 20` |
| read_in_daily_life | 160–320 words, 4 questions |
| read_academic_passage | 350–520 words, 6 questions |
| conversation | 240–420 words, 4 questions |
| announcement | 120–200 words, 4 questions |
| academic_talk | 380–580 words, 6 questions |
| listen_and_repeat | response windows of 8–20 s |
| take_an_interview | `response_seconds: 60` |
| build_a_sentence | up to 12 chunks, 3 of them distractors |
| write_an_email | `time_limit_seconds: 900`, up to 5 requirements |
| academic_discussion | `time_limit_seconds: 1200`, exemplar of at least 200 words |

Rules: never combine the tag with `"hard"`; traps and reasoning are required as on a hard exercise; set `drill_seconds` for a realistic limit. Hard means holding several positions or conditions at once, not obscure words or ambiguity: every distractor fails on one precise point, and the key must be provable from the text. Before committing, have someone who has not seen the keys answer every question. `tests/expert.test.ts` checks the volumes, the key length and that the space stays out of simulations, the plan and the projections.

## Recorded audio (optional)

Put audio files at `content/audio/<exercise id>/<key>.mp3`. `.wav`, `.ogg` and `.webm` also work. The keys are:

| Task | Keys |
|---|---|
| Listening scripts | `seg0`, `seg1`, … in script order |
| Listen and Repeat | `item1` … `item7` |
| Interview | `q1` … `q4` |

Recordings are used only when every key of the exercise has a file. Otherwise the configured TTS or the browser fallback plays the script.

## Simulation sufficiency

`npm run validate:content` ends with the number of disjoint forms the bank can build for each simulation type. One full official-format test consumes:

| Section | Exercises per form |
|---|---|
| Reading | 3 Complete the Words passages, 10 Daily-Life questions (two 2-question sets + two 3-question sets), 2 academic passages |
| Listening | 18 Choose-a-Response items, 6 conversations, 4 announcements, 3 talks |
| Writing | 10 Build a Sentence items, 1 email, 1 discussion |
| Speaking | 1 Listen-and-Repeat set, 1 interview |

---

# Vocabulary bank

The vocabulary bank lives in `content/vocab/`, **one JSON file per category**. It is validated by `npm run validate:content`, loaded into SQLite at startup (tables `vocab_packs` and `vocab_entries`, migration `002_vocab.sql`), and is used by the Vocabulary tab.

All entries are original. Do not copy dictionary definitions or import external word lists. The **core** tier ("Essentials") is an *internal high-yield selection*, not an official list, and CEFR levels are author estimates. Every pack's `selection_note` must say so.

## File format

```json
{
  "pack": {
    "id": "vocab_geo_v1",
    "category": "geology",
    "description": "…",
    "selection_note": "Internal selection …; this is not an official list and CEFR levels are author estimates.",
    "copyright_policy": "Original content …"
  },
  "entries": [ { … } ]
}
```

## Entry fields

| Field | Rule |
|---|---|
| `id` | `v_<pack>_<headword>`, lowercase with underscores, unique in the whole bank |
| `headword` | The word or expression. The pair headword + `pos` must be unique in the whole bank. |
| `kind` | `word` (one word, hyphenated compounds included), `collocation`, `phrasal_verb`, `idiom` or `formula` |
| `pos` | `noun verb adjective adverb preposition conjunction determiner pronoun phrase`. Phrasal verbs are `verb`; other expressions are `phrase`. |
| `cefr` | `B2`, `C1` or `C2` (author estimate) |
| `tier` | `core`, `extended` or `mastery` — see the table below |
| `category` | Must match the pack's category |
| `function` | Required in `functional_language` only (see the list below) |
| `definition` | Plain English, written for this app. It must not contain the headword. |
| `translation_fr` | French translation, required |
| `example_academic` | A sentence in academic register |
| `example_spoken` | A sentence as it would be said in conversation |
| `collocations` | Up to 4. A `word` needs at least 2. |
| `word_family` | Derived forms with their part of speech: `[{ "form": "analysis", "pos": "noun" }]` |
| `inflections` | Optional. Irregular forms the examples may use, when the validator does not know them. |
| `synonyms` | Up to 4 near-synonyms; may be empty for technical terms |
| `register` | `formal`, `neutral` or `informal` |
| `ipa` | General American pronunciation between slashes |
| `false_friend_fr` | Optional, required in `false_friends_fr`: `{ "trap": "librairie", "correct": "une librairie = a bookstore" }` |
| `spelling_trap` | Optional, required in `spelling_traps`: a short note on the point to watch |
| `tags` | Optional labels, e.g. `["c2_productive_1", "hedging_stance"]` |
| `example_interview` | Required in a productive batch: an answer as it could be said in Take an Interview, using the entry |
| `example_discussion` | Required in a productive batch: a sentence as it could be written in an Academic Discussion post, using the entry |
| `usage_note` | Required in a productive batch: register, and the typical mistake of a French speaker when there is one |

**Productive batches.** Each batch is declared in `internal.vocabulary.productive.batches` with its allowed tiers and its sub-themes. `c2_productive_1` is Mastery / C2, with one of `argument_verbs`, `hedging_stance`, `concession_contrast`, `emphasis`, `precise_collocations`, `spoken_markers`. `c2_productive_2` is Extended or Mastery, with one of `reporting_verbs`, `evaluative_adjectives`, `cause_effect`, `trends_quantity`, `phrasal_verbs`, `campus_idioms`, `email_register`, `speech_connectors`. An entry belongs to one batch only, carries exactly one sub-theme tag of that batch, and needs the three fields above. Write formulas in full in the examples ("I would", not "I'd"): contractions are not expanded when the validator looks for the entry.

**Selections.** Two tags make a selection that can be studied on its own (`VOCAB_SELECTIONS` in `shared/vocab.ts`): `opaque_fr` for words with no French lookalike (the validator rejects a transparent one) and `ctw_likely` for words likely to be gaps in Complete the Words. Give a `ctw_likely` entry a `spelling_trap` when a French speaker is likely to misspell it.

- All four examples must differ: the interview and discussion examples must not repeat the academic or spoken one. A test checks the word overlap.
- Write expressions in full in the examples ("it is fair to say that", not "it's fair to say that"). The matcher does not expand contractions.

Both examples must contain the headword, one of its inflections, or a form declared in `word_family`. For expressions, a few words may come between the parts ("mull **it** over"), and articles may change ("meet **the** deadline").

## Tiers

| Tier | Label | CEFR allowed | What goes in |
|---|---|---|---|
| `core` | Essentials | B2, C1 | Internal high-yield selection: cross-disciplinary academic words, campus and daily-life vocabulary, connectors and formulas for Email, Academic Discussion and Interview |
| `extended` | Extended (C1) | C1, and B2 for common discipline words | Vocabulary by discipline and function |
| `mastery` | Mastery (C2) | C2 | Nuance, precision and formal register |

Internal targets (in `config/toefl-2026.json` → `internal.vocabulary`): 500 core, 1,387 extended, 844 mastery; about 28 % B2, 41 % C1, 31 % C2. The validator warns when the CEFR shares drift by more than 5 points.

Mastery is meant for **productive C2 language for a French speaker**: nuance verbs, hedging, concession, emphasis, spoken discourse markers and precise collocations. Prefer words whose French translation is not a near-copy. A discipline term that is transparent for a French speaker (`transparent_fr` ≥ the threshold in `internal.vocabulary.transparency`, e.g. subduction/subduction) is not C2. File it as extended / C1. The validator rejects it at C2.

## Categories and functions

Categories: `general_academic`, `biology`, `ecology`, `geology`, `astronomy`, `psychology`, `sociology`, `anthropology`, `economics`, `history`, `art_history`, `linguistics`, `environmental_science`, `technology`, `campus_daily_life`, `functional_language`, `academic_collocations`, `phrasal_verbs_idioms`, `false_friends_fr`, `spelling_traps`.

Functions (`functional_language` only): `cause_consequence`, `concession`, `hedging`, `agreement_disagreement`, `speech_structuring`, `email_request`, `email_complaint`, `email_apology`, `email_follow_up`, `email_recommendation`, `emphasis`.

## What the validator checks

- unique `id`, and unique headword + part of speech across all packs;
- no headword that is an inflected form of another headword with the same part of speech ("rebuts" next to "rebut");
- productive-batch entries have one sub-theme tag, the interview and discussion examples (both using the entry) and a usage note;
- each example contains the headword or a declared form, and the two examples differ;
- the definition does not contain the defined word or expression;
- the French translation is filled in;
- at least 2 collocations for `kind: "word"`;
- tier and CEFR are coherent, and the entry's category matches its pack;
- pack-specific fields are present (`function`, `false_friend_fr`, `spelling_trap`);
- one pack per category, and no pack presents itself as an official list.
- no transparent discipline term at C2 (see Tiers above).

`npm run validate:content` prints the counts by tier, CEFR and category. Add `-- --vocab-warnings` to list warnings, such as a collocation that does not contain its headword.

# Texts of the Reading tab

One file per level in `content/library/`: `c1plus.json`, `c2.json`, `expert.json`. A text has an `id` (`lib_…`), its `level`, a `topic`, a `title`, `paragraphs`, and `glosses`: `{ form, fr, sense }`.

- `form` is copied from the text as it appears there (a word or a whole expression; case does not matter). `fr` translates it in that sentence, and `sense` explains it in simple English.
- `senses.json` lists the different meanings of the hard words that have more than one: `{ base, forms, senses: [{ fr, example }] }`. A form must be an explained word of at least one text and appear once in the file.
- Length: about 1,000 to 1,200 words at C1+, 1,200 to 1,400 at C2, 1,450 to 1,800 for Expert. One thread per text: every paragraph brings something new, without padding.
- Every other word must be in `lexicon.json`, with its base form and usual French meanings: `{ base, fr, forms }`. Proper names go in `names`.
- `npm run validate:content` rejects a gloss that is not in its text and a word without a translation, so a click always has an answer.
- Texts are original. Never copy or lightly edit a published text.
