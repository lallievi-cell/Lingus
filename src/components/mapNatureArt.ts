import type { MapEntity } from '../game/types';
import {
  observeAnimalAnimation,
  type AnimalAnimationContext,
  type AnimalHitPart,
  type AnimalPose,
} from './animalAnimation';
import { drawNaturalAtlas } from './mapNaturalAtlas';

/** Illustrated natural objects. Coordinates are local to the real ground anchor. */
type Point = [number, number];
type Random = () => number;
type Bounds = [number, number, number, number];
type Sprite = { canvas: HTMLCanvasElement; bounds: Bounds };
const sprites = new Map<string, Sprite>();
// A revealed world can show all eight variants of both live/exhausted resources
// and living/dead animals at once. Keep that working set resident, while older
// seasonal artwork is still evicted instead of accumulating across games.
const MAX_SPRITES = 128;
const PIXELS = 3;

function seedOf(value: string) {
  let seed = 2166136261;
  for (let i = 0; i < value.length; i++) seed = Math.imul(seed ^ value.charCodeAt(i), 16777619);
  return seed >>> 0;
}
function randomFrom(seed: number): Random {
  let value = seed;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
function polygon(ctx: CanvasRenderingContext2D, points: Point[], fill: string | CanvasGradient) {
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function ellipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | CanvasGradient,
  angle = 0,
) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}
function stroke(ctx: CanvasRenderingContext2D, points: Point[], color: string, width: number) {
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}
function shade(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  opacity = 0.2,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const paint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  paint.addColorStop(0, `rgba(34, 43, 28, ${opacity})`);
  paint.addColorStop(0.55, `rgba(39, 48, 31, ${opacity * 0.55})`);
  paint.addColorStop(1, 'rgba(39, 48, 31, 0)');
  ellipse(ctx, 0, 0, 1, 1, paint);
  ctx.restore();
}
function cache(key: string, bounds: Bounds, paint: (ctx: CanvasRenderingContext2D) => void) {
  let sprite = sprites.get(key);
  if (!sprite) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(bounds[2] * PIXELS);
    canvas.height = Math.ceil(bounds[3] * PIXELS);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(PIXELS, PIXELS);
    ctx.translate(-bounds[0], -bounds[1]);
    paint(ctx);
    sprite = { canvas, bounds };
    if (sprites.size >= MAX_SPRITES) sprites.delete(sprites.keys().next().value!);
  } else sprites.delete(key);
  sprites.set(key, sprite);
  return sprite;
}
function show(ctx: CanvasRenderingContext2D, sprite: Sprite) {
  ctx.drawImage(sprite.canvas, ...sprite.bounds);
}

/** A scalloped brush silhouette, rather than a stack of regular circles. */
function foliage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  random: Random,
  colors: string[],
) {
  const points: Point[] = [];
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const radius = 0.83 + random() * 0.27;
    points.push([x + Math.cos(angle) * rx * radius, y + Math.sin(angle) * ry * radius]);
  }
  const gradient = ctx.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
  gradient.addColorStop(0, colors[2]);
  gradient.addColorStop(0.48, colors[1]);
  gradient.addColorStop(1, colors[0]);
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const point = points[i],
      next = points[(i + 1) % points.length];
    if (!i) ctx.moveTo((point[0] + points.at(-1)![0]) / 2, (point[1] + points.at(-1)![1]) / 2);
    ctx.quadraticCurveTo(point[0], point[1], (point[0] + next[0]) / 2, (point[1] + next[1]) / 2);
  }
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();
  for (let i = 0; i < 16; i++) {
    const angle = random() * Math.PI * 2,
      radius = Math.sqrt(random()) * 0.82;
    const px = x + Math.cos(angle) * radius * rx,
      py = y + Math.sin(angle) * radius * ry;
    ellipse(
      ctx,
      px,
      py,
      0.7 + random() * 1.3,
      0.35 + random() * 0.6,
      colors[1 + (i % 2)],
      random() * 1.4 - 0.7,
    );
  }
}

function paintTree(
  ctx: CanvasRenderingContext2D,
  variant: number,
  season: number,
  unknown: boolean,
  exhausted: boolean,
) {
  const random = randomFrom(variant * 281 + 1827);
  const winter = season === 3,
    autumn = season === 2;
  const bark = unknown ? '#7c8077' : variant % 3 === 1 ? '#b8b59a' : '#766348';
  shade(ctx, 7, 3, 31, 10, 0.17);
  if (exhausted) {
    polygon(
      ctx,
      [
        [-8, 0],
        [-7, -11],
        [5, -13],
        [9, -2],
        [6, 2],
      ],
      bark,
    );
    ellipse(ctx, 0, -11.5, 7, 2.8, unknown ? '#bec0b2' : '#c8ad76', -0.07);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(-0.7, -11.5, 2 + i * 1.6, 0.7 + i * 0.45, -0.07, 0, Math.PI * 2);
      ctx.strokeStyle = unknown ? '#8d9487' : '#9f875e';
      ctx.lineWidth = 0.35;
      ctx.stroke();
    }
    stroke(
      ctx,
      [
        [-5, -8],
        [-5.5, -1],
      ],
      '#514d3c88',
      0.7,
    );
    stroke(
      ctx,
      [
        [3, -9],
        [5, -1],
      ],
      '#514d3c88',
      0.6,
    );
    for (let i = 0; i < 8; i++) {
      const angle = random() * Math.PI * 2;
      polygon(
        ctx,
        [
          [Math.cos(angle) * 10, Math.sin(angle) * 3],
          [Math.cos(angle) * 16 + 2, Math.sin(angle) * 5],
          [Math.cos(angle) * 13 - 2, Math.sin(angle) * 5 + 1],
        ],
        unknown ? '#acafa0' : '#b89d6b',
      );
    }
    return;
  }
  polygon(
    ctx,
    [
      [-7, 1],
      [-3, -9],
      [-2, -32],
      [1, -42],
      [4, -27],
      [3, -8],
      [9, 2],
      [3, 0],
      [0, -6],
      [-2, 1],
    ],
    bark,
  );
  stroke(
    ctx,
    [
      [-2, -3],
      [-0.5, -25],
      [1, -39],
    ],
    unknown ? '#b5b7a9' : '#c1b18a',
    1.2,
  );
  stroke(
    ctx,
    [
      [1, -19],
      [-9, -28],
      [-15, -32],
    ],
    unknown ? '#6b7169' : '#655d43',
    1.8,
  );
  stroke(
    ctx,
    [
      [2, -25],
      [12, -33],
      [17, -40],
    ],
    unknown ? '#6b7169' : '#655d43',
    1.5,
  );
  for (let i = 0; i < 9; i++) {
    const y = -3 - random() * 31;
    stroke(
      ctx,
      [
        [-1.5, y],
        [2.2, y - 0.9],
      ],
      unknown ? '#5d645e88' : '#544b3c88',
      0.6,
    );
  }
  const colors = unknown
    ? ['#606d67', '#8c9990', '#bac2b1']
    : winter
      ? ['#506b5b', '#778d76', '#bac5a6']
      : autumn
        ? ['#6b663b', '#a18d42', '#c5b472']
        : ['#35583e', '#5d7c46', '#9bb16e'];
  if (variant % 4 === 0) {
    // Individual boughs break up the conifer's outline and expose its trunk.
    for (let tier = 0; tier < 7; tier++) {
      const y = -62 + tier * 6.6,
        width = 4 + tier * 3;
      const points: Point[] = [[0, y - 8]];
      for (let side = -1; side <= 1; side += 2) {
        for (let index = 0; index < 6; index++) {
          const fraction = index / 5;
          points.push([side * width * fraction, y + fraction * 6 + random() * 2]);
        }
        points.push([side * width * 0.5, y + 5], [side * width * 0.2, y + 2]);
      }
      polygon(ctx, points, colors[tier % 2]);
      stroke(
        ctx,
        [
          [-width * 0.7, y + 4],
          [-2, y - 1],
          [width * 0.55, y + 3],
        ],
        colors[2] + 'b0',
        0.8,
      );
      for (let i = 0; i < 11; i++) {
        const px = (random() - 0.5) * width * 1.6;
        stroke(
          ctx,
          [
            [px, y + 1 + Math.abs(px) * 0.2],
            [px + (random() - 0.5) * 3, y + 3.8 + Math.abs(px) * 0.2],
          ],
          colors[i % 3],
          0.6,
        );
      }
    }
  } else {
    const crowns = [
      [-12, -36, 14, 13],
      [13, -39, 15, 14],
      [-17, -47, 13, 12],
      [5, -54, 17, 13],
      [-8, -59, 14, 12],
      [18, -52, 12, 12],
    ];
    for (const [x, y, rx, ry] of crowns) foliage(ctx, x + random() * 3, y, rx, ry, random, colors);
    stroke(
      ctx,
      [
        [-6, -33],
        [-11, -42],
      ],
      colors[0] + '99',
      0.8,
    );
    stroke(
      ctx,
      [
        [9, -37],
        [14, -44],
      ],
      colors[0] + '99',
      0.7,
    );
  }
  if (winter) {
    for (let i = 0; i < 14; i++)
      ellipse(
        ctx,
        (random() - 0.5) * 38,
        -33 - random() * 29,
        1.8 + random() * 3.2,
        0.6 + random(),
        '#e2e5ccac',
        -0.15,
      );
  }
  for (let i = 0; i < 7; i++) {
    const x = (random() - 0.5) * 17;
    stroke(
      ctx,
      [
        [x, 2],
        [x + random() * 2 - 1, -2 - random() * 3],
      ],
      unknown ? '#909b7b99' : '#71825099',
      0.6,
    );
  }
}

function paintBerries(
  ctx: CanvasRenderingContext2D,
  variant: number,
  season: number,
  exhausted: boolean,
) {
  const random = randomFrom(5783 + variant * 375);
  const colors =
    season === 3
      ? ['#60705d', '#82917a', '#a8b099']
      : season === 2
        ? ['#4d633b', '#77834a', '#a0aa67']
        : ['#36593b', '#5a7943', '#8fa35f'];
  shade(ctx, 5, 3, 29, 9, 0.2);
  for (let i = 0; i < 7; i++) {
    const x = (random() - 0.5) * 32;
    stroke(
      ctx,
      [
        [0, 0],
        [x * 0.4, -11],
        [x, -21 - random() * 6],
      ],
      '#6a6342',
      0.8 + random() * 0.4,
    );
  }
  for (const [x, y, rx, ry] of [
    [-13, -11, 12, 10],
    [12, -14, 12, 11],
    [0, -22, 13, 12],
    [-3, -6, 15, 8],
  ])
    foliage(ctx, x, y, rx, ry, random, colors);
  if (!exhausted && season !== 3) {
    for (let i = 0; i < 17; i++) {
      const x = (random() - 0.5) * 35,
        y = -7 - random() * 23;
      ellipse(ctx, x + 0.4, y + 0.7, 1.6, 1.55, '#482d25cc');
      ellipse(ctx, x, y, 1.35, 1.5, i % 3 ? '#9d493a' : '#be6550', -0.16);
      ellipse(ctx, x - 0.35, y - 0.55, 0.37, 0.4, '#e7aa76b0');
      stroke(
        ctx,
        [
          [x - 0.7, y - 1.2],
          [x + 0.6, y - 1.5],
        ],
        '#4c6837',
        0.5,
      );
    }
  }
  if (season === 3)
    for (let i = 0; i < 9; i++)
      ellipse(ctx, (random() - 0.5) * 33, -12 - random() * 18, 2.4, 0.8, '#dfe3cd99', -0.1);
}

function paintRock(
  ctx: CanvasRenderingContext2D,
  variant: number,
  unknown: boolean,
  ore: boolean,
  exhausted: boolean,
) {
  const random = randomFrom(8933 + variant * 119);
  shade(ctx, 5, 4, 38, 10, 0.22);
  const colors = unknown
    ? ['#697571', '#8a9690', '#b2bbb0', '#d4d7c4']
    : ['#64766d', '#89968a', '#b4ba9e', '#d5d4b7'];
  if (exhausted) {
    for (let i = 0; i < 6; i++) {
      const x = (random() - 0.5) * 38,
        y = random() * 7 - 4;
      polygon(
        ctx,
        [
          [x - 5, y],
          [x - 2, y - 5],
          [x + 4, y - 3],
          [x + 6, y + 2],
          [x, y + 3],
        ],
        colors[i % 3],
      );
      stroke(
        ctx,
        [
          [x - 3, y - 1],
          [x - 1, y - 3],
          [x + 3, y - 2],
        ],
        colors[3],
        0.6,
      );
    }
    return;
  }
  const peak = -28 - (variant % 3) * 3;
  const body = ctx.createLinearGradient(-22, -31, 19, 8);
  body.addColorStop(0, colors[2]);
  body.addColorStop(0.4, colors[1]);
  body.addColorStop(1, colors[0]);
  polygon(
    ctx,
    [
      [-31, 1],
      [-28, -9],
      [-20, -14],
      [-14, peak + 7],
      [-4, peak + 5],
      [4, peak],
      [15, peak + 7],
      [24, -11],
      [28, -8],
      [31, 4],
      [21, 9],
      [-11, 8],
    ],
    body,
  );
  polygon(
    ctx,
    [
      [-27, -9],
      [-14, peak + 7],
      [-4, peak + 5],
      [4, peak],
      [15, peak + 7],
      [8, -13],
      [-7, -9],
    ],
    colors[2],
  );
  polygon(
    ctx,
    [
      [8, -13],
      [15, peak + 7],
      [24, -11],
      [28, -8],
      [31, 4],
      [16, 5],
    ],
    colors[0],
  );
  polygon(
    ctx,
    [
      [-30, 1],
      [-20, -3],
      [-10, 3],
      [-11, 8],
      [-28, 5],
    ],
    colors[0] + '99',
  );
  stroke(
    ctx,
    [
      [-25, -9],
      [-14, peak + 8],
      [-4, peak + 6],
      [4, peak + 1],
      [14, peak + 8],
    ],
    colors[3],
    0.8,
  );
  stroke(
    ctx,
    [
      [7, -13],
      [3, -4],
      [7, 5],
    ],
    '#45574f99',
    0.9,
  );
  stroke(
    ctx,
    [
      [-11, -11],
      [-14, -4],
      [-10, 4],
    ],
    '#52615899',
    0.7,
  );
  stroke(
    ctx,
    [
      [16, -16],
      [23, -10],
      [25, -2],
    ],
    '#bac0a590',
    0.7,
  );
  for (let i = 0; i < 35; i++) {
    const x = (random() - 0.5) * 43,
      y = -2 - random() * 16;
    ellipse(
      ctx,
      x,
      y,
      0.25 + random() * 0.5,
      0.2 + random() * 0.4,
      i % 2 ? '#dae0c355' : '#42594d44',
    );
  }
  for (let i = 0; i < 6; i++) {
    const x = (random() - 0.5) * 33;
    stroke(
      ctx,
      [
        [x, -6],
        [x + 4, -8],
      ],
      '#c6cbae77',
      0.45,
    );
  }
  if (ore) {
    stroke(
      ctx,
      [
        [-20, -6],
        [-11, -12],
        [-5, -8],
        [6, -17],
        [13, -12],
      ],
      '#395f52',
      2.5,
    );
    stroke(
      ctx,
      [
        [-20, -6],
        [-11, -12],
        [-5, -8],
        [6, -17],
        [13, -12],
      ],
      '#7ba18a',
      1.15,
    );
    stroke(
      ctx,
      [
        [2, -8],
        [8, 0],
        [17, 3],
      ],
      '#b3ab6e',
      1.3,
    );
    for (let i = 0; i < 8; i++)
      ellipse(ctx, random() * 24 - 10, -4 - random() * 11, 0.6, 0.4, '#d6c58fa0', -0.5);
  } else {
    ellipse(ctx, -17, -5, 4, 1.7, '#7d8d5666', -0.1);
    ellipse(ctx, 12, 4, 3, 1.2, '#7d8d5644');
  }
}

type AnimalForm = 'deer' | 'wolf' | 'mammoth';
type Coat = { sun: string; middle: string; shade: string; outline: string; cream: string };
type FurSculpture = {
  silhouette: string;
  planes: readonly (readonly [path: string, fill: 'sun' | 'shade' | 'cream', alpha: number])[];
  brush: Bounds;
  sweep: number;
};

const deerCoats: readonly Coat[] = [
  { sun: '#e1b580', middle: '#a16f4e', shade: '#573923', outline: '#493528', cream: '#f3dbab' },
  { sun: '#c9b497', middle: '#8f765f', shade: '#514036', outline: '#4b3c32', cream: '#f1dfbf' },
];
const wolfCoats: readonly Coat[] = [
  { sun: '#bfb9a1', middle: '#77786d', shade: '#404943', outline: '#303730', cream: '#e1d5b8' },
  { sun: '#e0dacc', middle: '#858982', shade: '#454b47', outline: '#333b37', cream: '#eee3ce' },
  { sun: '#acac96', middle: '#515750', shade: '#343d37', outline: '#29322d', cream: '#d1c9af' },
  { sun: '#c4c3b4', middle: '#626862', shade: '#363e3b', outline: '#2e3532', cream: '#e4dac3' },
];
const mammothCoats: readonly Coat[] = [
  { sun: '#c29767', middle: '#8c664d', shade: '#523f34', outline: '#41352d', cream: '#d4ad78' },
  { sun: '#c9aa84', middle: '#8e7258', shade: '#554737', outline: '#453a31', cream: '#dbbe92' },
];

const animalTorso: Record<AnimalForm, FurSculpture> = {
  deer: {
    silhouette:
      'M-25 -21 C-25 -28 -19 -31 -13 -29 C-5 -26 1 -26 8 -29 ' +
      'C16 -32 22 -28 21 -21 C21 -15 16 -10 10 -10 ' +
      'C4 -11 -1 -15 -8 -14 C-14 -13 -17 -10 -21 -12 Q-26 -15 -25 -21 Z',
    planes: [
      ['M-26 -20 Q-25 -30 -18 -30 L-13 -26 Q-17 -23 -16 -17 L-20 -11 Z', 'cream', 0.79],
      ['M-23 -23 Q-17 -31 -12 -29 Q-4 -25 7 -27 L9 -23 Q-4 -21 -14 -25 Z', 'sun', 0.76],
      ['M-18 -14 Q-10 -19 2 -17 Q9 -14 15 -17 L10 -9 Q2 -13 -6 -13 Z', 'cream', 0.69],
      ['M5 -18 Q12 -26 20 -24 L22 -16 L10 -9 Q8 -13 5 -18 Z', 'shade', 0.46],
      ['M9 -23 Q15 -31 21 -23 Q17 -20 14 -16 Q10 -16 9 -23 Z', 'sun', 0.55],
    ],
    brush: [-25, -31, 46, 22],
    sweep: 0.48,
  },
  wolf: {
    silhouette:
      'M-28 -20 C-29 -27 -23 -31 -16 -30 C-8 -26 0 -26 7 -30 ' +
      'L12 -34 L14 -31 L19 -34 L21 -31 Q27 -29 25 -22 ' +
      'L25 -16 L22 -17 L20 -11 L16 -12 L13 -9 Q7 -11 3 -13 ' +
      'Q-5 -14 -12 -16 Q-23 -10 -27 -16 Z',
    planes: [
      [
        'M-28 -25 Q-21 -30 -15 -28 Q-4 -26 9 -29 L17 -33 L19 -29 Q14 -23 6 -22 L-10 -24 L-20 -22 Z',
        'shade',
        0.83,
      ],
      ['M-29 -18 Q-24 -25 -18 -24 Q-11 -21 -18 -15 L-24 -13 Z', 'sun', 0.81],
      [
        'M-19 -19 L-13 -20 L-5 -19 L-3 -17 L5 -18 L9 -17 L14 -20 L16 -13 L11 -9 L-1 -14 L-13 -15 Z',
        'cream',
        0.69,
      ],
      [
        'M9 -22 Q16 -33 22 -28 L26 -22 L21 -19 L20 -16 L16 -17 L14 -13 L12 -17 L7 -17 Z',
        'cream',
        0.59,
      ],
    ],
    brush: [-28, -34, 54, 25],
    sweep: -0.42,
  },
  mammoth: {
    silhouette:
      'M-34 -18 C-38 -32 -30 -44 -20 -46 C-12 -47 -8 -51 -1 -54 ' +
      'C10 -61 25 -55 29 -44 Q41 -44 39 -32 Q37 -21 28 -19 ' +
      'L24 -8 L20 -12 L15 -6 L9 -10 L3 -7 L-1 -11 L-9 -8 L-13 -12 ' +
      'C-23 -10 -31 -12 -34 -18 Z',
    planes: [
      ['M-36 -25 Q-29 -44 -21 -45 Q-11 -45 -1 -51 Q-7 -41 -14 -32 Q-24 -29 -28 -21 Z', 'sun', 0.71],
      [
        'M-21 -21 Q-11 -29 -7 -43 Q2 -62 15 -53 Q22 -47 24 -40 Q11 -41 7 -26 Q-4 -18 -8 -13 Z',
        'sun',
        0.69,
      ],
      ['M21 -42 Q29 -48 38 -41 L40 -32 Q36 -20 26 -20 Q22 -23 21 -42 Z', 'shade', 0.59],
      [
        'M-31 -21 Q-19 -19 -9 -24 L-2 -21 L5 -25 L13 -22 L20 -28 L25 -24 L31 -20 L24 -6 L-21 -8 Z',
        'shade',
        0.68,
      ],
    ],
    brush: [-35, -56, 74, 50],
    sweep: 0.22,
  },
};

function furSculpture(
  ctx: CanvasRenderingContext2D,
  art: FurSculpture,
  coat: Coat,
  grain: number,
  textureLength = 2.6,
) {
  const [x, y, width, height] = art.brush;
  const outline = new Path2D(art.silhouette);
  const pigment = ctx.createLinearGradient(x + width * 0.22, y, x + width * 0.72, y + height);
  pigment.addColorStop(0, coat.sun);
  pigment.addColorStop(0.46, coat.middle);
  pigment.addColorStop(1, coat.shade);
  ctx.fillStyle = pigment;
  ctx.fill(outline);
  ctx.save();
  ctx.clip(outline);
  for (const [shape, color, alpha] of art.planes) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = coat[color];
    ctx.fill(new Path2D(shape));
  }
  const random = randomFrom(grain);
  const strands = Math.floor(width * height * 0.12);
  for (let index = 0; index < strands; index++) {
    const sx = x + random() * width;
    const sy = y + random() * height;
    const length = textureLength * (0.3 + random());
    const light = random();
    ctx.globalAlpha = 0.1 + random() * 0.24;
    stroke(
      ctx,
      [
        [sx, sy],
        [sx + (art.sweep + (random() - 0.5) * 0.55) * length, sy + length],
      ],
      light < 0.44 ? coat.shade : light > 0.78 ? coat.cream : coat.sun,
      0.35 + random() * 0.75,
    );
  }
  ctx.restore();
  ctx.strokeStyle = coat.outline;
  ctx.lineWidth = 0.9;
  ctx.lineJoin = 'round';
  ctx.stroke(outline);
}

const deerNeck: FurSculpture = {
  silhouette:
    'M-8 7 Q-2 1 0 -10 Q2 -17 7 -23 Q10 -27 14 -26 ' +
    'Q20 -26 23 -23 L29 -20 Q33 -20 32 -17 Q31 -14 25 -14 ' +
    'L20 -16 L16 -18 Q13 -14 13 -10 Q11 2 6 8 Q0 11 -8 7 Z',
  planes: [
    ['M1 7 Q7 1 8 -9 Q10 -18 15 -22 L17 -19 Q14 -16 13 -11 Q12 0 7 7 Z', 'cream', 0.76],
    ['M15 -22 Q21 -27 26 -21 L31 -19 L31 -16 L23 -16 L18 -19 Z', 'cream', 0.71],
    ['M-3 3 Q3 -6 4 -12 Q7 -20 15 -23 L14 -20 Q9 -15 8 -9 L3 4 Z', 'sun', 0.84],
  ],
  brush: [-8, -27, 40, 37],
  sweep: -0.5,
};

function deerHead(ctx: CanvasRenderingContext2D, coat: Coat, variant: number, antlers: boolean) {
  // The far ear and second antler sit in the darker plane behind the brow.
  ctx.save();
  ctx.rotate(-0.07);
  polygon(
    ctx,
    [
      [15, -22],
      [15, -32],
      [20, -36],
      [22, -31],
      [20, -24],
    ],
    coat.shade,
  );
  if (antlers) {
    stroke(
      ctx,
      [
        [16, -24],
        [17, -34],
        [22, -41],
        [22, -46],
      ],
      '#715a42',
      1.7,
    );
    stroke(
      ctx,
      [
        [18, -35],
        [13, -40],
        [12, -44],
      ],
      '#715a42',
      1.15,
    );
    stroke(
      ctx,
      [
        [22, -41],
        [27, -45],
      ],
      '#715a42',
      1.06,
    );
  }
  ctx.restore();
  furSculpture(ctx, deerNeck, coat, 1571 + variant * 212, 1.8);
  polygon(
    ctx,
    [
      [12, -24],
      [5, -26],
      [1, -33],
      [5, -33],
      [11, -30],
      [16, -25],
    ],
    coat.sun,
  );
  polygon(
    ctx,
    [
      [13, -25],
      [6, -27],
      [4, -31],
      [8, -29],
    ],
    coat.shade,
  );
  if (antlers) {
    stroke(
      ctx,
      [
        [11, -24],
        [7, -33],
        [7, -39],
        [3, -48],
      ],
      '#594731',
      2.4,
    );
    stroke(
      ctx,
      [
        [7, -34],
        [1, -37],
        [-2, -43],
      ],
      '#6c593e',
      1.8,
    );
    stroke(
      ctx,
      [
        [7, -39],
        [13, -43],
        [14, -48],
      ],
      '#6c593e',
      1.46,
    );
    stroke(
      ctx,
      [
        [6, -43],
        [2, -44],
        [-1, -47],
      ],
      '#927c56',
      0.98,
    );
    stroke(
      ctx,
      [
        [8, -33],
        [8.5, -38],
        [5.3, -45],
      ],
      '#c2a97d',
      0.7,
    );
  }
  ellipse(ctx, 30.5, -18.7, 1.75, 1.48, coat.outline, 0.15);
  ellipse(ctx, 20.3, -22.15, 1.56, 1.04, '#393226', 0.05);
  ellipse(ctx, 20.5, -22.6, 0.44, 0.36, '#eddab3');
  stroke(
    ctx,
    [
      [24.5, -16.8],
      [29.2, -16.5],
    ],
    coat.shade,
    0.72,
  );
}

const wolfMask: FurSculpture = {
  silhouette:
    'M-11 -3 Q-8 -12 -2 -13 Q3 -14 7 -10 L12 -6 Q16 -5 21 -2 ' +
    'L23 -0.2 L22 2 Q18 4 12 3 L8 6 L5 5 L2 8 L-1 6 L-4 7 Q-10 3 -11 -3 Z',
  planes: [
    ['M-10 -4 Q-8 -13 0 -13 Q5 -13 9 -8 L14 -5 L10 -3 L5 -4 L2 -7 L-4 -5 Z', 'shade', 0.83],
    [
      'M-6 0 L0 -5 L4 -2 L9 -2 L11 0 L15 -0.8 L22 0.5 L18 2.5 L11 3 L7 5 L5 4 L2 7 L-1 4 L-4 5 Z',
      'cream',
      0.77,
    ],
    ['M-6 -7 Q-4 -12 0 -12 L5 -10 L8 -7 L4 -7 Q0 -8 -3 -6 Z', 'sun', 0.69],
  ],
  brush: [-11, -14, 35, 22],
  sweep: -0.65,
};

function wolfHead(ctx: CanvasRenderingContext2D, coat: Coat) {
  polygon(
    ctx,
    [
      [3, -10],
      [5, -20],
      [8, -22],
      [11, -15],
      [10, -9],
    ],
    coat.shade,
  );
  furSculpture(ctx, wolfMask, coat, 7067, 1.7);
  polygon(
    ctx,
    [
      [-4, -9],
      [-6, -21],
      [-4, -23],
      [3, -18],
      [7, -11],
    ],
    coat.outline,
  );
  polygon(
    ctx,
    [
      [-2, -11],
      [-4, -20],
      [1, -16],
      [3, -12],
    ],
    '#ab9477',
  );
  stroke(
    ctx,
    [
      [-4, -21],
      [-1, -19],
      [3, -14],
    ],
    coat.sun,
    0.75,
  );
  ellipse(ctx, 22, -0.5, 2.05, 1.56, '#282c26', 0.25);
  stroke(
    ctx,
    [
      [17, 1.2],
      [21, 0.9],
    ],
    coat.shade,
    0.95,
  );
  stroke(
    ctx,
    [
      [6.2, -6.6],
      [9.2, -5.32],
    ],
    '#282b26',
    1.35,
  );
  ellipse(ctx, 7.9, -5.8, 0.64, 0.45, '#cca464');
}

function wolfJaw(ctx: CanvasRenderingContext2D, coat: Coat, bite: number) {
  ctx.save();
  ctx.translate(7, 1.5);
  ctx.rotate(bite * 0.43);
  polygon(
    ctx,
    [
      [-0.8, -2],
      [15, -2],
      [13.5, 1.5],
      [5, 4.2],
      [-0.5, 2.5],
    ],
    coat.shade,
  );
  stroke(
    ctx,
    [
      [2, 3.05],
      [7, 3.05],
      [13.5, 0.98],
    ],
    coat.cream,
    1.1,
  );
  if (bite > 0.35)
    polygon(
      ctx,
      [
        [10.5, -1.2],
        [13.1, -1.6],
        [11.5, 1.5],
      ],
      '#eee0c4',
    );
  ctx.restore();
}

const mammothMask: FurSculpture = {
  silhouette:
    'M-17 -6 Q-15 -16 -9 -17 Q3 -19 9 -13 Q15 -8 13 0 ' +
    'Q12 7 7 10 L2 13 L-1 9 L-6 10 L-9 6 L-13 7 Q-18 2 -17 -6 Z',
  planes: [
    ['M-12 4 Q-16 -3 -12 -11 Q-9 -16 1 -16 Q0 -10 -4 -6 Q-5 1 -8 5 Z', 'shade', 0.72],
    ['M-9 -9 Q-4 -17 4 -15 Q10 -13 11 -6 Q5 -11 2 -6 L-1 -1 L-5 -2 Z', 'sun', 0.73],
    ['M1 -4 Q4 -8 11 -8 L15 -4 L13 4 Q8 1 3 4 Z', 'cream', 0.34],
  ],
  brush: [-17, -18, 31, 30],
  sweep: 0.32,
};

function mammothHead(ctx: CanvasRenderingContext2D, coat: Coat) {
  furSculpture(ctx, mammothMask, coat, 531, 4);
  stroke(
    ctx,
    [
      [-12, -9],
      [-7, -11],
      [-5, -8],
      [-7, 0],
      [-12, 4],
    ],
    coat.sun,
    0.9,
  );
  ellipse(ctx, 8.6, -5.4, 1.55, 1.03, '#32271e', -0.11);
  ellipse(ctx, 8.9, -5.62, 0.42, 0.34, '#ecdbaf');
}

function mammothTrunk(ctx: CanvasRenderingContext2D, coat: Coat, curl: number) {
  const tipX = 22 + curl * 3.7;
  const tipY = 29 - curl * 10;
  const trunk = (offset: number) => {
    ctx.beginPath();
    ctx.moveTo(9 + offset, -1);
    ctx.bezierCurveTo(15 + offset, 7, 8 + offset, 20 - curl * 4, 13 + offset, 27 - curl * 7);
    ctx.bezierCurveTo(17 + offset, 34 - curl * 6, tipX + offset, tipY + 4, tipX + offset, tipY);
  };
  trunk(0);
  ctx.strokeStyle = coat.outline;
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = coat.middle;
  ctx.lineWidth = 6.2;
  ctx.stroke();
  trunk(-1.3);
  ctx.strokeStyle = coat.sun;
  ctx.lineWidth = 1.15;
  ctx.stroke();
}

function mammothTusks(ctx: CanvasRenderingContext2D) {
  const ivory = new Path2D(
    'M7 5 Q20 19 29 10 Q36 3 34 -3 Q32 6 27 7 Q19 12 9 2 Z ' +
      'M2 7 Q13 19 26 16 Q30 14 31 10 Q29 12 25 12 Q14 13 4 4 Z',
  );
  ctx.fillStyle = '#e6cf9f';
  ctx.fill(ivory);
  ctx.strokeStyle = '#987d59';
  ctx.lineWidth = 0.86;
  ctx.stroke(ivory);
  stroke(
    ctx,
    [
      [10, 6.4],
      [19, 12.7],
      [24.5, 11.3],
      [30.2, 7.3],
    ],
    '#f8e7bf',
    0.7,
  );
}

type LegArt = {
  joint: Point;
  hipWidth: number;
  kneeWidth: number;
  hoofWidth: number;
  reach: number;
  lift: number;
  hock: number;
  plant: Point;
};
const legArtwork: Record<AnimalForm, readonly LegArt[]> = {
  deer: [
    {
      joint: [-18, -20],
      hipWidth: 6.8,
      kneeWidth: 3.35,
      hoofWidth: 3.15,
      reach: 11,
      lift: 9,
      hock: 7,
      plant: [-18, -2],
    },
    {
      joint: [-17, -20],
      hipWidth: 8.9,
      kneeWidth: 3.65,
      hoofWidth: 3.25,
      reach: 11,
      lift: 9,
      hock: 7,
      plant: [-13, 1.2],
    },
    {
      joint: [14, -21],
      hipWidth: 6.2,
      kneeWidth: 3.18,
      hoofWidth: 2.8,
      reach: 11,
      lift: 9,
      hock: 2,
      plant: [10, -2.4],
    },
    {
      joint: [15, -22],
      hipWidth: 7.5,
      kneeWidth: 3.4,
      hoofWidth: 3.15,
      reach: 11,
      lift: 9,
      hock: 2,
      plant: [17, 1.2],
    },
  ],
  wolf: [
    {
      joint: [-17, -19],
      hipWidth: 8,
      kneeWidth: 4.25,
      hoofWidth: 3.55,
      reach: 10,
      lift: 7,
      hock: 8,
      plant: [-22, -2.3],
    },
    {
      joint: [-17, -21],
      hipWidth: 10.1,
      kneeWidth: 5.2,
      hoofWidth: 4.35,
      reach: 10,
      lift: 7,
      hock: 7,
      plant: [-14, 0.9],
    },
    {
      joint: [16, -21],
      hipWidth: 8,
      kneeWidth: 4.1,
      hoofWidth: 3.55,
      reach: 9,
      lift: 7,
      hock: 2,
      plant: [11, -2.3],
    },
    {
      joint: [17, -23],
      hipWidth: 10,
      kneeWidth: 4.6,
      hoofWidth: 4.15,
      reach: 9,
      lift: 7,
      hock: 2,
      plant: [19, 0.9],
    },
  ],
  mammoth: [
    {
      joint: [-23, -19],
      hipWidth: 11,
      kneeWidth: 9,
      hoofWidth: 7,
      reach: 6,
      lift: 5,
      hock: 2,
      plant: [-26, -2.5],
    },
    {
      joint: [-23, -21],
      hipWidth: 15,
      kneeWidth: 11,
      hoofWidth: 9,
      reach: 6,
      lift: 5,
      hock: 2,
      plant: [-20, 2],
    },
    {
      joint: [17, -23],
      hipWidth: 13,
      kneeWidth: 10,
      hoofWidth: 8,
      reach: 6,
      lift: 5,
      hock: 1,
      plant: [13, -2.5],
    },
    {
      joint: [21, -23],
      hipWidth: 16,
      kneeWidth: 12,
      hoofWidth: 9.5,
      reach: 6,
      lift: 5,
      hock: 1,
      plant: [21, 2],
    },
  ],
};

function animalLeg(
  ctx: CanvasRenderingContext2D,
  art: LegArt,
  index: number,
  form: AnimalForm,
  coat: Coat,
  pose: AnimalPose,
  offset: Point,
  tilt: number,
) {
  const { reach, lift } = pose.legs[index];
  const [x, y] = art.joint;
  const sx = x * Math.cos(tilt) - y * Math.sin(tilt) + offset[0];
  const sy = x * Math.sin(tilt) + y * Math.cos(tilt) + offset[1];
  const near = index % 2 === 1;
  const hoofX = art.plant[0] + reach * art.reach * (pose.fleeing ? 1.3 : 1);
  const hoofY = art.plant[1] - lift * art.lift * (pose.fleeing ? 1.24 : 1);
  const hockX = sx + (hoofX - sx) * 0.38 + (index < 2 ? -art.hock : art.hock);
  const hockY = sy + (hoofY - sy) * 0.6 - lift * 1.5;
  const bendX = sx + (hoofX - sx) * 0.16 + (index < 2 ? art.hock * 0.63 : 0);
  const bendY = sy + (hoofY - sy) * 0.28;
  const hip = art.hipWidth * 0.5;
  const knee = art.kneeWidth * 0.5;
  const hoof = art.hoofWidth * 0.5;
  polygon(
    ctx,
    [
      [sx - hip * 0.87, sy],
      [bendX - hip * 0.62, bendY],
      [hockX - knee, hockY],
      [hoofX - hoof, hoofY],
      [hoofX + hoof + 1.7, hoofY + 0.7],
      [hoofX + hoof + 1.7, hoofY - 1.25],
      [hockX + knee, hockY - 0.7],
      [bendX + hip * 0.64, bendY - 1],
      [sx + hip, sy - 2],
    ],
    near ? coat.middle : coat.shade,
  );
  if (near) {
    stroke(
      ctx,
      [
        [sx - hip * 0.35, sy + 0.9],
        [bendX - 1, bendY],
        [hockX + 0.25, hockY],
      ],
      coat.sun,
      1.27,
    );
    stroke(
      ctx,
      [
        [hockX + knee - 0.45, hockY],
        [hoofX + hoof - 0.3, hoofY - 1.2],
      ],
      coat.shade,
      0.95,
    );
  }
  if (form === 'deer') {
    stroke(
      ctx,
      [
        [hoofX - 0.9, hoofY - 0.6],
        [hoofX + 2, hoofY + 0.1],
      ],
      coat.outline,
      1.7,
    );
  } else if (form === 'mammoth') {
    stroke(
      ctx,
      [
        [hoofX + 0.75, hoofY + 0.1],
        [hoofX + hoof, hoofY + 0.1],
      ],
      near ? coat.sun : coat.middle,
      1.15,
    );
  }
}

function paintAnimalTail(
  ctx: CanvasRenderingContext2D,
  form: AnimalForm,
  coat: Coat,
  pose: AnimalPose,
) {
  if (form === 'deer') {
    const rise = pose.fleeing ? -12 : -2 - pose.idle * 1.4;
    ctx.save();
    ctx.translate(-24, -24);
    polygon(
      ctx,
      [
        [1, 0],
        [-7, rise],
        [-9, rise + 4],
        [-5, rise + 6],
        [-2, 4],
      ],
      coat.cream,
    );
    stroke(
      ctx,
      [
        [0, 0],
        [-5, rise + 1],
        [-7, rise + 0.5],
      ],
      coat.shade,
      1.2,
    );
    ctx.restore();
  } else if (form === 'wolf') {
    const length = pose.moving ? -20 : -15;
    const droop = pose.mode === 'stalking' ? 6 : pose.moving ? 12 : 18 + pose.idle * 2.8;
    ctx.save();
    ctx.translate(-25, -23);
    polygon(
      ctx,
      [
        [2, -1],
        [-7, droop * 0.36],
        [length, droop - 3],
        [length - 2, droop],
        [-11, droop + 1],
        [-5, droop * 0.61],
        [0, 4],
      ],
      coat.shade,
    );
    stroke(
      ctx,
      [
        [0, 0.8],
        [-8, droop * 0.57],
        [length + 3.5, droop - 0.55],
      ],
      coat.sun,
      1.55,
    );
    ctx.restore();
  } else {
    const tip = -43 + pose.idle * 1.5;
    stroke(
      ctx,
      [
        [-33, -24],
        [-38, -18],
        [tip, -9],
      ],
      coat.middle,
      2.4,
    );
    stroke(
      ctx,
      [
        [tip, -10],
        [tip - 1, -6],
      ],
      coat.shade,
      3.2,
    );
  }
}

const deerHeadHit = [{ x: 21, y: -20, rx: 14, ry: 11 }];
const deerAntlerHit = [...deerHeadHit, { x: 6, y: -37, rx: 10, ry: 13 }];
const wolfHeadHit = [{ x: 13, y: -4, rx: 12, ry: 10 }];
const mammothHeadHit = [{ x: 22, y: 2, rx: 15, ry: 13 }];

function animalHeadPart(
  ctx: CanvasRenderingContext2D,
  form: AnimalForm,
  coat: Coat,
  variant: number,
  appearance: string,
  pose: AnimalPose,
  record?: (anchor: Point, turn: number, parts: AnimalHitPart[]) => void,
) {
  ctx.save();
  if (form === 'deer') {
    const hasAntlers = variant % 3 !== 1;
    const turn =
      pose.browse * 1.12 + (pose.fleeing ? 0.43 : pose.alert ? -0.12 : 0) + pose.idle * 0.045;
    ctx.translate(12, -20);
    ctx.rotate(turn);
    record?.([12, -20], turn, hasAntlers ? deerAntlerHit : deerHeadHit);
    show(
      ctx,
      cache(`deer-neck:${appearance}:${hasAntlers}`, [-12, -52, 48, 66], (painter) =>
        deerHead(painter, coat, hasAntlers ? 3 : 1, hasAntlers),
      ),
    );
  } else if (form === 'wolf') {
    const y = pose.mode === 'stalking' ? -18 : -24;
    const turn = pose.mode === 'stalking' ? 0.03 : -pose.attack * 0.16 + pose.idle * 0.04;
    ctx.translate(15, y);
    ctx.rotate(turn);
    record?.([15, y], turn, wolfHeadHit);
    wolfJaw(ctx, coat, pose.attack);
    show(
      ctx,
      cache(`wolf-mask:${appearance}`, [-14, -26, 42, 38], (painter) => wolfHead(painter, coat)),
    );
  } else {
    const turn = 0.04 + pose.browse * 0.17 + pose.idle * 0.037;
    ctx.translate(27, -38);
    ctx.rotate(turn);
    record?.([27, -38], turn, mammothHeadHit);
    mammothTrunk(ctx, coat, pose.attack * 1.2 + pose.browse * 0.4 + pose.idle * 0.35);
    show(
      ctx,
      cache(`mammoth-mask:${appearance}`, [-20, -21, 39, 38], (painter) =>
        mammothHead(painter, coat),
      ),
    );
    show(
      ctx,
      cache('mammoth-tusks', [0, -6, 38, 30], (painter) => mammothTusks(painter)),
    );
  }
  ctx.restore();
}

function drawAnimal(
  ctx: CanvasRenderingContext2D,
  entity: MapEntity,
  time: number,
  season: number,
  variant: number,
  context?: AnimalAnimationContext,
) {
  const pose = observeAnimalAnimation(entity, time, context);
  const form = entity.kind === 'deer' ? 'deer' : entity.kind === 'mammoth' ? 'mammoth' : 'wolf';
  const mammoth = form === 'mammoth';
  const alpha = entity.kind === 'alpha';
  const winter = season === 3 ? 1 : 0;
  const coat =
    form === 'deer'
      ? deerCoats[winter]
      : mammoth
        ? mammothCoats[winter]
        : wolfCoats[alpha ? 2 + winter : winter];
  const appearance = `${alpha ? 'alpha-' : ''}${winter === 1 ? 'winter' : 'mild'}`;
  const torso = cache(
    `${form}:torso:${appearance}`,
    mammoth ? [-41, -62, 86, 60] : [-32, -37, 66, 37],
    (painter) =>
      furSculpture(
        painter,
        animalTorso[form],
        coat,
        mammoth ? 7183 : form === 'wolf' ? 17707 : 302,
        mammoth ? 5.4 : 2.7,
      ),
  );
  ctx.save();
  if (alpha) ctx.scale(1.25, 1.25);
  show(
    ctx,
    cache(
      `animal-contact:${mammoth}`,
      mammoth ? [-51, -10, 106, 29] : [-37, -8, 78, 23],
      (painter) => shade(painter, 3, 2.4, mammoth ? 48 : 37, mammoth ? 12 : 8.5, 0.23),
    ),
  );
  ctx.scale(pose.facing, 1);
  if (pose.dead) {
    ctx.translate(-1, 9);
    ctx.scale(0.99, 0.59);
    ctx.globalAlpha *= 0.88;
    ctx.rotate(0.07);
    paintAnimalTail(ctx, form, coat, pose);
    show(ctx, torso);
    ctx.translate(-2, 27);
    ctx.rotate(0.3);
    animalHeadPart(ctx, form, coat, variant, appearance, pose);
    ctx.restore();
    return;
  }

  const stalking = pose.mode === 'stalking';
  const tilt = pose.fleeing ? 0.05 - pose.bodyLift * 0.12 : stalking ? 0.11 : -pose.attack * 0.11;
  const offset: Point = [
    pose.attack * (mammoth ? 1.6 : 3.2) - pose.hurt * 1.8,
    (stalking ? 3.5 : 0) - pose.bodyLift * (mammoth ? 1.5 : 4) + pose.hurt * 0.85,
  ];
  const legs = legArtwork[form];
  for (const index of [0, 2]) animalLeg(ctx, legs[index], index, form, coat, pose, offset, tilt);
  ctx.save();
  ctx.translate(...offset);
  ctx.rotate(tilt);
  paintAnimalTail(ctx, form, coat, pose);
  show(ctx, torso);
  ctx.restore();
  for (const index of [1, 3]) animalLeg(ctx, legs[index], index, form, coat, pose, offset, tilt);
  ctx.translate(...offset);
  ctx.rotate(tilt);
  const record = context?.recordHitParts;
  animalHeadPart(
    ctx,
    form,
    coat,
    variant,
    appearance,
    pose,
    record &&
      (([anchorX, anchorY], turn, parts) => {
        const bodyCos = Math.cos(tilt),
          bodySin = Math.sin(tilt);
        const x = offset[0] + anchorX * bodyCos - anchorY * bodySin;
        const y = offset[1] + anchorX * bodySin + anchorY * bodyCos;
        const cos = Math.cos(tilt + turn),
          sin = Math.sin(tilt + turn);
        const scale = alpha ? 1.25 : 1;
        record(
          entity.id,
          parts.map((part) => ({
            x: (x + part.x * cos - part.y * sin) * pose.facing * scale,
            y: (y + part.x * sin + part.y * cos) * scale,
            rx: Math.hypot(part.rx * cos, part.ry * sin) * scale,
            ry: Math.hypot(part.rx * sin, part.ry * cos) * scale,
          })),
        );
      }),
  );
  ctx.restore();
}

/** The caller already applies SPRITE_SCALE and translates to entity.x/y. */
export function drawPainterlyNature(
  ctx: CanvasRenderingContext2D,
  entity: MapEntity,
  time: number,
  seasonIndex: number,
  unknown: boolean,
  context?: AnimalAnimationContext,
): boolean {
  const variant = seedOf(entity.id) % 8,
    season = seasonIndex % 4;
  if (['deer', 'wolf', 'alpha', 'mammoth'].includes(entity.kind)) {
    drawAnimal(ctx, entity, time, season, variant, context);
    return true;
  }
  if (drawNaturalAtlas(ctx, entity, variant, season, unknown, context?.reducedMotion ? 0 : time))
    return true;
  if (entity.kind === 'tree') {
    show(
      ctx,
      cache(
        `tree:${variant}:${season}:${unknown}:${entity.amount <= 0}`,
        [-39, -78, 80, 94],
        (context) => paintTree(context, variant, season, unknown, entity.amount <= 0),
      ),
    );
    return true;
  }
  if (entity.kind === 'berries') {
    show(
      ctx,
      cache(`berries:${variant}:${season}:${entity.amount <= 0}`, [-34, -42, 70, 57], (context) =>
        paintBerries(context, variant, season, entity.amount <= 0),
      ),
    );
    return true;
  }
  if (entity.kind === 'stone' || entity.kind === 'ore') {
    show(
      ctx,
      cache(
        `rock:${variant}:${unknown}:${entity.kind}:${entity.amount <= 0}`,
        [-43, -42, 88, 59],
        (context) =>
          paintRock(context, variant, unknown, entity.kind === 'ore', entity.amount <= 0),
      ),
    );
    return true;
  }
  if (entity.kind === 'seedling') {
    shade(ctx, 2, 2, 10, 4, 0.1);
    stroke(
      ctx,
      [
        [0, 1],
        [-1, -10],
        [2, -19],
      ],
      '#687546',
      1.2,
    );
    ellipse(ctx, -5, -12, 5.5, 2, '#839a58', 0.5);
    ellipse(ctx, 6, -17, 5, 2.1, '#9bae66', -0.5);
    stroke(
      ctx,
      [
        [-7, -13],
        [-2, -11],
      ],
      '#bcc38c',
      0.45,
    );
    return true;
  }
  if (entity.kind === 'corpse') {
    shade(ctx, 2, 2, 13, 4, 0.15);
    ctx.beginPath();
    ctx.moveTo(-9, 1);
    ctx.bezierCurveTo(-10, -6, 3, -8, 8, -4);
    ctx.lineTo(9, 2);
    ctx.closePath();
    ctx.fillStyle = '#82725b';
    ctx.fill();
    stroke(
      ctx,
      [
        [-7, -3],
        [6, 0],
      ],
      '#c5b99a',
      0.9,
    );
    ellipse(ctx, 10, -3, 3, 3.3, '#b5a086', -0.2);
    return true;
  }
  return false;
}
