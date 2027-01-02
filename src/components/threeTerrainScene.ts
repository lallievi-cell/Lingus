import * as THREE from 'three';
import { createWildlife } from './valleyWildlife';
import { isSpecies } from './animalMotion';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GameState, Target } from '../game/types';
import { isWorldPointRevealed } from '../game/worldDimensions';
import { ORDER_FEEDBACK_DURATION, type MapOrderFeedback } from './mapOrderFeedback';
import { getCalendar } from '../game/calendar';
import { projectTerrain } from './renderer3dProjection';

const biomeColors = {
  forest: 0x657d4b,
  plain: 0x7d9160,
  mountain: 0x99978b,
  river: 0x507e89,
  wetland: 0x718c70,
  dryland: 0xb7a078,
  coast: 0xc3b28a,
  sea: 0x416e83,
};

export function createThreeTerrainScene(state: GameState) {
  const terrain = projectTerrain(state);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbcc9b9);
  const hemisphere = new THREE.HemisphereLight(0xfff1d6, 0x344c53, 1.35);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffe1b5, 1.8);
  sun.position.set(terrain.home.x - 35, 65, terrain.home.z - 45);
  sun.target.position.set(terrain.home.x, 0, terrain.home.z);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -55;
  sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55;
  sun.shadow.camera.bottom = -55;
  sun.shadow.camera.far = 160;
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00015;
  scene.add(sun);
  scene.fog = new THREE.FogExp2(0xbcc9b9, 0.0025);

  const geometry = new THREE.PlaneGeometry(1, 1, 32, 32);
  geometry.rotateX(-Math.PI / 2);
  // Multi-scale value noise avoids the previous repeating diagonal bands.
  const hash = (x: number, z: number) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x: number, z: number) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const u = fx * fx * (3 - 2 * fx);
    const v = fz * fz * (3 - 2 * fz);
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(hash(ix, iz), hash(ix + 1, iz), u),
      THREE.MathUtils.lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u),
      v,
    );
  };
  // Visual-only relief, blended across revealed sector boundaries.
  const reliefByBiome: Record<keyof typeof biomeColors, number> = {
    plain: 1.4, forest: 3.2, mountain: 13, river: 0.1,
    wetland: 0.45, dryland: 4.5, coast: 0.6, sea: 0,
  };
  const reliefSectors = terrain.sectors.filter((sector) => sector.biome !== null);
  const groundHeight = (x: number, z: number) => {
    const distance = Math.hypot(x - terrain.home.x, z - terrain.home.z);
    const outsideCamp = THREE.MathUtils.smoothstep(distance, 10, 32);
    let amplitude = 0;
    let weightSum = 0;
    for (const sector of reliefSectors) {
      const dx = Math.abs(x - sector.center.x) / sector.size;
      const dz = Math.abs(z - sector.center.z) / sector.size;
      if (dx >= 0.8 || dz >= 0.8 || sector.biome === null) continue;
      const weight = (1 - THREE.MathUtils.smoothstep(dx, 0.2, 0.8)) *
        (1 - THREE.MathUtils.smoothstep(dz, 0.2, 0.8));
      amplitude += reliefByBiome[sector.biome] * weight;
      weightSum += weight;
    }
    const relief = weightSum > 0 ? amplitude / weightSum : 0;
    const broad = noise(x * 0.025, z * 0.025);
    const detail = noise(x * 0.09, z * 0.09);
    return outsideCamp * relief * (broad * 0.78 + detail * 0.22 - 0.35);
  };
  const textureSize = 256;
  const pixels = new Uint8Array(textureSize * textureSize * 4);
  for (let z = 0; z < textureSize; z++) {
    for (let x = 0; x < textureSize; x++) {
      const grain = hash(x, z);
      const clump = noise(x * 0.17, z * 0.17);
      const value = Math.round(178 + 48 * clump + 28 * grain);
      pixels.set([value, value, value, 255], (z * textureSize + x) * 4);
    }
  }
  const groundDetail = new THREE.DataTexture(pixels, textureSize, textureSize);
  groundDetail.wrapS = groundDetail.wrapT = THREE.RepeatWrapping;
  groundDetail.repeat.set(16, 16);
  groundDetail.magFilter = THREE.LinearFilter;
  groundDetail.minFilter = THREE.LinearMipmapLinearFilter;
  groundDetail.generateMipmaps = true;
  groundDetail.needsUpdate = true;
  const groundWetness = { value: 0 };
  const groundSeason = { value: 0 };
  const snowCover = { value: 0 };
  let snowTarget = 0;
  const waterTime = { value: 0 };
  const waterWind = { value: 0.18 };
  const waterMaterials: THREE.MeshStandardMaterial[] = [];
  const materials = new Map<number, THREE.MeshStandardMaterial>();
  const earth = new THREE.Color(0xa58b64);
  const tint = new THREE.Color();
  const biomePalette: Record<keyof typeof biomeColors, [number, number]> = {
    forest: [0x43583a, 0x78844d],
    plain: [0x71864e, 0xa2a76b],
    mountain: [0x686b66, 0xb4ad9c],
    river: [0x426b78, 0x779c9e],
    wetland: [0x475f49, 0x84917a],
    dryland: [0x987653, 0xcbb38b],
    coast: [0xb19a71, 0xe0cda6],
    sea: [0x345c76, 0x578e9a],
  };
  const biomeTints = Object.fromEntries(
    Object.entries(biomePalette).map(([key, pair]) => [key, pair.map((value) => new THREE.Color(value))]),
  ) as Record<keyof typeof biomeColors, THREE.Color[]>;
  const groundMeshes: THREE.Mesh[] = [];
  const unknownTint = new THREE.Color(0x26332e);
  const frontierMaterials: THREE.MeshStandardMaterial[] = [];
  const frontierBackground = new THREE.Mesh(
    new THREE.PlaneGeometry(terrain.size * 5, terrain.size * 5),
    new THREE.MeshBasicMaterial({ color: 0xbcc9b9, fog: false }),
  );
  frontierBackground.rotation.x = -Math.PI / 2;
  frontierBackground.position.set(terrain.home.x, -4, terrain.home.z);
  scene.add(frontierBackground);
  for (const sector of terrain.sectors) {
    const color = sector.biome === null ? 0x26332e : biomeColors[sector.biome];
    let material = materials.get(color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color: sector.biome === null ? color : 0xffffff,
        roughness: sector.biome === 'river' || sector.biome === 'sea' ? 0.24 : sector.biome === 'wetland' ? 0.68 : 0.95,
        vertexColors: sector.biome !== null,
        map: sector.biome !== null && sector.biome !== 'river' && sector.biome !== 'sea' ? groundDetail : null,
        bumpMap: sector.biome !== null && sector.biome !== 'river' && sector.biome !== 'sea' ? groundDetail : null,
        bumpScale: sector.biome === 'mountain' ? 0.13 : sector.biome === 'coast' ? 0.025 : 0.045,

      });
      if (sector.biome !== null && sector.biome !== 'river' && sector.biome !== 'sea') {
        material.onBeforeCompile = (shader) => {
          shader.uniforms.groundWetness = groundWetness;
          shader.uniforms.groundSeason = groundSeason;
          shader.uniforms.snowCover = snowCover;
          shader.vertexShader = 'varying vec3 groundWorld;\n' + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\ngroundWorld = (modelMatrix * vec4(position, 1.0)).xyz;');
          shader.fragmentShader = 'uniform float groundWetness; uniform float groundSeason; uniform float snowCover; varying vec3 groundWorld;\n' + shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec2 p = groundWorld.xz;
            float surfaceVariation = sin(p.x * 0.73 + sin(p.y * 0.47) * 2.0) * cos(p.y * 0.64);
            float grit = fract(sin(dot(floor(p * 18.0), vec2(12.9898, 78.233))) * 43758.5453);
            float stone = smoothstep(0.94, 0.99, grit);
            diffuseColor.rgb *= 0.94 + surfaceVariation * 0.08 + grit * 0.08;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.22, stone * 0.45);
            if (groundSeason > 1.5 && groundSeason < 2.5) {
              float litter = smoothstep(0.91, 0.98, grit) * smoothstep(-0.2, 0.6, surfaceVariation);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.29, 0.13, 0.045), litter * 0.6);
            }
            float snowMask = smoothstep(0.25, 0.65, snowCover + surfaceVariation * 0.18 + grit * 0.07);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.85, 0.89) * (0.93 + grit * 0.07), snowMask * 0.85);
            diffuseColor.rgb *= 1.0 - groundWetness * (0.13 + surfaceVariation * 0.05);
          `);
          shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, groundWetness * 0.65);');
        };
        material.customProgramCacheKey = () => 'lingus-ground-layered-v1';
      }
      if (sector.biome === 'river' || sector.biome === 'sea') {
        const river = sector.biome === 'river';
        material.roughness = river ? 0.3 : 0.18;
        material.metalness = 0.12;
        material.onBeforeCompile = (shader) => {
          shader.uniforms.waterTime = waterTime;
          shader.uniforms.waterWind = waterWind;
          shader.vertexShader = 'varying vec3 waterWorld;\n' + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nwaterWorld = (modelMatrix * vec4(position, 1.0)).xyz;');
          shader.fragmentShader = 'uniform float waterTime; uniform float waterWind; varying vec3 waterWorld;\n' + shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            float waveA = sin(waterWorld.x * ${river ? '1.6' : '0.55'} + waterWorld.z * 0.32 - waterTime * 1.6);
            float waveB = sin(waterWorld.z * 0.83 - waterWorld.x * 0.37 + waterTime * 0.9);
            float ripple = waveA * waveB;
            diffuseColor.rgb *= 1.0 + ripple * (0.055 + waterWind * 0.045);
            diffuseColor.rgb += vec3(0.13, 0.17, 0.18) * pow(max(0.0, ripple), 8.0) * (0.3 + waterWind * 0.3);
          `);
          shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            normal = normalize(normal + vec3(cos(waterWorld.x * 1.3 - waterTime * 1.6), sin(waterWorld.z * 0.8 + waterTime), 0.0) * (0.035 + waterWind * 0.04));
          `);
        };
        material.customProgramCacheKey = () => river ? 'lingus-river-v1' : 'lingus-sea-v1';
        waterMaterials.push(material);
      }
      if (sector.biome === null) {
        // Unexplored geography is represented only by the atmospheric background.
        material.visible = false;
      }
      materials.set(color, material);
    }
    const tileGeometry = geometry.clone();
    const vertices = tileGeometry.getAttribute('position');
    const colors = new Float32Array(vertices.count * 3);
    for (let i = 0; i < vertices.count; i++) {
      const x = sector.center.x + vertices.getX(i) * sector.size;
      const z = sector.center.z + vertices.getZ(i) * sector.size;
      vertices.setY(i, groundHeight(x, z));
      const broad = noise(x * 0.075, z * 0.075);
      const detail = noise(x * 0.32, z * 0.32);
      const distance = Math.hypot(x - terrain.home.x, z - terrain.home.z);
      const clearing = 1 - THREE.MathUtils.smoothstep(distance + (broad - 0.5) * 8, 5, 15);
      if (sector.biome === 'plain' || sector.biome === 'forest') {
        tint.copy(biomeTints[sector.biome][0]).lerp(biomeTints[sector.biome][1], broad).lerp(earth, clearing * 0.85);
        tint.multiplyScalar(0.82 + detail * 0.3);
        colors.set([tint.r, tint.g, tint.b], i * 3);
      } else if (sector.biome !== null) {
        const pair = biomeTints[sector.biome];
        tint.copy(pair[0]).lerp(pair[1], broad).multiplyScalar(0.86 + detail * 0.2);
        colors.set([tint.r, tint.g, tint.b], i * 3);
      } else {
        colors.set([1, 1, 1], i * 3);
      }
    }
    if (sector.biome !== null) {
      const neighbors = terrain.sectors.filter((tile) => tile.biome === null &&
        Math.abs(tile.center.x - sector.center.x) <= sector.size * 1.01 &&
        Math.abs(tile.center.z - sector.center.z) <= sector.size * 1.01);
      for (let i = 0; i < vertices.count; i++) {
        const x = sector.center.x + vertices.getX(i) * sector.size;
        const z = sector.center.z + vertices.getZ(i) * sector.size;
        let edge = 0;
        for (const tile of neighbors) {
          const dx = Math.max(0, Math.abs(x - tile.center.x) - tile.size / 2);
          const dz = Math.max(0, Math.abs(z - tile.center.z) - tile.size / 2);
          const distance = Math.hypot(dx, dz);
          const width = 18 + noise(x * 0.09, z * 0.09) * 12;
          edge = Math.max(edge, 1 - THREE.MathUtils.smoothstep(distance, 0, width));
        }
        tint.fromArray(colors, i * 3).lerp(unknownTint, edge);
        colors.set([tint.r, tint.g, tint.b], i * 3);
      }
    }
    tileGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    vertices.needsUpdate = true;
    tileGeometry.computeVertexNormals();
    const mesh = new THREE.Mesh(tileGeometry, material);
    mesh.position.set(sector.center.x, 0, sector.center.z);
    mesh.scale.set(sector.size, 1, sector.size);
    mesh.receiveShadow = true;
    mesh.userData.biome = sector.biome;
    mesh.userData.originalColors = colors.slice();
    groundMeshes.push(mesh);
    scene.add(mesh);
    if (sector.biome !== null) {
      const frontier = tileGeometry.clone();
      const positions = frontier.getAttribute('position');
      const alpha = new Float32Array(positions.count);
      const adjacent = terrain.sectors.filter(tile => tile.biome === null &&
        Math.abs(tile.center.x - sector.center.x) <= sector.size * 1.01 &&
        Math.abs(tile.center.z - sector.center.z) <= sector.size * 1.01);
      if (adjacent.length) {
        for (let i = 0; i < positions.count; i++) {
          const x = sector.center.x + positions.getX(i) * sector.size;
          const z = sector.center.z + positions.getZ(i) * sector.size;
          let opacity = 0;
          for (const tile of adjacent) {
            const distance = Math.hypot(Math.max(0, Math.abs(x-tile.center.x)-tile.size/2), Math.max(0, Math.abs(z-tile.center.z)-tile.size/2));
            opacity = Math.max(opacity, 1-THREE.MathUtils.smoothstep(distance,0,11+noise(x*0.08,z*0.08)*6));
          }
          alpha[i] = opacity;
          positions.setY(i, positions.getY(i)+0.08);
        }
        frontier.setAttribute('frontierAlpha',new THREE.BufferAttribute(alpha,1));
        const veil = new THREE.MeshStandardMaterial({color:0x26332e, transparent:true, depthWrite:false, roughness:1, fog:false, emissive:0x26332e, emissiveIntensity:0.12});
        veil.onBeforeCompile = shader => {
          shader.vertexShader = 'attribute float frontierAlpha; varying float vFrontierAlpha;\n'+shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFrontierAlpha = frontierAlpha;');
          shader.fragmentShader = 'varying float vFrontierAlpha;\n'+shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a *= vFrontierAlpha;');
        };
        veil.customProgramCacheKey=()=> 'lingus-frontier-alpha-v1';
        frontierMaterials.push(veil);
        const overlay=new THREE.Mesh(frontier,veil);
        overlay.position.copy(mesh.position);
        overlay.scale.copy(mesh.scale);
        overlay.renderOrder=2;
        scene.add(overlay);
      } else frontier.dispose();
    }
  }

  // Narrow visual shoreline strips, only between already revealed land and water.
  const shorePositions: number[] = [];
  const shoreColors: number[] = [];
  const shoreSand = new THREE.Color(0xc8b48c);
  const shoreFoam = new THREE.Color(0xc0d6d4);
  const isWater = (biome: string | null) => biome === 'river' || biome === 'sea';
  const shorePoint = (x: number, z: number, color: THREE.Color) => {
    shorePositions.push(x, groundHeight(x, z) + 0.045, z);
    shoreColors.push(color.r, color.g, color.b);
  };
  for (const sector of terrain.sectors) {
    if (!isWater(sector.biome)) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const neighbor = terrain.sectors.find((tile) =>
        Math.abs(tile.center.x - sector.center.x - dx * sector.size) < 0.01 &&
        Math.abs(tile.center.z - sector.center.z - dz * sector.size) < 0.01);
      if (!neighbor || neighbor.biome === null || isWater(neighbor.biome)) continue;
      for (let i = 0; i < 32; i++) {
        const along = (i / 32 - 0.5) * sector.size;
        const nextAlong = ((i + 1) / 32 - 0.5) * sector.size;
        const edgeX = sector.center.x + dx * sector.size / 2;
        const edgeZ = sector.center.z + dz * sector.size / 2;
        const aX = edgeX - dz * along;
        const aZ = edgeZ + dx * along;
        const bX = edgeX - dz * nextAlong;
        const bZ = edgeZ + dx * nextAlong;
        const widthA = 0.35 + noise(aX * 0.2, aZ * 0.2) * 0.85;
        const widthB = 0.35 + noise(bX * 0.2, bZ * 0.2) * 0.85;
        shorePoint(aX - dx * widthA, aZ - dz * widthA, shoreFoam);
        shorePoint(bX - dx * widthB, bZ - dz * widthB, shoreFoam);
        shorePoint(aX + dx * widthA, aZ + dz * widthA, shoreSand);
        shorePoint(bX - dx * widthB, bZ - dz * widthB, shoreFoam);
        shorePoint(bX + dx * widthB, bZ + dz * widthB, shoreSand);
        shorePoint(aX + dx * widthA, aZ + dz * widthA, shoreSand);
      }
    }
  }
  const shoreGeometry = new THREE.BufferGeometry();
  shoreGeometry.setAttribute('position', new THREE.Float32BufferAttribute(shorePositions, 3));
  shoreGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shoreColors, 3));
  shoreGeometry.computeVertexNormals();
  const shoreMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false });
  const shoreline = new THREE.Mesh(shoreGeometry, shoreMaterial);
  shoreline.receiveShadow = true;
  scene.add(shoreline);

  // Temporary silhouettes use real entity positions, not invented scenery.
  const markers = new THREE.Group();
  const people: { anchor: THREE.Group; fallback: THREE.Mesh; unit: GameState['units'][number] }[] = [];
  const markerGeometry = new THREE.SphereGeometry(1, 12, 8);
  const markerMaterial = new THREE.MeshStandardMaterial({ color: 0xc9b79a, roughness: 1 });
  for (const unit of state.units) {
    if (!isWorldPointRevealed(state, unit.x, unit.y)) continue;
    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.position.set(unit.x, groundHeight(unit.x, unit.y) + 1.5, unit.y);
    marker.scale.set(0.65, 1.5, 0.65);
    const anchor = new THREE.Group();
    anchor.position.set(unit.x, groundHeight(unit.x, unit.y), unit.y);
    marker.position.set(0, 1.5, 0);
    anchor.add(marker);
    markers.add(anchor);
    people.push({ anchor, fallback: marker, unit });
  }
  scene.add(markers);

  // Neutral natural silhouettes do not expose quantities or unknown resource names.
  const trunkGeometry = new THREE.CylinderGeometry(0.35, 0.55, 5, 7);
  const crownGeometry = new THREE.IcosahedronGeometry(3, 1);
  const rockGeometry = new THREE.IcosahedronGeometry(1.2, 2);
  const rockVertices = rockGeometry.getAttribute('position');
  const rockColors = new Float32Array(rockVertices.count * 3);
  const rockTint = new THREE.Color();
  const rockDark = new THREE.Color(0x64645b);
  const rockLight = new THREE.Color(0xb4ad98);
  for (let i = 0; i < rockVertices.count; i++) {
    const x = rockVertices.getX(i);
    const y = rockVertices.getY(i);
    const z = rockVertices.getZ(i);
    const shape = 0.78 + noise(x * 2.2 + 9, z * 2.2 + y * 1.8) * 0.42;
    rockVertices.setXYZ(i, x * shape, Math.max(-0.65, y * shape), z * shape);
    rockTint.copy(rockDark).lerp(rockLight, noise(x * 3 + y, z * 3) * 0.75 + 0.15);
    rockColors.set([rockTint.r, rockTint.g, rockTint.b], i * 3);
  }
  rockGeometry.setAttribute('color', new THREE.BufferAttribute(rockColors, 3));
  rockGeometry.computeVertexNormals();
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x65523b, roughness: 1 });
  const crownMaterial = new THREE.MeshStandardMaterial({ color: 0x45613c, roughness: 1 });
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.96, bumpMap: groundDetail, bumpScale: 0.09 });
  const trees: { anchor: THREE.Group; fallback: THREE.Group }[] = [];
  const resourceMeshes = new Map<string, THREE.Object3D>();
  for (const entity of state.entities) {
    if (!isWorldPointRevealed(state, entity.x, entity.y)) continue;
    if (entity.kind === 'tree' && entity.amount > 0) {
      const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
      trunk.position.set(entity.x, groundHeight(entity.x, entity.y) + 2.5, entity.y);
      const crown = new THREE.Mesh(crownGeometry, crownMaterial);
      crown.position.set(entity.x, groundHeight(entity.x, entity.y) + 6, entity.y);
      crown.scale.set(1, 1.25, 1);
      const anchor = new THREE.Group();
      anchor.position.set(entity.x, groundHeight(entity.x, entity.y), entity.y);
      trunk.position.set(0, 2.5, 0);
      crown.position.set(0, 6, 0);
      const fallback = new THREE.Group();
      fallback.add(trunk, crown);
      anchor.add(fallback);
      scene.add(anchor);
      trees.push({ anchor, fallback });
      resourceMeshes.set(entity.id, anchor);
    } else if (entity.kind === 'stone' || entity.kind === 'ore') {
      const rock = new THREE.Mesh(rockGeometry, rockMaterial);
      rock.position.set(entity.x, groundHeight(entity.x, entity.y) + 0.65, entity.y);
      const variant = hash(Math.floor(entity.x * 17), Math.floor(entity.y * 19));
      rock.scale.set(1.1 + variant * 0.6, 0.55 + variant * 0.35, 0.85 + (1 - variant) * 0.4);
      rock.rotation.y = variant * Math.PI * 2;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
      resourceMeshes.set(entity.id, rock);
    }
  }

  // MAP3D.02: fixed-size silhouettes represent real nodes, never stock counts.
  const naturalNodes = new Map<string, THREE.Group>();
  const fishingRipples = new Map<string, THREE.Group>();
  const oreGeo = new THREE.DodecahedronGeometry(.23,0);
  const oreMat = new THREE.MeshStandardMaterial({color:0x8b7762,metalness:.35,roughness:.72});
  const oreDetails = new Map<string, THREE.Group>();
  const updateOreDetails = (next: GameState) => {
    const seen = new Set<string>();
    for(const e of next.entities){
      if(e.kind !== 'ore' || e.amount <= 0 || !isWorldPointRevealed(next,e.x,e.y)) continue;
      seen.add(e.id);
      let root=oreDetails.get(e.id);
      if(!root){
        root=new THREE.Group();
        for(let i=0;i<5;i++){
          const m=new THREE.Mesh(oreGeo,oreMat);
          const angle=i*2.39996;
          m.position.set(Math.cos(angle)*.63,.42+hash(i,982)*.22,Math.sin(angle)*.63);
          m.rotation.set(angle,.4,angle*.3); m.scale.set(1.4,.65,.85); root.add(m);
        }
        scene.add(root); oreDetails.set(e.id,root);
      }
      root.position.set(e.x,groundHeight(e.x,e.y),e.y);
    }
    for(const [id,root] of oreDetails) if(!seen.has(id)){scene.remove(root);oreDetails.delete(id);}
  };
  updateOreDetails(state);

  // Folded leaf sprays form a continuous irregular canopy in one shared mesh.
  const leafPositions: number[] = [], leafColors: number[] = [];
  const leafTint = new THREE.Color();
  for(let i=0;i<110;i++){
    const angle=i*2.39996, r=.12+hash(i,331)*.36;
    const x=Math.cos(angle)*r,z=Math.sin(angle)*r,y=(hash(i,337)-.5)*.52;
    const length=.13+hash(i,339)*.13, width=length*.36;
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const base=[x,y,z], tip=[x+dx*length,y+.07,z+dz*length];
    const left=[x+dx*length*.5-dz*width,y+.015,z+dz*length*.5+dx*width];
    const right=[x+dx*length*.5+dz*width,y+.015,z+dz*length*.5-dx*width];
    const ridge=[x+dx*length*.5,y+.055,z+dz*length*.5];
    leafPositions.push(...base,...left,...ridge,...left,...tip,...ridge,...base,...ridge,...right,...ridge,...tip,...right);
    leafTint.setHSL(.22+hash(i,341)*.055,.38,.25+hash(i,343)*.19);
    for(let j=0;j<12;j++)leafColors.push(leafTint.r,leafTint.g,leafTint.b);
  }
  const bushGeo = new THREE.BufferGeometry();
  bushGeo.setAttribute('position',new THREE.Float32BufferAttribute(leafPositions,3));
  bushGeo.setAttribute('color',new THREE.Float32BufferAttribute(leafColors,3));
  bushGeo.computeVertexNormals();
  const bushMat = new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,side:THREE.DoubleSide,roughness:.94});
  const berryGeo = new THREE.SphereGeometry(.065,8,6);
  const berryMat = new THREE.MeshStandardMaterial({color:0x9c3445,roughness:.72});
  const stemGeo = new THREE.CylinderGeometry(.025,.04,.55,6);
  const stemMat = new THREE.MeshStandardMaterial({color:0x697b42,roughness:1});
  const leafGeo = new THREE.SphereGeometry(.17,8,5);
  const leafMat = new THREE.MeshStandardMaterial({color:0x8a9b51,roughness:1});
  const rippleGeo = new THREE.RingGeometry(.65,.71,32);
  rippleGeo.rotateX(-Math.PI/2);
  const rippleMat = new THREE.MeshBasicMaterial({color:0xadc9c4,transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false});
  const updateNaturalNodes = (next: GameState) => {
    const seen = new Set<string>();
    for (const entity of next.entities) {
      if (!['berries','seedling','fishery'].includes(entity.kind) || entity.amount <= 0 || !isWorldPointRevealed(next,entity.x,entity.y)) continue;
      seen.add(entity.id);
      let root = naturalNodes.get(entity.id);
      if (!root) {
        root = new THREE.Group();
        if (entity.kind === 'berries') {
          for(let i=0;i<7;i++){
            const angle=i*2.39996;
            const leaf=new THREE.Mesh(bushGeo,bushMat);
            leaf.position.set(Math.cos(angle)*.38,.38+hash(i,241)*.23,Math.sin(angle)*.38);
            leaf.scale.set(1,.75,1); leaf.castShadow=true; root.add(leaf);
            for(let j=0;j<3;j++){
              const fruit=new THREE.Mesh(berryGeo,berryMat);
              fruit.position.copy(leaf.position).add(new THREE.Vector3(Math.cos(angle+j)*.36,.19,Math.sin(angle+j)*.36));
              root.add(fruit);
            }
          }
        } else if (entity.kind === 'seedling') {
          const stem=new THREE.Mesh(stemGeo,stemMat); stem.position.y=.275; root.add(stem);
          for(let i=0;i<4;i++){
            const leaf=new THREE.Mesh(leafGeo,leafMat);
            leaf.position.set(i%2?.14:-.14,.18+i*.09,0);
            leaf.scale.set(1,.25,.6); leaf.rotation.z=i%2?.4:-.4; root.add(leaf);
          }
        } else {
          for(let i=0;i<3;i++){
            const ripple=new THREE.Mesh(rippleGeo,rippleMat);
            ripple.position.y=.08+i*.006; ripple.scale.setScalar(.5+i*.35); root.add(ripple);
          }
          fishingRipples.set(entity.id,root);
        }
        naturalNodes.set(entity.id,root); resourceMeshes.set(entity.id,root); scene.add(root);
      }
      root.visible=true;
      root.position.set(entity.x,groundHeight(entity.x,entity.y),entity.y);
    }
    for(const [id,root] of naturalNodes) if(!seen.has(id)){
      scene.remove(root); naturalNodes.delete(id); resourceMeshes.delete(id); fishingRipples.delete(id);
    }
  };
  updateNaturalNodes(state);
  // MAP3D.03a: ground loads are fixed silhouettes, not inventory counters.
  const groundLoads = new Map<string, THREE.Group>();
  const loadGeo = new THREE.DodecahedronGeometry(.23,0);
  const loadWoodGeo = new THREE.CylinderGeometry(.065,.085,.72,7);
  loadWoodGeo.rotateZ(Math.PI/2);
  const loadShapes = {
    food:new THREE.SphereGeometry(.11,8,6),
    fish:new THREE.SphereGeometry(.24,10,6),
    pelt:new THREE.PlaneGeometry(.65,.48,4,3),
    ingot:new THREE.BoxGeometry(.32,.12,.18),
    pottery:new THREE.LatheGeometry([new THREE.Vector2(.08,0),new THREE.Vector2(.16,.04),new THREE.Vector2(.19,.17),new THREE.Vector2(.12,.29),new THREE.Vector2(.14,.32),new THREE.Vector2(.11,.32),new THREE.Vector2(.09,.28),new THREE.Vector2(.14,.16),new THREE.Vector2(.06,.04)],16),
    coin:new THREE.CylinderGeometry(.09,.09,.025,16),
    shaft:new THREE.CylinderGeometry(.022,.028,.65,7),
    blade:new THREE.ConeGeometry(.09,.23,4),
  };
  const loadMaterials = new Map<string, THREE.MeshStandardMaterial>();
  const loadColors: Record<string,number> = {wood:0x795537,stone:0x8c8b80,ore:0x88705a,food:0x8a493b,meat:0x98594b,cooked:0x79513a,fish:0x81969a,cookedFish:0x9b7955,pelt:0x9b805e,seed:0xb8a16b,ingot:0x777b80,tool:0x77736a,spear:0x826142,pottery:0xa66e4d,metalArms:0x777e83,coin:0xb49a55};
  const updateGroundLoads = (next: GameState) => {
    const seen = new Set<string>();
    for(const e of next.entities){
      if(e.kind!=='ground'||e.amount<=0||!isWorldPointRevealed(next,e.x,e.y))continue;
      seen.add(e.id);
      const kind=e.resource??'unknown';
      let root=groundLoads.get(e.id);
      if(root && root.userData.kind!==kind){scene.remove(root);groundLoads.delete(e.id);root=undefined;}
      if(!root){
        root=new THREE.Group();root.userData.kind=kind;
        let mat=loadMaterials.get(kind);
        if(!mat){mat=new THREE.MeshStandardMaterial({color:loadColors[kind]??0x8e8068,roughness:.9});loadMaterials.set(kind,mat);}
        const add = (geo:THREE.BufferGeometry,x:number,y:number,z:number,sx=1,sy=1,sz=1) => {
          const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;root!.add(m);return m;
        };
        if(kind==='pottery'){
          add(loadShapes.pottery,0,0,0);
        }else if(kind==='pelt'){
          const hide=add(loadShapes.pelt,0,.045,0);hide.rotation.x=-Math.PI/2;mat.side=THREE.DoubleSide;
        }else if(kind==='spear'||kind==='tool'||kind==='metalArms'){
          const shaft=add(loadShapes.shaft,0,.06,0);shaft.rotation.z=Math.PI/2;
          const blade=add(loadShapes.blade,.37,.06,0);blade.rotation.z=-Math.PI/2;
        }else if(kind==='fish'||kind==='cookedFish'){
          add(loadShapes.fish,0,.09,0,1.4,.35,.48);
          const tail=add(loadShapes.blade,-.34,.09,0,.7,.7,.4);tail.rotation.z=Math.PI/2;
        }else if(kind==='food'||kind==='seed'){
          for(let i=0;i<9;i++){const angle=i*2.39996;add(loadShapes.food,Math.cos(angle)*.19,.10+hash(i,772)*.08,Math.sin(angle)*.19,1,kind==='seed'?.5:1,1);}
        }else{
          for(let i=0;i<3;i++){
            const geo=kind==='wood'?loadWoodGeo:kind==='ingot'?loadShapes.ingot:kind==='coin'?loadShapes.coin:loadGeo;
            const m=add(geo,(i-1)*.19,.11+(i===1?.08:0),i===1?.12:-.08);
            m.rotation.y=i*.65;
            if(kind==='meat'||kind==='cooked')m.scale.set(1.3,.45,.75);
            else if(geo===loadGeo)m.scale.set(1.15,.55,.85);
          }
        }
        scene.add(root);groundLoads.set(e.id,root);resourceMeshes.set(e.id,root);
      }
      root.position.set(e.x,groundHeight(e.x,e.y),e.y);
    }
    for(const [id,root] of groundLoads)if(!seen.has(id)){scene.remove(root);groundLoads.delete(id);resourceMeshes.delete(id);}
  };
  updateGroundLoads(state);
  // MAP3D.03c: a real depot, with a fixed empty storage structure.
  const depotMeshes = new Map<string, THREE.Group>();
  const depotPostGeo = new THREE.CylinderGeometry(.09,.13,1,8);
  const depotBoardGeo = new THREE.BoxGeometry(1,1,1);
  const depotWood = new THREE.MeshStandardMaterial({color:0x77563b,roughness:1});
  const depotFloor = new THREE.MeshStandardMaterial({color:0x9a8058,roughness:1});
  const depotRoof = new THREE.MeshStandardMaterial({color:0x998052,roughness:1});
  const storageThatch = new THREE.MeshStandardMaterial({color:0xb39a61,roughness:1});
  const storageWall = new THREE.MeshStandardMaterial({color:0x9b805b,roughness:1});
  const stockGeo = new THREE.BoxGeometry(.42,.25,.32);
  const stockWood = new THREE.MeshStandardMaterial({color:0x816044,roughness:1});
  const stockFood = new THREE.MeshStandardMaterial({color:0x9d7750,roughness:1});
  const updateDepots = (next: GameState) => {
    const seen=new Set<string>();
    for(const b of next.buildings){
      if((b.kind!=='depot'&&b.kind!=='storage')||b.hp<=0||b.completed===false||!isWorldPointRevealed(next,b.x,b.y))continue;
      seen.add(b.id);
      let root=depotMeshes.get(b.id);
      if(!root){
        root=new THREE.Group();
        const beam=(x:number,y:number,z:number,sx:number,sy:number,sz:number,mat:THREE.Material=depotWood)=>{
          const m=new THREE.Mesh(depotBoardGeo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;root!.add(m);return m;
        };
        if(b.kind==='storage'){
          for(const x of [-1.15,1.15])for(const z of [-.85,.85]){
            const post=new THREE.Mesh(depotPostGeo,depotWood);post.scale.y=2.1;post.position.set(x,1.05,z);post.castShadow=true;root.add(post);
          }
          for(let i=0;i<6;i++)beam(-1+i*.4,.43,0,.37,.14,1.95,depotFloor);
          for(let i=0;i<9;i++){
            beam(0,.58+i*.16,-.86,2.3,.13,.10,storageWall);
            for(const x of [-1.15,1.15])beam(x,.58+i*.16,0,.10,.13,1.75,storageWall);
          }
          for(const side of [-1,1]){
            const roof=beam(0,2.42,side*.57,2.95,.18,1.43,storageThatch);roof.rotation.x=side*.52;
            for(let i=0;i<12;i++){
              const reed=beam(-1.36+i*.24,2.52,side*.57,.07,.07,1.48,depotRoof);reed.rotation.x=side*.52;
            }
          }
          for(let i=0;i<3;i++)beam(0,.12+i*.12,1.36-i*.19,.95,.12,.30,depotFloor);
        }else{
        for(const x of [-1.65,1.65])for(const z of [-1.15,1.15]){
          const post=new THREE.Mesh(depotPostGeo,depotWood);post.scale.y=2.3;post.position.set(x,1.15,z);post.castShadow=true;root.add(post);
        }
        for(let i=0;i<8;i++)beam(-1.55+i*.44,.16,0,.40,.17,2.55,depotFloor);
        for(const z of [-1.15,1.15])beam(0,2.25,z,3.65,.15,.16);
        for(const x of [-1.65,1.65])beam(x,2.25,0,.16,.15,2.6);
        for(const side of [-1,1]){
          const roof=beam(0,2.65,side*.67,3.95,.16,1.58,depotRoof);
          roof.rotation.x=side*.40;
        }
        for(let i=0;i<4;i++)beam(0,.45+i*.32,-1.15,3.3,.15,.12);
        }
        // Shared inventory has no per-building allocation: show one symbolic
        // stock display per kind, never a literal number of items.
        const stock=new THREE.Group();stock.name='StockDisplay';
        const food=b.kind==='storage';
        for(let i=0;i<3;i++){
          const m=new THREE.Mesh(food?stockGeo:loadWoodGeo,food?stockFood:stockWood);
          m.position.set(-.55+i*.48,food?.68:.40,-.25);
          m.rotation.y=i*.3;m.castShadow=true;stock.add(m);
        }
        root.add(stock);
        scene.add(root);depotMeshes.set(b.id,root);
      }
      const stock=root.getObjectByName('StockDisplay');
      if(stock){
        const food=b.kind==='storage';
        const first=next.buildings.find(other=>other.kind===b.kind&&other.hp>0&&other.completed!==false&&isWorldPointRevealed(next,other.x,other.y));
        const hasStock=food ? next.resources.food+next.resources.meat+next.resources.cooked+next.resources.fish+next.resources.cookedFish>0 : next.resources.wood>0;
        stock.visible=first?.id===b.id&&hasStock;
      }
      root.position.set(b.x,groundHeight(b.x,b.y),b.y);
    }
    for(const [id,root] of depotMeshes)if(!seen.has(id)){scene.remove(root);depotMeshes.delete(id);}
  };
  updateDepots(state);
  const shadowGeometry = new THREE.PlaneGeometry(2, 2);
  shadowGeometry.rotateX(-Math.PI / 2);
  const contactPixels = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const r = Math.hypot((x - 31.5) / 31.5, (y - 31.5) / 31.5);
      const alpha = Math.pow(Math.max(0, 1 - r), 2);
      contactPixels.set([255, 255, 255, Math.round(alpha * 255)], (y * 64 + x) * 4);
    }
  }
  const contactTexture = new THREE.DataTexture(contactPixels, 64, 64);
  contactTexture.magFilter = THREE.LinearFilter;
  contactTexture.minFilter = THREE.LinearFilter;
  contactTexture.needsUpdate = true;
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: 0x253029, map: contactTexture, transparent: true, opacity: 0.62,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  });
  const contactShadows = new Map<string, THREE.Mesh>();
  for (const { anchor, unit } of people) {
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.position.set(anchor.position.x, anchor.position.y + 0.035, anchor.position.z);
    const size = unit.age < 5 ? 0.65 : 0.95;
    shadow.scale.set(size, 1, size * 0.8);
    shadow.visible = anchor.visible;
    scene.add(shadow);
    contactShadows.set(unit.id, shadow);
  }

  const treeContactMaterial = new THREE.MeshBasicMaterial({
    color: 0x293527, map: contactTexture, transparent: true, opacity: 0.48,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  });
  const treeContacts = new THREE.InstancedMesh(shadowGeometry, treeContactMaterial, trees.length);
  const contactDummy = new THREE.Object3D();
  trees.forEach(({ anchor }, index) => {
    contactDummy.position.set(anchor.position.x, groundHeight(anchor.position.x, anchor.position.z) + 0.045, anchor.position.z);
    const radius = 1.65 + hash(index, 951) * 0.85;
    contactDummy.scale.set(radius, 1, radius * 0.85);
    contactDummy.updateMatrix();
    treeContacts.setMatrixAt(index, contactDummy.matrix);
  });
  scene.add(treeContacts);

  // Decorative grass is deliberately non-interactive and never represents resources.
  const grassGeometry = new THREE.BufferGeometry();
  grassGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      Array.from({ length: 5 }, (_, i) => {
        const angle = i * 2.39996;
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        const height = 0.22 + (i % 3) * 0.09;
        return [
          -z * 0.035, 0, x * 0.035,
          z * 0.035, 0, -x * 0.035,
          x * 0.12, height, z * 0.12,
        ];
      }).flat(),
      3,
    ),
  );
  grassGeometry.computeVertexNormals();
  const grassMaterial = new THREE.MeshStandardMaterial({
    color: 0x647b43,
    side: THREE.DoubleSide,
    roughness: 1,
  });
  const vegetationDensity = (x: number, z: number) => {
    const broad = noise(x * 0.065 + 13, z * 0.065 - 7);
    const fine = noise(x * 0.19, z * 0.19);
    const distance = Math.hypot(x - terrain.home.x, z - terrain.home.z);
    return THREE.MathUtils.smoothstep(broad * 0.75 + fine * 0.25, 0.27, 0.72) *
      THREE.MathUtils.smoothstep(distance, 8, 18);
  };
  const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, 5400);
  const dummy = new THREE.Object3D();
  let count = 0;
  let randomSeed = state.mapGeneration?.seed ?? 6842;
  const random = () => {
    randomSeed = (Math.imul(randomSeed, 1664525) + 1013904223) >>> 0;
    return randomSeed / 4294967296;
  };
  for (let i = 0; i < 5400; i++) {
    const x = terrain.home.x + (random() - 0.5) * 96;
    const z = terrain.home.z + (random() - 0.5) * 96;
    if (!isWorldPointRevealed(state, x, z)) continue;
    if (Math.hypot(x - terrain.home.x, z - terrain.home.z) < 9) continue;
    const sector = terrain.sectors.find(
      (tile) =>
        Math.abs(tile.center.x - x) < tile.size / 2 &&
        Math.abs(tile.center.z - z) < tile.size / 2,
    );
    if (sector?.biome !== 'plain' && sector?.biome !== 'forest') continue;
    const density = vegetationDensity(x, z);
    if (random() > 0.15 + density * 0.85) continue;
    dummy.position.set(x, groundHeight(x, z) + 0.015, z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(0.85 + random() * 0.65, 0.55 + density * 1.15 + random() * 0.35, 0.85 + random() * 0.65);
    dummy.updateMatrix();
    grass.setMatrixAt(count, dummy.matrix);
    grass.setColorAt(count, new THREE.Color().setHSL(0.21 + random() * 0.08, 0.25, 0.55 + random() * 0.2));
    count++;
  }
  grass.count = count;
  scene.add(grass);

  // Decorative biome vegetation: no resource IDs, quantities or collision.
  const shrubGeometry = new THREE.IcosahedronGeometry(0.45, 1);
  const shrubMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const shrubs = new THREE.InstancedMesh(shrubGeometry, shrubMaterial, 900);
  const vegetationColors = {
    forest: 0x526d3e, plain: 0x87965b, mountain: 0x777e58,
    wetland: 0x587a4a, dryland: 0x9b925d, coast: 0x92986c,
  };
  let shrubCount = 0;
  for (let i = 0; i < 900; i++) {
    const x = terrain.home.x + (random() - 0.5) * 180;
    const z = terrain.home.z + (random() - 0.5) * 180;
    if (!isWorldPointRevealed(state, x, z) || Math.hypot(x - terrain.home.x, z - terrain.home.z) < 12) continue;
    const sector = terrain.sectors.find((tile) =>
      Math.abs(tile.center.x - x) < tile.size / 2 && Math.abs(tile.center.z - z) < tile.size / 2);
    const biome = sector?.biome;
    if (!biome || biome === 'sea' || biome === 'river') continue;
    const density = biome === 'forest' ? 0.8 : biome === 'wetland' ? 0.65 : biome === 'plain' ? 0.3 : 0.18;
    if (random() > density * (0.25 + vegetationDensity(x, z) * 1.5)) continue;
    const tall = biome === 'wetland';
    dummy.position.set(x, groundHeight(x, z) + (tall ? 0.35 : 0.16), z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(tall ? 0.35 : 0.7 + random(), tall ? 1.8 : 0.4 + random() * 0.5, 0.6 + random() * 0.6);
    dummy.updateMatrix();
    shrubs.setMatrixAt(shrubCount, dummy.matrix);
    shrubs.setColorAt(shrubCount, new THREE.Color(vegetationColors[biome]).multiplyScalar(0.8 + random() * 0.2));
    shrubCount++;
  }
  shrubs.count = shrubCount;
  scene.add(shrubs);

  // Low-poly fern fronds with paired leaflets, batched into one instanced mesh.
  const fernVertices: number[] = [];
  for (let frond = 0; frond < 6; frond++) {
    const angle = frond * Math.PI / 3;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    for (let j = 1; j <= 6; j++) {
      const t = j / 7;
      const r = t * 0.62;
      const y = Math.sin(t * Math.PI * 0.85) * 0.46;
      const width = Math.sin(t * Math.PI) * 0.13;
      for (const side of [-1, 1]) {
        fernVertices.push(dx * r, y, dz * r,
          dx * (r + 0.08) - dz * width * side, y + 0.035, dz * (r + 0.08) + dx * width * side,
          dx * (r + 0.12), y + 0.025, dz * (r + 0.12));
      }
    }
  }
  const fernGeometry = new THREE.BufferGeometry();
  fernGeometry.setAttribute('position', new THREE.Float32BufferAttribute(fernVertices, 3));
  fernGeometry.computeVertexNormals();
  const fernMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.9 });
  const ferns = new THREE.InstancedMesh(fernGeometry, fernMaterial, 300);
  let fernCount = 0;
  for (let i = 0; i < 300; i++) {
    const x = terrain.home.x + (hash(i, 611) - 0.5) * 100;
    const z = terrain.home.z + (hash(i, 613) - 0.5) * 100;
    if (!isWorldPointRevealed(state, x, z) || Math.hypot(x - terrain.home.x, z - terrain.home.z) < 10) continue;
    const sector = terrain.sectors.find((tile) => Math.abs(tile.center.x - x) < tile.size / 2 && Math.abs(tile.center.z - z) < tile.size / 2);
    if (sector?.biome !== 'forest' && sector?.biome !== 'wetland' && sector?.biome !== 'plain') continue;
    if (sector.biome === 'plain' && hash(i, 617) > 0.15 + vegetationDensity(x, z) * 0.35) continue;
    dummy.position.set(x, groundHeight(x, z) + 0.02, z);
    dummy.rotation.set(0, hash(i, 619) * Math.PI * 2, 0);
    dummy.scale.setScalar(0.65 + hash(i, 623) * 0.8);
    dummy.updateMatrix();
    ferns.setMatrixAt(fernCount, dummy.matrix);
    ferns.setColorAt(fernCount++, new THREE.Color(0x698b47).multiplyScalar(0.75 + hash(i, 627) * 0.3));
  }
  ferns.count = fernCount;
  scene.add(ferns);

  const flowerGeometry = new THREE.BufferGeometry();
  const flowerVertices: number[] = [];
  const flowerColors: number[] = [];
  const stemTint = new THREE.Color(0x56753d);
  const petalTint = new THREE.Color(0xf1e3ba);
  const centerTint = new THREE.Color(0xd9a63e);
  const flowerTriangle = (a: number[], b: number[], c: number[], color: THREE.Color) => {
    flowerVertices.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) flowerColors.push(color.r, color.g, color.b);
  };
  flowerTriangle([-0.015,0,0],[0.015,0,0],[0,0.34,0],stemTint);
  flowerTriangle([0,0,-0.015],[0,0,0.015],[0,0.34,0],stemTint);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    flowerTriangle([0,0.34,0],[Math.cos(a-0.3)*0.1,0.35,Math.sin(a-0.3)*0.1],[Math.cos(a+0.3)*0.1,0.35,Math.sin(a+0.3)*0.1],petalTint);
    flowerTriangle([0,0.36,0],[Math.cos(a)*0.035,0.36,Math.sin(a)*0.035],[Math.cos(a+Math.PI/3)*0.035,0.36,Math.sin(a+Math.PI/3)*0.035],centerTint);
  }
  flowerGeometry.setAttribute('position',new THREE.Float32BufferAttribute(flowerVertices,3));
  flowerGeometry.setAttribute('color',new THREE.Float32BufferAttribute(flowerColors,3));
  flowerGeometry.computeVertexNormals();
  const flowerMaterial = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.9});
  const flowers = new THREE.InstancedMesh(flowerGeometry,flowerMaterial,400);
  let flowerCount=0;
  for(let i=0;i<400;i++){
    const x=terrain.home.x+(hash(i,711)-0.5)*75;
    const z=terrain.home.z+(hash(i,713)-0.5)*75;
    if(!isWorldPointRevealed(state,x,z)||Math.hypot(x-terrain.home.x,z-terrain.home.z)<8)continue;
    const sector=terrain.sectors.find(tile=>Math.abs(tile.center.x-x)<tile.size/2&&Math.abs(tile.center.z-z)<tile.size/2);
    if(sector?.biome!=='plain'&&sector?.biome!=='forest')continue;
    if(noise(x*0.22,z*0.22)<0.55)continue;
    dummy.position.set(x,groundHeight(x,z)+0.02,z);
    dummy.rotation.set(0,hash(i,719)*Math.PI*2,0);
    dummy.scale.setScalar(0.7+hash(i,723)*0.65);
    dummy.updateMatrix();
    flowers.setMatrixAt(flowerCount++,dummy.matrix);
  }
  flowers.count=flowerCount;
  scene.add(flowers);

  // Reed clusters: tapered blades and brown seed heads in wetland and river margins.
  const reedPositions: number[] = [];
  const reedColors: number[] = [];
  const reedGreen = new THREE.Color(0x687d42);
  const reedBrown = new THREE.Color(0x785633);
  const reedTriangle = (a: number[], b: number[], c: number[], color: THREE.Color) => {
    reedPositions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) reedColors.push(color.r, color.g, color.b);
  };
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.39996;
    const x = Math.cos(angle) * 0.12;
    const z = Math.sin(angle) * 0.12;
    const h = 0.65 + hash(i, 831) * 0.65;
    const dx = Math.cos(angle) * 0.12;
    const dz = Math.sin(angle) * 0.12;
    reedTriangle([x-0.018,0,z],[x+0.018,0,z],[x+dx,h,z+dz],reedGreen);
    reedTriangle([x,0,z-0.018],[x,0,z+0.018],[x+dx,h,z+dz],reedGreen);
    reedTriangle([x+dx-0.035,h-0.14,z+dz],[x+dx+0.035,h-0.14,z+dz],[x+dx,h+0.035,z+dz],reedBrown);
    reedTriangle([x+dx,h-0.14,z+dz-0.035],[x+dx,h-0.14,z+dz+0.035],[x+dx,h+0.035,z+dz],reedBrown);
  }
  const reedGeometry = new THREE.BufferGeometry();
  reedGeometry.setAttribute('position',new THREE.Float32BufferAttribute(reedPositions,3));
  reedGeometry.setAttribute('color',new THREE.Float32BufferAttribute(reedColors,3));
  reedGeometry.computeVertexNormals();
  const reedMaterial = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.95});
  const reeds = new THREE.InstancedMesh(reedGeometry,reedMaterial,360);
  let reedCount=0;
  for(let i=0;i<360;i++){
    const x=terrain.home.x+(hash(i,811)-0.5)*180;
    const z=terrain.home.z+(hash(i,813)-0.5)*180;
    if(!isWorldPointRevealed(state,x,z)||Math.hypot(x-terrain.home.x,z-terrain.home.z)<10)continue;
    const sector=terrain.sectors.find(tile=>Math.abs(tile.center.x-x)<tile.size/2&&Math.abs(tile.center.z-z)<tile.size/2);
    if(!sector||sector.biome===null||sector.biome==='sea'||sector.biome==='river')continue;
    const nearRiver=terrain.sectors.some(tile=>tile.biome==='river'&&Math.hypot(Math.max(0,Math.abs(tile.center.x-x)-tile.size/2),Math.max(0,Math.abs(tile.center.z-z)-tile.size/2))<4);
    if(sector.biome!=='wetland'&&!nearRiver)continue;
    if(noise(x*0.19,z*0.19)<0.42)continue;
    dummy.position.set(x,groundHeight(x,z)+0.02,z);
    dummy.rotation.set(0,hash(i,819)*Math.PI*2,0);
    dummy.scale.setScalar(0.65+hash(i,823)*0.65);
    dummy.updateMatrix();
    reeds.setMatrixAt(reedCount++,dummy.matrix);
  }
  reeds.count=reedCount;
  scene.add(reeds);

  // Small non-interactive forest-floor debris, distinct from collectible nodes.
  const debrisGeometry = new THREE.IcosahedronGeometry(0.13, 0);
  const debrisMaterial = new THREE.MeshStandardMaterial({ color: 0x82775c, roughness: 1 });
  const debris = new THREE.InstancedMesh(debrisGeometry, debrisMaterial, 420);
  let debrisCount = 0;
  for (let i = 0; i < 420; i++) {
    const x = terrain.home.x + (random() - 0.5) * 92;
    const z = terrain.home.z + (random() - 0.5) * 92;
    if (!isWorldPointRevealed(state, x, z)) continue;
    if (Math.hypot(x - terrain.home.x, z - terrain.home.z) < 7) continue;
    const sector = terrain.sectors.find(
      (tile) =>
        Math.abs(tile.center.x - x) < tile.size / 2 &&
        Math.abs(tile.center.z - z) < tile.size / 2,
    );
    if (sector?.biome !== 'plain' && sector?.biome !== 'forest') continue;
    if (noise(x * 0.15, z * 0.15) < 0.48) continue;
    dummy.position.set(x, groundHeight(x, z) + 0.035, z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(0.7 + random() * 1.4, 0.25 + random() * 0.3, 0.5 + random());
    dummy.updateMatrix();
    debris.setMatrixAt(debrisCount, dummy.matrix);
    debris.setColorAt(debrisCount, new THREE.Color().setScalar(0.65 + random() * 0.35));
    debrisCount++;
  }
  debris.count = debrisCount;
  scene.add(debris);

  // Fallen wood is decorative, never a resource or an obstacle.
  const fallenGeometry = new THREE.CylinderGeometry(0.09, 0.15, 1, 7);
  fallenGeometry.rotateZ(Math.PI / 2);
  const fallenMaterial = new THREE.MeshStandardMaterial({ color: 0x796044, roughness: 0.98 });
  const fallenWood = new THREE.InstancedMesh(fallenGeometry, fallenMaterial, 240);
  let fallenCount = 0;
  for (let i = 0; i < 80; i++) {
    const x = terrain.home.x + (hash(i, 901) - 0.5) * 100;
    const z = terrain.home.z + (hash(i, 903) - 0.5) * 100;
    if (!isWorldPointRevealed(state, x, z) || Math.hypot(x - terrain.home.x, z - terrain.home.z) < 12) continue;
    const sector = terrain.sectors.find(tile => Math.abs(tile.center.x - x) < tile.size / 2 && Math.abs(tile.center.z - z) < tile.size / 2);
    if (sector?.biome !== 'forest' && sector?.biome !== 'plain') continue;
    if (sector.biome === 'plain' && hash(i, 905) > 0.18) continue;
    const angle = hash(i, 907) * Math.PI * 2;
    const length = 0.65 + hash(i, 909) * 1.8;
    const h = groundHeight(x, z);
    if (Math.abs(groundHeight(x + Math.cos(angle) * length / 2, z - Math.sin(angle) * length / 2) - h) > 0.15) continue;
    for (let j = 0; j < 3; j++) {
      const offset = j === 0 ? 0 : (j === 1 ? -0.22 : 0.28) * length;
      dummy.position.set(x + Math.cos(angle) * offset, h + (j === 0 ? 0.11 : 0.15), z - Math.sin(angle) * offset);
      dummy.rotation.set(0, angle + (j === 0 ? 0 : j === 1 ? 0.8 : -0.9), 0);
      dummy.scale.set(j === 0 ? length : length * 0.35, j === 0 ? 1 : 0.45, j === 0 ? 1 : 0.45);
      dummy.updateMatrix();
      fallenWood.setMatrixAt(fallenCount, dummy.matrix);
      fallenWood.setColorAt(fallenCount++, new THREE.Color().setScalar(0.7 + hash(i, 911) * 0.3));
    }
  }
  fallenWood.count = fallenCount;
  fallenWood.receiveShadow = true;
  scene.add(fallenWood);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, terrain.size * 4);
  camera.position.set(terrain.home.x + 22, 34, terrain.home.z + 22);
  camera.lookAt(terrain.home.x, 0, terrain.home.z);

  const wildlife=createWildlife(scene,camera,groundHeight,shadowGeometry,shadowMaterial);
  const animalsReady=wildlife.update(state);
  let selectedAnimal:string|undefined;
  let subjectHeight=0;
  let subjectRadius=0;
  const sightLine={value:new THREE.Vector4()};
  const opening={value:0};
  const viewPoint=new THREE.Vector3();
  const selectionGeometry = new THREE.RingGeometry(0.925, 1, 64);
  selectionGeometry.rotateX(-Math.PI / 2);
  const selectionMaterial = new THREE.MeshBasicMaterial({
    color: 0xe7bd7d, transparent: true, opacity: 0.95,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const selection = new THREE.Mesh(selectionGeometry, selectionMaterial);
  selection.visible = false;
  scene.add(selection);
  const orderMarks = new THREE.Group();
  scene.add(orderMarks);
  // A real carried resource selects a silhouette; never display a fictitious quantity.
  const bundleGeometry = new THREE.SphereGeometry(1, 12, 8);
  const bundleMaterial = new THREE.MeshStandardMaterial({ color: 0x9b8057, roughness: 1 });
  const carriedLogGeometry = new THREE.CylinderGeometry(.045, .055, .48, 7);
  carriedLogGeometry.rotateZ(Math.PI / 2);
  const carriedLogMaterial = new THREE.MeshStandardMaterial({ color: 0x795536, roughness: 1 });
  const bundles = new Map<string, THREE.Group>();
  for (const { anchor, unit } of people) {
    const bundle = new THREE.Group();
    const pouch = new THREE.Mesh(bundleGeometry, bundleMaterial);
    pouch.scale.set(.24, .19, .18);
    pouch.castShadow = true;
    pouch.name = 'Pouch';
    bundle.add(pouch);
    const wood = new THREE.Group();
    wood.name = 'Wood';
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(carriedLogGeometry, carriedLogMaterial);
      log.position.set(0, i === 2 ? .075 : 0, i === 2 ? 0 : (i === 0 ? -.055 : .055));
      log.castShadow = true;
      wood.add(log);
    }
    bundle.add(wood);
    const hasWood = unit.carry?.resource === 'wood';
    wood.visible = hasWood;
    pouch.visible = !hasWood;
    bundle.position.set(0, .99, .32);
    bundle.visible = !!unit.carry && unit.carry.amount > 0;
    anchor.add(bundle);
    bundles.set(unit.id, bundle);
  }
  const leftGrip = new THREE.Vector3(), rightGrip = new THREE.Vector3();
  const skyUniforms = {
    horizon: { value: new THREE.Color(0xbcc9b9) },
    zenith: { value: new THREE.Color(0x779eb5) },
    cloudAmount: { value: 0.35 },
    clock: { value: 0 },
  };
  const skyGeometry = new THREE.SphereGeometry(1, 32, 16);
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 skyDirection;
      void main() {
        skyDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 horizon;
      uniform vec3 zenith;
      uniform float cloudAmount;
      uniform float clock;
      varying vec3 skyDirection;
      float hashSky(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float cloudNoise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(hashSky(i),hashSky(i+vec2(1,0)),f.x),mix(hashSky(i+vec2(0,1)),hashSky(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        vec3 d=normalize(skyDirection);
        float height=max(0.0,d.y);
        vec3 color=mix(horizon,zenith,smoothstep(0.0,0.85,height));
        vec2 p=d.xz/max(0.12,height)*2.8+vec2(clock*0.012,clock*0.004);
        float n=cloudNoise(p)*0.55+cloudNoise(p*2.03)*0.3+cloudNoise(p*4.11)*0.15;
        float cloud=smoothstep(0.82-cloudAmount*0.55,0.97-cloudAmount*0.45,n)*smoothstep(0.04,0.3,height);
        color=mix(color,mix(horizon,vec3(0.78,0.81,0.82),0.38),cloud*0.7);
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeometry, skyMaterial);
  skyDome.position.set(terrain.home.x, 0, terrain.home.z);
  skyDome.scale.setScalar(terrain.size * 1.6);
  skyDome.renderOrder = -100;
  skyDome.frustumCulled = false;
  // Keep the last known reliable solid background until the dome is validated on mobile.
  skyDome.visible = false;
  scene.add(skyDome);
  const skyDay = new THREE.Color(0xb5c9d2);
  const skyDusk = new THREE.Color(0xe4a17c);
  const skyNight = new THREE.Color(0x26374c);
  const warmLight = new THREE.Color(0xffbd82);
  const daylight = new THREE.Color(0xfff1df);
  const moonlight = new THREE.Color(0x91b3e8);
  const seasonalTints = [0xffffff, 0xffefd2, 0xe9c69c, 0xc3d1de].map((value) => new THREE.Color(value));
  const grassTints = [0x91ad68, 0x9ca05b, 0xc3a36a, 0xa5aaa0].map((value) => new THREE.Color(value));
  const leafTints = [0xffffff, 0xd9e4b7, 0xe5a34d, 0x9ca99e].map((value) => new THREE.Color(value));
  const snowColor = new THREE.Color(0xdce5e8);
  const leafMaterials = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  const detailedTreeMaterials = new Set<THREE.MeshStandardMaterial>();
  const detailTreeMaterial = (material: THREE.MeshStandardMaterial) => {
    if (detailedTreeMaterials.has(material)) return;
    detailedTreeMaterials.add(material);
    const bark = /bark/i.test(material.name);
    material.roughness = bark ? 0.98 : 0.87;
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = 'varying vec3 treeLocal;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ntreeLocal = position;');
      shader.fragmentShader = 'varying vec3 treeLocal;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 p = treeLocal;
        float grain = sin(p.x * 47.0 + sin(p.z * 13.0) * 2.4) * cos(p.y * 37.0 + p.z * 9.0);
        float surfaceVariation = sin(p.x * 12.0 + p.y * 15.0) * cos(p.z * 17.0 - p.y * 7.0);
        ${bark ? 'diffuseColor.rgb *= 0.87 + grain * 0.12 + surfaceVariation * 0.08;' : 'diffuseColor.rgb *= 0.94 + grain * 0.08 + surfaceVariation * 0.12;'}
      `);
    };
    material.customProgramCacheKey = () => bark ? 'lingus-bark-detail-v1' : 'lingus-leaf-detail-v1';
    material.needsUpdate = true;
  };
  // Only remove fragments between the camera and a selected subject. The
  // same screen-space threshold for every leaf keeps overlapping sprays from
  // filling the opening. The tree's silhouette and shadow elsewhere stay intact.
  const sightMaterials=new WeakSet<THREE.MeshStandardMaterial>();
  const preserveSightLine=(material:THREE.MeshStandardMaterial)=>{
    if(sightMaterials.has(material))return;
    sightMaterials.add(material);
    const original=material.onBeforeCompile.bind(material);
    const cacheKey=material.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      original(shader,renderer);
      shader.uniforms.subjectView=sightLine;
      shader.uniforms.subjectBlend=opening;
      shader.fragmentShader='uniform vec4 subjectView; uniform float subjectBlend;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        if (subjectBlend > 0.001 && vViewPosition.z < subjectView.z + 0.18) {
          vec2 offset = vViewPosition.xy * subjectView.z / max(0.1, vViewPosition.z) - subjectView.xy;
          float distanceRatio = length(offset) / max(0.01, subjectView.w);
          if (distanceRatio < 1.35) {
            float coverage = subjectBlend * (1.0 - smoothstep(0.83, 1.35, distanceRatio));
            float noiseSample = fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056,0.00583715))));
            if (noiseSample < coverage) discard;
          }
        }
      `);
    };
    material.customProgramCacheKey=()=>cacheKey+'-subject-v1';
    material.needsUpdate=true;
  };
  let appliedSeason = -1;
  let foliageSeason = 0;
  const seasonalCrowns: { mesh: THREE.Mesh; evergreen: boolean; seed: number }[] = [];
  const evergreenMaterials = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  const applyFoliage = () => {
    for (const [material, original] of leafMaterials) {
      material.color.copy(original).multiply(leafTints[foliageSeason]);
    }
    for (const [material, original] of evergreenMaterials) {
      material.color.copy(original);
      if (foliageSeason === 3) material.color.lerp(snowColor, 0.32);
    }
    for (const { mesh, evergreen, seed } of seasonalCrowns) {
      mesh.visible = evergreen || (foliageSeason !== 3 && (foliageSeason !== 2 || seed > 0.28));
    }
  };
  const particleCount = 1000;
  const rainPositions = new Float32Array(particleCount * 6);
  const snowPositions = new Float32Array(particleCount * 3);
  const weatherSeeds = Array.from({ length: particleCount }, (_, i) => ({
    x: (hash(i, 17) - 0.5) * 90,
    z: (hash(i, 29) - 0.5) * 90,
    y: hash(i, 41) * 36,
    speed: 0.8 + hash(i, 53) * 0.4,
  }));
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3).setUsage(THREE.DynamicDrawUsage));
  const rainMaterial = new THREE.LineBasicMaterial({ color: 0xb5c9d8, transparent: true, opacity: 0.45, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeometry, rainMaterial);
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);
  const snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3).setUsage(THREE.DynamicDrawUsage));
  const snowMaterial = new THREE.PointsMaterial({ color: 0xf0f5ff, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false });
  const snow = new THREE.Points(snowGeometry, snowMaterial);
  snow.frustumCulled = false;
  snow.visible = false;
  scene.add(snow);
  const fireGroup = new THREE.Group();
  scene.add(fireGroup);
  const fireStoneGeometry = new THREE.IcosahedronGeometry(0.18, 1);
  const fireStoneMaterial = new THREE.MeshStandardMaterial({ color: 0x777167, roughness: 1 });
  const flameGeometry = new THREE.ConeGeometry(0.23, 0.65, 8);
  const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xff9b38, transparent: true, opacity: 0.86 });
  const emberMaterial = new THREE.MeshBasicMaterial({ color: 0xffe6a1 });
  const smokeMaterial = new THREE.PointsMaterial({ color: 0x9b9d96, size: 0.3, transparent: true, opacity: 0.24, depthWrite: false });
  const sparkMaterial = new THREE.PointsMaterial({ color: 0xffc26a, size: 0.055, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const logGeometry = new THREE.CylinderGeometry(0.09, 0.12, 0.85, 7);
  const logMaterial = new THREE.MeshStandardMaterial({ color: 0x503b2b, roughness: 1 });
  const fires = new Map<string, { root: THREE.Group; flame: THREE.Mesh; light: THREE.PointLight; smoke: THREE.Points; sparks: THREE.Points }>();
  const updateFires = (next: GameState) => {
    const visible = next.buildings.filter((building) => building.kind === 'campfire' &&
      building.hp > 0 && building.completed !== false && isWorldPointRevealed(next, building.x, building.y));
    for (const building of visible) {
      let fire = fires.get(building.id);
      if (!fire) {
        const root = new THREE.Group();
        root.position.set(building.x, groundHeight(building.x, building.y), building.y);
        for (let i = 0; i < 9; i++) {
          const stone = new THREE.Mesh(fireStoneGeometry, fireStoneMaterial);
          const angle = i * Math.PI * 2 / 9;
          stone.position.set(Math.cos(angle) * 0.65, 0.12, Math.sin(angle) * 0.65);
          root.add(stone);
        }
        for (let i = 0; i < 3; i++) {
          const log = new THREE.Mesh(logGeometry, logMaterial);
          log.rotation.z = Math.PI / 2;
          log.rotation.y = i * Math.PI / 3;
          log.position.y = 0.12 + i * 0.035;
          root.add(log);
        }
        const smokeGeometry = new THREE.BufferGeometry();
        smokeGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3).setUsage(THREE.DynamicDrawUsage));
        const smoke = new THREE.Points(smokeGeometry, smokeMaterial);
        smoke.frustumCulled = false;
        root.add(smoke);
        const sparkGeometry = new THREE.BufferGeometry();
        sparkGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3).setUsage(THREE.DynamicDrawUsage));
        const sparks = new THREE.Points(sparkGeometry, sparkMaterial);
        sparks.frustumCulled = false;
        root.add(sparks);
        const flame = new THREE.Mesh(flameGeometry, flameMaterial);
        flame.position.y = 0.38;
        const core = new THREE.Mesh(flameGeometry, emberMaterial);
        core.scale.set(0.55, 0.65, 0.55);
        core.position.y = -0.08;
        flame.add(core);
        root.add(flame);
        const light = new THREE.PointLight(0xff9c46, 8, 12, 2);
        light.position.y = 0.8;
        root.add(light);
        fireGroup.add(root);
        fire = { root, flame, light, smoke, sparks };
        fires.set(building.id, fire);
      }
      fire.root.visible = true;
      fire.flame.visible = building.active;
      fire.light.visible = building.active;
      fire.smoke.visible = building.active;
      fire.sparks.visible = building.active;
    }
    const ids = new Set(visible.map((building) => building.id));
    for (const [id, fire] of fires) if (!ids.has(id)) fire.root.visible = false;
  };
  updateFires(state);
  const puddleGeometry = new THREE.CircleGeometry(1, 24);
  puddleGeometry.rotateX(-Math.PI / 2);
  const puddleMaterial = new THREE.MeshStandardMaterial({ color: 0x637d83, roughness: 0.19, transparent: true, opacity: 0, depthWrite: false });
  const puddles = new THREE.InstancedMesh(puddleGeometry, puddleMaterial, 60);
  let puddleCount = 0;
  for (let i = 0; i < 60; i++) {
    const x = terrain.home.x + (hash(i, 411) - 0.5) * 55;
    const z = terrain.home.z + (hash(i, 413) - 0.5) * 55;
    if (!isWorldPointRevealed(state, x, z)) continue;
    const sector = terrain.sectors.find((tile) => Math.abs(tile.center.x - x) < tile.size / 2 && Math.abs(tile.center.z - z) < tile.size / 2);
    if (sector?.biome !== 'plain' && sector?.biome !== 'forest' && sector?.biome !== 'wetland') continue;
    const h = groundHeight(x, z);
    if (Math.abs(groundHeight(x + 1, z) - h) > 0.08 || Math.abs(groundHeight(x, z + 1) - h) > 0.08) continue;
    dummy.position.set(x, h + 0.035, z);
    dummy.rotation.set(0, hash(i, 419) * Math.PI, 0);
    dummy.scale.set(0.35 + hash(i, 421) * 0.85, 1, 0.25 + hash(i, 423) * 0.65);
    dummy.updateMatrix();
    puddles.setMatrixAt(puddleCount++, dummy.matrix);
  }
  puddles.count = puddleCount;
  puddles.visible = false;
  scene.add(puddles);
  let wetTarget = 0;
  let weatherTime = 0;
  let windTime = 0;
  let windStrength = 0.18;
  const windUniform = { value: 0 };
  const windPower = { value: 0.18 };
  grassMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windUniform;
    shader.uniforms.windPower = windPower;
    shader.vertexShader = 'uniform float windTime; uniform float windPower;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float phase = instanceMatrix[3].x * 0.18 + instanceMatrix[3].z * 0.13;
      transformed.x += sin(windTime * 2.0 + phase) * windPower * position.y * position.y;
      transformed.z += cos(windTime * 1.4 + phase) * windPower * position.y * position.y * 0.5;
      #endif`);
  };
  grassMaterial.needsUpdate = true;
  const animateWeather = (dt: number) => {
    windTime += Math.min(dt, 0.1);
    for(const [id,root] of naturalNodes){
      if(fishingRipples.has(id)){
        root.children.forEach((ring,i)=>{
          const phase=(windTime*.65+i/3)%1;
          ring.scale.setScalar(.35+phase*1.25);
          ring.visible=phase<.85;
        });
      }else{
        const phase=root.position.x*.31+root.position.z*.19;
        root.rotation.z=Math.sin(windTime*1.8+phase)*windStrength*.035;
        root.rotation.x=Math.cos(windTime*1.3+phase)*windStrength*.025;
      }
    }
    skyUniforms.clock.value = windTime;
    snowCover.value += (snowTarget - snowCover.value) * (1 - Math.exp(-Math.min(dt, 0.1) * (snowTarget > snowCover.value ? 0.45 : 0.18)));
    groundWetness.value += (wetTarget - groundWetness.value) * (1 - Math.exp(-Math.min(dt, 0.1) * (wetTarget ? 0.8 : 0.12)));
    puddles.visible = groundWetness.value > 0.08;
    puddleMaterial.opacity = groundWetness.value * 0.52;
    for (const fire of fires.values()) {
      if (!fire.root.visible || !fire.flame.visible) continue;
      const flicker = Math.sin(windTime * 13) * 0.12 + Math.sin(windTime * 21) * 0.08;
      fire.flame.scale.set(1 - flicker * 0.4, 1 + flicker, 1 - flicker * 0.4);
      fire.flame.rotation.z = Math.sin(windTime * 5) * 0.08;
      fire.light.intensity = 8 + flicker * 9;
      const smokePositions = fire.smoke.geometry.getAttribute('position');
      for (let i = 0; i < smokePositions.count; i++) {
        const age = (windTime * 0.45 + i / smokePositions.count) % 1;
        smokePositions.setXYZ(i, age * windStrength * 1.8 + Math.sin(i * 2.4 + windTime) * age * 0.4,
          0.65 + age * 3.2, Math.cos(i * 1.7 + windTime * 0.6) * age * 0.5);
      }
      smokePositions.needsUpdate = true;
      const sparkPositions = fire.sparks.geometry.getAttribute('position');
      for (let i = 0; i < sparkPositions.count; i++) {
        const age = (windTime * (0.65 + hash(i, 8) * 0.4) + i / sparkPositions.count) % 1;
        sparkPositions.setXYZ(i, Math.sin(i * 2.4) * age * 0.4 + age * windStrength * 0.5,
          0.4 + age * 1.8, Math.cos(i * 2.4) * age * 0.4);
      }
      sparkPositions.needsUpdate = true;
    }
    windUniform.value = windTime;
    waterTime.value = windTime;
    waterWind.value = windStrength;
    windPower.value = windStrength;
    for (let i = 0; i < trees.length; i++) {
      const anchor = trees[i].anchor;
      anchor.rotation.z = Math.sin(windTime * 1.2 + i * 1.7) * windStrength * 0.015;
      anchor.rotation.x = Math.cos(windTime * 0.9 + i * 1.3) * windStrength * 0.009;
    }
    if (!rain.visible && !snow.visible) return grass.visible || trees.length > 0 || waterMaterials.length > 0 || fires.size > 0;
    weatherTime += Math.min(dt, 0.1);
    const centerX = terrain.home.x;
    const centerZ = terrain.home.z;
    for (let i = 0; i < particleCount; i++) {
      const seed = weatherSeeds[i];
      if (rain.visible) {
        const y = ((seed.y - weatherTime * 19 * seed.speed) % 36 + 36) % 36;
        const x = centerX + seed.x + (36 - y) * 0.18;
        const z = centerZ + seed.z;
        rainPositions.set([x, y, z, x - 0.13, y + 0.72, z], i * 6);
      }
      if (snow.visible) {
        const y = ((seed.y - weatherTime * 2.3 * seed.speed) % 36 + 36) % 36;
        const x = centerX + seed.x + Math.sin(weatherTime * 0.8 + i) * 1.4 + (36 - y) * 0.32;
        snowPositions.set([x, y, centerZ + seed.z + Math.cos(weatherTime + i) * 0.7], i * 3);
      }
    }
    if (rain.visible) rainGeometry.getAttribute('position').needsUpdate = true;
    if (snow.visible) snowGeometry.getAttribute('position').needsUpdate = true;
    return true;
  };
  const stormSky = new THREE.Color(0x697984);
  const blizzardSky = new THREE.Color(0xc4cdd1);
  const droughtSky = new THREE.Color(0xc6ad83);
  const updateEnvironment = (next: GameState) => {
    const calendar = getCalendar(next);
    const day = calendar.phase / calendar.dayLength;
    const daylightFactor = calendar.isNight ? 0 : Math.sin(Math.PI * THREE.MathUtils.clamp(day, 0, 1));
    const edge = calendar.isNight ? 0 : 1 - THREE.MathUtils.smoothstep(daylightFactor, 0, 0.65);
    const twilight = calendar.isNight ? Math.max(0, 1 - (calendar.phase - calendar.dayLength) / (calendar.seasonLength * 0.07)) : 1;
    const sky = skyNight.clone().lerp(skyDay, daylightFactor).lerp(skyDusk, edge * 0.65 * twilight);
    if (calendar.isNight) sky.lerp(skyDusk, twilight * 0.45);
    const weather = next.disasters;
    const storm = weather.storm;
    const blizzard = weather.blizzard;
    const drought = weather.drought;
    wetTarget = storm && !blizzard ? 1 : 0;
    groundSeason.value = calendar.season;
    snowTarget = calendar.season === 3 ? (blizzard ? 1 : 0.72) : 0;
    rain.visible = storm && !blizzard;
    snow.visible = blizzard;
    windStrength = blizzard ? 1.1 : storm ? 0.85 : drought ? 0.3 : 0.18;
    if (storm) sky.lerp(stormSky, 0.62);
    if (blizzard) sky.lerp(blizzardSky, 0.68);
    if (drought) sky.lerp(droughtSky, 0.35);
    (scene.background as THREE.Color).copy(sky);
    skyUniforms.horizon.value.copy(sky);
    skyUniforms.zenith.value.copy(skyNight).lerp(new THREE.Color(0x729ab8), daylightFactor).lerp(sky, storm || blizzard ? 0.85 : 0.18);
    skyUniforms.cloudAmount.value = blizzard ? 0.95 : storm ? 0.9 : drought ? 0.12 : 0.38;
    frontierBackground.material.color.copy(unknownTint).lerp(sky, 0.12);
    for (const material of frontierMaterials) { material.color.copy(unknownTint).lerp(sky, 0.12); material.emissive.copy(unknownTint); }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(sky);
      scene.fog.density = blizzard ? 0.0055 : storm ? 0.0035 : drought ? 0.0025 : calendar.season === 3 ? 0.0016 : 0.0011;
    }
    hemisphere.intensity = calendar.isNight ? .87 : 1.32 + daylightFactor * .20;
    hemisphere.color.copy(moonlight).lerp(daylight, Math.max(daylightFactor, twilight * 0.4));
    sun.intensity = .48 + daylightFactor * 2.15 + edge * (calendar.isNight ? .56 : 1.14);
    sun.color.copy(calendar.isNight ? moonlight : warmLight).lerp(daylight, daylightFactor);
    if (storm || blizzard) {
      sun.intensity *= 0.42;
      hemisphere.intensity *= 0.82;
      sun.color.lerp(stormSky, 0.35);
    }
    if (drought) sun.color.lerp(warmLight, 0.25);
    const azimuth = day * Math.PI;
    sun.position.set(terrain.home.x + Math.cos(azimuth) * 55, 18 + daylightFactor * 55, terrain.home.z - 40);
    if (appliedSeason !== calendar.season) {
      appliedSeason = calendar.season;
      foliageSeason = calendar.season;
      grassMaterial.color.copy(grassTints[calendar.season]);
      grass.visible = calendar.season !== 3;
      ferns.visible = calendar.season !== 3;
      flowers.visible = calendar.season === 0 || calendar.season === 1;
      reedMaterial.color.setHex(calendar.season >= 2 ? 0xb9a579 : 0xffffff);
      fernMaterial.color.setHex(calendar.season === 2 ? 0xc8ad72 : 0xffffff);
      shrubMaterial.color.copy(leafTints[calendar.season]);
      for (const [color, material] of materials) {
        if (color === biomeColors.plain || color === biomeColors.forest)
          material.color.copy(seasonalTints[calendar.season]);
      }
      for (const mesh of groundMeshes) {
        if (mesh.userData.biome !== 'plain' && mesh.userData.biome !== 'forest') continue;
        const attribute = mesh.geometry.getAttribute('color');
        const original = mesh.userData.originalColors as Float32Array;
        if (!original) continue;
        for (let i = 0; i < attribute.count; i++) {
          tint.fromArray(original, i * 3);
          attribute.setXYZ(i, tint.r, tint.g, tint.b);
        }
        attribute.needsUpdate = true;
      }
      applyFoliage();
    }
  };
  updateEnvironment(state);
  const destinations = new Map<string, THREE.Vector3>();
  // Animation is driven by simulation state, never by an invented work order.
  type Motion = 'hunt' | 'idle' | 'walk' | 'carry' | 'chop' | 'mine' | 'gather' | 'build' | 'sow' | 'till' | 'work' | 'eat' | 'fish' | 'deliver' | 'pickup';
  const gaitPhases = new Map<string, number>();
  const motions = new Map<string, Motion>();
  const workMotions = new Map<string, Motion>();
  const previousCargo = new Map<string, {resource:string; amount:number}>();
  const deliveryTime = new Map<string, number>();
  const pickupTime = new Map<string, number>();
  const workTargets = new Map<string, { x: number; y: number }>();
  const actorModels = new Map<string, { model: THREE.Group; ground: number; joints: Map<string, THREE.Object3D>; leftHand?: THREE.Object3D; rightHand?: THREE.Object3D }>();
  const motionFor = (unit: GameState['units'][number], targetKind?: string, buildingKind?: string): Motion => {
    switch (unit.action) {
      case 'hunting': case 'combat': return targetKind && isSpecies(targetKind) ? 'hunt' : 'idle';
      case 'gathering':
        return targetKind === 'tree' ? 'chop' : targetKind === 'stone' || targetKind === 'ore' ? 'mine' : targetKind === 'fishery' ? 'fish' : 'gather';
      case 'building': return 'build';
      case 'planting': return 'sow';
      case 'farming': return 'till';
      case 'working': return buildingKind === 'farm' ? 'till' : 'work';
      case 'smelting': case 'copying': case 'researching': case 'crafting': case 'cooking': return 'work';
      case 'eating': return 'eat';
      default: return 'idle';
    }
  };
  const pulse = (phase: number, a: number, b: number, c: number, d: number) =>
    THREE.MathUtils.smoothstep(phase, a, b) * (1 - THREE.MathUtils.smoothstep(phase, c, d));
  const period: Record<Motion, number> = {
    hunt: 1, idle: 4, walk: .78, carry: .92, chop: 1.65, mine: 1.9, gather: 3.2,
    build: 3.8, sow: 3.6, till: 2.2, work: 2.4, eat: 1.8, fish: 3.4, deliver: 1.05, pickup: 1.05,
  };

  let disposed = false;
  const disposeModel = (root: THREE.Object3D) => {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material: THREE.Material) => {
        if(material instanceof THREE.MeshStandardMaterial)material.map?.dispose();
        material.dispose();
      });
    });
  };
  const treeLoader = new GLTFLoader();
  const treesReady = Promise.all([
    treeLoader.loadAsync(new URL('art/3d/tree-prototype.glb?v=canopy2', document.baseURI).href),
    treeLoader.loadAsync(new URL('art/3d/tree-conifer.glb?v=canopy2', document.baseURI).href).catch(() => null),
  ]).then(([{ scene: model }, conifer]) => {
      if (disposed || trees.length === 0) {
        disposeModel(model);
        if (conifer) disposeModel(conifer.scene);
        return;
      }
      trees.forEach(({ anchor, fallback }) => {
        // Stable species and dimensions as new sectors are discovered.
        const index=Math.imul(Math.round(anchor.position.x*100),31)+Math.round(anchor.position.z*100);
        const evergreen = !!conifer && hash(index, 103) < 0.3;
        const tree = (evergreen && conifer ? conifer.scene : model).clone(true);
        tree.rotation.y = index * 2.39996;
        let cluster=0;
        tree.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.castShadow = true;
            const treeMaterials = Array.isArray(object.material) ? object.material : [object.material];
            for (const material of treeMaterials) {
              if (material instanceof THREE.MeshStandardMaterial && new URLSearchParams(location.search).has('treeShader')) detailTreeMaterial(material);
              if (material instanceof THREE.MeshStandardMaterial) preserveSightLine(material);
              if (material instanceof THREE.MeshStandardMaterial && /leaf|leaves|foliage|canopy/i.test(material.name)) {
                seasonalCrowns.push({ mesh: object, evergreen, seed: hash(index, cluster++ + 127) });
                if (evergreen && !evergreenMaterials.has(material)) evergreenMaterials.set(material, material.color.clone());
              }
              if (material instanceof THREE.MeshStandardMaterial && /leaf|leaves|foliage|canopy/i.test(material.name) && !evergreen && !leafMaterials.has(material)) {
                leafMaterials.set(material, material.color.clone());
              }
            }
          }
        });
        tree.scale.set(0.78 + hash(index, 71) * 0.42, 0.82 + hash(index, 73) * 0.38, 0.8 + hash(index, 79) * 0.4);
        // Match the distant silhouette to the species and season.
        const distantCrown = fallback.children[1];
        if (distantCrown instanceof THREE.Mesh) {
          distantCrown.material = crownMaterial.clone();
          const distantMaterial = distantCrown.material as THREE.MeshStandardMaterial;
          if (evergreen) {
            distantCrown.geometry = new THREE.ConeGeometry(2.0, 4.7, 9);
            distantCrown.position.y = 4.4;
            distantCrown.scale.set(1, 1, 1);
            evergreenMaterials.set(distantMaterial, distantMaterial.color.clone());
          } else {
            distantCrown.position.y = 4.5;
            distantCrown.scale.set(1.05, 0.75, 1);
            leafMaterials.set(distantMaterial, distantMaterial.color.clone());
          }
          seasonalCrowns.push({ mesh: distantCrown, evergreen, seed: 1 });
        }
        // Keep the original cheap procedural tree as a distant LOD.
        const lod = new THREE.LOD();
        lod.addLevel(tree, 0, 0.12);
        // Preserve the detailed silhouette at all currently reachable camera distances.
        lod.addLevel(fallback, 340, 0.12);
        anchor.add(lod);
      });
      applyFoliage();
    })
    .catch(() => {
      // Retain procedural trees when the optional model cannot load.
    });

  const personLoader = new GLTFLoader();
  const peopleReady = Promise.all([
    personLoader.loadAsync(new URL('art/3d/person-prototype.glb?v=e5593ee', document.baseURI).href),
    personLoader.loadAsync(new URL('art/3d/person-female.glb?v=e5593ee', document.baseURI).href).catch(() => null),
    personLoader.loadAsync(new URL('art/3d/person-child.glb?v=e5593ee', document.baseURI).href).catch(() => null),
    personLoader.loadAsync(new URL('art/3d/person-elder.glb?v=e5593ee', document.baseURI).href).catch(() => null),
    personLoader.loadAsync(new URL('art/3d/person-elder-female.glb?v=e5593ee', document.baseURI).href).catch(() => null),
  ]).then(([{ scene: model }, female, child, elder, elderFemale]) => {
      if (disposed || people.length === 0) {
        disposeModel(model);
        if (female) disposeModel(female.scene);
        if (child) disposeModel(child.scene);
        if (elder) disposeModel(elder.scene);
        if (elderFemale) disposeModel(elderFemale.scene);
        return;
      }
      people.forEach(({ anchor, fallback, unit }, index) => {
        const person = (unit.age < 5 && child ? child.scene : unit.age >= 14 && unit.sex === 'F' && elderFemale ? elderFemale.scene : unit.age >= 14 && elder && unit.sex !== 'F' ? elder.scene : unit.sex === 'F' && female ? female.scene : model).clone(true);
        person.rotation.y = 0;
        anchor.rotation.y = index * 2.39996;
        const identity = Array.from(unit.id).reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);
        const stature = unit.age < 3 ? 0.62 : unit.age < 5 ? 0.8 : 0.91 + hash(identity, 1211) * 0.17;
        const build = 0.88 + hash(identity, 1213) * 0.24;
        const depth = 0.92 + hash(identity, 1217) * 0.16;
        person.scale.set(stature * build * (unit.sex === 'F' ? 0.94 : 1.03), stature, stature * depth);
        const beard = unit.age >= 5 && unit.sex !== 'F' && hash(identity, 1201) > 0.48;
        const knot = unit.age >= 5 && hash(identity, 1203) > 0.65;
        person.traverse(object => {
          if (object.name.startsWith('VariantBeard')) object.visible = beard;
          if (object.name.startsWith('VariantKnot')) object.visible = knot;
        });
        const skinColors = [0xa47756, 0x916347, 0xb98a65, 0x79523c];
        const hideColors = [0x765034, 0x8c7049, 0x655a40, 0x95613e];
        person.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.castShadow = true;
          const recolor = (source: THREE.Material) => {
            const material = source.clone();
            if (material instanceof THREE.MeshStandardMaterial) {
              if (source.name === 'Skin') material.color.setHex(skinColors[identity % skinColors.length]);
              if (source.name === 'Tanned hide')
                material.color.setHex(hideColors[(identity >>> 8) % hideColors.length]);
              if (source.name === 'Dark hair' && unit.age >= 14) material.color.setHex(0x77736a);
            }
            return material;
          };
          object.material = Array.isArray(object.material)
            ? object.material.map(recolor)
            : recolor(object.material);
        });
        // Ground the actual exported mesh rather than assuming its origin is at the soles.
        person.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(person);
        if (Number.isFinite(bounds.min.y)) person.position.y -= bounds.min.y;
        anchor.remove(fallback);
        anchor.add(person);
        const joints = new Map<string, THREE.Object3D>();
        for (const side of ['L', 'R']) for (const name of ['Hip', 'Knee', 'Shoulder', 'Elbow']) {
          const joint = person.getObjectByName(name + '_' + side);
          if (joint) joints.set(name + '_' + side, joint);
        }
        const hand = (side: string) => joints.get('Elbow_' + side)?.children.find(part => /^Hand/i.test(part.name));
        actorModels.set(unit.id, { model: person, ground: person.position.y, joints, leftHand: hand('L'), rightHand: hand('R') });
        const bundle = bundles.get(unit.id);
        if (bundle) {
          bundle.position.set(0, .99 * stature, .32 * stature);
          bundle.scale.multiplyScalar(stature);
        }
      });
    })
    .catch(() => {
      // Keep the technical silhouette if the optional model fails.
    });

  return {
    scene,
    camera,
    groundHeight,
    assetsReady: Promise.all([treesReady, peopleReady, animalsReady]),
    animalPosition: wildlife.position,
    pick(ray: THREE.Raycaster, next: GameState): Target | null {
      const candidates = people.filter(({ anchor }) => anchor.visible);
      const hits = ray.intersectObjects(candidates.map(({ anchor }) => anchor), true);
      for (const hit of hits) {
        let object: THREE.Object3D | null = hit.object;
        while (object) {
          const person = candidates.find(({ anchor }) => anchor === object);
          if (person) {
            const unit = next.units.find((entry) => entry.id === person.unit.id);
            if (unit && isWorldPointRevealed(next, unit.x, unit.y))
              return { type: 'unit', id: unit.id, x: unit.x, y: unit.y };
          }
          object = object.parent;
        }
      }
      const animal = wildlife.pick(ray,next);
      if (animal) return animal;
      const resources = Array.from(resourceMeshes.entries()).filter(([id]) => {
        const entity = next.entities.find((entry) => entry.id === id);
        return entity && entity.amount > 0 && isWorldPointRevealed(next, entity.x, entity.y);
      });
      const resourceHits = ray.intersectObjects(resources.map(([, mesh]) => mesh), true);
      for (const hit of resourceHits) {
        let object: THREE.Object3D | null = hit.object;
        while (object) {
          const resource = resources.find(([, mesh]) => mesh === object);
          if (resource) {
            const entity = next.entities.find((entry) => entry.id === resource[0]);
            if (entity) return { type: 'entity', id: entity.id, x: entity.x, y: entity.y };
          }
          object = object.parent;
        }
      }
      const depotHits=ray.intersectObjects(Array.from(depotMeshes.values()),true);
      for(const hit of depotHits){
        let obj:THREE.Object3D|null=hit.object;
        while(obj){
          const entry=Array.from(depotMeshes.entries()).find(([,root])=>root===obj);
          if(entry){
            const b=next.buildings.find(b=>b.id===entry[0]);
            if(b&&b.hp>0&&isWorldPointRevealed(next,b.x,b.y))return {type:'building',id:b.id,x:b.x,y:b.y};
          }
          obj=obj.parent;
        }
      }
      const ground = ray.intersectObjects(groundMeshes, false)[0];
      if (ground && isWorldPointRevealed(next, ground.point.x, ground.point.z))
        return { type: 'point', x: ground.point.x, y: ground.point.z };
      return null;
    },
    updateOrderFeedback(feedback: MapOrderFeedback | null, next: GameState) {
      orderMarks.clear();
      if (!feedback || next.time - feedback.time >= ORDER_FEEDBACK_DURATION || next.time < feedback.time) return;
      const mark = (x: number, y: number, scale: number) => {
        if (!isWorldPointRevealed(next, x, y)) return;
        const ring = new THREE.Mesh(selectionGeometry, selectionMaterial);
        ring.position.set(x, groundHeight(x, y) + 0.12, y);
        ring.scale.setScalar(scale);
        orderMarks.add(ring);
      };
      for (const unit of next.units) {
        if (feedback.unitIds.includes(unit.id)) mark(unit.x, unit.y, 0.75);
      }
      for (const destination of feedback.destinations) mark(destination.x, destination.y, 1.65);
    },
    updateSelection(target: Target | null, next: GameState) {
      selection.visible = false;
      selectedAnimal=undefined;
      subjectRadius=0;
      if (!target) return;
      const item = target.type === 'unit' ? next.units.find((unit) => unit.id === target.id)
        : target.type === 'entity' ? next.entities.find((entity) => entity.id === target.id)
        : target.type === 'building' ? next.buildings.find(b=>b.id===target.id && b.hp>0)
        : target.type === 'point' ? target : undefined;
      if (!item || !isWorldPointRevealed(next, item.x, item.y)) return;
      if (target.type==='entity' && 'kind' in item && isSpecies(item.kind)) {
        if (!target.id || !wildlife.position(target.id)) return;
        selectedAnimal=target.id;
      }
      selection.position.set(item.x, groundHeight(item.x, item.y) + 0.08, item.y);
      const animalRadius='kind' in item && item.kind==='mammoth'?2.9:1.32;
      selection.scale.setScalar(selectedAnimal?animalRadius:target.type === 'entity' ? 2.2 : 1.15);
      selection.renderOrder=4;
      if(selectedAnimal || target.type==='unit'){
        const mammoth='kind' in item && item.kind==='mammoth';
        subjectHeight= 'hp' in item && item.hp<=0 ? .35 : mammoth ? 1.6 : .95;
        subjectRadius=mammoth ? 3.05 : 1.68;
      }
      selection.visible = true;
    },
    updateUnits(next: GameState) {
      void wildlife.update(next,selectedAnimal);
      updateEnvironment(next);
      updateFires(next);
      const entities = new Map(next.entities.map((entity) => [entity.id, entity]));
      updateNaturalNodes(next);
      updateGroundLoads(next);
      updateDepots(next);
      updateOreDetails(next);
      for (const [id, mesh] of resourceMeshes) {
        const entity = entities.get(id);
        mesh.visible = !!entity && entity.amount > 0 && isWorldPointRevealed(next, entity.x, entity.y);
      }
      const byId = new Map(next.units.map((unit) => [unit.id, unit]));
      const buildings = new Map(next.buildings.map((building) => [building.id, building]));
      for (const { anchor, unit } of people) {
        const current = byId.get(unit.id);
        anchor.visible = !!current && isWorldPointRevealed(next, current.x, current.y);
        if (!current || !anchor.visible) continue;
        const destination = destinations.get(unit.id) ?? new THREE.Vector3();
        destination.set(current.x, groundHeight(current.x, current.y), current.y);
        destinations.set(unit.id, destination);
        const target = current.targetId ? entities.get(current.targetId) : undefined;
        const building = buildings.get(current.jobBuildingId ?? current.targetId ?? '');
        let motion = motionFor(current, target?.kind, building?.kind);
        if(motion==='hunt' && (!target || target.hp<=0 || Math.hypot(current.x-target.x,current.y-target.y)>3.05))motion='idle';
        workMotions.set(unit.id, motion);
        const workTarget = target ?? building ?? (current.tx !== undefined && current.ty !== undefined ? { x: current.tx, y: current.ty } : undefined);
        if (workTarget && motion !== 'idle') workTargets.set(unit.id, workTarget);
        else workTargets.delete(unit.id);
        const oldCargo=previousCargo.get(unit.id);
        const newCargo=current.carry;
        const nearDepot=next.buildings.find(b=>(b.kind==='storage'||b.kind==='depot')&&b.hp>0&&b.completed!==false&&Math.hypot(b.x-current.x,b.y-current.y)<4);
        if(oldCargo && oldCargo.amount>0 && (!newCargo || newCargo.amount<oldCargo.amount) && nearDepot){
          deliveryTime.set(unit.id,1.05);
          workTargets.set(unit.id,nearDepot);
        }
        if(newCargo && newCargo.amount>0 && (!oldCargo || oldCargo.amount<newCargo.amount) && nearDepot){
          pickupTime.set(unit.id,1.05);
          workTargets.set(unit.id,nearDepot);
        }
        if(newCargo && newCargo.amount>0)previousCargo.set(unit.id,{resource:newCargo.resource,amount:newCargo.amount});
        else previousCargo.delete(unit.id);
        const bundle = bundles.get(unit.id);
        if (bundle) {
          bundle.visible = !!current.carry && current.carry.amount > 0;
          const wood = current.carry?.resource === 'wood';
          bundle.children[0].visible = !wood;
          bundle.children[1].visible = wood;
        }
      }
    },
    animateUnits(dt: number) {
      let changed = animateWeather(dt);
      wildlife.animate(dt);
      const tracked=selectedAnimal && wildlife.position(selectedAnimal);
      if(tracked)selection.position.set(tracked.x,tracked.y+.08,tracked.z);
      let strength=0;
      if(selection.visible && subjectRadius>0){
        viewPoint.copy(selection.position);
        viewPoint.y+=subjectHeight;
        viewPoint.applyMatrix4(camera.matrixWorldInverse).negate();
        if(viewPoint.z>0){
          strength=1-THREE.MathUtils.smoothstep(viewPoint.z,18,38);
          sightLine.value.set(viewPoint.x,viewPoint.y,viewPoint.z,subjectRadius);
        }
      }
      opening.value+=(strength-opening.value)*(1-Math.exp(-12*Math.min(dt,.1)));
      if(Math.abs(opening.value-strength)<.003)opening.value=strength;
      for (const { anchor, unit } of people) {
        const shadow = contactShadows.get(unit.id);
        if (!shadow) continue;
        shadow.visible = anchor.visible;
        shadow.position.set(anchor.position.x, groundHeight(anchor.position.x, anchor.position.z) + 0.035, anchor.position.z);
      }
      const blend = 1 - Math.exp(-12 * Math.min(dt, 0.1));
      for (const { anchor, unit } of people) {
        const destination = destinations.get(unit.id);
        if (!anchor.visible || !destination) continue;
        const dx = destination.x - anchor.position.x;
        const dz = destination.z - anchor.position.z;
        const moving = Math.hypot(dx, dz) > .025;
        const carrying = bundles.get(unit.id)?.visible === true;
        const delivery=deliveryTime.get(unit.id)??0;
        const pickup=pickupTime.get(unit.id)??0;
        if(pickup>0)pickupTime.set(unit.id,Math.max(0,pickup-Math.min(dt,.1)));
        if(delivery>0 && !moving)deliveryTime.set(unit.id,Math.max(0,delivery-Math.min(dt,.1)));
        const motion: Motion = moving ? (carrying?'carry':'walk') : delivery>0 ? 'deliver' : pickup>0 ? 'pickup' : carrying ? 'carry' : workMotions.get(unit.id) ?? 'idle';
        const previous = motions.get(unit.id);
        const start = motion === 'idle' && previous !== motion
          ? (Array.from(unit.id).reduce((n, char) => (n * 31 + char.charCodeAt(0)) >>> 0, 0) % 100) / 100 * period.idle : 0;
        const elapsed = (previous === motion ? (gaitPhases.get(unit.id) ?? start) : start) + Math.max(0, Math.min(dt, .1));
        gaitPhases.set(unit.id, elapsed % period[motion]);
        motions.set(unit.id, motion);
        const cycle = (elapsed % period[motion]) / period[motion];
        const phase = cycle * Math.PI * 2;
        const actor = actorModels.get(unit.id);
        if (actor) {
          let lean = 0, bob = 0, sway = 0;
          const walking = moving && (motion === 'walk' || motion === 'carry');
          const bend = pulse(cycle, 0, .23, .68, 1);
          const strike = pulse(cycle, 0, .58, .58, .82);
          const hammer = pulse(cycle, .28, .4, .77, .93);
          const placement = pulse(cycle, 0, .12, .21, .32);
          const gesture = Math.sin(phase);
          for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
            const step = Math.sin(phase) * sign;
            const effort = Math.sin(phase + (side === 'L' ? 0 : .6));
            let hip = walking ? step * .34 : 0;
            let knee = walking ? Math.max(0, -step) * .5 : 0;
            let shoulder = walking ? -step * .28 : Math.sin(phase + sign) * .035;
            let elbow = walking ? -.12 - Math.max(0, step) * .19 : -.07;
            let armSide = 0;
            switch (motion) {
              case 'carry':
                shoulder = -.48; elbow = -.85; armSide = side === 'L' ? .22 : -.22;
                lean = .035; break;
              case 'hunt': {
                const thrust=pulse(cycle,.31,.52,.60,.89);
                const windup=pulse(cycle,0,.22,.31,.51);
                hip=-.24+sign*.15;knee=.45;
                shoulder=side==='R'?.42*windup-1.28*thrust-.28:-.54-.22*windup;
                elbow=side==='R'?-.92+.81*thrust:-.55;
                armSide=sign*.17;lean=.12+.29*thrust-.12*windup;
                bob=-.065-.065*thrust;sway=.08*(windup-thrust);
                break;
              }
              case 'chop':
                shoulder = side === 'R' ? -.40 - 1.45 * strike : -.3 - .45 * strike;
                elbow = -.25 - .5 * strike; knee = .12 * (1 - strike); lean = .20 * (1 - strike);
                break;
              case 'mine':
                shoulder = -.45 - (side === 'R' ? 1.3 : 1.0) * strike;
                elbow = -.45 - .4 * strike; hip = -.15 * (1 - strike);
                knee = .35 * (1 - strike); lean = .34 * (1 - strike); bob = -.075 * (1 - strike);
                break;
              case 'pickup':
              case 'deliver': {
                const lower=motion==='pickup'?pulse(cycle,0,.20,.42,.85):pulse(cycle,0,.32,.64,1);
                hip=-.32*lower;knee=.58*lower;lean=.32*lower;bob=-.10*lower;
                shoulder=-.62-.48*lower;elbow=-.78+.62*lower;
                break;
              }
              case 'gather':
                hip = -.5 * bend; knee = .91 * bend;
                shoulder = -(side === 'R' ? .66 : .38) * bend;
                elbow = -.15 - .28 * (1 - bend); lean = .28 * bend; bob = -.12 * bend;
                break;
              case 'build':
                hip = -.20 * placement; knee = .35 * placement;
                shoulder = -.6 * placement - .44 * hammer - (side === 'R' ? .65 * hammer * (.5 + .5 * Math.sin(elapsed * 13)) : 0);
                elbow = -.55 * placement - .48 * hammer;
                lean = .22 * placement + .10 * hammer; bob = -.05 * placement;
                break;
              case 'sow':
                hip = -.27 * bend; knee = .52 * bend; lean = .24 * bend; bob = -.075 * bend;
                shoulder = side === 'R' ? -.35 - .44 * bend : -.36 * bend;
                elbow = -.4 * bend; armSide = side === 'R' ? .42 * pulse(cycle, .24, .4, .56, .79) : 0;
                break;
              case 'till':
                hip = -.18 * bend; knee = .35 * bend; lean = .27 * bend; bob = -.05 * bend;
                shoulder = -.5 * bend - .35 * gesture; elbow = -.45; break;
              case 'fish':
                shoulder = side === 'R' ? -.6 - .4 * strike : -.3 - .2 * strike;
                elbow = -.6; lean = .12 * bend; break;
              case 'work':
                shoulder = -.45 + effort * .32; elbow = -.45 + effort * .21; lean = .06; break;
              case 'eat':
                shoulder = side === 'R' ? -.65 : -.22; elbow = side === 'R' ? -1.0 + effort * .15 : -.4; break;
            }
            for (const [name, angle] of [['Hip', hip], ['Knee', knee], ['Shoulder', shoulder], ['Elbow', elbow]] as const) {
              const joint = actor.joints.get(name + '_' + side);
              if (!joint) continue;
              if (Math.abs(joint.rotation.x - angle) > .0005) {
                joint.rotation.x += (angle - joint.rotation.x) * blend;
                changed = true;
              }
              if (name === 'Shoulder') joint.rotation.z += (armSide - joint.rotation.z) * blend;
            }
          }
          if (walking) { bob += .016 * (1 - Math.cos(phase * 2)); sway = .022 * Math.cos(phase); }
          if (motion === 'idle') sway = .009 * gesture;
          actor.model.rotation.x += (lean - actor.model.rotation.x) * blend;
          actor.model.rotation.z += (sway - actor.model.rotation.z) * blend;
          actor.model.position.y += (actor.ground + bob * actor.model.scale.y - actor.model.position.y) * blend;
          if (carrying && actor.leftHand && actor.rightHand) {
            const bundle = bundles.get(unit.id);
            if (bundle) {
              actor.leftHand.getWorldPosition(leftGrip);
              actor.rightHand.getWorldPosition(rightGrip);
              anchor.worldToLocal(leftGrip);
              anchor.worldToLocal(rightGrip);
              bundle.position.copy(leftGrip).add(rightGrip).multiplyScalar(.5);
            }
          }
          changed = true;
        }
        if (!moving) {
          anchor.position.copy(destination);
          const target = workTargets.get(unit.id);
          if (target && motion !== 'carry') {
            const tx = target.x - anchor.position.x, tz = target.y - anchor.position.z;
            if (Math.hypot(tx, tz) > .08) {
              const angle = Math.atan2(tx, tz);
              const delta = Math.atan2(Math.sin(angle - anchor.rotation.y), Math.cos(angle - anchor.rotation.y));
              if (Math.abs(delta) > .002) { anchor.rotation.y += delta * blend; changed = true; }
            }
          }
        }
        if (!moving) continue;
        if (Math.hypot(dx, dz) > 0.025) {
          const angle = Math.atan2(dx, dz);
          const delta = Math.atan2(Math.sin(angle - anchor.rotation.y), Math.cos(angle - anchor.rotation.y));
          anchor.rotation.y += delta * blend;
        }
        if (anchor.position.distanceToSquared(destination) > 100) anchor.position.copy(destination);
        else anchor.position.lerp(destination, blend);
        changed = true;
      }
      return changed;
    },
    dispose() {
      disposed = true;
      wildlife.dispose();
      trees.forEach(({ anchor }) => disposeModel(anchor));
      people.forEach(({ anchor }) => disposeModel(anchor));
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh && object.geometry !== geometry) object.geometry.dispose();
      });
      geometry.dispose();
      frontierBackground.material.dispose();
      frontierMaterials.forEach(material => material.dispose());
      oreGeo.dispose(); oreMat.dispose();
      Object.values(loadShapes).forEach(g=>g.dispose()); loadGeo.dispose(); loadWoodGeo.dispose(); loadMaterials.forEach(m=>m.dispose());
      depotPostGeo.dispose(); depotBoardGeo.dispose(); depotWood.dispose(); depotFloor.dispose(); depotRoof.dispose(); storageThatch.dispose(); storageWall.dispose(); stockGeo.dispose(); stockWood.dispose(); stockFood.dispose();
      bushGeo.dispose(); bushMat.dispose(); berryGeo.dispose(); berryMat.dispose();
      stemGeo.dispose(); stemMat.dispose(); leafGeo.dispose(); leafMat.dispose();
      rippleGeo.dispose(); rippleMat.dispose();
      groundDetail.dispose();
      puddles.dispose();
      puddleGeometry.dispose();
      puddleMaterial.dispose();
      rainGeometry.dispose();
      rainMaterial.dispose();
      snowGeometry.dispose();
      snowMaterial.dispose();
      for (const fire of fires.values()) {
        fire.smoke.geometry.dispose();
        fire.sparks.geometry.dispose();
      }
      smokeMaterial.dispose();
      sparkMaterial.dispose();
      logGeometry.dispose();
      logMaterial.dispose();
      fireStoneGeometry.dispose();
      fireStoneMaterial.dispose();
      flameGeometry.dispose();
      flameMaterial.dispose();
      emberMaterial.dispose();
      shoreGeometry.dispose();
      shoreMaterial.dispose();
      bundleGeometry.dispose();
      bundleMaterial.dispose();
      carriedLogGeometry.dispose();
      carriedLogMaterial.dispose();
      selectionGeometry.dispose();
      selectionMaterial.dispose();
      sun.shadow.dispose();
      reeds.dispose();
      reedGeometry.dispose();
      reedMaterial.dispose();
      flowers.dispose();
      flowerGeometry.dispose();
      flowerMaterial.dispose();
      ferns.dispose();
      fernGeometry.dispose();
      fernMaterial.dispose();
      shrubs.dispose();
      shrubGeometry.dispose();
      shrubMaterial.dispose();
      fallenWood.dispose();
      fallenGeometry.dispose();
      fallenMaterial.dispose();
      skyGeometry.dispose();
      skyMaterial.dispose();
      debris.dispose();
      debrisGeometry.dispose();
      debrisMaterial.dispose();
      grass.dispose();
      grassGeometry.dispose();
      grassMaterial.dispose();
      treeContacts.dispose();
      treeContactMaterial.dispose();
      contactTexture.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      markerGeometry.dispose();
      markerMaterial.dispose();
      trunkGeometry.dispose();
      crownGeometry.dispose();
      rockGeometry.dispose();
      trunkMaterial.dispose();
      crownMaterial.dispose();
      rockMaterial.dispose();
      leafMaterials.forEach((_original, material) => material.dispose());
      evergreenMaterials.forEach((_original, material) => material.dispose());
      materials.forEach((material) => material.dispose());
      scene.clear();
    },
  };
}
