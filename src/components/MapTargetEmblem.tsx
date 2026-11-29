import {
  Anchor,
  BookOpen,
  Crosshair,
  Flag,
  Flame,
  House,
  Landmark,
  Leaf,
  MapPin,
  PackageOpen,
  PawPrint,
  ScanSearch,
  UserRound,
} from 'lucide-react';
import type { WorldTarget } from '../game/types';
import type { TargetPresentation } from './targetPresentation';

const stageIcons = {
  animal: PawPrint,
  carcass: PawPrint,
  custodian: BookOpen,
  food: Leaf,
  ground: PackageOpen,
  heat: Flame,
  person: UserRound,
  source: ScanSearch,
  stores: PackageOpen,
};

const targetIcons = {
  battalion: Flag,
  boat: Anchor,
  building: House,
  caravan: PackageOpen,
  city: Landmark,
  entity: MapPin,
  point: Crosshair,
  unit: UserRound,
};

export function MapTargetEmblem({
  target,
  kind,
}: {
  target?: WorldTarget | null;
  kind?: TargetPresentation['kind'];
}) {
  const Icon =
    kind && kind !== 'landmark' ? stageIcons[kind] : target ? targetIcons[target.type] : MapPin;
  return (
    <span className="map-target-emblem" aria-hidden="true">
      <Icon strokeWidth={1.65} />
    </span>
  );
}
