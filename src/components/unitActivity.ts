import type { GameState, Unit } from '../game/types';
import { visibleUnitEquipment } from '../game/unitEquipment';
import { resourceKnown } from './mapResourceLayout';
import type { UnitAnimationContext } from './unitAnimation';

/** Resolve activity once per simulation sample. Both renderers use the same
 * reach, equipment, vocabulary and event gates. */
export function unitActivity(state: GameState, actual: Unit) {
  const target =
    state.entities.find((e) => e.id === actual.targetId) ??
    state.buildings.find((b) => b.id === actual.jobBuildingId || b.id === actual.targetId) ??
    (actual.action === 'guarding'
      ? state.buildings.find(
          (b) =>
            b.kind === 'campfire' && b.hp > 0 && Math.hypot(b.x - actual.x, b.y - actual.y) <= 15,
        )
      : undefined) ??
    state.units.find((u) => u.id === actual.targetId) ??
    state.boats?.find((boat) => boat.id === actual.targetBoatId) ??
    (actual.tx !== undefined && actual.ty !== undefined
      ? { x: actual.tx, y: actual.ty }
      : undefined);

  const equipment = visibleUnitEquipment(state, actual);
  const carriedResource = actual.carry?.resource;
  const carryRecognized = carriedResource !== undefined && resourceKnown(state, carriedResource);
  const range = ['combat', 'hunting'].includes(actual.action)
    ? target && 'kind' in target && equipment.held === 'spear'
      ? 3
      : 1.5
    : actual.action === 'crafting' || actual.action === 'cooking'
      ? 0.1
      : actual.jobBuildingId
        ? 3
        : 3.7;
  const cyclicWork = [
    'gathering',
    'crafting',
    'cooking',
    'building',
    'boatbuilding',
    'planting',
    'eating',
    'domesticating',
    'hunting',
    'combat',
  ].includes(actual.action);
  const workedRecently = Object.entries(actual.lastEventAt ?? {}).some(
    ([key, at]) =>
      key.startsWith('WORK:') && at >= (actual.lastOrderAt ?? 0) && state.time - at < 2,
  );
  const ready =
    (!target || Math.hypot(target.x - actual.x, target.y - actual.y) <= range + 0.01) &&
    (!cyclicWork || actual.progress > 0 || workedRecently) &&
    (!['combat', 'hunting'].includes(actual.action) ||
      !target ||
      !('hp' in target) ||
      target.hp > 0);
  const recentEvent =
    state.time - (actual.lastEventAt?.DELIVERY ?? -Infinity) < 0.6
      ? 'deposit'
      : state.time - (actual.lastEventAt?.MEAL ?? -Infinity) < 0.8
        ? 'meal'
        : undefined;

  const context: UnitAnimationContext = {
    targetKind: target && 'kind' in target ? target.kind : undefined,
    target,
    ready,
    equipment,
    wideCarry: carryRecognized && (carriedResource === 'wood' || carriedResource === 'spear'),
    recentEvent,
  };
  return { context, target, ready, equipment, carryRecognized };
}
