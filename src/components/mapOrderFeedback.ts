import { orderAcknowledged } from '../game/commandAcknowledgement';
import type { CommandTrace } from '../game/engine';
import type { GameState } from '../game/types';
import { isWorldPointRevealed } from '../game/worldDimensions';

type Point = { x: number; y: number };

export type MapOrderFeedback = {
  unitIds: string[];
  destinations: Point[];
  time: number;
};

export const ORDER_FEEDBACK_DURATION = 1.8;

export function mapOrderFeedback(
  previous: GameState,
  next: GameState,
  trace: CommandTrace,
): MapOrderFeedback | null {
  if (!trace.assignedUnitIds.length || !orderAcknowledged(previous, next)) return null;
  const unitIds = [...new Set(trace.assignedUnitIds)];
  const destinations = new Map<string, Point>();
  for (const unit of next.units) {
    const { id, tx, ty } = unit;
    if (tx === undefined || ty === undefined || unit.boatId || !unitIds.includes(id)) continue;
    if (Math.hypot(tx - unit.x, ty - unit.y) < 1 || !isWorldPointRevealed(next, tx, ty)) continue;
    destinations.set(`${tx},${ty}`, { x: tx, y: ty });
  }
  return { unitIds, destinations: [...destinations.values()], time: next.time };
}

/** Engraved ground marks, sized in CSS pixels so the feedback reads at either zoom. */
export function drawOrderFeedback(
  ctx: CanvasRenderingContext2D,
  workers: Point[],
  destinations: Point[],
  elapsed: number,
  screen: number,
  reducedMotion = false,
) {
  const duration = ORDER_FEEDBACK_DURATION;
  if (elapsed < 0 || elapsed >= duration || (!workers.length && !destinations.length)) return;
  const fade = Math.min(1, (duration - elapsed) / 0.7);
  const spread = reducedMotion ? 0 : 5 * Math.max(0, 1 - elapsed / 0.24) ** 2;
  ctx.save();
  ctx.globalAlpha *= reducedMotion ? 1 : fade;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const stroke = (width: number) => {
    ctx.strokeStyle = '#252d26';
    ctx.lineWidth = width + 2;
    ctx.stroke();
    ctx.strokeStyle = '#ffd58a';
    ctx.lineWidth = width;
    ctx.stroke();
  };
  for (const worker of workers) {
    ctx.save();
    ctx.translate(worker.x, worker.y);
    ctx.scale(screen, screen);
    ctx.beginPath();
    ctx.moveTo(-8, -1);
    ctx.quadraticCurveTo(0, 7, 8, -1);
    stroke(2);
    ctx.restore();
  }
  for (const destination of destinations) {
    ctx.save();
    ctx.translate(destination.x, destination.y);
    ctx.scale(screen, screen);
    ctx.beginPath();
    ctx.ellipse(0, 0, 14 + spread, 8 + spread * 0.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#30292359';
    ctx.fill();
    ctx.beginPath();
    const rx = 14 + spread;
    const ry = 8 + spread * 0.55;
    for (let corner = 0; corner < 4; corner++) {
      const start = ((corner + 0.17) * Math.PI) / 2;
      ctx.moveTo(Math.cos(start) * rx, Math.sin(start) * ry);
      ctx.ellipse(0, 0, rx, ry, 0, start, ((corner + 0.83) * Math.PI) / 2);
    }
    stroke(1.6);

    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(6, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 0);
    ctx.closePath();
    ctx.fillStyle = '#ffe5b5';
    ctx.fill();
    ctx.strokeStyle = '#252d26';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
