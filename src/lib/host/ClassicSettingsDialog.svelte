<script lang="ts">
  // Classic's rules, behind the gear in the lobby and the ⋯ menu in a game.
  // The next game starts from them too.
  import { host } from '../host.svelte';
  import { saveClassicRules } from './setup';

  let dialog: HTMLDialogElement;
  let timerSeconds = $state(20);
  let noTimeLimit = $state(false);
  let scoring = $state(false);
  let shuffleQuestions = $state(false);
  let shuffleAnswers = $state(true);
  const noDevices = $derived(!!host.classic?.noDevices);
  const started = $derived(!!host.classic && host.classic.phase !== 'LOBBY');

  export function open() {
    const s = host.classic?.settings;
    if (s) {
      ({ timerSeconds, scoring, shuffleQuestions } = s);
      shuffleAnswers = s.shuffleAnswers ?? false;
      noTimeLimit = !!s.noTimeLimit;
    }
    dialog.showModal();
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    const rules = { timerSeconds, noTimeLimit, scoring, shuffleQuestions, shuffleAnswers };
    if (host.runClassic((e) => e.updateSettings(rules))) {
      saveClassicRules(rules);
      dialog.close();
    }
  }
</script>

<dialog bind:this={dialog} aria-labelledby="classic-settings-title">
  <form onsubmit={save}>
    <h2 id="classic-settings-title">Rules of the round table</h2>
    <label class="field">Seconds to answer
      <input type="number" min="5" max="600" bind:value={timerSeconds} disabled={noTimeLimit} />
      {#if started}<small>Starts with the next question.</small>{/if}
    </label>
    <label class="check">
      <input type="checkbox" bind:checked={noTimeLimit} />
      <span><strong>No time limit</strong>: questions stay open until everyone answers or you lock the answers</span>
    </label>
    {#if !noDevices}
      <label class="check">
        <input type="checkbox" bind:checked={scoring} />
        <span><strong>Keep score</strong>: points for right answers, {noTimeLimit ? '1000 each with no time limit' : 'more for quick ones'}</span>
      </label>
    {/if}
    <label class="check">
      <input type="checkbox" bind:checked={shuffleQuestions} />
      <span>Shuffle the questions{#if started}{' '}<small>(from the next game)</small>{/if}</span>
    </label>
    <label class="check"><input type="checkbox" bind:checked={shuffleAnswers} /> <span>Shuffle the answers</span></label>
    <p class="hint">Your next game starts with these too.</p>
    {#if host.notice}<p class="problem" role="alert">{host.notice}</p>{/if}
    <div class="actions">
      <button type="button" class="btn-ghost" onclick={() => dialog.close()}>Cancel</button>
      <button class="btn-primary">Save</button>
    </div>
  </form>
</dialog>

<style>
  form {
    display: grid;
    gap: 0.9rem;
    min-width: min(24rem, 80vw);
  }
  h2 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 2rem;
  }
  .check {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    color: var(--ink-soft);
  }
  .check input {
    margin-top: 0.25rem;
  }
  .hint {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.6rem;
  }
  .problem {
    color: var(--bad);
    font-weight: 600;
  }
</style>
