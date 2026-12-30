<script lang="ts">
  // How a student types a Short Answer or a Number Answer on their phone.
  // A Short Answer gets a plain box (no autocorrect or capitals, Enter sends),
  // kept right under the question so both stay above the keyboard. A Number
  // Answer gets our own big number pad and never the phone's keyboard. Either
  // can be sent again to change it until the answers lock.
  import { formatNumber, parseNumber, TYPED_MAX } from '../game/answers';

  let {
    kind,
    sent = null,
    onsend,
    disabled = false,
    hint = '',
  }: {
    kind: 'short' | 'number';
    /** The answer the teacher's tab already has, if any. */
    sent?: string | null;
    onsend: (text: string) => void;
    disabled?: boolean;
    /** A line under the box, e.g. who the answer is for. */
    hint?: string;
  } = $props();

  // Starts from what was sent, so a student who comes back sees their answer.
  // svelte-ignore state_referenced_locally
  let text = $state(sent ?? '');
  let problem = $state('');
  let box = $state<HTMLInputElement | null>(null);

  const clean = $derived(text.replace(/\s+/g, ' ').trim());
  const changed = $derived(clean !== (sent ?? ''));
  const value = $derived(kind === 'number' ? parseNumber(text) : null);

  function send() {
    problem = '';
    if (!clean) {
      problem = kind === 'number' ? 'Tap in a number first.' : 'Type an answer first.';
      return;
    }
    if (kind === 'number' && value === null) {
      problem = 'That isn’t a number yet.';
      return;
    }
    onsend(clean);
    box?.blur();
  }

  // ── The number pad ──────────────────────────────────────────────────────
  const KEYS = ['7', '8', '9', 'del', '4', '5', '6', '−', '1', '2', '3', '/', '0', '.', 'send'] as const;
  type Key = (typeof KEYS)[number];

  function press(key: Key) {
    problem = '';
    if (key === 'send') return send();
    if (key === 'del') {
      text = text.slice(0, -1);
      return;
    }
    if (text.length >= 20) return;
    if (key === '−') {
      // A minus only goes at the front; pressed again it comes off.
      text = text.startsWith('−') ? text.slice(1) : `−${text}`;
      return;
    }
    if (key === '/' && (text.includes('/') || !/\d$/.test(text))) return;
    if (key === '.' && /\.\d*$/.test(text.split('/').at(-1) ?? '')) return;
    text += key;
  }

  /** A laptop's own keys work on the pad too. */
  function onkey(event: KeyboardEvent) {
    if (kind !== 'number' || disabled || event.metaKey || event.ctrlKey || event.altKey) return;
    const map: Record<string, Key> = { Backspace: 'del', Enter: 'send', '-': '−', '/': '/', '.': '.', ',': '.' };
    const key = /^\d$/.test(event.key) ? (event.key as Key) : map[event.key];
    if (!key) return;
    event.preventDefault();
    press(key);
  }

  const label = (key: Key) => (key === 'del' ? '⌫' : key === 'send' ? (sent ? 'Change' : 'Send') : key);
  const aria = (key: Key) =>
    key === 'del' ? 'Delete' : key === 'send' ? (sent ? 'Change my answer' : 'Send my answer') : key === '−' ? 'Minus' : key === '/' ? 'Fraction bar' : key === '.' ? 'Decimal point' : key;
</script>

<svelte:window onkeydown={onkey} />

{#if kind === 'short'}
  <form
    class="short"
    onsubmit={(event) => {
      event.preventDefault();
      send();
    }}
  >
    <input
      bind:this={box}
      bind:value={text}
      type="text"
      name="answer"
      aria-label="Your answer"
      placeholder="Type your answer"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="send"
      maxlength={TYPED_MAX}
      {disabled}
      onfocus={() => setTimeout(() => box?.scrollIntoView({ block: 'nearest' }), 300)}
    />
    <button class="send" type="submit" disabled={disabled || (!!sent && !changed)}>{sent ? (changed ? 'Change' : 'Sent ✓') : 'Send'}</button>
  </form>
{:else}
  <div class="number">
    <div class="display" class:empty={!text} role="textbox" aria-readonly="true" aria-label="Your number" tabindex="-1">
      <span class="typed">{text || 'Tap a number'}</span>
      {#if value !== null && text.includes('/')}<span class="equals">= {formatNumber(value)}</span>{/if}
    </div>
    <div class="keys">
      {#each KEYS as key (key)}
        <button
          type="button"
          class="key"
          class:act={key === 'send'}
          class:del={key === 'del'}
          aria-label={aria(key)}
          disabled={disabled || (key === 'send' && !!sent && !changed)}
          onclick={() => press(key)}>{label(key)}</button
        >
      {/each}
    </div>
  </div>
{/if}
{#if problem}<p class="problem" role="alert">{problem}</p>
{:else if sent}<p class="sent">Sent: <b>{sent}</b>. You can change it until time’s up.</p>
{:else if hint}<p class="sent">{hint}</p>{/if}

<style>
  .short {
    display: flex;
    gap: 0.5rem;
  }
  input {
    flex: 1;
    min-width: 0;
    font: inherit;
    font-size: 1.25rem;
    font-weight: 700;
    padding: 0.7rem 0.85rem;
    border-radius: 12px;
    border: 3px solid var(--paper);
    background: var(--paper);
    color: var(--ink);
  }
  input:focus {
    outline: none;
    border-color: var(--or);
  }
  .send {
    flex: none;
    font: inherit;
    font-weight: 800;
    font-size: 1.1rem;
    padding: 0 1.1rem;
    min-height: 3.2rem;
    border: none;
    border-radius: 12px;
    background: var(--or);
    color: var(--ink);
    box-shadow: inset 0 -4px 0 rgb(0 0 0 / 0.2);
    cursor: pointer;
  }
  .send:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .number {
    display: grid;
    gap: 0.5rem;
  }
  .display {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    min-height: 3.2rem;
    padding: 0.5rem 0.9rem;
    border-radius: 12px;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--display);
    font-size: 2rem;
    line-height: 1.1;
    overflow: hidden;
  }
  .display.empty .typed {
    font-family: var(--sans);
    font-size: 1.1rem;
    color: var(--ink-soft);
    opacity: 0.7;
    align-self: center;
  }
  .equals {
    font-size: 1.1rem;
    color: var(--ink-soft);
    white-space: nowrap;
  }
  .keys {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.45rem;
  }
  .key {
    min-height: 3.4rem;
    font: inherit;
    font-family: var(--display);
    font-size: 1.75rem;
    border: none;
    border-radius: 12px;
    background: rgb(255 250 243 / 0.92);
    color: var(--ink);
    box-shadow: inset 0 -4px 0 rgb(0 0 0 / 0.18);
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  .key:active {
    transform: translateY(2px);
    box-shadow: inset 0 -2px 0 rgb(0 0 0 / 0.18);
  }
  .key.del {
    background: rgb(0 0 0 / 0.28);
    color: var(--paper);
  }
  .key.act {
    grid-column: span 2;
    background: var(--or);
    font-family: var(--sans);
    font-weight: 800;
    font-size: 1.25rem;
  }
  .key:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .problem,
  .sent {
    margin: 0;
    font-size: 0.95rem;
    text-align: center;
    color: rgb(255 250 243 / 0.9);
  }
  .problem {
    font-weight: 800;
    color: var(--paper);
  }
</style>
