import * as THREE from 'three';
import type { GameState } from '../game/types';
import { isWorldPointRevealed } from '../game/worldDimensions';
import { projectTerrain } from './renderer3dProjection';

const biomeColors = {
  forest: 0x536d46,
  plain: 0x91a36c,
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
  scene.add(new THREE.HemisphereLight(0xfff1d6, 0x455b52, 2));
  const sun = new THREE.DirectionalLight(0xffe1b5, 2.5);
  sun.position.set(-100, 180, -80);
  scene.add(sun);

  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  const materials = new Map<number, THREE.MeshStandardMaterial>();
  for (const sector of terrain.sectors) {
    const color = sector.biome === null ? 0x26332e : biomeColors[sector.biome];
    let material = materials.get(color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
      materials.set(color, material);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(sector.center.x, 0, sector.center.z);
    mesh.scale.set(sector.size, 1, sector.size);
    scene.add(mesh);
  }

  // Temporary silhouettes use real entity positions, not invented scenery.
  const markers = new THREE.Group();
  const markerGeometry = new THREE.SphereGeometry(1, 12, 8);
  const markerMaterial = new THREE.MeshStandardMaterial({ color: 0xc9b79a, roughness: 1 });
  for (const unit of state.units) {
    if (!isWorldPointRevealed(state, unit.x, unit.y)) continue;
    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.position.set(unit.x, 1.5, unit.y);
    marker.scale.set(0.65, 1.5, 0.65);
    markers.add(marker);
  }
  scene.add(markers);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, terrain.size * 4);
  camera.position.set(terrain.home.x + 95, 140, terrain.home.z + 95);
  camera.lookAt(terrain.home.x, 0, terrain.home.z);

  return {
    scene,
    camera,
    dispose() {
      geometry.dispose();
      markerGeometry.dispose();
      markerMaterial.dispose();
      materials.forEach((material) => material.dispose());
      scene.clear();
    },
  };
}
