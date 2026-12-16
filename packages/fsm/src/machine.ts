export type TransitionTable<State extends string, Event extends string> = {
  readonly [S in State]: Readonly<Partial<Record<Event, State>>>;
};

export class InvalidTransitionError extends Error {
  constructor(
    readonly state: string,
    readonly event: string,
  ) {
    super(`Cannot apply "${event}" in state "${state}".`);
    this.name = "InvalidTransitionError";
  }
}

/** Stateless transition rules. Each caller owns its own current state. */
export function createMachine<State extends string, Event extends string>(
  initial: State,
  table: TransitionTable<State, Event>,
) {
  const rules = new Map<State, Map<Event, State>>();
  for (const state of Object.keys(table) as State[]) {
    const transitions = new Map<Event, State>();
    for (const event of Object.keys(table[state]) as Event[]) {
      const target = table[state][event];
      if (target === undefined || !Object.hasOwn(table, target)) {
        throw new TypeError(`Unknown target for ${state}.${event}: ${target}`);
      }
      transitions.set(event, target);
    }
    rules.set(state, transitions);
  }

  function outgoing(state: State) {
    const row = rules.get(state);
    if (!row) throw new TypeError(`Unknown state: ${state}`);
    return row;
  }
  outgoing(initial);

  return Object.freeze({
    initial,
    events: (state: State) => [...outgoing(state).keys()],
    isTerminal: (state: State) => outgoing(state).size === 0,
    can: (state: State, event: Event) => outgoing(state).has(event),
    transition(state: State, event: Event): State {
      const next = outgoing(state).get(event);
      if (next === undefined) throw new InvalidTransitionError(state, event);
      return next;
    },
  });
}
