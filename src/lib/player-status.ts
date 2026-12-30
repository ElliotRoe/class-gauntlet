/**
 * Where a student's device stands with the teacher's tab, and how that moves
 * as views arrive and connections drop. Kept apart from the PeerJS link so the
 * rules can be tested on their own.
 */
export type PlayerStatus =
  | 'idle'
  | 'connecting'
  /** In the game and live. */
  | 'playing'
  /** Was in the game; trying to get back to the teacher's tab. */
  | 'reconnecting'
  /** The Session has ended: the final view stays up, and a dropped connection is expected, not a fault. */
  | 'finished'
  | 'denied'
  | 'removed';

/** The status once a view in this phase arrives: an ENDED view settles the device, any other wakes it again. */
export function afterView(status: PlayerStatus, phase: string): PlayerStatus {
  if (phase === 'ENDED') return status === 'playing' || status === 'reconnecting' ? 'finished' : status;
  return status === 'finished' ? 'playing' : status;
}

/** The status once the connection to the teacher's tab drops: play that can resume starts reconnecting. */
export function afterDrop(status: PlayerStatus): PlayerStatus {
  return status === 'playing' || status === 'connecting' ? 'reconnecting' : status;
}
