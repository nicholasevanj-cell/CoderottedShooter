import { ARENA_SIZE } from './characters';
import { MapId, MapObstacle, MapZone } from './types';

export interface DonutArenaConfig {
  innerRadius: number;
  outerRadius: number;
  crustColor: string;
  holeBg: string;
}

export interface MapUiTheme {
  panelClass: string;
  subPanelClass: string;
  accentTextClass: string;
  ctaClass: string;
  xpBarColor: string;
  abilityBarClass: string;
}

export interface MapDef {
  id: MapId;
  name: string;
  inspiredBy: string;
  mechanicSummary: string;
  floorBg: string;
  gridColor: string;
  outerBg: string;
  nestColor: string;
  checkerboard?: boolean;
  ambientFogColor?: string;
  donutArena?: DonutArenaConfig;
  uiTheme: MapUiTheme;
  obstacles: MapObstacle[];
  zones: MapZone[];
}

const C = ARENA_SIZE / 2;

const SPRINKLE_COLORS = ['#EF4444', '#38BDF8', '#FACC15', '#22C55E', '#FFFFFF', '#A855F7'];

function buildDonutSprinkles(): MapObstacle[] {
  const sprinkles: MapObstacle[] = [];
  const rings = [
    { r: 1620, count: 10, offset: 0.2 },
    { r: 2420, count: 14, offset: 0.5 },
    { r: 3150, count: 14, offset: 0.1 },
  ];
  let idx = 1;
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i * Math.PI * 2) / ring.count + ring.offset;
      const color = SPRINKLE_COLORS[(idx + i) % SPRINKLE_COLORS.length];
      sprinkles.push({
        id: `sp_${idx}`,
        x: Math.round(C + Math.cos(a) * ring.r),
        y: Math.round(C + Math.sin(a) * ring.r),
        radius: 34,
        halfW: 54,
        halfH: 18,
        rotation: Number((a + (idx % 3) * 0.65).toFixed(2)),
        shape: 'sprinkle',
        color,
        stroke: '#9D174D',
      });
      idx += 1;
    }
  }
  return sprinkles;
}

function buildTwilightTrees(): MapObstacle[] {
  const trees: MapObstacle[] = [];
  // Inner ring, mid ring, and outer ring of dense Forks Pine trees
  const rings = [
    { r: 1050, count: 6, offset: 0.35, rad: 120 },
    { r: 1950, count: 10, offset: 0.15, rad: 135 },
    { r: 2950, count: 10, offset: 0.45, rad: 145 },
  ];
  let idx = 1;
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i * Math.PI * 2) / ring.count + ring.offset;
      trees.push({
        id: `tw_tree_${idx}`,
        x: Math.round(C + Math.cos(a) * ring.r),
        y: Math.round(C + Math.sin(a) * ring.r),
        radius: ring.rad,
        shape: 'circle',
        color: '#1E4631',
        stroke: '#0B2417',
        label: 'Forks Pine',
      });
      idx += 1;
    }
  }
  trees.push(
    { id: 'tw_op_1', x: C - 2350, y: C - 2350, radius: 135, shape: 'box', color: '#1E293B', stroke: '#991B1B', label: 'Opium Pillar' },
    { id: 'tw_op_2', x: C + 2350, y: C + 2350, radius: 135, shape: 'box', color: '#1E293B', stroke: '#991B1B', label: 'Opium Pillar' },
    { id: 'tw_op_3', x: C + 2350, y: C - 2350, radius: 135, shape: 'box', color: '#1E293B', stroke: '#991B1B', label: 'Opium Pillar' },
    { id: 'tw_op_4', x: C - 2350, y: C + 2350, radius: 135, shape: 'box', color: '#1E293B', stroke: '#991B1B', label: 'Opium Pillar' }
  );
  return trees;
}

export const MAPS: Record<MapId, MapDef> = {
  classic: {
    id: 'classic',
    name: 'Classic Diep Grid',
    inspiredBy: 'Rookie & The Pentagon Nest',
    mechanicSummary: '4 tactical corner bunkers + 4 wide Charge Pads guarding the central DC Pentagon Nest.',
    floorBg: '#EAECEF',
    gridColor: '#D5D9E0',
    outerBg: '#C2C7D0',
    nestColor: 'rgba(118, 141, 252, 0.08)',
    uiTheme: {
      panelClass: 'border-sky-400/25 bg-slate-950/88',
      subPanelClass: 'border-white/10 bg-slate-900/90',
      accentTextClass: 'text-sky-300',
      ctaClass: 'bg-sky-500 text-slate-950 hover:bg-sky-400',
      xpBarColor: '#FACC15',
      abilityBarClass: 'bg-sky-500/25',
    },
    obstacles: [
      { id: 'c1', x: C - 1050, y: C - 1050, radius: 140, shape: 'box', color: '#94A3B8', stroke: '#475569' },
      { id: 'c2', x: C + 1050, y: C - 1050, radius: 140, shape: 'box', color: '#94A3B8', stroke: '#475569' },
      { id: 'c3', x: C - 1050, y: C + 1050, radius: 140, shape: 'box', color: '#94A3B8', stroke: '#475569' },
      { id: 'c4', x: C + 1050, y: C + 1050, radius: 140, shape: 'box', color: '#94A3B8', stroke: '#475569' },
    ],
    zones: [
      { id: 'cz1', kind: 'power_pad', x: C - 1900, y: C, radius: 330, label: 'Overdrive Pad' },
      { id: 'cz2', kind: 'power_pad', x: C + 1900, y: C, radius: 330, label: 'Overdrive Pad' },
      { id: 'cz3', kind: 'power_pad', x: C, y: C - 1900, radius: 330, label: 'Overdrive Pad' },
      { id: 'cz4', kind: 'power_pad', x: C, y: C + 1900, radius: 330, label: 'Overdrive Pad' },
    ],
  },

  freddy_pizzeria: {
    id: 'freddy_pizzeria',
    name: "Freddy Fazbear's Pizza",
    inspiredBy: 'Freddy Fazbear & Verity',
    mechanicSummary: 'Restaurant wall labyrinth, locking Security Doors, & 14s Power Outage Fog of War.',
    floorBg: '#E4DFEC',
    gridColor: '#C8C1D6',
    outerBg: '#5C5470',
    nestColor: 'rgba(146, 64, 14, 0.1)',
    checkerboard: true,
    uiTheme: {
      panelClass: 'border-amber-400/35 bg-[#170E24]/92',
      subPanelClass: 'border-amber-300/15 bg-[#231538]/90',
      accentTextClass: 'text-amber-300',
      ctaClass: 'bg-amber-400 text-slate-950 hover:bg-amber-300',
      xpBarColor: '#F59E0B',
      abilityBarClass: 'bg-amber-500/30',
    },
    obstacles: [
      // Inner Security Office labyrinth walls
      { id: 'fp_w1', x: C - 620, y: C - 280, radius: 220, halfW: 55, halfH: 230, shape: 'box', color: '#334155', stroke: '#0F172A', label: 'Hall Wall' },
      { id: 'fp_w2', x: C + 620, y: C + 280, radius: 220, halfW: 55, halfH: 230, shape: 'box', color: '#334155', stroke: '#0F172A', label: 'Hall Wall' },
      { id: 'fp_w3', x: C - 280, y: C + 620, radius: 220, halfW: 230, halfH: 55, shape: 'box', color: '#334155', stroke: '#0F172A', label: 'Hall Wall' },
      { id: 'fp_w4', x: C + 280, y: C - 620, radius: 220, halfW: 230, halfH: 55, shape: 'box', color: '#334155', stroke: '#0F172A', label: 'Hall Wall' },

      // Mid-ring restaurant corridor maze walls (Dining, Show Stage, Kitchen, Arcade)
      { id: 'fp_w5', x: C - 1450, y: C - 850, radius: 320, halfW: 360, halfH: 52, shape: 'box', color: '#78350F', stroke: '#451A03', label: 'Dining Wall' },
      { id: 'fp_w6', x: C + 1450, y: C + 850, radius: 320, halfW: 360, halfH: 52, shape: 'box', color: '#78350F', stroke: '#451A03', label: 'Kitchen Wall' },
      { id: 'fp_w7', x: C + 1450, y: C - 850, radius: 320, halfW: 52, halfH: 360, shape: 'box', color: '#78350F', stroke: '#451A03', label: 'Pirate Cove' },
      { id: 'fp_w8', x: C - 1450, y: C + 850, radius: 320, halfW: 52, halfH: 360, shape: 'box', color: '#78350F', stroke: '#451A03', label: 'Backstage' },

      // Outer maze wing walls
      { id: 'fp_w9', x: C - 2450, y: C - 1750, radius: 340, halfW: 52, halfH: 420, shape: 'box', color: '#475569', stroke: '#1E293B', label: 'East Hall' },
      { id: 'fp_w10', x: C + 2450, y: C + 1750, radius: 340, halfW: 52, halfH: 420, shape: 'box', color: '#475569', stroke: '#1E293B', label: 'West Hall' },
      { id: 'fp_w11', x: C - 1850, y: C + 2350, radius: 360, halfW: 420, halfH: 52, shape: 'box', color: '#475569', stroke: '#1E293B', label: 'Stage Wing' },
      { id: 'fp_w12', x: C + 1850, y: C - 2350, radius: 360, halfW: 420, halfH: 52, shape: 'box', color: '#475569', stroke: '#1E293B', label: 'Arcade Wing' },

      // 4 Sliding Security Doors
      { id: 'fp_d1', x: C, y: C - 960, radius: 105, shape: 'box', color: '#475569', stroke: '#1E293B', label: 'Door N', isDoor: true },
      { id: 'fp_d2', x: C, y: C + 960, radius: 105, shape: 'box', color: '#475569', stroke: '#1E293B', label: 'Door S', isDoor: true },
      { id: 'fp_d3', x: C - 960, y: C, radius: 105, shape: 'box', color: '#475569', stroke: '#1E293B', label: 'Door W', isDoor: true },
      { id: 'fp_d4', x: C + 960, y: C, radius: 105, shape: 'box', color: '#475569', stroke: '#1E293B', label: 'Door E', isDoor: true },

      // Pizzeria Dining Tables & Arcades
      { id: 'fp_t1', x: C - 1850, y: C - 1850, radius: 135, shape: 'circle', color: '#92400E', stroke: '#451A03', label: 'Pizza Table' },
      { id: 'fp_t2', x: C + 1850, y: C - 1850, radius: 135, shape: 'circle', color: '#92400E', stroke: '#451A03', label: 'Pizza Table' },
      { id: 'fp_t3', x: C - 1850, y: C + 1850, radius: 135, shape: 'circle', color: '#92400E', stroke: '#451A03', label: 'Pizza Table' },
      { id: 'fp_t4', x: C + 1850, y: C + 1850, radius: 135, shape: 'circle', color: '#92400E', stroke: '#451A03', label: 'Pizza Table' },
      { id: 'fp_a1', x: C - 2600, y: C, radius: 115, shape: 'box', color: '#581C87', stroke: '#3B0764', label: 'Arcade' },
      { id: 'fp_a2', x: C + 2600, y: C, radius: 115, shape: 'box', color: '#581C87', stroke: '#3B0764', label: 'Arcade' },
    ],
    zones: [
      { id: 'fpz1', kind: 'power_pad', x: C - 1650, y: C, radius: 340, label: 'Power Pad' },
      { id: 'fpz2', kind: 'power_pad', x: C + 1650, y: C, radius: 340, label: 'Power Pad' },
      { id: 'fpz3', kind: 'power_pad', x: C, y: C - 1700, radius: 340, label: 'Power Pad' },
      { id: 'fpz4', kind: 'power_pad', x: C, y: C + 1700, radius: 340, label: 'Power Pad' },
      { id: 'fpz5', kind: 'power_pad', x: C - 2700, y: C - 2650, radius: 340, label: 'Generator' },
      { id: 'fpz6', kind: 'power_pad', x: C + 2700, y: C + 2650, radius: 340, label: 'Generator' },
    ],
  },

  skibidi_sewers: {
    id: 'skibidi_sewers',
    name: 'Skibidi Flushworks',
    inspiredBy: 'Skibidi Toilet & Tralalero Tralala',
    mechanicSummary: 'Stylized Water & Waves, Skibidi Head Boss, swirling Drain Currents & Pipe Warps.',
    floorBg: '#157A9E',
    gridColor: 'rgba(186, 230, 253, 0.22)',
    outerBg: '#093B52',
    nestColor: 'rgba(14, 165, 233, 0.16)',
    uiTheme: {
      panelClass: 'border-cyan-300/35 bg-[#062433]/92',
      subPanelClass: 'border-cyan-200/18 bg-[#0C384D]/90',
      accentTextClass: 'text-cyan-300',
      ctaClass: 'bg-cyan-400 text-slate-950 hover:bg-cyan-300',
      xpBarColor: '#22D3EE',
      abilityBarClass: 'bg-cyan-400/25',
    },
    obstacles: [
      { id: 'ss1', x: C - 1200, y: C - 1200, radius: 145, shape: 'circle', color: '#F8FAFC', stroke: '#475569', label: 'Cistern' },
      { id: 'ss2', x: C + 1200, y: C - 1200, radius: 145, shape: 'circle', color: '#F8FAFC', stroke: '#475569', label: 'Cistern' },
      { id: 'ss3', x: C - 1200, y: C + 1200, radius: 145, shape: 'circle', color: '#F8FAFC', stroke: '#475569', label: 'Cistern' },
      { id: 'ss4', x: C + 1200, y: C + 1200, radius: 145, shape: 'circle', color: '#F8FAFC', stroke: '#475569', label: 'Cistern' },
      { id: 'ss5', x: C - 2350, y: C, radius: 135, shape: 'box', color: '#64748B', stroke: '#334155', label: 'Pipe Valve' },
      { id: 'ss6', x: C + 2350, y: C, radius: 135, shape: 'box', color: '#64748B', stroke: '#334155', label: 'Pipe Valve' },
      { id: 'ss7', x: C, y: C - 2550, radius: 135, shape: 'box', color: '#64748B', stroke: '#334155', label: 'Pipe Valve' },
      { id: 'ss8', x: C, y: C + 2550, radius: 135, shape: 'box', color: '#64748B', stroke: '#334155', label: 'Pipe Valve' },
    ],
    zones: [
      { id: 'ssz1', kind: 'sewer_portal', x: C - 2250, y: C - 2250, radius: 245, pairX: C + 2250, pairY: C + 2250, label: 'Pipe Warp A' },
      { id: 'ssz2', kind: 'sewer_portal', x: C + 2250, y: C + 2250, radius: 245, pairX: C - 2250, pairY: C - 2250, label: 'Pipe Warp A' },
      { id: 'ssz3', kind: 'sewer_portal', x: C + 2250, y: C - 2250, radius: 245, pairX: C - 2250, pairY: C + 2250, label: 'Pipe Warp B' },
      { id: 'ssz4', kind: 'sewer_portal', x: C - 2250, y: C + 2250, radius: 245, pairX: C + 2250, pairY: C - 2250, label: 'Pipe Warp B' },
      { id: 'ssz5', kind: 'sewer_portal', x: C - 3000, y: C, radius: 230, pairX: C + 3000, pairY: C, label: 'Pipe Warp C' },
      { id: 'ssz6', kind: 'sewer_portal', x: C + 3000, y: C, radius: 230, pairX: C - 3000, pairY: C, label: 'Pipe Warp C' },
      { id: 'ssz7', kind: 'whirlpool', x: C, y: C - 1450, radius: 440, label: 'Drain Current' },
      { id: 'ssz8', kind: 'whirlpool', x: C, y: C + 1450, radius: 440, label: 'Drain Current' },
      { id: 'ssz9', kind: 'whirlpool', x: C - 1550, y: C, radius: 420, label: 'Drain Current' },
      { id: 'ssz10', kind: 'whirlpool', x: C + 1550, y: C, radius: 420, label: 'Drain Current' },
      { id: 'ssz11', kind: 'whirlpool', x: C, y: C, radius: 460, label: 'Mega Flush Drain' },
    ],
  },

  parliament_tea: {
    id: 'parliament_tea',
    name: "Thatcher's Tea & Springfield",
    inspiredBy: 'Margaret Thatcher & Homer Simpson',
    mechanicSummary: 'Pink Donut arena with Rainbow Sprinkle obstacles, Earl Grey Spas, & Buckingham Palace Guards!',
    floorBg: '#F9A8D4',
    gridColor: '#F472B6',
    outerBg: '#831843',
    nestColor: 'rgba(255, 255, 255, 0.16)',
    donutArena: {
      innerRadius: 1120,
      outerRadius: 3640,
      crustColor: '#F59E0B',
      holeBg: '#831843',
    },
    uiTheme: {
      panelClass: 'border-pink-300/40 bg-[#3B0923]/90',
      subPanelClass: 'border-pink-200/18 bg-[#521033]/90',
      accentTextClass: 'text-pink-200',
      ctaClass: 'bg-pink-400 text-slate-950 hover:bg-pink-300',
      xpBarColor: '#F472B6',
      abilityBarClass: 'bg-pink-400/30',
    },
    obstacles: buildDonutSprinkles(),
    zones: [
      { id: 'ptz1', kind: 'tea_geyser', x: C - 2000, y: C, radius: 370, label: 'Earl Grey Spa' },
      { id: 'ptz2', kind: 'tea_geyser', x: C + 2000, y: C, radius: 370, label: 'Earl Grey Spa' },
      { id: 'ptz3', kind: 'tea_geyser', x: C - 1750, y: C - 1750, radius: 350, label: 'Royal Tea Spring' },
      { id: 'ptz4', kind: 'tea_geyser', x: C + 1750, y: C + 1750, radius: 350, label: 'Royal Tea Spring' },
      { id: 'ptz5', kind: 'nuclear_rift', x: C, y: C - 2200, radius: 390, label: 'Duff Reactor' },
      { id: 'ptz6', kind: 'nuclear_rift', x: C, y: C + 2200, radius: 390, label: 'Duff Reactor' },
      { id: 'ptz7', kind: 'nuclear_rift', x: C + 1850, y: C - 1850, radius: 370, label: 'Glaze Rift' },
      { id: 'ptz8', kind: 'nuclear_rift', x: C - 1850, y: C + 1850, radius: 370, label: 'Glaze Rift' },
    ],
  },

  twilight_opium: {
    id: 'twilight_opium',
    name: 'Twilight Vampire Woods',
    inspiredBy: 'Robert Pattinson & Playboi Carti',
    mechanicSummary: 'Dark green foggy forest, dense Forks Pines, & Stealth Grass that hides you unless you shoot!',
    floorBg: '#163022',
    gridColor: '#234935',
    outerBg: '#09160E',
    nestColor: 'rgba(16, 185, 129, 0.08)',
    ambientFogColor: 'rgba(13, 46, 28, 0.36)',
    uiTheme: {
      panelClass: 'border-emerald-400/35 bg-[#071A11]/92',
      subPanelClass: 'border-emerald-300/15 bg-[#0D2B1D]/90',
      accentTextClass: 'text-emerald-300',
      ctaClass: 'bg-emerald-400 text-slate-950 hover:bg-emerald-300',
      xpBarColor: '#34D399',
      abilityBarClass: 'bg-emerald-500/28',
    },
    obstacles: buildTwilightTrees(),
    zones: [
      { id: 'twg1', kind: 'tall_grass', x: C - 1300, y: C, radius: 390, label: 'Stealth Grass' },
      { id: 'twg2', kind: 'tall_grass', x: C + 1300, y: C, radius: 390, label: 'Stealth Grass' },
      { id: 'twg3', kind: 'tall_grass', x: C, y: C - 1300, radius: 390, label: 'Stealth Grass' },
      { id: 'twg4', kind: 'tall_grass', x: C, y: C + 1300, radius: 390, label: 'Stealth Grass' },
      { id: 'twg5', kind: 'tall_grass', x: C - 2500, y: C, radius: 410, label: 'Deep Woods Grass' },
      { id: 'twg6', kind: 'tall_grass', x: C + 2500, y: C, radius: 410, label: 'Deep Woods Grass' },
      { id: 'twz1', kind: 'sunbeam', x: C - 1750, y: C - 1750, radius: 380, label: 'Sparkle Sunbeam' },
      { id: 'twz2', kind: 'sunbeam', x: C + 1750, y: C + 1750, radius: 380, label: 'Sparkle Sunbeam' },
      { id: 'twz3', kind: 'sunbeam', x: C, y: C - 2650, radius: 370, label: 'Sparkle Sunbeam' },
      { id: 'twz4', kind: 'blood_shrine', x: C + 1750, y: C - 1750, radius: 380, label: 'Bloodmoon Shrine' },
      { id: 'twz5', kind: 'blood_shrine', x: C - 1750, y: C + 1750, radius: 380, label: 'Bloodmoon Shrine' },
      { id: 'twz6', kind: 'blood_shrine', x: C, y: C + 2650, radius: 370, label: 'Bloodmoon Shrine' },
    ],
  },
};

export const MAP_LIST: MapDef[] = Object.values(MAPS);
