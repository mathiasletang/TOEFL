# TOEFL iBT 2026 Trainer — target Band 6.0 (CEFR C2)

A local-first training instrument for the TOEFL iBT format introduced on **21 January 2026**, built for two users: **Mathias** (target Band 6.0, C2) and **Virgile** (target Band 5.0, C1). Each profile can change its target in Settings (5.0, 5.5 or 6.0).

It is not a general English course. It covers the 12 current task types, strict exam timing, a two-stage adaptive simulator, error-driven drill selection, and transparent internal score projections.

> All scores shown are **internal training estimates** built from this app's own exercises. They are never official TOEFL scores. ETS scoring, routing cut-offs and equating are proprietary (see `docs/PRD_AUDIT.md`).

---

## 1. Quick start

Requirements: **Node.js ≥ 22.13** (22, 24 or 26) and a recent Chrome or Edge (for the microphone and speech features). Firefox works for everything except browser speech recognition. No compiler or Visual Studio is needed: the database uses SQLite built into Node.

```bash
git clone https://github.com/mathiasletang/TOEFL.git
cd TOEFL
npm install
cp .env.example .env        # optional: add API keys (see §3)
npm start                   # builds the UI and serves everything on http://127.0.0.1:8787
```

Open **http://127.0.0.1:8787**, pick a profile and train.

| Command | What it does |
|---|---|
| `npm start` | Production build + local server on port 8787 (UI and API) |
| `npm run dev` | Development: API with auto-reload (8787) + Vite UI with hot reload on **http://localhost:5173** |
| `npm run serve` | Serve the last build without rebuilding |
| `npm run validate:content` | Validate every exercise and vocabulary entry; report simulation forms and vocabulary counts |
| `npm run vocab:stock` | Per profile, the vocabulary entries neither known nor learned yet, by tier and category, and how many the introduction order will serve (`-- --user Mathias` for one profile) |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run typecheck` | Strict TypeScript check of server, shared engine and UI |
| `npm run check` | typecheck + content validation + tests |

Data is stored in `data/toefl.db` (SQLite) and `data/audio/` (recordings and the TTS cache). Back up the `data/` folder to keep your history. It is git-ignored.

### Windows (PowerShell / VS Code terminal)

If PowerShell says *"l'exécution de scripts est désactivée sur ce système"* when you type `npm`, run this once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Answer `O` (or `Y`), then close and reopen the terminal. Alternatively, type `npm.cmd` instead of `npm`.

If an earlier `npm install` failed halfway, delete the `node_modules` folder before retrying:

```powershell
Remove-Item -Recurse -Force node_modules
npm install
```

`EPERM` errors while deleting mean a program is holding the files open. Close VS Code, delete the folder from the File Explorer, reopen VS Code and retry.

---

## 2. What you can do

| Mode | Where | Behaviour |
|---|---|---|
| **Quick Drill** | Practice | Choose any of the 12 task types and start immediately. You get a correction screen after every item. |
| **Focus Weaknesses** | Focus weaknesses | Picks exercises that target your most costly recurring error patterns, plus spaced retries of failed items. Exercises containing the traps you fall into most come first. |
| **TOEFL Simulation** | Simulation | Strict, timed sections or a full test. Reading and Listening use Module 1 → Module 2 routing. |
| **Vocabulary** | Vocabulary | Spaced-repetition practice on the 2,731-entry bank: triage, daily session, bank browser, statistics (see below). |

**Strict vs Practice** (toggle on Practice / Focus):

- **Strict:** hard countdown with auto-submit, audio plays once, no back navigation in Listening, no answers shown before submission. The deadline is stored on the server, so a page refresh does not reset the clock. A drill that expires while the tab is closed is submitted from its last autosave.
- **Practice:** the timer is soft (no auto-submit), audio replay is allowed, and early stop is allowed in Speaking.

### The 12 tasks and their interactions

| Section | Task | Interaction |
|---|---|---|
| Reading | Complete the Words | Inline letter fields sized to the exact number of missing letters. The cursor auto-advances, Backspace goes back, and focus time is recorded per gap. Gaps are derived from the original text by the ETS rule. |
| | Read in Daily Life | Notice/email/messages/table rendering + question tabs, keys 1–4/A–D |
| | Read an Academic Passage | Passage + one question at a time; vocabulary questions highlight the word |
| Listening | Listen and Choose a Response | One spoken line. The written replies appear only after the audio ends. |
| | Conversation / Announcement / Academic Talk | Audio once (strict), questions after the audio, no transcript until review |
| Speaking | Listen and Repeat | 7 sentences heard once. Recording starts automatically and stops after 8–12 s. You get a word diff, WER and CER on review. |
| | Take an Interview | 4 questions, recording starts immediately, 45 s each, transcript + AI feedback |
| Writing | Build a Sentence | Click or drag chunks into slots, with distractors and accepted alternative orders |
| | Write an Email | 7:00 hard timer, requirements list, spell-check off |
| | Academic Discussion | 10:00 hard timer, live word count with the 100-word ETS reference |

### Reading

The **Reading** tab holds 100 original texts, about 133,700 words in all, to meet as many words as possible: 34 at C1+ (about 1,150 words each), 33 at C2 (about 1,300) and 33 Expert (about 1,500). They have no questions and no timer.

- **Click any word** to see its French translation, a button to hear it, and **Add to my vocabulary**. About 6,700 hard words and expressions have the sense they take in that text; an expression is shown whole. The other words show their usual meanings.
- **All the meanings.** When a hard word has several (almost 2,000 words: *framed*, *stock*, *settle*…), the card lists them under the sense used in the text, each with its French translation and a short example. The list was written for this app, not taken from a dictionary, and keeps the common meanings only.
- A saved word keeps its sentence, translation and sense. If the vocabulary bank already has the word, the bank entry is used.
- **Show hard words** underlines the explained words; the full list is at the end of each text. Read once without clicking first.
- **I have read it** marks the text for your profile, and **Next text** opens the next unread one of the level.

The levels are the author's estimate, not an official or independent rating. Expert texts are longer and harder in syntax, irony and allusion; they do not contain a higher share of rare words than C2 texts. The facts in the texts were not checked one by one against sources: use them for language, not as a reference.

### Vocabulary

The **Vocabulary** tab has four views.

- **Bank:** browse and search the 2,731 entries, filtered by tier, CEFR level, category, status, and French cognates. The "Essentials" tab comes first. A word's page shows its full content, plays it (server TTS when configured, otherwise the browser voice) and lists the exercises of the bank in which the word appears. That list is built automatically by matching word forms in the exercise texts.
- **Triage:** sort the words that come next, in your introduction order. The question is **"Would you use it spontaneously when speaking?"**, not "Do you understand it?".
  - **J** = yes: the word is marked known and never introduced. **K** = no: it joins the learning queue, ahead of scheduled words.
  - **Space** shows the meaning and **U** undoes the last decision.
  - Triage resumes where you stopped, with a progress bar.
  - One known word in ten comes back about a week later as typing or a gap fill (`recall_typed` or `cloze_typed`). If you pass, it stays out of your deck; if you fail, it goes back into learning.
- **Daily session:** due reviews and pending checks first, then new words up to your daily limit (25 by default, up to 100, set per profile in Settings).
  - **6.0 target:** functional language, then academic collocations, phrasal verbs and idioms, French–English false friends, general academic C1–C2 words, then the rest. Discipline terms (biology, geology…) are never introduced by the schedule. They enter your deck only through errors: when you miss questions on an academic passage or a listening set, up to three discipline terms from that text are added. You can also add one yourself.
  - **5.0 or 5.5 target:** the Essentials tier first, then B2 → C1 → C2.
  - **French cognates** always come last, whatever the target.
- **Stats:** words by state (new / known / learning / mature) and by tier, retention over 30 days, and the words that keep failing.

Each card rotates through eight exercise formats:

| # | Format | Type |
|---|---|---|
| 1 | Meaning → choose the definition (first exposure only, repeated until passed) | recognition |
| 2 | Definition and French translation → type the word | production |
| 3 | Sentence with a gap, first letter given → type the word (same gesture as Complete the Words) | production |
| 4 | Collocation → choose the word that fits all the partners | recognition |
| 5 | Word formation → type the correct form in a sentence | production |
| 6 | Paraphrase → choose the synonym that keeps the meaning in context | recognition |
| 7 | False friend → choose the correct French translation | recognition |
| 8 | Dictation → the word is spoken, you write it | production |

Once a card has passed format 1, at least 60 % of its reviews are production formats. Typed answers are classified with the same classes as Complete the Words (spelling, inflection, word formation, meaning), and these errors feed the error profile shown in Focus weaknesses and Progress.

**French cognates.** Each entry has a computed `transparent_fr` score: the similarity between the word and its French translation, after accents, articles and regular spelling correspondences are removed (-ize → -iser, -ity → -ité…). A single word at or above the threshold (0.7, set in config) counts as transparent, which is about 542 entries; expressions and false friends never do. A transparent discipline term cannot be C2: the 117 that were have been moved to Extended / C1.

**Productive C2 batch.** 300 Mastery entries are tagged `c2_productive_1`, split into six sub-themes:

| Sub-theme | Entries |
|---|---|
| Argumentation and nuance verbs | 60 |
| Hedging and stance | 40 |
| Concession and contrast | 35 |
| Emphasis | 30 |
| Precise collocations | 80 |
| Spoken discourse markers | 55 |

Besides the usual fields, each of these entries has an answer as it could be said in Take an Interview, a sentence as it could be written in an Academic Discussion post, and a usage note: register, and the typical mistake of a French speaker when there is one.

**Second productive batch.** 200 Extended and Mastery entries are tagged `c2_productive_2`, with the same fields, 25 per sub-theme (an even split, since no triage was recorded yet):

| Sub-theme | Entries |
|---|---|
| Reporting and citing verbs | 25 |
| Precise evaluative adjectives | 25 |
| Advanced cause, effect and consequence | 25 |
| Trends and quantities | 25 |
| C1–C2 conversational phrasal verbs | 25 |
| Campus and academic-conversation idioms (Listen and Choose a Response) | 25 |
| Raising the register in emails | 25 |
| Connectors to structure 45 seconds of speech | 25 |

**Reading and Listening batch.** 500 single words are tagged `receptive_1`: common academic verbs, nouns and adjectives, words of campus conversations, a few discipline terms, and harder C2 words. Candidates were chosen for this app, then checked against general English word frequencies (the open `wordfreq` data). No frequency was measured on real TOEFL tests. They have the usual fields only, not the Interview and Discussion examples of the productive batches.

**Targeted selections.** Two selections can be studied on their own, from the cards at the top of the Vocabulary page or with the "Selection" filter:

- **Nothing like French** (361 words and expressions, tag `opaque_fr`): Reading vocabulary with no French lookalike, hard to guess from the sentence (*barracks*, *sewer*, *dearth*, *thwart*).
- **Fill in the words** (341 words, tag `ctw_likely`): common words that are likely gaps in Complete the Words, most with a note on the spelling to watch (*strength*, *throughout*, *whether*).

"First in the daily session" makes new words come from that selection before the normal order, discipline words included. It can be switched off at any time. Both selections were chosen by judgement, using the passages of this app and general English; they are not based on real TOEFL tests. The bank has no level below B2, so "Fill in the words" entries are labelled B2 even when the word is easier: the difficulty there is the spelling.

These are an internal selection, not an official or frequency-based list. `npm run vocab:stock` also proposes the size of the next batch (400 entries if fewer than 400 useful entries are left, 300 up to 600, 200 above; rules in `internal.vocabulary.productive.next_batch`) and lists, per category, the words marked known or to learn in the triage and the failing cards, so the next batch can lean towards the categories with the most gaps.

**My hard words.** Press the flag on a word you really don't know (word bank, flashcards, triage, correction of the daily session, word page, "Words that keep failing") to put it in your own group. The "My hard words" card at the top of the Vocabulary page studies that group alone as flashcards, and the "Hard words" tab of the bank lists it. Pressing the flag again takes the word out. The group is separate for each profile and does not move the review schedule; a word marked as known leaves it, and flagging a known word sends it back to learning.

**Your own words.** A missed Complete the Words gap or a missed vocabulary question adds the word to your deck automatically (function words are ignored). On any correction screen, "Add words to vocabulary" lets you click a word to add it. A word that is not in the bank becomes a personal card with the sentence it came from. Added words are studied before the scheduled introductions.

**Production challenge.** At the end of a session you get three of the day's words to use in a 45-second spoken answer or in two written sentences. The app checks that the words are present (in the text, or in the transcript from server speech-to-text or the browser's approximate recognition). With an AI key you also get feedback on how each word was used; without one, or when no transcript exists, you rate yourself.

The schedule is an SM-2-style algorithm. Its parameters (intervals, ease, daily limit, production share, "mature" threshold) are internal training values in `config/toefl-2026.json` → `internal.vocabulary.srs`. Tiers and CEFR levels are author conventions; nothing in this module is an official list or measure.

### Today's plan

The Today page shows a plan built backwards from your exam date (set it in Settings; Mathias's is 2027-01-09).

- **Phase**, counted in days before the exam: Diagnostic (J-55 and earlier), Foundations (J-54 to J-34), Intensification (J-33 to J-13), Exam mode (J-12 to J-1).
- **Diagnostic first.** Until you have completed one full simulation, the day's main block is the diagnostic test (short full test). The planned block resumes afterwards.
- **Daily base:** due vocabulary reviews, 10 minutes of shadowing, the daily speaking steps of the profile (one Listen and Repeat set and one interview for Mathias, none for Virgile), and the main block. Each block has a button that opens the right drill directly, in the right mode, or starts the planned simulation.
- **Main block: 30 to 40 minutes.** Each main block has two steps: the exercises, then an explicit correction step. Writing days end with a rewrite, Speaking days with a re-recording, and Reading, Listening and Focus days with a review of every missed question. The correction step links to the day's latest review.
- **How the duration is estimated:** drill time limit (`drill_seconds`), plus the audio for listening tasks (the clock starts after it), and the prompts and response windows for speaking tasks. Simulations use the official module minutes.
- **Weekly balance of the main block:** Writing 35 %, Speaking 30 %, Reading + Listening 20 %, Focus weaknesses 15 %, with Writing on at least 3 days and Speaking on at least 2. With seven blocks of 30–40 minutes and those day minimums, Reading + Listening cannot exceed about 17 %. The plan therefore stays within ±5 points of each target, and `validatePlan()` checks this.
- **Shadowing:** short segments of at most 25 words cut from the conversation and academic-talk scripts. A segment never comes back within 14 days. Each day gets as many segments as the pool allows under that rule (20 with the current bank, which is also the maximum). Play each segment, speak along three times, then say it once without the text.
- **Last 7 days vs plan:** the plan endpoint still returns the real share of exercise time per category next to the target (drills opened from Focus weaknesses count as focus); it is not shown on the Today page.
- **Bonus round** (the optional block, unlocked once the base is done), **checkpoints** (a full test at J-55, J-34, J-13 and J-5), and the number of consecutive days with the whole daily base done.

Everything is configured in `config/toefl-2026.json` → `internal.plan`: phases, the 30–40 minute bounds, the targets and their tolerance, the correction steps, the diagnostic, shadowing, the speaking steps of every day (`daily_speaking`, per profile), `rotations.default`, an optional rotation per profile (`rotations.Mathias`, `rotations.Virgile`), and checkpoints. A main block is `{ task, items, mode, correction_minutes }`, where `task` is a task type, `focus`, or `simulation:<scope>[:short]`. The schedule is an internal training plan, not an ETS recommendation.

### Traps in multiple-choice questions

Difficulty labels were reviewed on 26 December 2026: an AI assessor rated every exercise without seeing its label, and most labels went down by one to three levels. They remain estimates. `hard` now means **rated C1 or above** (91 exercises); 212 exercises that carry the same trap annotations but were rated lower are tagged `annotated` instead. The hardest exercises in the test's format are in `content/exercises/*-top.json` (89, all 12 tasks). A user who aims at 6.0 is served, and sees listed, the most difficult unseen exercise first.

The annotated banks: 26 Reading and Listening sets annotated in the existing packs, plus a dedicated hard Reading bank (`content/exercises/reading-hard.json`: 12 academic passages with at least three deduction questions each, 12 rule-based daily-life documents, 12 dense Complete the Words paragraphs), 12 denser C2 academic passages (`content/exercises/reading-c2.json`, ids `r_c2_academic_…`) and a hard Listening bank (78 sets, below). In every annotated multiple-choice set every distractor names its trap (word echo, too extreme, reversal, partial scope, wrong attribution… 12 types, an internal taxonomy) with one line saying why it is wrong, and every answer has a 1–3 step reasoning quoting the text or script.

- **Correction:** a wrong answer shows "Trap: <type>" and why that option is wrong; a right answer shows the reasoning chain.
- **Trap profile:** Focus weaknesses shows the fall rate per trap over 30 days (falls out of the questions that offered that trap), and the traps join the error profile. Focus picks exercises that contain the traps you fall into most.
- **Practice:** a "Hard only" switch keeps only these exercises.
- **Simulation:** the upper Module 2 draws hard exercises first (unseen ones before seen ones); Module 1 and the lower Module 2 take them last.
- **Hard Listening bank:** `content/exercises/listening-hard.json` adds 78 hard sets (140 questions): 40 Listen and Choose a Response whose answer is always indirect (implicit refusal, answer by a question, irony, nuanced agreement), each with one literal-reading, one sound-alike and one true-but-irrelevant distractor; 16 conversations and 10 announcements where a speaker corrects himself, a plan or a number changes, or the decisive point comes after "but" or "actually"; 12 academic talks (theory, nuance, objection, digression) with questions on who thinks what, the professor's attitude and the function of an example.

**Grammar traps in Build a Sentence:** 80 items of `writing-build-hard.json` are annotated: each has two distractor chunks built on errors typical of French speakers (missing inversion after a negative adverb, indirect questions, since/for, mandative subjunctive, clefts, uncountable nouns… 18 types, an internal selection, not an ETS list), each with its trap and why, and a one-sentence rule. Placing such a chunk counts as a fall in the same trap profile and error profile, the correction shows "Trap: <type>", and Focus can pick a Build a Sentence item for a grammar trap. "Hard only" applies to Build a Sentence too. The writing simulation still takes the regular items first.

### Expert space

Each section has a second space, **Expert** (Practice → Regular / Expert), with 128 exercises that are longer and harder than the test on purpose: 30 Reading, 40 Listening, 40 Writing, 18 Speaking. They come on top of the regular bank, which keeps the test's format.

| Section | What is different from the test's format |
|---|---|
| Reading | Passages of 350–520 words with 6 questions, half of them pairs of texts that partly disagree; rule-heavy documents to apply to new cases; paragraphs with 20 gaps |
| Listening | Talks of 380–580 words with student objections and 6 questions; conversations and announcements with 4 questions; replies to an implied point |
| Speaking | Sentences to repeat of up to about 46 syllables; interviews with two-part questions and 60 seconds per answer |
| Writing | Sentences with 3 distractors and two structures combined; emails with conflicting constraints (15 min); discussions that ask you to answer the strongest objection (20 min) |

Expert exercises are only opened by hand. They never enter simulations, the daily plan, shadowing or the picks of Focus weaknesses, and they do not count in the projected bands, the accuracy per task or the READY gate. Your mistakes on them still feed the error and trap profiles. Difficulty is an author estimate, not an ETS level.

### Today and progress

The Today page (`/u/:user`) shows, from top to bottom:

- the **cover**: the date, the streak, a greeting for the local time, and **Start session** (or **Continue session**, the bonus round, or **Set exam date**, depending on the day). The silver sculpture is drawn on a canvas and can be paused;
- **Today's plan:** the day's steps (click a step's marker to mark it done, the row to open it), and the bonus round, locked until the base is done. Without an exam date, it links to the reviews, shadowing and practice instead;
- **Daily word:** the next new words of your introduction order, with pronunciation, translation and arrows. "I'd use it already" marks a word as known, as in the Triage; the bookmark adds it to your deck;
- **Exam countdown:** days left, phase and target;
- the four sections, with their number of exercises;
- **Your path:** **Before anything else**, while there is neither a completed full simulation nor an official score; the projected band per section, or how many scored items (Reading, Listening: 10) or scored responses (Writing: 5, Speaking: 7) are still needed; the streak with the seven days of the week; and **the road to the exam**, one dot per day from the start of the plan to the exam.

**Session mode** (`/u/:user/session`) chains the day's plan full screen, with no navigation: only a thin bar with the progress of each step and a discreet **Exit**.

- Order: vocabulary reviews, shadowing, the daily speaking steps, the main block; the bonus round is offered at the end. Each step uses the existing screens (vocabulary session, shadowing, drills with their correction, simulations).
- Between two steps, **Up next** presents the next one and starts it by itself after 5 seconds; **Start now** and **Pause** are there too.
- Clock: hidden in practice-mode blocks; visible in strict blocks and simulations, as in the test.
- Each finished step ticks its block in the plan. A drill block is finished when its number of exercises is done today; "Mark step done" in the bar ticks a step earlier (not a simulation).
- Leaving keeps everything: ticks, today's attempts and open drills or simulations are on the server, and the browser remembers the open screen, so the session resumes in place.
- End screen: today's dot lights up on the road to the exam, the streak is updated, then **Bonus round** or **Done for today**.
- Animations are short and switched off when the system asks for reduced motion.

Official ETS scores are stored in the database (`official_scores`, migration 008) and shown on Progress as an anchor next to the current internal projection. The overall band is the mean of the four sections rounded to the nearest half band. The app does not verify them.

The Progress page also shows:

- exercises, accuracy, time and active days, over the last 7 days or the whole history, with the daily activity (click a day to filter the history) and the accuracy per section. Accuracy covers automatically scored questions only;
- per-task accuracy, EWMA, trend and speed;
- the error profile and the critical-path ranking;
- recent versus historical results, the trend chart and your last 100 attempts;
- a READY gate scaled to your target.

---

### Appearance

Black and white interface with a light and a dark theme. The switch sits in the header and in Settings; light is the default. **Reduce motion** in Settings switches off the transitions, the moving sculpture and the buttons that grow near the pointer; the same preference of your system does it too. Both choices are remembered per profile in this browser and applied before the first render.

- **Navigation:** a sticky bar on a computer, a side drawer on a phone or tablet. **Ctrl/Cmd+K** searches the pages, tasks, exercises and words.
- **Exercises, simulations and the daily session** open full screen, with only a thin bar: Exit, the clock and the progress.
- **Flashcards** (Vocabulary bank): Space flips the card, ← and → change cards, or swipe. They are for browsing: only the daily session moves the review schedule, and only the bookmark, the flag and "I know this" change the state of a word.

One font, Source Sans 3 (it includes the phonetic alphabet), is bundled, so nothing is loaded from the network. No text is smaller than 14px, and labels are written in normal case. Design tokens live in `web/src/styles.css`, the layout and the motion in `web/src/studio.css`. Green and red are used only for corrections, always with an icon or a word.

## 3. Optional providers (`.env`)

Nothing below is required. Without it, every objective task works fully, and productive answers are saved but never given an invented score.

| Feature | Variables | Without it |
|---|---|---|
| **AI evaluation** of Email, Academic Discussion and Interview; feedback on the vocabulary production challenge | `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.8-flash`) and/or `ANTHROPIC_API_KEY`, `LLM_MODEL` (default `claude-opus-5-5`); `LLM_PROVIDER`, `LLM_EFFORT`, `FEEDBACK_LANGUAGE=en\|fr` | A clear "not configured" notice. The model response is still shown. Interview items can be self-rated. |
| **Speech-to-text** (Listen and Repeat scoring, Interview transcripts) | `STT_PROVIDER=openai`, `STT_BASE_URL`, `STT_API_KEY`, `STT_MODEL` | Chrome's built-in speech recognition is used, labelled "approximate". If it is unavailable, items can be self-rated against the ETS descriptors. |
| **Text-to-speech** (listening stimuli, sentences, interview questions) | `TTS_PROVIDER=openai`, `TTS_BASE_URL`, `TTS_API_KEY`, `TTS_MODEL`, `TTS_VOICES` | The browser's speech synthesis is used, labelled as a fallback that does not reproduce ETS audio. |

The STT and TTS variables target any **OpenAI-compatible** endpoint (`/v1/audio/transcriptions`, `/v1/audio/speech`), so a local Whisper-compatible server works too. API keys are read only by the local server and never sent to the browser. Generated TTS files are cached in `data/audio/tts/`.

**Recorded audio:** place files at `content/audio/<exerciseId>/<key>.mp3` (keys: `seg0…` for listening scripts, `item1…item7` for Listen and Repeat, `q1…q4` for Interview). If every key of an exercise has a file, the recordings are used instead of TTS.

**Claude or Gemini.** One key is enough. With both keys, each profile chooses its service in Settings, and the review page can run the second one on the same answer to compare them; the most recent evaluation gives the score. `LLM_PROVIDER` (`anthropic`, `gemini` or `none`) sets the default. Create a Gemini key at <https://aistudio.google.com/apikey>. Google reserves it for people aged 18 or older, and its free tier has usage limits.

AI evaluation calls the Anthropic Messages API or the Gemini `generateContent` API with structured JSON output. Every answer is validated against a Zod schema, and invalid output, timeouts and provider errors are stored as failures without a score. For Claude, server-side refusal fallbacks (`fallbacks: "default"`) are enabled. For Gemini, a short usage limit is retried twice. Each evaluated response costs one API call; an interview costs four, one per question.

---

## 4. Adding exercises (no code changes)

Drop a JSON file into `content/exercises/`, run `npm run validate:content`, then restart. The format, the rules and examples for every task type are in **`docs/CONTENT_GUIDE.md`**.

The same applies to the **vocabulary bank** in `content/vocab/` (2,731 original entries in 20 packs), which the Vocabulary tab uses. Its "Essentials" tier is an internal high-yield selection, not an official list. Entries removed from the files are deactivated; your review history is kept.

Invalid exercises and vocabulary entries are never imported. The server logs them and the validator fails. The current bank holds 549 original exercises in the test's format, plus 128 in the Expert space:

| Section | Exercises | Detail |
|---|---|---|
| Reading | 180 | 72 Complete the Words, 54 Daily Life sets, 54 academic passages |
| Listening | 174 | 92 Choose a Response, 35 conversations, 24 announcements, 23 academic talks |
| Speaking | 52 | 29 Listen and Repeat sets, 23 interviews |
| Writing | 143 | 123 Build a Sentence, 10 emails, 10 academic discussions |

No exercise is reused inside or across forms. Reading alone can supply 13 official-format forms, but complete full tests are limited to **5** by the Listening bank (`npm run validate:content` prints the exact counts).

---

## 5. How the numbers are produced (and their limits)

| Number | Method | Official? |
|---|---|---|
| Overall band | Mean of 4 section bands rounded to the nearest 0.5, ties up (ETS rule) | **Rule is official**; inputs are estimates |
| Reading / Listening projection | Rasch (1PL) EAP ability over your last 80 items, with author-estimated item difficulty, mapped to a band by an internal table; range = ±1 SD | Internal heuristic |
| Writing / Speaking projection | Share of blueprint raw points (Writing 20 = 10 BaS + 5 + 5; Speaking 55 = 7×5 + 4×5) from recent scored responses, mapped by an internal table | Internal heuristic |
| Simulation routing | Module 1 proportion correct ≥ **80 %** (configurable on the launcher; `irt-lite` model available in config) | **Not ETS** — ETS does not publish its cut-off |
| Listen and Repeat 0–5 | WER/CER/content- and function-word recall/order thresholds from the PRD | Internal proxy; pronunciation is not judged from text |
| Email / Discussion / Interview 0–5 | LLM estimator prompted with the public ETS task rubrics | Estimate; ETS engines are proprietary |
| Vocabulary schedule and states | SM-2-style intervals from your own answers; "mature" = interval ≥ 21 days; retention = share of correct reviews over 30 days, first exposures excluded | Internal heuristic |
| Recommendations | `0.40·error frequency + 0.25·recency + 0.20·band impact + 0.15·speed deficit` | Heuristic, not a calibrated probability |

Confidence labels are `not enough data`, `low` and `medium`. The app never shows "high", because nothing here is calibrated against real TOEFL results.

---

## 6. Project layout

```
config/toefl-2026.json      official blueprint values + every internal parameter
content/exercises/*.json    exercise bank (validated on load)
content/vocab/*.json        vocabulary bank, one pack per category (validated on load)
content/library/*.json      texts of the Reading tab, one file per level, and their lexicon
shared/                     isomorphic engine: schemas, CTW rule, scoring, alignment, IRT, router, bands, validator,
                            vocabSrs.ts (vocabulary scheduler, format rotation, question builder)
server/                     Fastify API, SQLite + migrations, sessions/timing, simulation, analytics, AI, speech,
                            vocabDeck.ts + vocabRoutes.ts (vocabulary deck, session, stats, harvest, challenge)
web/src/                    React UI: tasks/ (12 interactions + review), pages/, components/ (Shell.tsx: navigation, Runner.tsx: full-screen frame,
                            Art.tsx: sculpture), studio.css (layout and motion), lib/timer.ts (shared timer state machine)
scripts/validate-content.ts content validator + simulation sufficiency report
tests/                      Vitest unit and API integration tests
docs/                       PRD (source), PRD audit, content guide, implementation plan
```

## 7. Troubleshooting

- **No sound in listening tasks:** without a TTS key the browser voice is used. Check the system volume and that the browser has English voices. The audio panel shows which source is in use.
- **Microphone blocked:** allow it for `127.0.0.1` in the browser's site settings. Recording needs `localhost`/`127.0.0.1` or HTTPS.
- **"Port … is already in use" / blank cards after an update:** another trainer server is usually still running, often an older version, which keeps answering with its old API while the browser loads the new page (the page then shows "The server answering this page is older than the page itself"). Stop that process (close its terminal or press Ctrl+C in it; on Windows, end the Node.js process in Task Manager), then run `npm start` again. To run two servers on purpose, set `PORT=…` in `.env`.
- **Dictation is silent:** it uses the same audio path as listening tasks. Without a TTS key and without an English browser voice, dictation cards are skipped automatically.
- **Reset a profile:** stop the server and delete `data/toefl.db` (this erases both profiles).
