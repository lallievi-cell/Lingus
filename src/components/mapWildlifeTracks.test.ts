import { describe, expect, it } from 'vitest';
import { createWildlifeTrackObserver, type WildlifeTrackSubject } from './mapWildlifeTracks';

const deer = (x: number, y = 10): WildlifeTrackSubject => ({ id: 'deer', kind: 'deer', x, y });
const openField = { visible: () => true, dry: () => true };

describe('wildlife tracks observe real travel', () => {
  it('places alternate impressions behind a watched animal and never advances during pause', () => {
    const observe = createWildlifeTrackObserver();
    expect(observe([deer(10)], 0, false, openField)).toEqual([]);
    const marks = observe([deer(15)], 0.5, false, openField);
    expect(marks.map((mark) => [mark.x, mark.y, mark.side, mark.bearing])).toEqual([
      [12.2, 10, 1, 0],
      [14.4, 10, -1, 0],
    ]);
    expect(observe([deer(16)], 0.5, true, openField)).toEqual(marks);
    expect(observe([deer(16)], 0.75, false, openField)).toEqual(marks);
  });

  it('keeps only recent impressions and starts a new observation after a gap or a snapshot jump', () => {
    const observe = createWildlifeTrackObserver();
    observe([deer(10)], 0, false, openField);
    for (let i = 1; i <= 30; i++) observe([deer(10 + i * 2.5)], i / 4, false, openField);
    expect(observe([deer(85)], 7.5, true, openField)).toHaveLength(10);
    expect(observe([deer(150)], 8, false, openField)).toEqual([]);
    expect(observe([deer(151)], 8.25, false, openField)).toEqual([]);
    expect(observe([deer(156)], 8.75, false, openField)).toHaveLength(2);
    expect(observe([deer(157)], 10, false, openField)).toEqual([]);
  });

  it('keeps tracks laid down between simulation ticks when pausing on that tick', () => {
    const observe = createWildlifeTrackObserver();
    observe([deer(10)], 0.5, false, openField);
    const marks = observe([deer(13)], 0.5, false, openField);
    expect(marks).toHaveLength(1);
    expect(observe([deer(14)], 0.5, true, openField)).toEqual(marks);
  });

  it('leaves fog and wet ground untouched and discards tracks as soon as the animal is hidden', () => {
    const observe = createWildlifeTrackObserver();
    const surface = {
      visible: ({ x }: { x: number }) => x <= 18 && (x < 12 || x > 13),
      dry: ({ x }: { x: number }) => x < 14 || x > 15,
    };
    observe([deer(10)], 0, false, surface);
    const marks = observe([deer(17)], 0.5, false, surface);
    expect(marks).toHaveLength(1);
    expect(marks[0].x).toBeCloseTo(16.6);
    expect(observe([deer(19)], 0.75, false, surface)).toEqual([]);
    expect(observe([deer(17)], 1, false, surface)).toEqual([]);
  });
});
