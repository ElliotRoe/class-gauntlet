<script lang="ts">
  // Editing one question, in a pop-up over the bank, laid out the way Test
  // Parrot's question editor is: the question's front matter (its Topics) in
  // rows at the top, then the question as a page, its answers in one dashed
  // box with a radio to mark the right one, and why it's right underneath.
  // One toolbar at the top acts on whichever part the teacher is in (the
  // question, until they pick another). Above the answers, the Answer Kind:
  // Multiple Choice, a Short Answer's Accepted Answers, or a Number Answer's
  // correct number and Margin. Switching keeps what each kind has, and seeds
  // an empty one from the last (the right choice becomes the Accepted
  // Answer). It works on a copy: Save question (or
  // Cmd/Ctrl+Enter) keeps it; Cancel or Escape lets it go, asking first if
  // anything changed.
  import { Plus, Tags, Trash2, X } from '@lucide/svelte';
  import { tick, untrack } from 'svelte';
  import TopicInput from '../components/TopicInput.svelte';
  import { formatNumber, KIND_LABEL, kindOf, parseNumber, TYPED_MAX, type AnswerKind, type NumberAnswer } from '../game/answers';
  import type { Question } from '../game/types';
  import RichEditor from '../rich/RichEditor.svelte';
  import RichToolbar from '../rich/RichToolbar.svelte';
  import { noFormats, type Formats, type RichCommand } from '../rich/toolbar';
  import { fromPlain, plainOf, type RichQuestion, type RichText } from '../rich/text';
  import { cleanQuestion, questionProblems } from './edit';

  let {
    question,
    isNew,
    knownTopics,
    onsave,
    ondelete,
    onclose,
  }: {
    question: Question;
    isNew: boolean;
    knownTopics: string[];
    /** `another`: the teacher wants a new blank question in the same bank next. */
    onsave: (question: Question, another?: boolean) => void;
    ondelete: () => void;
    onclose: () => void;
  } = $props();

  // A working copy, so Cancel leaves the bank untouched.
  // (The page remounts the panel for each question, so reading it once is right.)
  // Every field is Rich Text while it's edited; saving works out the plain text.
  let draft = $state<Question>(untrack(() => structuredClone($state.snapshot(question))));
  let rich = $state<RichQuestion>(
    untrack(() =>
      structuredClone(
        $state.snapshot(question.rich) ?? {
          prompt: fromPlain(question.prompt),
          choices: question.choices.map(fromPlain),
          explanation: fromPlain(question.explanation ?? ''),
        },
      ),
    ),
  );
  // Each answer's editor keeps its place when one above it is removed.
  let nextKey = 0;
  let keys = $state(untrack(() => question.choices.map(() => nextKey++)));
  // Multiple Choice needs answers to type into, even when the question started as another kind.
  untrack(() => {
    while (draft.choices.length < 3 && !question.choices.length) addChoice();
  });

  let kind = $state<AnswerKind>(untrack(() => kindOf(question)));
  /** Short Answer: the Accepted Answers as typed, each row keeping its place when one above it goes. */
  let accepted = $state<string[]>(untrack(() => (question.accepted?.length ? [...question.accepted] : [''])));
  let acceptedKeys = $state(untrack(() => accepted.map(() => nextKey++)));
  /** Number Answer: the correct number and its Margin as typed, and any others an import brought. */
  const written = (value: number | undefined) => (value === undefined ? '' : String(value));
  let numberText = $state(untrack(() => written(question.numbers?.[0]?.value)));
  let marginText = $state(untrack(() => written(question.numbers?.[0]?.margin)));
  let alsoRight = $state<NumberAnswer[]>(untrack(() => question.numbers?.slice(1) ?? []));
  const numberValue = $derived(parseNumber(numberText));
  const marginValue = $derived(parseNumber(marginText));
  const kinds: AnswerKind[] = ['choice', 'short', 'number'];

  let problems = $state<string[]>([]);
  /** Every field's editor, and the one the toolbar acts on. */
  const editors: Record<string, RichEditor> = {};
  let active = 'prompt';
  let formats = $state<Formats>(noFormats);
  let pictureProblem = $state('');
  let dialog: HTMLDialogElement;
  function current(): Question {
    const base = { ...$state.snapshot(draft), rich: $state.snapshot(rich) } as Question;
    delete base.kind;
    delete base.accepted;
    delete base.numbers;
    if (kind === 'short') return cleanQuestion({ ...base, kind: 'short', accepted: $state.snapshot(accepted) });
    if (kind === 'number') {
      const first = numberValue === null ? [] : [{ value: numberValue, ...(marginValue ? { margin: marginValue } : {}) }];
      return cleanQuestion({ ...base, kind: 'number', numbers: [...first, ...$state.snapshot(alsoRight)] });
    }
    return cleanQuestion(base);
  }
  const dirty = $derived(JSON.stringify(current()) !== JSON.stringify(cleanQuestion(question)));
  const letter = (i: number) => String.fromCharCode(65 + i);

  $effect(() => {
    dialog.showModal();
  });

  /** What the typed number boxes hold that isn't a number, which saving would otherwise quietly drop. */
  function numberProblems(): string[] {
    if (kind !== 'number') return [];
    const out: string[] = [];
    if (numberText.trim() && numberValue === null) out.push(`“${numberText.trim()}” isn’t a number. Write it like 12, 0.5, 1/2 or −3.`);
    if (marginText.trim() && marginValue === null) out.push(`The Margin “${marginText.trim()}” isn’t a number.`);
    return out;
  }

  /** What stops the question as it stands from saving. */
  function problemsNow(saved: Question): string[] {
    const unread = numberProblems();
    return [...questionProblems(saved).filter((p) => !(unread.length && p === 'Type the correct number.')), ...unread];
  }

  function save(another = false) {
    const saved = current();
    problems = problemsNow(saved);
    if (!problems.length) onsave(saved, another);
  }

  // A warning goes as soon as an edit fixes it; new ones still wait for Save.
  $effect(() => {
    if (!problems.length) return;
    const still = problemsNow(current());
    const kept = untrack(() => problems.filter((p) => still.includes(p)));
    if (kept.length < untrack(() => problems.length)) problems = kept;
  });

  /** The words of the right choice, when they're words a student could type. */
  function rightChoiceText(): string {
    const text = (draft.choices[draft.correct] ?? '').trim();
    return text && text.length <= TYPED_MAX && !text.includes('\n') ? text : '';
  }

  /** Switches the Answer Kind, seeding the new kind's answer from the old one when it has none. */
  function switchKind(next: AnswerKind) {
    if (next === kind) return;
    const from =
      kind === 'choice' ? rightChoiceText() : kind === 'short' ? (accepted.find((a) => a.trim()) ?? '').trim() : numberText.trim();
    if (from) {
      if (next === 'short' && !accepted.some((a) => a.trim())) accepted = [from];
      if (next === 'number' && !numberText.trim() && parseNumber(from) !== null) numberText = from;
      if (next === 'choice' && !draft.choices.some((c) => c.trim())) {
        setChoice(0, fromPlain(from));
        draft.correct = 0;
      }
    }
    if (accepted.length !== acceptedKeys.length) acceptedKeys = accepted.map(() => nextKey++);
    kind = next;
  }

  async function addAccepted() {
    accepted.push('');
    acceptedKeys.push(nextKey++);
    await tick();
    dialog.querySelector<HTMLInputElement>(`[aria-label="Accepted Answer ${accepted.length}"]`)?.focus();
  }

  function removeAccepted(i: number) {
    accepted.splice(i, 1);
    acceptedKeys.splice(i, 1);
  }

  const numberLabel = (n: NumberAnswer) => (n.margin ? `${formatNumber(n.value)} (± ${formatNumber(Math.abs(n.margin))})` : formatNumber(n.value));

  const field = (name: string) => ({
    onfocus: () => (active = name),
    onformats: (next: Formats) => (formats = next),
    onproblem: (message: string) => (pictureProblem = message),
  });

  function runTool(command: RichCommand) {
    pictureProblem = '';
    (editors[active] ?? editors.prompt)?.run(command);
  }

  function setChoice(i: number, value: RichText) {
    rich.choices[i] = value;
    draft.choices[i] = plainOf(value);
  }

  function close() {
    if (!dirty || confirm('Close without saving this question?')) onclose();
  }

  function addChoice() {
    draft.choices.push('');
    rich.choices.push(fromPlain(''));
    keys.push(nextKey++);
  }

  function removeChoice(i: number) {
    draft.choices.splice(i, 1);
    rich.choices.splice(i, 1);
    keys.splice(i, 1);
    if (draft.correct === i) draft.correct = 0;
    else if (draft.correct > i) draft.correct--;
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="qdialog"
  aria-label={isNew ? 'New question' : 'Edit question'}
  {onkeydown}
  oncancel={(e) => {
    e.preventDefault();
    close();
  }}
  onclick={(e) => e.target === dialog && close()}
>
  <header>
    <h2>{isNew ? 'New question' : 'Edit question'}</h2>
    <button class="icon" onclick={close} aria-label="Close"><X size={18} /></button>
  </header>

  <div class="front">
    <div class="row">
      <span class="prop"><Tags size={14} aria-hidden="true" /> Topics</span>
      <TopicInput bind:topics={draft.topics} suggestions={knownTopics} label="Topics" />
    </div>
  </div>

  <div class="tools"><RichToolbar {formats} onrun={runTool} /></div>

  <div class="page">
    <div class="sheet">
      <RichEditor
        bind:this={editors.prompt}
        value={rich.prompt}
        onchange={(value) => ((rich.prompt = value), (draft.prompt = plainOf(value)))}
        label="Question"
        placeholder="Write the question. Type / for lists, tables and more."
        autofocus={isNew}
        {...field('prompt')}
      />

      <div class="kinds" role="radiogroup" aria-label="Answer Kind">
        {#each kinds as k (k)}
          <button type="button" role="radio" aria-checked={kind === k} class:on={kind === k} onclick={() => switchKind(k)}>{KIND_LABEL[k]}</button>
        {/each}
      </div>

      {#if kind === 'choice'}
        <div class="answers" role="group" aria-label="Answers">
          {#each keys as key, i (key)}
            <div class="choice" class:right={draft.correct === i}>
              <button
                type="button"
                class="radio"
                onclick={() => (draft.correct = i)}
                aria-pressed={draft.correct === i}
                aria-label="{letter(i)} is the right answer"
                title="Mark as the right answer"
              ></button>
              <div class="answer">
                <RichEditor
                  bind:this={editors[`choice-${key}`]}
                  value={rich.choices[i]}
                  onchange={(value) => setChoice(i, value)}
                  label="Answer {letter(i)}"
                  placeholder="Answer"
                  {...field(`choice-${key}`)}
                />
              </div>
              {#if draft.choices.length > 2}
                <button type="button" class="remove" onclick={() => removeChoice(i)} aria-label="Remove answer {letter(i)}" title="Remove this answer"><X size={15} /></button>
              {/if}
            </div>
          {/each}
          {#if draft.choices.length < 4}
            <button type="button" class="add" onclick={addChoice}><Plus size={15} aria-hidden="true" /> Add answer</button>
          {/if}
        </div>
      {:else if kind === 'short'}
        <div class="answers" role="group" aria-label="Accepted Answers">
          <p class="lead">A typed answer is right when it matches one of these. Capitals, spacing and punctuation don’t matter.</p>
          {#each acceptedKeys as key, i (key)}
            <div class="choice typed">
              <input
                class="typed-input"
                type="text"
                bind:value={accepted[i]}
                maxlength={TYPED_MAX}
                aria-label="Accepted Answer {i + 1}"
                placeholder={i ? 'Another Accepted Answer' : 'Accepted Answer'}
                onkeydown={(e) => {
                  if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                    e.preventDefault();
                    addAccepted();
                  }
                }}
              />
              {#if accepted.length > 1}
                <button type="button" class="remove" onclick={() => removeAccepted(i)} aria-label="Remove Accepted Answer {i + 1}" title="Remove this Accepted Answer"><X size={15} /></button>
              {/if}
            </div>
          {/each}
          <button type="button" class="add" onclick={addAccepted}><Plus size={15} aria-hidden="true" /> Add Accepted Answer</button>
        </div>
      {:else}
        <div class="answers number" role="group" aria-label="Number Answer">
          <div class="number-row">
            <label>
              <span class="prop">Correct number</span>
              <input class="typed-input" type="text" inputmode="decimal" bind:value={numberText} placeholder="12, 0.5 or 1/2" aria-label="Correct number" />
            </label>
            <label>
              <span class="prop">Margin <em>(optional)</em></span>
              <span class="margin"><span aria-hidden="true">±</span><input class="typed-input" type="text" inputmode="decimal" bind:value={marginText} placeholder="0" aria-label="Margin" /></span>
            </label>
          </div>
          <p class="lead">
            {#if numberValue !== null}
              Right when it’s {formatNumber(numberValue)}{#if marginValue}, or within {formatNumber(Math.abs(marginValue))} of it{/if}. 0.5, .5 and 1/2 count as the same answer.
            {:else}
              A typed number is right when its value is this one. 0.5, .5 and 1/2 count as the same answer.
            {/if}
          </p>
          {#if alsoRight.length}
            <div class="also">
              <span class="prop">Also right:</span>
              {#each alsoRight as n, i (i)}
                <span class="chip">{numberLabel(n)}<button type="button" onclick={() => alsoRight.splice(i, 1)} aria-label="Remove {numberLabel(n)}" title="Stop counting this number as right"><X size={13} /></button></span>
              {/each}
            </div>
          {/if}
        </div>
      {/if}

      <div class="why">
        <span class="prop">Explanation</span>
        <RichEditor
          value={rich.explanation ?? fromPlain('')}
          onchange={(value) => ((rich.explanation = value), (draft.explanation = plainOf(value)))}
          label="Explanation"
          placeholder="Explain the answer"
          {...field('explanation')}
        />
      </div>

      {#if pictureProblem}<p class="problems" role="alert">{pictureProblem}</p>{/if}
      {#if problems.length}
        <ul class="problems" role="alert">{#each problems as p (p)}<li>{p}</li>{/each}</ul>
      {/if}
    </div>
  </div>

  <footer>
    {#if !isNew}<button class="btn-quiet danger" onclick={ondelete}><Trash2 size={16} aria-hidden="true" /> Delete</button>{/if}
    <span class="spacer"></span>
    <button class="btn-ghost" onclick={close}>Cancel</button>
    <button class="btn-ghost" onclick={() => save(true)}>Save and add another</button>
    <button class="btn-primary" onclick={() => save()} title="Save (⌘/Ctrl + Enter)">Save question</button>
  </footer>
</dialog>

<style>
  .qdialog {
    width: min(61rem, calc(100vw - 2rem));
    height: min(51rem, calc(100dvh - 2rem));
    padding: 0;
    border: 0;
    border-radius: 12px;
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--shadow-dialog);
    flex-direction: column;
    overflow: hidden;
  }
  .qdialog[open] {
    display: flex;
  }
  .qdialog::backdrop {
    background: rgb(36 28 23 / 0.45);
    backdrop-filter: blur(2px);
  }
  header {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.45rem 0.6rem 0.45rem 1.1rem;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    font-family: var(--serif);
    font-size: 1.1rem;
    margin-right: auto;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    flex: none;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .icon:hover {
    background: var(--paper-low);
    color: var(--ink);
  }
  /* The front matter hangs off the same left edge as the question below it. */
  .front {
    padding: 0.7rem max(2.25rem, calc((100% - 45rem) / 2));
    border-bottom: 1px solid var(--line);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .row :global(.topics) {
    flex: 1;
  }
  .prop {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    flex: 0 0 7.5rem;
    color: var(--ink-soft);
    font-size: 0.82rem;
  }
  .page {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .sheet {
    display: grid;
    align-content: start;
    gap: 1.4rem;
    padding: 2rem max(2.25rem, calc((100% - 45rem) / 2)) 2.5rem;
  }
  /* The toolbar runs across the dialog under the front matter, as Google
     Docs' does, its buttons starting at the question's own left margin. */
  .tools {
    display: flex;
    padding: 0.3rem calc(max(2.25rem, calc((100% - 45rem) / 2)) - 0.5rem);
    border-bottom: 1px solid var(--line);
  }
  .sheet > :global(.rich-editor .ProseMirror p) {
    font-size: 1.05rem;
  }
  /* Answers as Test Parrot draws them: dashed cells you type into, a radio
     hard against the left of each, and Add answer along the bottom. */
  .answers {
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
    overflow: hidden;
  }
  .choice {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.6rem 0.75rem;
    border-bottom: 1px dashed var(--line-strong);
  }
  .choice.right {
    background: var(--good-wash);
  }
  .answer {
    flex: 1;
    min-width: 0;
  }
  .radio {
    flex: none;
    width: 1rem;
    height: 1rem;
    margin-top: 0.22rem;
    padding: 0;
    border: 1.5px solid var(--muted);
    border-radius: 50%;
    background: var(--paper);
    cursor: pointer;
  }
  .radio:hover {
    border-color: var(--good);
  }
  .choice.right .radio {
    border-color: var(--good);
    background: radial-gradient(circle, var(--good) 0 45%, var(--paper) 50%);
  }
  .remove {
    flex: none;
    display: grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--muted);
    cursor: pointer;
    opacity: 0;
    transition: opacity 120ms;
  }
  .choice:hover .remove,
  .choice:focus-within .remove,
  .remove:focus-visible {
    opacity: 1;
  }
  .remove:hover {
    background: var(--paper-low);
    color: var(--ink);
  }
  .add {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    width: 100%;
    padding: 0.5rem 0.75rem;
    border: 0;
    background: none;
    color: var(--ink-soft);
    font: inherit;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .add:hover {
    background: var(--paper-low);
    color: var(--accent);
  }
  .choice:last-of-type:not(:has(+ .add)) {
    border-bottom: 0;
  }
  /* The Answer Kind, as a segmented control above the answers. */
  .kinds {
    justify-self: start;
    display: inline-flex;
    padding: 0.18rem;
    gap: 0.15rem;
    border: 1px solid var(--line);
    border-radius: 9px;
    background: var(--paper-low);
  }
  .kinds button {
    padding: 0.3rem 0.8rem;
    border: 0;
    border-radius: 7px;
    background: none;
    color: var(--ink-soft);
    font: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
  }
  .kinds button:hover {
    color: var(--ink);
  }
  .kinds button.on {
    background: var(--paper);
    color: var(--ink);
    box-shadow: 0 1px 2px rgb(36 28 23 / 0.15);
  }
  .lead {
    padding: 0.5rem 0.75rem 0;
    color: var(--muted);
    font-size: 0.82rem;
  }
  .choice.typed {
    align-items: center;
  }
  .typed-input {
    flex: 1;
    min-width: 0;
    width: 100%;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
  }
  .typed-input:focus {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }
  .number {
    padding-bottom: 0.6rem;
  }
  .number .lead {
    padding-top: 0;
  }
  .number-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1.2rem;
    padding: 0.7rem 0.75rem 0.5rem;
  }
  .number-row label {
    display: grid;
    gap: 0.25rem;
  }
  .number-row label:first-child {
    flex: 1 1 12rem;
  }
  .number-row label:last-child {
    flex: 0 1 9rem;
  }
  .number-row .prop em {
    color: var(--muted);
    font-style: normal;
  }
  .margin {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--ink-soft);
  }
  .also {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    padding: 0.5rem 0.75rem 0;
    font-size: 0.88rem;
  }
  .also .prop {
    flex: none;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    padding: 0.05rem 0.2rem 0.05rem 0.55rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--paper-low);
  }
  .chip button {
    display: grid;
    place-items: center;
    width: 1.2rem;
    height: 1.2rem;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .chip button:hover {
    background: var(--paper);
    color: var(--ink);
  }
  /* Its own dashed box, drawn like the answers, so what's written in it plainly belongs to it. */
  .why {
    display: grid;
    gap: 0.3rem;
    padding: 0.6rem 0.75rem;
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
  }
  .why .prop {
    flex: none;
  }
  .problems {
    padding: 0.6rem 0.9rem 0.6rem 1.8rem;
    border-radius: 10px;
    background: var(--bad-wash);
    color: var(--bad);
  }
  p.problems {
    padding-left: 0.9rem;
  }
  footer {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.7rem 1.1rem;
    border-top: 1px solid var(--line);
  }
  footer .danger {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--bad);
  }
  .spacer {
    flex: 1;
  }
</style>
