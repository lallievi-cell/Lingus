type Point = { x: number; y: number };
type Species = 'deer' | 'wolf' | 'alpha' | 'mammoth';
export type WildlifeTrackSubject = Point & { id: string; kind: Species };
type Track = Point & { kind: Species; bearing: number; time: number; side: number };
type Trail = { last: Point; time: number; distance: number; side: number; marks: Track[] };
type Surface = {
  visible: (point: Point) => boolean;
  dry: (point: Point) => boolean;
};

const spacing: Record<Species, number> = { deer: 2.2, wolf: 2, alpha: 2.6, mammoth: 3.4 };
const ageLimit = 12;
const limit = 10;

export function leavesWildlifeTracks<T extends { kind: string }>(
  animal: T,
): animal is T & { kind: Species } {
  return Object.hasOwn(spacing, animal.kind);
}

/** Store impressions only from consecutive visible positions of an animal being watched. */
export function createWildlifeTrackObserver() {
  const trails = new Map<string, Trail>();
  return (
    animals: readonly WildlifeTrackSubject[],
    time: number,
    paused: boolean,
    surface: Surface,
  ): Track[] => {
    const watched = animals.slice(0, 4);
    for (const id of trails.keys())
      if (!watched.some((animal) => animal.id === id)) trails.delete(id);
    const visible: Track[] = [];
    for (const animal of watched) {
      if (!surface.visible(animal)) {
        trails.delete(animal.id);
        continue;
      }
      let trail = trails.get(animal.id);
      if (!trail || time < trail.time || time - trail.time > 1.1) {
        trails.set(animal.id, { last: animal, time, distance: 0, side: 1, marks: [] });
        continue;
      }
      const dx = animal.x - trail.last.x;
      const dy = animal.y - trail.last.y;
      const length = Math.hypot(dx, dy);
      if (length > 9) {
        trails.delete(animal.id);
        continue;
      }
      if (!paused && length > 0.001) {
        const stride = spacing[animal.kind];
        const bearing = Math.atan2(dy * 1.6, dx * 2.4);
        for (let step = stride - trail.distance; step <= length; step += stride) {
          const fraction = step / length;
          const mark = {
            x: trail.last.x + dx * fraction,
            y: trail.last.y + dy * fraction,
            kind: animal.kind,
            bearing,
            time,
            side: trail.side,
          };
          if (surface.visible(mark) && surface.dry(mark)) trail.marks.push(mark);
          trail.side *= -1;
        }
        trail.distance = (trail.distance + length) % stride;
      }
      trail.last = animal;
      trail.time = time;
      trail.marks = trail.marks.filter((mark) => time - mark.time < ageLimit).slice(-limit);
      for (const mark of trail.marks) if (surface.visible(mark)) visible.push(mark);
    }
    return visible;
  };
}

const observers = new WeakMap<object, ReturnType<typeof createWildlifeTrackObserver>>();

export function drawWildlifeTracks(
  ctx: CanvasRenderingContext2D,
  map: object,
  animals: readonly WildlifeTrackSubject[],
  time: number,
  paused: boolean,
  surface: Surface,
  snow: boolean,
  reducedMotion = false,
) {
  let observe = observers.get(map);
  if (!observe && !animals.length) return;
  if (!observe) {
    observe = createWildlifeTrackObserver();
    observers.set(map, observe);
  }
  const impressions = observe(animals, time, paused, surface);
  if (!impressions.length) return;
  ctx.save();
  ctx.fillStyle = snow ? '#555a58' : '#3a3121';
  for (const mark of impressions) {
    ctx.save();
    ctx.translate(mark.x * 2.4, mark.y * 1.6);
    ctx.rotate(mark.bearing);
    ctx.translate(0, mark.side * 0.8);
    ctx.globalAlpha *= reducedMotion
      ? 0.52
      : 0.52 * Math.min(1, (ageLimit - (time - mark.time)) / 5);
    ctx.beginPath();
    if (mark.kind === 'deer') {
      ctx.ellipse(0, -0.42, 0.86, 0.32, -0.1, 0, Math.PI * 2);
      ctx.moveTo(0.85, 0.42);
      ctx.ellipse(0, 0.42, 0.86, 0.32, 0.1, 0, Math.PI * 2);
    } else if (mark.kind === 'mammoth') {
      ctx.ellipse(0, 0, 1.4, 1.04, 0, 0, Math.PI * 2);
    } else {
      ctx.ellipse(-0.28, 0, 0.68, 0.57, 0, 0, Math.PI * 2);
      for (const y of [-0.65, 0, 0.65]) {
        ctx.moveTo(1, y);
        ctx.ellipse(0.72, y, 0.29, 0.21, 0, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
