<script lang="ts">
  // Castles' rules, behind the gear in the lobby and the ⋯ menu in a game.
  // The next game starts from them too.
  import { host } from '../host.svelte';
  import { saveCastlesRules, type CastlesRules } from './setup';

  let dialog: HTMLDialogElement;
  let rules = $state<CastlesRules | null>(null);
  const noDevices = $derived(!!host.castles?.noDevices);
  const started = $derived(!!host.castles && host.castles.phase !== 'LOBBY');

  export function open() {
    const s = host.castles?.settings;
    if (s) {
      const { assign: _, ...current } = s;
      rules = { ...current };
    }
    dialog.showModal();
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (!rules) return;
    const next = $state.snapshot(rules);
    if (host.runCastles((e) => e.updateSettings(next))) {
      saveCastlesRules(next);
      dialog.close();
    }
  }
</script>

<dialog bind:this={dialog} aria-labelledby="castles-settings-title">
  {#if rules}
    <form onsubmit={save}>
      <h2 id="castles-settings-title">Rules of the siege</h2>
      <label class="field"
        >Right answers to destroy a Castle
        <input type="number" min="1" max="10" bind:value={rules.rightAnswersToDestroy} />
        <small
          >A Castle has {rules.rightAnswersToDestroy * 2} Bricks. A right answer knocks out 2, a Steal or a Rogue's answer 1.{started
            ? ' Bricks already knocked out stay out.'
            : ''}</small
        >
      </label>
      {#if !noDevices}
        <label class="field"
          >Seconds to answer
          <input type="number" min="5" max="120" bind:value={rules.answerSeconds} />
          {#if started}<small>Starts with the next question.</small>{/if}
        </label>
        <label class="field"
          >Seconds to choose a Castle or Shield
          <input type="number" min="5" max="60" bind:value={rules.chooseSeconds} />
        </label>
      {/if}
      <label class="check"><input type="checkbox" bind:checked={rules.shuffleQuestions} /> <span>Shuffle the questions{#if started}{' '}<small>(from the next game)</small>{/if}</span></label>
      <label class="check"><input type="checkbox" bind:checked={rules.shuffleAnswers} /> <span>Shuffle the answers</span></label>
      <p class="hint">Your next game starts with these too.</p>
      {#if host.notice}<p class="problem" role="alert">{host.notice}</p>{/if}
      <div class="actions">
        <button type="button" class="btn-ghost" onclick={() => dialog.close()}>Cancel</button>
        <button class="btn-primary">Save</button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  form {
    display: grid;
    gap: 0.9rem;
    min-width: min(26rem, 80vw);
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
