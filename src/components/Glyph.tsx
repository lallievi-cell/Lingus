import {
  Users,
  Footprints,
  Apple,
  Axe,
  UserRound,
  House,
  Hand,
  Mountain,
  TreePine,
  TriangleAlert,
  Moon,
  Rabbit,
  Sunrise,
  Archive,
  Hammer,
  Flame,
  CookingPot,
  Tent,
  Skull,
  Sparkles,
  BicepsFlexed,
  Brain,
  Infinity,
  Sprout,
  Fence,
  Fingerprint,
  UserRoundSearch,
  ArrowLeftRight,
  Gem,
  Hash,
  ScrollText,
  Map,
  Link,
  Crown,
  Landmark,
  GitBranch,
  Coins,
  Swords,
  Flag,
  Building2,
  Cog,
  Scale,
  Bird,
  Lightbulb,
  type LucideIcon,
} from 'lucide-react';

const glyphs: Record<string, LucideIcon> = {
  S_01: Users,
  V_01: Footprints,
  V_02: Apple,
  V_03: Axe,
  S_02: UserRound,
  O_01: House,
  V_04: Hand,
  O_02: Mountain,
  O_03: TreePine,
  M_01: TriangleAlert,
  C_01: Moon,
  O_04: Rabbit,
  M_02: Sunrise,
  V_05: Archive,
  V_06: Hammer,
  O_05: Flame,
  V_07: CookingPot,
  V_08: Tent,
  O_06: Skull,
  M_03: Sparkles,
  S_03: BicepsFlexed,
  S_04: Brain,
  C_02: Infinity,
  V_09: Sprout,
  V_10: Fence,
  M_04: Fingerprint,
  S_05: UserRoundSearch,
  V_11: ArrowLeftRight,
  O_07: Gem,
  O_08: Hash,
  O_09: ScrollText,
  O_10: Map,
  S_06: Link,
  S_07: Crown,
  O_11: Landmark,
  C_03: GitBranch,
  O_12: Coins,
  S_08: Swords,
  V_13: Flag,
  S_09: Building2,
  O_13: Cog,
  O_14: Scale,
  M_05: Bird,
  V_14: Lightbulb,
  V_12: Flame,
};

export function Glyph({
  id,
  size = 21,
  ...props
}: {
  id: string;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const Component = glyphs[id] ?? Sparkles;
  return <Component size={size} strokeWidth={1.65} aria-hidden="true" {...props} />;
}

export function BrandMark({ size = 42 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" fill="none" aria-hidden="true">
      <path
        d="M26 3 45 14v24L26 49 7 38V14Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M16 34c0-7 5-11 10-19 5 8 10 12 10 19-3 5-7 8-10 8s-7-3-10-8Z"
        fill="currentColor"
      />
      <path d="M26 24c-3 5-5 8-5 11 0 3 2 5 5 6 3-1 5-3 5-6 0-3-2-6-5-11Z" fill="#1c3028" />
      <path
        d="M26 8v3M13 18l3 2m23-2-3 2M11 28h3m24 0h3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
