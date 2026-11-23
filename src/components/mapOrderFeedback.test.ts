import { describe, expect, it } from 'vitest';
import { createGame, issueCommand } from '../game/engine';
import type { Target } from '../game/types';
import { mapOrderFeedback } from './mapOrderFeedback';

function camp() {
  const state = createGame(6842, 'guided');
  state.started = true;
  state.paused = true;
  state.time = 20;
  for (const unit of state.units) Object.assign(unit, state.home, { age: 6, hp: 100 });
  return state;
}

describe('map confirmation follows executed orders', () => {
  it('marks only the assigned adults and the real destination once', () => {
    const state = camp();
    state.units[0].age = 1;
    state.units[1].x += 40;
    const destination = { x: state.home.x + 12, y: state.home.y };
    const target: Target = { type: 'point', ...destination };
    const trace = { assignedUnitIds: [] };
    const next = issueCommand(state, ['S_01', 'V_01'], target, undefined, undefined, trace);

    expect(next.stats.commands).toBe(state.stats.commands + 1);
    expect(mapOrderFeedback(state, next, trace)).toEqual({
      unitIds: state.units.slice(2).map((unit) => unit.id),
      destinations: [destination],
      time: state.time,
    });
  });

  it('does not reveal coordinates of an unobserved destination', () => {
    const state = camp();
    const trace = { assignedUnitIds: [] };
    const target: Target = { type: 'point', x: state.home.x + 80, y: state.home.y };
    const next = issueCommand(state, ['S_01', 'V_01'], target, undefined, undefined, trace);

    expect(next.stats.commands).toBe(state.stats.commands + 1);
    expect(mapOrderFeedback(state, next, trace)?.destinations).toEqual([]);
  });

  it('adds no confirmation when nobody can accept the order', () => {
    const state = camp();
    state.units.forEach((unit) => (unit.age = 1));
    const trace = { assignedUnitIds: [] };
    const target: Target = { type: 'point', x: state.home.x + 12, y: state.home.y };
    const next = issueCommand(state, ['S_01', 'V_01'], target, undefined, undefined, trace);

    expect(next.stats.commands).toBe(state.stats.commands);
    expect(mapOrderFeedback(state, next, trace)).toBeNull();
  });
});
