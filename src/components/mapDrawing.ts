import type { BuildingKind, GameState, MapEntity, Resource, WorldTarget } from '../game/types';
import { hasBuilding, isPlayerBuilding } from '../game/runtime';
import { FIRE_HEAT } from '../game/thermal';
import { CORE_DEFAULTS } from '../game/simulation';
import { isPaintedDryLand } from '../game/landNavigation';
import { getCalendar } from '../game/calendar';
import { getWorldSize, getWorldSectorCount, isWorldPointRevealed } from '../game/worldDimensions';
import {
  customGroupMembers,
  isCustomGroupAnchor,
  isAllAdultsAnchor,
  selectableTribeAdults,
} from '../game/tribeSelection';
import { getCustodianStatuses, type CustodianStatus } from '../game/custodianStatus';
import { getLifeStage } from '../game/demography';
import { visibleUnitEquipment, type VisibleUnitEquipment } from '../game/unitEquipment';
import { getGroundPiles, groundPileFor, resourceKnown, type GroundPile } from './mapResourceLayout';
import { createPainterlyTerrain, type TerrainImage } from './mapTerrainArt';
import { drawPainterlyNature } from './mapNatureArt';
import { drawConstructionSite, drawPainterlyBuilding } from './mapBuildingArt';
import { drawPainterlyBody } from './mapPeopleArt';
import { getUnitAnimation, type UnitAnimationPose } from './unitAnimation';
import { createMapMotionSession, observeUnitMotion, type MapMotionSession } from './mapMotion';
import type { AnimalAnimationContext } from './animalAnimation';
import { drawPainterlyBattalion, drawPainterlyCaravan, drawPainterlyCity } from './mapStrategicArt';
import { drawMapAtmosphere, isFoundryProducing, type AtmosphereOptions } from './mapAtmosphere';
import { drawRegionalRoutes } from './mapRouteArt';
import { drawRegionalSieges } from './mapSiegeArt';
import { getBattalionDisplayPoint } from './regionalLayout';
import { foreignUnitDisposition } from './unitReadability';
import { getCampStockSlots } from './campInventory';
import { hasPhysicalCamp } from '../game/physicalCamp';
import { drawCampStock } from './mapCampStockArt';
import {
  drawMapGroundShadows,
  drawMapPersonShadow,
  drawMapSceneLight,
  fogPigment,
  getGroundLight,
} from './mapLighting';
import { drawMapWorkEffects } from './mapWorkEffects';
import { drawMapSurfaceMotion } from './mapSurfaceMotion';
import { drawRiverFords } from './mapFordArt';
import { boundedMapLabelX, drawOverviewNature, usesOverviewNature } from './mapOverviewArt';
import { planCityLabels } from './mapCityLabels';
import { drawFisheryMarker, drawFishSprite } from './mapCoastArt';
import { drawBoat, drawHarbor, unitIsSeatedAboard } from './mapMaritimeArt';
import { drawObservedVoyage } from './mapVoyageArt';
import {
  drawWildlifeTracks,
  leavesWildlifeTracks,
  type WildlifeTrackSubject,
} from './mapWildlifeTracks';
import {
  drawOrderFeedback,
  ORDER_FEEDBACK_DURATION,
  type MapOrderFeedback,
} from './mapOrderFeedback';

const fallbackMotionSession = createMapMotionSession();
const paintedConstructionKinds = new Set<BuildingKind>([
  'hut',
  'house',
  'depot',
  'foundry',
  'workshop',
]);

export const visibleBorderRadius = (state: GameState) => (hasBuilding(state, 'palace') ? 100 : 35);

export const MAP_WIDTH = 1200;
export const MAP_HEIGHT = 800;
export const WORLD_SIZE = 500;
export const SPRITE_SCALE = 0.2;
/** People need a readable silhouette at the normal phone camera distance. */
export const UNIT_ART_SCALE = 0.34;
export const worldPoint = (x: number, y: number) => ({ x: x * 2.4, y: y * 1.6 });
export const hasConcept = (state: GameState, id: string) => (state.words[id]?.retention ?? 0) > 0;
export function isVisibleAt(state: GameState, x: number, y: number) {
  return isWorldPointRevealed(state, x, y);
}

export const entityNames: Record<string, string> = {
  ore: 'Vena mineraria',
  alpha: 'Predatore alfa',
  ground: 'Risorse a terra',
  seedling: 'Germoglio',
  farm: 'Campo agricolo',
  pen: 'Recinto',
  foundry: 'Fonderia',
  archive: 'Archivio',
  palace: 'Palazzo',
  temple: 'Tempio',
  school: 'Scuola',
  workshop: 'Officina',
  court: 'Tribunale',
  market: 'Mercato',
  walls: 'Mura',
  stele: 'Stele',
  berries: 'Bacche selvatiche',
  tree: 'Bosco di betulle',
  stone: 'Affioramento di selce',
  deer: 'Cervo',
  wolf: 'Lupo',
  mammoth: 'Mammut',
  corpse: 'Resti di un compagno',
  fishery: 'Punto di pesca',
  campfire: 'Falò centrale',
  storage: 'Pozzo delle scorte',
  depot: 'Deposito dei materiali',
  hut: 'Capanna',
  palisade: 'Palizzata',
  menhir: 'Pietra sacra',
  grave: 'Tumulo',
  house: 'Casa in pietra',
  harbor: 'Approdo',
};

export function seededRandom(seed: number) {
  let value = seed | 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function oval(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string | CanvasGradient,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function line(ctx: CanvasRenderingContext2D, points: number[][], color: string, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function polygon(
  ctx: CanvasRenderingContext2D,
  points: number[][],
  color: string,
  stroke?: string,
  width = 1,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** Small physical silhouettes, shared by piles and a person's actual carried load. */
function drawMaterial(
  ctx: CanvasRenderingContext2D,
  resource: Resource,
  x: number,
  y: number,
  recognized: boolean,
) {
  if (!recognized) {
    rock(ctx, x - 8, y + 2, 11, 1, true);
    rock(ctx, x + 8, y + 2, 10, 0, true);
    rock(ctx, x, y - 4, 11, 1, true);
    return;
  }
  if (resource === 'fish' || resource === 'cookedFish') {
    ctx.save();
    ctx.translate(x, y);
    drawFishSprite(ctx, resource === 'cookedFish');
    ctx.translate(2, 9);
    ctx.scale(0.85, 0.85);
    drawFishSprite(ctx, resource === 'cookedFish');
    ctx.restore();
  } else if (resource === 'wood') {
    const log = (px: number, py: number) => {
      polygon(
        ctx,
        [
          [px - 15, py - 5],
          [px + 10, py - 8],
          [px + 15, py - 3],
          [px + 15, py + 4],
          [px - 14, py + 6],
        ],
        '#806044',
      );
      polygon(
        ctx,
        [
          [px - 15, py - 5],
          [px + 10, py - 8],
          [px + 15, py - 3],
          [px - 12, py + 1],
        ],
        '#aa8055',
      );
      line(
        ctx,
        [
          [px - 10, py - 2],
          [px + 9, py - 5],
        ],
        '#c89c66',
        1.5,
      );
      oval(ctx, px + 14, py, 4.8, 5.6, '#d3b37b');
      ctx.strokeStyle = '#99724e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(px + 14, py, 2.5, 3.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    };
    log(x - 9, y + 2);
    log(x + 9, y + 5);
    log(x, y - 8);
    line(
      ctx,
      [
        [x - 6, y - 11],
        [x - 7, y + 10],
      ],
      '#e3cda0',
      2.2,
    );
  } else if (resource === 'stone' || resource === 'ore') {
    rock(ctx, x - 13, y + 3, 11, 1);
    rock(ctx, x + 12, y + 4, 12, 0);
    rock(ctx, x, y - 3, 15, 1);
    if (resource === 'ore')
      line(
        ctx,
        [
          [x - 7, y - 11],
          [x + 2, y - 6],
          [x - 1, y + 1],
          [x + 9, y - 1],
        ],
        '#6e9a85',
        3,
      );
    else
      line(
        ctx,
        [
          [x - 8, y - 9],
          [x - 2, y - 13],
          [x + 7, y - 6],
        ],
        '#e8e7d1',
        2,
      );
  } else if (resource === 'meat' || resource === 'cooked') {
    const cooked = resource === 'cooked';
    polygon(
      ctx,
      [
        [x - 22, y + 5],
        [x - 14, y - 9],
        [x + 4, y - 14],
        [x + 19, y - 4],
        [x + 21, y + 7],
        [x + 5, y + 13],
      ],
      cooked ? '#936445' : '#b96f60',
    );
    polygon(
      ctx,
      [
        [x - 17, y + 3],
        [x - 11, y - 5],
        [x + 2, y - 10],
        [x + 14, y - 3],
        [x + 14, y + 5],
        [x + 3, y + 8],
      ],
      cooked ? '#b58254' : '#d4937d',
    );
    oval(ctx, x + 5, y, 6, 5, '#f0dfb7');
    oval(ctx, x + 5, y, 2.3, 2, cooked ? '#97694c' : '#b47766');
    line(
      ctx,
      [
        [x - 13, y + 2],
        [x - 6, y - 1],
        [x - 5, y - 5],
      ],
      '#edc1a2',
      1.5,
    );
    if (cooked)
      for (let i = 0; i < 3; i++)
        line(
          ctx,
          [
            [x - 13 + i * 6, y - 6],
            [x - 8 + i * 6, y + 5],
          ],
          '#73563d',
          1.5,
        );
  } else if (resource === 'food') {
    polygon(
      ctx,
      [
        [x - 23, y + 3],
        [x - 12, y - 9],
        [x + 21, y + 1],
        [x + 9, y + 10],
        [x - 9, y + 11],
      ],
      '#6d8656',
    );
    line(
      ctx,
      [
        [x - 18, y + 4],
        [x + 17, y + 3],
      ],
      '#a6b778',
      1,
    );
    for (const [dx, dy] of [
      [-12, 0],
      [-3, -6],
      [7, -2],
      [12, 4],
      [1, 5],
      [-8, 6],
    ]) {
      oval(ctx, x + dx, y + dy, 5, 4.7, '#a4524e');
      oval(ctx, x + dx - 1, y + dy - 1, 1.4, 1.2, '#d99c80');
      line(
        ctx,
        [
          [x + dx, y + dy - 4],
          [x + dx + 1, y + dy - 7],
        ],
        '#566845',
        1.2,
      );
    }
  } else if (resource === 'pelt') {
    polygon(
      ctx,
      [
        [x - 20, y - 7],
        [x - 12, y - 11],
        [x - 6, y - 7],
        [x + 10, y - 12],
        [x + 18, y - 6],
        [x + 14, y],
        [x + 20, y + 8],
        [x + 9, y + 11],
        [x + 2, y + 7],
        [x - 12, y + 12],
        [x - 19, y + 5],
      ],
      '#aa875b',
    );
    polygon(
      ctx,
      [
        [x - 15, y - 5],
        [x + 9, y - 8],
        [x + 12, y + 5],
        [x - 10, y + 8],
      ],
      '#ccb083',
    );
    line(
      ctx,
      [
        [x - 13, y + 5],
        [x + 11, y + 1],
      ],
      '#8c6a48',
      1.5,
    );
  } else if (resource === 'seed') {
    oval(ctx, x, y + 1, 15, 11, '#bba474');
    polygon(
      ctx,
      [
        [x - 10, y - 5],
        [x - 6, y - 15],
        [x + 7, y - 15],
        [x + 11, y - 5],
      ],
      '#d1be8a',
    );
    line(
      ctx,
      [
        [x - 9, y - 8],
        [x + 9, y - 8],
      ],
      '#7c704d',
      2,
    );
    for (let i = 0; i < 5; i++) oval(ctx, x + 19 + (i % 2) * 4, y + 2 - i * 3, 2.3, 1.3, '#b7a16a');
  } else if (resource === 'ingot') {
    for (const [dx, dy] of [
      [-11, 4],
      [10, 4],
      [0, -7],
    ]) {
      polygon(
        ctx,
        [
          [x + dx - 12, y + dy + 4],
          [x + dx - 8, y + dy - 4],
          [x + dx + 10, y + dy - 6],
          [x + dx + 13, y + dy + 2],
        ],
        '#7d8b80',
      );
      line(
        ctx,
        [
          [x + dx - 7, y + dy - 3],
          [x + dx + 9, y + dy - 5],
        ],
        '#c2c7ad',
        2,
      );
    }
  } else if (resource === 'pottery') {
    oval(ctx, x + 10, y + 4, 12, 9, '#a16a4b');
    oval(ctx, x - 7, y, 12, 12, '#bd895e');
    oval(ctx, x - 7, y - 8, 8, 3, '#744f3b');
    line(
      ctx,
      [
        [x - 16, y - 2],
        [x - 14, y + 5],
      ],
      '#d9b380',
      2,
    );
  } else if (resource === 'coin') {
    for (const [dx, dy] of [
      [-10, 5],
      [6, 7],
      [0, -1],
      [13, -2],
    ]) {
      oval(ctx, x + dx, y + dy, 8, 4.5, '#9b7c3c');
      oval(ctx, x + dx, y + dy - 2, 8, 4.5, '#d0b364');
      line(
        ctx,
        [
          [x + dx - 3, y + dy - 2],
          [x + dx + 3, y + dy - 2],
        ],
        '#f0db9c',
        1.4,
      );
    }
  } else if (resource === 'spear' || resource === 'metalArms') {
    for (const [dx, dy] of [
      [-6, 4],
      [5, -2],
    ]) {
      line(
        ctx,
        [
          [x + dx - 16, y + dy + 11],
          [x + dx + 12, y + dy - 11],
        ],
        '#8a6946',
        3,
      );
      polygon(
        ctx,
        [
          [x + dx + 8, y + dy - 13],
          [x + dx + 22, y + dy - 18],
          [x + dx + 15, y + dy - 5],
        ],
        resource === 'metalArms' ? '#a6b4a5' : '#a2a69b',
      );
    }
  } else {
    polygon(
      ctx,
      [
        [x - 18, y + 5],
        [x - 12, y - 9],
        [x + 6, y - 15],
        [x + 19, y - 3],
        [x + 10, y + 10],
        [x - 4, y + 12],
      ],
      '#78877c',
    );
    polygon(
      ctx,
      [
        [x - 12, y - 6],
        [x + 5, y - 11],
        [x + 15, y - 2],
        [x + 5, y + 4],
      ],
      '#bac2af',
    );
    line(
      ctx,
      [
        [x - 6, y + 8],
        [x + 2, y - 5],
        [x + 13, y - 2],
      ],
      '#dce0c7',
      1.2,
    );
  }
}

function drawGroundPile(ctx: CanvasRenderingContext2D, state: GameState, pile: GroundPile) {
  const p = worldPoint(pile.x, pile.y);
  oval(ctx, p.x + 2, p.y + 5, 29, 12, '#394a302b');
  oval(ctx, p.x, p.y + 2, 27, 10, '#d1bd8b55');
  drawMaterial(ctx, pile.resource, p.x, p.y, resourceKnown(state, pile.resource));
}

function rock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shade = 0,
  unknown = false,
) {
  oval(ctx, x + size * 0.12, y + 2, size * 0.86, size * 0.26, '#59634b20');
  polygon(
    ctx,
    [
      [x - size, y],
      [x - size * 0.75, y - size * 0.75],
      [x - size * 0.08, y - size * 1.12],
      [x + size * 0.72, y - size * 0.68],
      [x + size, y - size * 0.05],
      [x + size * 0.3, y + size * 0.24],
    ],
    unknown ? '#969c96' : shade ? '#939c8a' : '#8f9580',
  );
  polygon(
    ctx,
    [
      [x - size * 0.75, y - size * 0.75],
      [x - size * 0.08, y - size * 1.12],
      [x + size * 0.72, y - size * 0.68],
      [x + size * 0.06, y - size * 0.4],
    ],
    unknown ? '#bdc1b9' : '#bcc1a6',
  );
  polygon(
    ctx,
    [
      [x + size * 0.06, y - size * 0.4],
      [x + size * 0.72, y - size * 0.68],
      [x + size, y - size * 0.05],
      [x + size * 0.3, y + size * 0.24],
    ],
    unknown ? '#777f78' : '#747f70',
  );
  line(
    ctx,
    [
      [x - size * 0.6, y - size * 0.3],
      [x - size * 0.18, y - size * 0.62],
      [x + size * 0.06, y - size * 0.4],
    ],
    unknown ? '#d4d7cd' : '#d1d1b9',
    0.8,
  );
}

export function createTerrain(
  seed: number,
  seasonIndex: number,
  world?: Parameters<typeof createPainterlyTerrain>[2],
  brush?: HTMLImageElement | null,
): HTMLCanvasElement {
  return createPainterlyTerrain(seed, seasonIndex, world, brush);
}

function drawEntity(
  ctx: CanvasRenderingContext2D,
  entity: GameState['entities'][number],
  time: number,
  seasonIndex: number,
  selected: boolean,
  unknown = false,
  animationContext?: AnimalAnimationContext,
) {
  const { x, y } = worldPoint(entity.x, entity.y);
  ctx.save();
  ctx.translate(x, y);
  if (entity.kind === 'tree')
    drawNatureFooting(ctx, entity.amount > 0 ? 21 : 10, seasonIndex, true);
  if (entity.kind === 'berries' || entity.kind === 'stone' || entity.kind === 'ore')
    drawNatureFooting(ctx, entity.kind === 'berries' ? 14 : 17, seasonIndex, false);
  if (entity.kind === 'fishery') drawFisheryMarker(ctx, !unknown);
  else drawPainterlyNature(ctx, entity, time, seasonIndex, unknown, animationContext);
  ctx.restore();
  if (selected && entity.hp !== undefined && entity.maxHp && entity.hp < entity.maxHp) {
    const ratio = Math.max(0, entity.hp / entity.maxHp);
    ctx.fillStyle = '#334a3b33';
    ctx.fillRect(x - 15, y + 18, 30, 3);
    ctx.fillStyle = '#b4805a';
    ctx.fillRect(x - 15, y + 18, 30 * ratio, 3);
  }
}

function drawNatureFooting(
  ctx: CanvasRenderingContext2D,
  width: number,
  seasonIndex: number,
  rooted: boolean,
) {
  ctx.save();
  ctx.translate(0.7, -0.7);
  ctx.scale(width, width * 0.31);
  const dirt = ctx.createRadialGradient(-0.16, 0.1, 0.05, 0, 0, 1);
  const winter = seasonIndex % 4 === 3;
  dirt.addColorStop(0, winter ? '#343c3abf' : '#343225c7');
  dirt.addColorStop(0.52, winter ? '#5d625a86' : '#51483484');
  dirt.addColorStop(0.82, winter ? '#777c6c30' : '#64543839');
  dirt.addColorStop(1, '#6b573200');
  oval(ctx, 0, 0, 1, 1, dirt);
  ctx.restore();

  if (rooted) {
    ctx.strokeStyle = winter ? '#857e63b5' : '#706045be';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-2, -1);
    ctx.quadraticCurveTo(-width * 0.22, -0.5, -width * 0.59, 2.5);
    ctx.moveTo(2, -1);
    ctx.quadraticCurveTo(width * 0.28, 1, width * 0.46, 3.1);
    ctx.stroke();
  }
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  building: GameState['buildings'][number],
  time: number,
  producing?: boolean,
  season = 0,
) {
  const { x, y } = worldPoint(building.x, building.y);
  ctx.save();
  ctx.translate(x, y);
  drawPainterlyBuilding(ctx, building, time, { producing, season });
  ctx.restore();
}

function drawHandheld(
  ctx: CanvasRenderingContext2D,
  equipment: VisibleUnitEquipment,
  time: number,
  id: number,
  pose: UnitAnimationPose,
) {
  if (!equipment.held) return;
  ctx.save();
  ctx.translate(pose.rightHand.x, pose.rightHand.y);
  ctx.scale(pose.facing, 1);
  ctx.rotate(pose.toolAngle);
  // Scale the object around its grip; the person's hand keeps its true size.
  const size = equipment.held === 'spear' ? 1 : equipment.held === 'metal-blade' ? 0.9 : 0.84;
  ctx.save();
  ctx.scale(size, size);
  if (equipment.held === 'spear') {
    // A real spear has both a wooden shaft and a bound, pointed stone head.
    line(
      ctx,
      [
        [0, 8],
        [0, -25],
      ],
      '#806043',
      1.9,
    );
    line(
      ctx,
      [
        [-0.4, 6],
        [-0.4, -24],
      ],
      '#b69b6e',
      0.55,
    );
    line(
      ctx,
      [
        [0, -10],
        [0.5, -10.6],
      ],
      '#5b4936',
      0.65,
    );
    polygon(
      ctx,
      [
        [0, -32],
        [-3.1, -23],
        [-1, -20],
        [2.8, -23],
      ],
      '#a8afa8',
      '#667367b0',
      0.65,
    );
    line(
      ctx,
      [
        [-0.2, -29],
        [-0.2, -22],
      ],
      '#e3e1ca',
      0.9,
    );
    line(
      ctx,
      [
        [-1.5, -21],
        [1.6, -20],
        [-1.5, -19],
      ],
      '#d8c39a',
      1,
    );
  } else if (equipment.held === 'metal-blade') {
    line(
      ctx,
      [
        [0, 5],
        [0, -1],
      ],
      '#72543a',
      2.8,
    );
    line(
      ctx,
      [
        [-3.4, -1],
        [3.4, -1],
      ],
      '#9b8050',
      1.8,
    );
    polygon(
      ctx,
      [
        [-2.6, -2],
        [-2.3, -14],
        [0, -21],
        [2.6, -14],
        [2.2, -2],
      ],
      '#b5ae87',
      '#74765db0',
      0.65,
    );
    line(
      ctx,
      [
        [0, -4],
        [0, -17],
      ],
      '#f0e6bc',
      1,
    );
    oval(ctx, 0, 5.6, 1.8, 1.4, '#bca477');
  } else {
    const workpiece = equipment.held === 'workpiece';
    // The lithic recipe pays only stone: this is a hand axe, with no free handle.
    polygon(
      ctx,
      workpiece
        ? [
            [-4.6, 1],
            [-6.1, -5],
            [-4, -10.5],
            [2.6, -11.4],
            [5.3, -7],
            [3.7, 0.8],
          ]
        : [
            [-3.4, 1],
            [-5.3, -4],
            [-3.5, -10],
            [0, -14],
            [3.3, -10],
            [4.6, -4],
            [2.3, 1],
          ],
      workpiece ? '#8e9286' : '#7f887f',
      '#566457b0',
      0.7,
    );
    polygon(
      ctx,
      [
        [-3, -4],
        [0, workpiece ? -9.8 : -12],
        [2, -6],
        [0, -2],
      ],
      workpiece ? '#b8baa1' : '#c4c9b3',
    );
    line(
      ctx,
      [
        [-3.6, -3],
        [-1, -5],
        [1, -3],
      ],
      '#d8dcc5',
      0.8,
    );
    line(
      ctx,
      [
        [1.8, -9],
        [0.4, -6.8],
        [2, -5.7],
      ],
      '#596e68',
      0.45,
    );
    line(
      ctx,
      [
        [-3.1, -6.3],
        [-1.3, workpiece ? -7.7 : -8.7],
      ],
      '#dce3cd',
      0.4,
    );
    if (workpiece && pose.kind === 'craft' && pose.impact > 0) {
      const flake = (time * 3 + id) % 1;
      oval(ctx, 6 + flake * 3, -9 + flake * 6, 0.7, 0.5, '#d6d7b5');
    }
  }
  ctx.restore();
  // Fingers remain in front of the object, making the grip legible at map scale.
  oval(ctx, 0.7, 0.2, 1.8, 1.3, '#c2a07a');
  ctx.restore();
}

/** A carried object reads as a single load resting in the actual grip. The
 * ground-pile details would merge into a blob at the scale of a person's hand. */
function drawCarriedMaterial(
  ctx: CanvasRenderingContext2D,
  resource: Resource,
  recognized: boolean,
  { leftHand, rightHand, facing }: UnitAnimationPose,
) {
  const angle = Math.atan2(
    rightHand.y - leftHand.y,
    Math.max(1, (rightHand.x - leftHand.x) * facing),
  );
  ctx.save();
  ctx.translate((leftHand.x + rightHand.x) / 2, (leftHand.y + rightHand.y) / 2);
  ctx.scale(facing, 1);
  // Follow the hands while keeping the load near horizontal through a step.
  ctx.rotate(Math.max(-0.35, Math.min(0.35, angle)));

  if (!recognized) {
    // Use the same shape and palette for all unrecognized resources.
    polygon(
      ctx,
      [
        [-6, 0],
        [-7, -4],
        [-3, -7],
        [4, -6],
        [7, -2],
        [4, 1],
      ],
      '#777971',
    );
    polygon(
      ctx,
      [
        [-7, -4],
        [-3, -7],
        [4, -6],
        [5, -3],
        [-2, -2],
      ],
      '#b5b4a2',
    );
  } else if (resource === 'fish' || resource === 'cookedFish') {
    ctx.translate(1.8, -2.4);
    ctx.scale(0.56, 0.56);
    drawFishSprite(ctx, resource === 'cookedFish');
  } else if (resource === 'wood') {
    // One lifted length reads through its bark, split plane and exposed end.
    polygon(
      ctx,
      [
        [-11, -1],
        [-12, -5],
        [-8, -7],
        [8, -7.7],
        [11, -5],
        [11, -0.5],
        [-9, 1],
      ],
      '#704b33',
    );
    polygon(
      ctx,
      [
        [-12, -5],
        [-8, -7],
        [8, -7.7],
        [11, -5],
        [-6, -3.8],
      ],
      '#be9463',
    );
    line(
      ctx,
      [
        [-9, -4.8],
        [-2, -5.7],
        [4, -5.6],
      ],
      '#dfb880',
      0.85,
    );
    line(
      ctx,
      [
        [-8, -1.1],
        [1, -2.3],
        [6, -2],
      ],
      '#9b6945',
      0.9,
    );
    polygon(
      ctx,
      [
        [8, -7.7],
        [11, -5],
        [11, -0.5],
        [8.4, 0.2],
        [7.5, -3.6],
      ],
      '#d7b17b',
    );
    line(
      ctx,
      [
        [9, -5.2],
        [9.9, -3.2],
        [9.3, -1.5],
      ],
      '#9a754d',
      0.85,
    );
  } else if (resource === 'stone' || resource === 'ore') {
    const ore = resource === 'ore';
    polygon(
      ctx,
      [
        [-8, -1],
        [-8, -5.2],
        [-2.9, -9],
        [4, -8.2],
        [8, -5],
        [7, -0.8],
        [1.4, 1.2],
      ],
      ore ? '#536b62' : '#68736c',
    );
    polygon(
      ctx,
      [
        [-8, -5.2],
        [-2.9, -9],
        [4, -8.2],
        [8, -5],
        [0, -4],
      ],
      ore ? '#a2af92' : '#c5c7b0',
    );
    polygon(
      ctx,
      [
        [-8, -5.2],
        [0, -4],
        [1.4, 1.2],
        [-8, -1],
      ],
      ore ? '#72887a' : '#98a092',
    );
    if (ore)
      line(
        ctx,
        [
          [-3, -8],
          [-0.2, -5.2],
          [-2, -2.9],
          [4.4, -1.7],
        ],
        '#a5bd8e',
        1.45,
      );
    else
      line(
        ctx,
        [
          [-6, -5.2],
          [-0.5, -7.6],
          [4.5, -6.2],
        ],
        '#e4dfc9',
        1,
      );
  } else {
    // Other materials keep the same visual vocabulary as their ground piles.
    ctx.translate(0, -1.8);
    ctx.scale(0.34, 0.34);
    drawMaterial(ctx, resource, 0, 0, recognized);
  }
  ctx.restore();
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  unit: GameState['units'][number],
  time: number,
  selected: boolean,
  carryRecognized: boolean,
  custodian?: CustodianStatus,
  isGroupMember = false,
  newbornArrival = false,
  equipment: VisibleUnitEquipment = {},
  numbered = false,
  pose = getUnitAnimation(unit, time, { equipment }),
  foreign?: 'visitor' | 'hostile',
) {
  const { x, y } = worldPoint(unit.x, unit.y);
  const id = Array.from(unit.id).reduce((n, c) => n + c.charCodeAt(0), 0);
  const sleeping = pose.kind === 'sleep';
  const stage = getLifeStage(unit),
    elder = stage === 'elder',
    child = stage === 'child',
    newborn = stage === 'newborn';
  const bob = pose.bob;
  ctx.save();
  ctx.translate(x, y);
  if (newbornArrival) {
    const pulse = (1 + Math.sin(time * 4)) / 2;
    ctx.save();
    ctx.strokeStyle = `rgba(100, 135, 94, ${0.6 - pulse * 0.25})`;
    ctx.fillStyle = '#9dbd7730';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 1, 13 + pulse * 5, 5.5 + pulse * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '600 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#fbf7df';
    ctx.lineWidth = 3;
    const caption = numbered ? '+1 Nuova vita' : 'Nuova vita';
    ctx.strokeText(caption, 0, -39 - pulse * 2);
    ctx.fillStyle = '#4f7452';
    ctx.fillText(caption, 0, -39 - pulse * 2);
    ctx.restore();
  }
  if (isGroupMember) {
    const pulse = 0.42 + Math.sin(time * 3.5 + id) * 0.16;
    ctx.save();
    ctx.fillStyle = `rgba(217, 169, 78, ${pulse})`;
    ctx.strokeStyle = `rgba(189, 137, 47, ${pulse + 0.25})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(2, 3, 10.5, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(2, 2.5);
  ctx.scale(newborn ? 5 : child ? 6 : 8, 3.2);
  const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  contact.addColorStop(0, '#252a1d96');
  contact.addColorStop(0.43, '#30342158');
  contact.addColorStop(0.78, '#34392826');
  contact.addColorStop(1, '#34392800');
  oval(ctx, 0, 0, 1, 1, contact);
  ctx.restore();
  // Keep the feet, selection and warning markers at the real map position.
  // Scaling only the body also keeps a child easy to select on a touch screen.
  ctx.save();
  const bodyScale = child ? 0.7 : elder ? 0.94 : newborn ? 0.82 : 1;
  ctx.translate(0, bob);
  ctx.scale(bodyScale, bodyScale);
  drawPainterlyBody(ctx, unit, time, equipment, pose, foreign);
  if (!newborn && !child && !sleeping && equipment.held)
    drawHandheld(ctx, equipment, time, id, pose);
  if (unit.carry && unit.carry.amount > 0 && !sleeping)
    drawCarriedMaterial(ctx, unit.carry.resource, carryRecognized, pose);
  ctx.restore();
  if (unit.isolation && unit.isolation > 3 && unit.isolation < 30) {
    oval(ctx, -7, -32, 4.5, 4.5, '#5e755b');
    ctx.fillStyle = '#f8f1db';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', -7, -29.5);
  }
  if (unit.hp < 45 || unit.hunger >= 80 || unit.temp <= 20) {
    const cold = unit.temp <= 20 && unit.hp >= 45;
    oval(ctx, 8, -32, 4.5, 4.5, unit.hp < 45 ? '#ad5941' : cold ? '#668e9a' : '#bc9a50');
    ctx.fillStyle = '#f8f1db';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    if (cold) {
      line(
        ctx,
        [
          [8, -35],
          [8, -29],
        ],
        '#f8f1db',
        1,
      );
      line(
        ctx,
        [
          [5.4, -33.5],
          [10.6, -30.5],
        ],
        '#f8f1db',
        1,
      );
      line(
        ctx,
        [
          [5.4, -30.5],
          [10.6, -33.5],
        ],
        '#f8f1db',
        1,
      );
    } else ctx.fillText('!', 8, -29.5);
  }
  if (custodian) {
    const color =
      custodian.risk === 'critical'
        ? '#ad5941'
        : custodian.risk === 'ageing'
          ? '#a87a32'
          : '#597a66';
    // A voice, separate from the diamond that opens a discovery puzzle.
    ctx.save();
    ctx.translate(-15, -38);
    if (custodian.risk !== 'safe') {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.2 + (1 + Math.sin(time * 3)) * 0.15;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 10 + Math.sin(time * 3), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    oval(ctx, 0, 0, 7.5, 6.5, '#fff8e6');
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.5, 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    polygon(
      ctx,
      [
        [-4, 4],
        [-6, 9],
        [0, 6],
      ],
      color,
    );
    oval(ctx, -2.5, 0, 1.1, 1.1, color);
    line(
      ctx,
      [
        [0, -2.5],
        [2, 0],
        [0, 2.5],
      ],
      color,
      1.3,
    );
    line(
      ctx,
      [
        [2.5, -4],
        [5, 0],
        [2.5, 4],
      ],
      color,
      1.1,
    );
    ctx.restore();
  }
  if (selected) {
    ctx.font = '11px Georgia';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#334d3c';
    ctx.fillText(unit.name, 0, -40);
  }
  ctx.restore();
}

export function drawSelection(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  ready = false,
  ghost = false,
) {
  const p = worldPoint(x, y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.strokeStyle = ready ? '#f7f0cf' : '#fff8de';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#3d503955';
  ctx.shadowBlur = 3;
  ctx.beginPath();
  ctx.ellipse(0, 2, 22 + Math.sin(time * 2) * 0.7, 11, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#8c8955';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.ellipse(0, 2, 25, 13, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (!ghost) {
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      line(
        ctx,
        [
          [Math.cos(angle) * 28, Math.sin(angle) * 16 + 2],
          [Math.cos(angle) * 34, Math.sin(angle) * 20 + 2],
        ],
        '#425c43',
        1.5,
      );
    }
  }
  ctx.restore();
}

function drawCampground(ctx: CanvasRenderingContext2D, state: GameState, showBoundary: boolean) {
  if (state.urbanized || !state.home || !showBoundary || !hasPhysicalCamp(state)) return;
  const p = worldPoint(state.home.x, state.home.y);
  const isNight = getCalendar(state).isNight;

  ctx.save();

  // The painted terrain already contains an irregular clearing. Only the actual
  // 10m sleeping radius is overlaid while inspecting or giving a group order.
  const rx = 10 * 2.4;
  const ry = 10 * 1.6;

  // Tactical boundaries appear while inspecting the camp, with a fine line at every zoom.
  if (showBoundary) {
    const scale = Math.max(0.1, Math.hypot(ctx.getTransform().a, ctx.getTransform().b));
    ctx.strokeStyle = isNight ? 'rgba(225, 204, 158, 0.55)' : 'rgba(78, 99, 65, 0.42)';
    ctx.lineWidth = 1.2 / scale;
    ctx.setLineDash([5 / scale, 6 / scale]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawWorld(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  terrain: TerrainImage,
  time: number,
  selected: WorldTarget | null,
  hovered: WorldTarget | null,
  commandReady: boolean,
  groupAnchor?: WorldTarget | null,
  isGroupActive = false,
  ping?: { x: number; y: number; time: number } | null,
  orderFeedback?: MapOrderFeedback | null,
  viewport?: { minX: number; minY: number; maxX: number; maxY: number },
  motionSession: MapMotionSession = fallbackMotionSession,
  atmosphereOptions?: AtmosphereOptions,
) {
  const calendar = getCalendar(state);
  const worldScale = getWorldSize(state) / WORLD_SIZE;
  const mapWidth = MAP_WIDTH * worldScale,
    mapHeight = MAP_HEIGHT * worldScale;
  const sectorCount = getWorldSectorCount(state);
  const sun = getGroundLight(state);
  ctx.drawImage(terrain, 0, 0, mapWidth, mapHeight);
  drawMapSurfaceMotion(ctx, state, terrain, time, viewport, atmosphereOptions?.reducedMotion);
  drawRiverFords(ctx, state, viewport);
  drawRegionalRoutes(ctx, state, viewport);
  const nearHome = (target: WorldTarget | null) =>
    target?.type === 'point' && Math.hypot(target.x - state.home.x, target.y - state.home.y) <= 10;
  drawCampground(ctx, state, isGroupActive || nearHome(selected) || nearHome(hovered));
  drawMapGroundShadows(ctx, state, viewport, sun);
  if (selected?.type === 'boat') {
    const vessel = state.boats?.find((boat) => boat.id === selected.id);
    if (vessel) drawObservedVoyage(ctx, state, vessel, atmosphereOptions?.pixelRatio);
  }
  // Artwork can extend above its anchor. Leave a margin so crowns and smoke never pop at edges.
  const inView = (point: { x: number; y: number }) =>
    !viewport ||
    (point.x >= viewport.minX - 16 &&
      point.x <= viewport.maxX + 16 &&
      point.y >= viewport.minY - 16 &&
      point.y <= viewport.maxY + 16);
  const lineScale = Math.max(0.1, Math.hypot(ctx.getTransform().a, ctx.getTransform().b));
  const overviewNature = usesOverviewNature(lineScale, atmosphereOptions?.pixelRatio);
  const workingTargets = new Set(
    state.units.filter((unit) => unit.hp > 0 && unit.targetId).map((unit) => unit.targetId),
  );
  const motions = new Map(
    state.units
      .filter((u) => u.hp > 0)
      .map(
        (unit) =>
          [
            unit.id,
            observeUnitMotion(motionSession, unit, state.time, time, state.paused),
          ] as const,
      ),
  );
  const renderUnits = new Map(
    state.units.map((unit) => {
      const motion = motions.get(unit.id);
      return [
        unit.id,
        motion ? { ...unit, x: motion.displayX, y: motion.displayY } : unit,
      ] as const;
    }),
  );
  const renderBoats = new Map(
    (state.boats ?? [])
      .filter((boat) => boat.hp > 0)
      .map((boat) => {
        const next = boat.route?.[boat.routeIndex ?? 0];
        const motion = observeUnitMotion(
          motionSession,
          { ...boat, action: boat.status, tx: next?.x, ty: next?.y },
          state.time,
          time,
          state.paused,
        );
        return [boat.id, { ...boat, x: motion.displayX, y: motion.displayY }] as const;
      }),
  );
  const animalPositions = new Map<string, MapEntity>();
  const renderEntities = new Map(
    state.entities.map((entity) => {
      if (!['deer', 'wolf', 'alpha', 'mammoth'].includes(entity.kind) || entity.hp <= 0)
        return [entity.id, entity] as const;
      animalPositions.set(entity.id, entity);
      const motion = observeUnitMotion(motionSession, entity, state.time, time, state.paused);
      return [entity.id, { ...entity, x: motion.displayX, y: motion.displayY }] as const;
    }),
  );
  motionSession.animalHitParts.clear();
  const animalContext: AnimalAnimationContext = {
    reducedMotion: atmosphereOptions?.reducedMotion,
    units: state.units,
    simulationTime: state.time,
    sessionKey: motionSession,
    isNight: calendar.isNight,
    positionOf: (id) => animalPositions.get(id),
    isUnitVisible: (unit) => isVisibleAt(state, unit.x, unit.y),
    recordHitParts: (id, parts) => motionSession.animalHitParts.set(id, parts),
  };
  const piles = getGroundPiles(state);
  const custodians = new Map(getCustodianStatuses(state).map((status) => [status.unitId, status]));
  const focused = hovered?.type === 'building' ? hovered : selected;
  const fire =
    focused?.type === 'building'
      ? state.buildings.find((b) => b.id === focused.id && b.kind === 'campfire')
      : undefined;
  if (
    fire?.active &&
    fire.hp > 0 &&
    fire.completed !== false &&
    isPlayerBuilding(state, fire) &&
    isVisibleAt(state, fire.x, fire.y)
  ) {
    const center = worldPoint(fire.x, fire.y);
    ctx.save();
    ctx.beginPath();
    // This range uses world metres; the flame sprite itself is deliberately small.
    ctx.ellipse(
      center.x,
      center.y,
      FIRE_HEAT.radius * 2.4,
      FIRE_HEAT.radius * 1.6,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = '#d49b3912';
    ctx.fill();
    ctx.strokeStyle = '#aa792872';
    ctx.lineWidth = 1.2 / lineScale;
    ctx.setLineDash([5 / lineScale, 5 / lineScale]);
    ctx.stroke();
    if (state.playMode === 'guided') {
      ctx.beginPath();
      ctx.ellipse(
        center.x,
        center.y,
        FIRE_HEAT.guidedCoreRadius * 2.4,
        FIRE_HEAT.guidedCoreRadius * 1.6,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = '#e9b54732';
      ctx.fill();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#b77d22bb';
      ctx.lineWidth = 1.5 / lineScale;
      ctx.stroke();
    }
    ctx.restore();
  }
  const liveAnchor =
    groupAnchor && !state.urbanized
      ? groupAnchor.type === 'unit'
        ? (state.units.find((u) => u.id === groupAnchor.id && u.hp > 0) ?? groupAnchor)
        : groupAnchor.type === 'boat'
          ? (renderBoats.get(groupAnchor.id ?? '') ?? groupAnchor)
          : groupAnchor
      : null;
  const explicitGroup = isCustomGroupAnchor(groupAnchor)
    ? customGroupMembers(state, groupAnchor)
    : isAllAdultsAnchor(groupAnchor)
      ? selectableTribeAdults(state)
      : undefined;
  const explicitGroupIds = explicitGroup
    ? new Set(explicitGroup.map((unit) => unit.id))
    : undefined;

  if (isGroupActive && (isAllAdultsAnchor(groupAnchor) || isCustomGroupAnchor(groupAnchor))) {
    ctx.save();
    ctx.strokeStyle = '#b98839cc';
    ctx.lineWidth = 1.25 / lineScale;
    for (const person of explicitGroup ?? []) {
      if (!isVisibleAt(state, person.x, person.y)) continue;
      const p = worldPoint(person.x, person.y);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 2.3 * 2.4, 2.3 * 1.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (liveAnchor && isGroupActive) {
    const p = worldPoint(liveAnchor.x, liveAnchor.y);
    ctx.save();
    const pulse = 0.5 + Math.sin(time * 3) * 0.15;
    ctx.strokeStyle = `rgba(187, 138, 57, ${pulse + 0.25})`;
    ctx.fillStyle = 'rgba(217, 169, 78, 0.035)';
    ctx.lineWidth = 1.5 / lineScale;
    ctx.setLineDash([7 / lineScale, 5 / lineScale]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 15 * 2.4, 15 * 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Animazione ad onda del gruppo (ping quando viene cliccato/spostato)
  if (ping && time - ping.time >= 0 && time - ping.time <= 1.0) {
    const progress = (time - ping.time) / 1.0;
    const r = progress * 15;
    const p = worldPoint(ping.x, ping.y);
    const alpha = (1 - progress) * 0.75;
    ctx.save();
    ctx.strokeStyle = `rgba(217, 169, 78, ${alpha})`;
    ctx.lineWidth = 1.3 * (1 - progress * 0.4);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 2.4, r * 1.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (orderFeedback && time - orderFeedback.time < ORDER_FEEDBACK_DURATION) {
    const elapsed = time - orderFeedback.time;
    const shown = (point: { x: number; y: number }) =>
      inView(point) && isVisibleAt(state, point.x, point.y);
    const workers = orderFeedback.unitIds.flatMap((id) => {
      const person = renderUnits.get(id);
      return person && person.hp > 0 && shown(person) && !unitIsSeatedAboard(state, person)
        ? [worldPoint(person.x, person.y)]
        : [];
    });
    drawOrderFeedback(
      ctx,
      workers,
      orderFeedback.destinations.filter(shown).map((point) => worldPoint(point.x, point.y)),
      elapsed,
      (atmosphereOptions?.pixelRatio ?? 1) / lineScale,
      atmosphereOptions?.reducedMotion,
    );
  }
  const liveTarget = (target: WorldTarget) =>
    target.type === 'unit'
      ? (renderUnits.get(target.id ?? '') ?? target)
      : target.type === 'entity'
        ? (groundPileFor(state, target.id, piles) ?? renderEntities.get(target.id ?? '') ?? target)
        : target.type === 'boat'
          ? (renderBoats.get(target.id ?? '') ?? target)
          : target.type === 'city'
            ? (state.cities.find((c) => c.id === target.id) ?? target)
            : target.type === 'battalion'
              ? (() => {
                  const army = state.battalions.find((b) => b.id === target.id);
                  return army ? getBattalionDisplayPoint(state, army) : target;
                })()
              : target.type === 'caravan'
                ? (state.caravans.find((c) => c.id === target.id) ?? target)
                : target;
  const sprite = (point: { x: number; y: number }, draw: () => void, scale = SPRITE_SCALE) => {
    const p = worldPoint(point.x, point.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);
    ctx.translate(-p.x, -p.y);
    draw();
    ctx.restore();
  };
  if (selected) {
    const p = liveTarget(selected);
    sprite(
      p,
      () => drawSelection(ctx, p.x, p.y, time, commandReady),
      selected.type === 'unit'
        ? UNIT_ART_SCALE
        : ['city', 'battalion', 'caravan', 'boat'].includes(selected.type)
          ? 1
          : SPRITE_SCALE,
    );
  }
  if (hovered && hovered.id !== selected?.id) {
    const p = liveTarget(hovered);
    sprite(
      p,
      () => drawSelection(ctx, p.x, p.y, time, commandReady, true),
      hovered.type === 'unit'
        ? UNIT_ART_SCALE
        : ['city', 'battalion', 'caravan', 'boat'].includes(hovered.type)
          ? 1
          : SPRITE_SCALE,
    );
  }
  const objects: { y: number; draw: () => void }[] = [];
  const readTracks = !overviewNature && hasConcept(state, 'O_04');
  const quarry = readTracks
    ? new Set(
        state.units
          .filter(
            (unit) =>
              unit.hp > 0 &&
              (unit.action === 'hunting' || unit.action === 'combat') &&
              unit.command?.includes('V_03') &&
              (!unit.factionId || unit.factionId === 'player'),
          )
          .map((unit) => unit.targetId),
      )
    : undefined;
  const trackedAnimals: WildlifeTrackSubject[] = [];
  for (const entity of renderEntities.values()) {
    if (
      entity.kind === 'ground' ||
      (entity.amount <= 0 && !['tree', 'stone'].includes(entity.kind)) ||
      !inView(entity) ||
      !isVisibleAt(state, entity.x, entity.y) ||
      (entity.kind === 'ore' && !hasConcept(state, 'O_07'))
    )
      continue;
    if (
      entity.kind === 'wolf' &&
      !calendar.isNight &&
      !entity.attacked &&
      !state.units.some((u) => u.hp > 0 && Math.hypot(u.x - entity.x, u.y - entity.y) < 20)
    )
      continue;
    if (
      quarry &&
      entity.hp > 0 &&
      (selected?.id === entity.id || quarry.has(entity.id)) &&
      leavesWildlifeTracks(entity)
    ) {
      if (selected?.id === entity.id) trackedAnimals.unshift(entity);
      else trackedAnimals.push(entity);
    }
    const unknown =
      (entity.kind === 'tree' && !hasConcept(state, 'O_03')) ||
      (entity.kind === 'stone' && !hasConcept(state, 'O_02')) ||
      (entity.kind === 'fishery' && !hasConcept(state, 'O_04'));
    objects.push({
      y: entity.y,
      draw: () => {
        if (
          overviewNature &&
          entity.kind !== 'fishery' &&
          selected?.id !== entity.id &&
          hovered?.id !== entity.id &&
          !workingTargets.has(entity.id)
        ) {
          const point = worldPoint(entity.x, entity.y);
          drawOverviewNature(
            ctx,
            entity,
            state.seasonIndex,
            unknown,
            point.x,
            point.y,
            SPRITE_SCALE,
          );
          return;
        }
        sprite(entity, () => {
          drawEntity(
            ctx,
            entity,
            time,
            state.seasonIndex,
            selected?.id === entity.id,
            unknown,
            animalContext,
          );
        });
      },
    });
  }
  for (const pile of piles) {
    if (!inView(pile) || !isVisibleAt(state, pile.entity.x, pile.entity.y)) continue;
    objects.push({
      y: pile.y + 0.1,
      draw: () => sprite(pile, () => drawGroundPile(ctx, state, pile)),
    });
  }
  for (const stock of getCampStockSlots(state)) {
    if (!inView(stock) || !isVisibleAt(state, stock.x, stock.y)) continue;
    objects.push({
      y: stock.y,
      draw: () => sprite(stock, () => drawCampStock(ctx, stock)),
    });
  }
  if (!state.urbanized) {
    let sites:
      | Map<string, { x: number; y: number; kind: BuildingKind; progress: number }>
      | undefined;
    for (const unit of state.units) {
      const kind = unit.buildingKind;
      if (
        unit.hp <= 0 ||
        unit.action !== 'building' ||
        unit.progress <= 0 ||
        !kind ||
        !paintedConstructionKinds.has(kind) ||
        unit.tx === undefined ||
        unit.ty === undefined ||
        !isVisibleAt(state, unit.x, unit.y)
      )
        continue;
      const site = { x: unit.tx, y: unit.ty, kind, progress: unit.progress };
      if (!inView(site) || !isVisibleAt(state, site.x, site.y)) continue;
      const key = `${site.x}:${site.y}`;
      sites ??= new Map();
      const existing = sites.get(key);
      if (!existing || existing.progress < site.progress) sites.set(key, site);
    }
    for (const site of sites?.values() ?? []) {
      objects.push({
        y: site.y - 0.1,
        draw: () =>
          sprite(site, () => {
            const point = worldPoint(site.x, site.y);
            ctx.translate(point.x, point.y);
            drawConstructionSite(ctx, site.kind, site.progress / CORE_DEFAULTS.constructionSeconds);
          }),
      });
    }
  }
  for (const b of state.buildings.filter(
    (b) =>
      b.hp > 0 &&
      (!state.urbanized || b.kind === 'harbor') &&
      inView(b) &&
      isVisibleAt(state, b.x, b.y),
  ))
    objects.push({
      y: b.y,
      draw: () =>
        b.kind === 'harbor'
          ? drawHarbor(ctx, state, b)
          : sprite(b, () =>
              drawBuilding(
                ctx,
                b,
                time,
                b.kind === 'foundry' ? isFoundryProducing(state, b) : undefined,
                calendar.season,
              ),
            ),
    });
  for (const boat of renderBoats.values()) {
    if (!inView(boat) || !isVisibleAt(state, boat.x, boat.y)) continue;
    objects.push({
      y: boat.y + 0.2,
      draw: () => drawBoat(ctx, state, boat, time, atmosphereOptions?.reducedMotion),
    });
  }
  for (const unit of [...renderUnits.values()].filter(
    (u) =>
      u.hp > 0 &&
      !unitIsSeatedAboard(state, u) &&
      inView(u) &&
      isVisibleAt(state, u.x, u.y) &&
      (!state.urbanized ||
        (u.factionId !== undefined && u.factionId !== 'player') ||
        u.isKing ||
        ['delegating', 'frontline', 'frontline-returning'].includes(u.action)),
  )) {
    if (!overviewNature) {
      const stage = getLifeStage(unit);
      const size =
        unit.action === 'sleeping' || stage === 'child' || stage === 'newborn' ? 0.55 : 1;
      drawMapPersonShadow(ctx, unit, sun, size);
    }
    objects.push({
      y: unit.y + 0.3,
      draw: () =>
        sprite(
          unit,
          () => {
            const isGroupMember = !!(
              isGroupActive &&
              (explicitGroupIds
                ? explicitGroupIds.has(unit.id)
                : liveAnchor &&
                  (groupAnchor?.type === 'boat'
                    ? unit.boatId === groupAnchor.id
                    : unit.age >= 4 &&
                      Math.hypot(unit.x - liveAnchor.x, unit.y - liveAnchor.y) <= 15))
            );
            const actual = state.units.find((u) => u.id === unit.id)!;
            const target =
              state.entities.find((e) => e.id === actual.targetId) ??
              state.buildings.find(
                (b) => b.id === actual.jobBuildingId || b.id === actual.targetId,
              ) ??
              (actual.action === 'guarding'
                ? state.buildings.find(
                    (b) =>
                      b.kind === 'campfire' &&
                      b.hp > 0 &&
                      Math.hypot(b.x - actual.x, b.y - actual.y) <= 15,
                  )
                : undefined) ??
              state.units.find((u) => u.id === actual.targetId) ??
              state.boats?.find((boat) => boat.id === actual.targetBoatId) ??
              (actual.tx !== undefined && actual.ty !== undefined
                ? { x: actual.tx, y: actual.ty }
                : undefined);
            const motion = motions.get(unit.id);
            const equipment = visibleUnitEquipment(state, actual);
            const carriedResource = actual.carry?.resource;
            const carryRecognized =
              carriedResource !== undefined && resourceKnown(state, carriedResource);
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
            const targetFacing =
              target && Math.abs(target.x - unit.x) > 0.1
                ? target.x > unit.x
                  ? 1
                  : -1
                : undefined;
            const recentEvent =
              state.time - (actual.lastEventAt?.DELIVERY ?? -Infinity) < 0.6
                ? 'deposit'
                : state.time - (actual.lastEventAt?.MEAL ?? -Infinity) < 0.8
                  ? 'meal'
                  : undefined;
            const pose = getUnitAnimation(actual, time, {
              moving: motion?.moving ?? false,
              facing: motion?.moving ? motion.facing : (targetFacing ?? motion?.facing),
              targetKind: target && 'kind' in target ? target.kind : undefined,
              target,
              ready,
              equipment,
              wideCarry:
                carryRecognized && (carriedResource === 'wood' || carriedResource === 'spear'),
              recentEvent,
            });
            const workSource = target && 'amount' in target ? target : undefined;
            drawMapWorkEffects(ctx, worldPoint(unit.x, unit.y), actual, pose, {
              moving: motion?.moving ?? false,
              ready,
              source: workSource,
              sourceVisible: !!workSource && isVisibleAt(state, workSource.x, workSource.y),
              resourceKnown:
                !!workSource &&
                (workSource.kind === 'tree'
                  ? hasConcept(state, 'O_03')
                  : workSource.kind === 'ore'
                    ? hasConcept(state, 'O_07')
                    : hasConcept(state, 'O_02')),
              reducedMotion: atmosphereOptions?.reducedMotion,
            });
            drawUnit(
              ctx,
              unit,
              time,
              selected?.id === unit.id && hasConcept(state, 'S_02'),
              carryRecognized,
              custodians.get(unit.id),
              isGroupMember,
              (state.tribeEvents ?? []).some(
                (event) =>
                  event.kind === 'birth' &&
                  event.unitId === unit.id &&
                  state.time >= event.time &&
                  state.time - event.time < 5,
              ),
              equipment,
              hasConcept(state, 'O_08'),
              pose,
              foreignUnitDisposition(state, actual),
            );
          },
          UNIT_ART_SCALE,
        ),
    });
  }
  const visibleCities = state.cities.filter(
    (c) =>
      (!viewport ||
        (c.x >= viewport.minX - 35 &&
          c.x <= viewport.maxX + 35 &&
          c.y >= viewport.minY - 40 &&
          c.y <= viewport.maxY + 40)) &&
      isVisibleAt(state, c.x, c.y) &&
      c.factionId !== 'ruins',
  );
  const pixelRatio = atmosphereOptions?.pixelRatio ?? 1;
  const labelScale = Math.max(0.05, lineScale / pixelRatio);
  const nameSize = state.tier >= 4 ? Math.max(10, Math.min(16, 10 * labelScale)) / labelScale : 10;
  const labelTransform = ctx.getTransform();
  const labelOffsetX = labelTransform.e / pixelRatio,
    labelOffsetY = labelTransform.f / pixelRatio;
  const numberedCities = hasConcept(state, 'O_08');
  ctx.save();
  ctx.font = `${nameSize}px Georgia`;
  const cityLabelPlan =
    state.tier >= 4
      ? planCityLabels(
          visibleCities.map((city) => ({
            id: city.id,
            x: city.x * 2.4 * labelScale + labelOffsetX,
            baseline:
              city.y * 1.6 * labelScale +
              labelOffsetY +
              Math.max(27 * labelScale, nameSize * labelScale + 6),
            width: ctx.measureText(city.name).width * labelScale,
            ascent: nameSize * labelScale + 2,
            descent: numberedCities ? nameSize * labelScale + 4 : 2,
            priority:
              selected?.type === 'city' && selected.id === city.id
                ? 100
                : hovered?.type === 'city' && hovered.id === city.id
                  ? 90
                  : city.factionId === 'player'
                    ? 20
                    : 0,
            selected: selected?.type === 'city' && selected.id === city.id,
          })),
          {
            minX: 8,
            minY: 8,
            maxX: Math.max(9, ctx.canvas.width / pixelRatio - 8),
            maxY: Math.max(9, ctx.canvas.height / pixelRatio - 8),
          },
        )
      : undefined;
  ctx.restore();
  const cityCaptions: (() => void)[] = [];
  for (const city of visibleCities)
    objects.push({
      y: city.y,
      draw: () => {
        const p = worldPoint(city.x, city.y),
          own = city.factionId === 'player';
        if (state.tier >= 4) {
          ctx.save();
          ctx.translate(p.x, p.y);
          drawPainterlyCity(ctx, state, city, time, {
            reducedMotion: atmosphereOptions?.reducedMotion,
          });
          ctx.restore();
        } else {
          oval(ctx, p.x, p.y + 2, 19, 7, '#3a4b3025');
          sprite(
            city,
            () => {
              for (let i = 0; i < 5; i++)
                drawBuilding(
                  ctx,
                  {
                    id: 'city-roof',
                    kind: i === 4 && city.capital ? 'palace' : 'house',
                    x: city.x + (i % 3) * 11 - 10,
                    y: city.y + Math.floor(i / 3) * 15 - 8,
                    hp: 400,
                    active: true,
                  },
                  time,
                  undefined,
                  calendar.season,
                );
            },
            0.45,
          );
          // Urbanization keeps the actual institutions visible around the city node.
          const institutions = state.buildings.filter(
            (b) =>
              b.cityId === city.id &&
              b.hp > 0 &&
              b.completed !== false &&
              ['walls', 'market', 'court', 'temple', 'archive', 'school', 'workshop'].includes(
                b.kind,
              ),
          );
          for (let i = 0; i < institutions.length; i++) {
            const angle = -Math.PI + (i * Math.PI * 2) / Math.max(7, institutions.length);
            const building = {
              ...institutions[i],
              x: city.x + Math.cos(angle) * 18,
              y: city.y + Math.sin(angle) * 22,
            };
            sprite(
              building,
              () => drawBuilding(ctx, building, time, undefined, calendar.season),
              0.18,
            );
          }
        }
        ctx.fillStyle = own ? '#456a48' : '#a57855';
        const flagY = state.tier >= 4 ? -42 : -27;
        ctx.fillRect(p.x - 1, p.y + flagY, 1.4, 15);
        polygon(
          ctx,
          [
            [p.x, p.y + flagY],
            [p.x + 11, p.y + flagY + 4],
            [p.x, p.y + flagY + 8],
          ],
          own ? '#6d8b54' : '#b38e6c',
        );
        const caption = () => {
          const placement = cityLabelPlan?.get(city.id);
          if (state.tier >= 4 && !placement) return;
          ctx.font = `${nameSize}px Georgia`;
          ctx.textAlign = 'center';
          const labelMargin = 8 / labelScale;
          const labelMin = viewport ? viewport.minX * 2.4 + labelMargin : 0;
          const labelMax = viewport ? viewport.maxX * 2.4 - labelMargin : mapWidth;
          const labelWidth = placement
            ? placement.width / labelScale
            : Math.max(1, labelMax - labelMin);
          const labelX = placement
            ? (placement.x - labelOffsetX) / labelScale
            : boundedMapLabelX(p.x, ctx.measureText(city.name).width, labelMin, labelMax);
          const nameBaseline = placement
            ? (placement.baseline - labelOffsetY) / labelScale
            : p.y + 23;
          if (placement?.displaced) {
            const anchorX = p.x * labelScale + labelOffsetX,
              anchorY = p.y * labelScale + labelOffsetY;
            const edgeX = Math.max(placement.left, Math.min(placement.right, anchorX));
            const edgeY = anchorY < placement.top ? placement.top : placement.bottom;
            ctx.save();
            ctx.strokeStyle = '#546b4a77';
            ctx.lineWidth = 0.7 / labelScale;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo((edgeX - labelOffsetX) / labelScale, (edgeY - labelOffsetY) / labelScale);
            ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = '#465b3d';
          ctx.strokeStyle = '#f8f3e3';
          ctx.lineWidth = state.tier >= 4 ? 2 / labelScale : 3;
          ctx.strokeText(city.name, labelX, nameBaseline, labelWidth);
          ctx.fillText(city.name, labelX, nameBaseline, labelWidth);
          if (numberedCities) {
            ctx.font = `${state.tier >= 4 ? Math.max(8, Math.min(10, 7 * labelScale)) / labelScale : 7}px sans-serif`;
            ctx.fillStyle = '#7e896c';
            ctx.fillText(
              `${Object.values(city.cohorts).reduce((n, v) => n + v, 0)}`,
              labelX,
              state.tier >= 4 ? nameBaseline + nameSize + 2 / labelScale : p.y + 33,
            );
          }
        };
        if (state.tier >= 4) cityCaptions.push(caption);
        else caption();
      },
    });
  for (const b of state.battalions.filter(
    (b) => b.hp > 0 && inView(getBattalionDisplayPoint(state, b)) && isVisibleAt(state, b.x, b.y),
  ))
    objects.push({
      y: getBattalionDisplayPoint(state, b).y,
      draw: () => {
        const display = getBattalionDisplayPoint(state, b);
        const p = worldPoint(display.x, display.y);
        if (display.x !== b.x || display.y !== b.y) {
          const anchor = worldPoint(b.x, b.y);
          line(
            ctx,
            [
              [anchor.x, anchor.y],
              [p.x, p.y],
            ],
            '#9c81644d',
            0.65,
          );
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        drawPainterlyBattalion(ctx, b, time);
        ctx.restore();
      },
    });
  for (const c of state.caravans.filter(
    (c) => c.hp > 0 && !c.arrived && inView(c) && isVisibleAt(state, c.x, c.y),
  ))
    objects.push({
      y: c.y,
      draw: () => {
        const p = worldPoint(c.x, c.y);
        ctx.save();
        ctx.translate(p.x, p.y);
        drawPainterlyCaravan(ctx, c, time);
        ctx.restore();
      },
    });
  drawWildlifeTracks(
    ctx,
    motionSession,
    trackedAnimals,
    state.time,
    state.paused,
    {
      visible: (point) => inView(point) && isVisibleAt(state, point.x, point.y),
      dry: (point) => isPaintedDryLand(state, point),
    },
    calendar.season === 3,
    atmosphereOptions?.reducedMotion,
  );
  objects.sort((a, b) => a.y - b.y).forEach((o) => o.draw());
  const fog = drawMapSceneLight(ctx, state, calendar.canonicalPhase, mapWidth, mapHeight, viewport);
  drawRegionalSieges(ctx, state, time, { ...atmosphereOptions, viewport });
  for (const caption of cityCaptions) caption();
  for (const spark of state.sparks) {
    if (spark.deferred) continue;
    const u = renderUnits.get(spark.unitId);
    if (!u || u.hp <= 0 || !inView(u)) continue;
    sprite(
      u,
      () => {
        const p = worldPoint(u.x, u.y),
          x = p.x,
          y = p.y - 36 + Math.sin(time * 3) * 2;
        const glow = ctx.createRadialGradient(x, y, 1, x, y, 25);
        glow.addColorStop(0, '#f9e4a477');
        glow.addColorStop(1, '#f9e4a400');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 25, y - 25, 50, 50);
        polygon(
          ctx,
          [
            [x, y - 10],
            [x + 8, y],
            [x, y + 10],
            [x - 8, y],
          ],
          '#f7e5b0',
        );
        ctx.strokeStyle = '#a38740';
        ctx.lineWidth = 1;
        ctx.stroke();
        line(
          ctx,
          [
            [x + 1, y - 6],
            [x - 3, y + 1],
            [x + 2, y + 1],
            [x - 1, y + 6],
          ],
          '#987c35',
          2,
        );
      },
      UNIT_ART_SCALE,
    );
  }
  if (hasConcept(state, 'O_10') && hasPhysicalCamp(state)) {
    const p = worldPoint(state.home.x, state.home.y),
      radius = visibleBorderRadius(state);
    ctx.strokeStyle = '#a5ae6a99';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, radius * 2.4, radius * 1.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (state.tier >= 4) {
    ctx.strokeStyle = '#8c947738';
    ctx.lineWidth = 0.5;
    for (let i = 1; i < sectorCount; i++) {
      ctx.beginPath();
      ctx.moveTo((i * mapWidth) / sectorCount, 0);
      ctx.lineTo((i * mapWidth) / sectorCount, mapHeight);
      ctx.moveTo(0, (i * mapHeight) / sectorCount);
      ctx.lineTo(mapWidth, (i * mapHeight) / sectorCount);
      ctx.stroke();
    }
  }
  drawUnchartedGround(
    ctx,
    state,
    sectorCount,
    mapWidth,
    mapHeight,
    fogPigment(fog),
    fogPigment(fog, 0),
    viewport,
  );

  drawMapAtmosphere(ctx, state, time, viewport, atmosphereOptions);

  // A few birds provide scale, never gameplay information.
  ctx.strokeStyle = '#546d534d';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < (atmosphereOptions?.reducedMotion ? 0 : 3); i++) {
    const x = ((time * 3 + 140 * worldScale + i * 17) % (mapWidth + 200)) - 100,
      y = 130 * worldScale + Math.sin(time * 0.04 + i) * 15 + i * 9;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 2);
    ctx.quadraticCurveTo(x - 2, y - 4 - Math.sin(time * 2) * 2, x, y);
    ctx.quadraticCurveTo(x + 2, y - 4 - Math.sin(time * 2) * 2, x + 4, y - 2);
    ctx.stroke();
  }
}

function drawUnchartedGround(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  sectorCount: number,
  width: number,
  height: number,
  paper: string,
  clearPaper: string,
  viewport?: { minX: number; minY: number; maxX: number; maxY: number },
) {
  const column = width / sectorCount;
  const row = height / sectorCount;
  const visible = (x: number, y: number) =>
    x >= 0 &&
    x < sectorCount &&
    y >= 0 &&
    y < sectorCount &&
    isVisibleAt(state, x * 100 + 50, y * 100 + 50);
  const feather = (x: number, y: number, dx: number, dy: number, w: number, h: number) => {
    const fade = ctx.createLinearGradient(x, y, x + dx, y + dy);
    fade.addColorStop(0, paper);
    fade.addColorStop(1, clearPaper);
    ctx.fillStyle = fade;
    ctx.fillRect(x + Math.min(0, dx), y + Math.min(0, dy), w, h);
  };

  for (let sy = 0; sy < sectorCount; sy++) {
    for (let sx = 0; sx < sectorCount; sx++) {
      if (
        viewport &&
        (sx * 100 > viewport.maxX ||
          (sx + 1) * 100 < viewport.minX ||
          sy * 100 > viewport.maxY ||
          (sy + 1) * 100 < viewport.minY)
      )
        continue;
      const x = sx * column;
      const y = sy * row;
      if (!visible(sx, sy)) {
        // Never blend the uncharted side with the hidden terrain cache.
        ctx.fillStyle = paper;
        ctx.fillRect(x, y, column + 0.5, row + 0.5);
      } else if (state.tier < 4) {
        const xFade = column * 0.071;
        const yFade = row * 0.071;
        if (sx > 0 && !visible(sx - 1, sy)) feather(x, y, xFade, 0, xFade, row);
        if (sx < sectorCount - 1 && !visible(sx + 1, sy))
          feather(x + column, y, -xFade, 0, xFade, row);
        if (sy > 0 && !visible(sx, sy - 1)) feather(x, y, 0, yFade, column, yFade);
        if (sy < sectorCount - 1 && !visible(sx, sy + 1))
          feather(x, y + row, 0, -yFade, column, yFade);
      }
    }
  }
}
