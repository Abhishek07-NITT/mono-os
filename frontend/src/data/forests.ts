export const PLOTS_PER_FOREST = 16; // 4x4 isometric land grid

export type TerrainPattern =
  | 'grid'
  | 'contour'
  | 'zen'
  | 'terrace'
  | 'stipple'
  | 'hatch';

export interface TreeSpecies {
  id: string;
  name: string;
  family:
    | 'sprout'
    | 'pine'
    | 'bamboo'
    | 'sakura'
    | 'willow'
    | 'bonsai'
    | 'cypress'
    | 'oak'
    | 'palm'
    | 'baobab'
    | 'ginkgo'
    | 'birch'
    | 'maple'
    | 'cactus'
    | 'banyan'
    | 'redwood';
  variant: number; // visual variation seed for unique silhouettes
  minMinutes: number; // recommended focus tier
  unlockForest: number; // 1..25
  tagline: string;
}

export interface ForestBiome {
  number: number; // 1..infinity
  name: string;
  subtitle: string;
  terrain: TerrainPattern;
  unlockedSpeciesId: string;
  isRandomized: boolean;
}

export const TREE_CATALOG: TreeSpecies[] = [
  // Base starter species (unlocked from Forest 1)
  { id: 'sprout', name: 'Twin Sprout', family: 'sprout', variant: 0, minMinutes: 1, unlockForest: 1, tagline: 'First spark of focus' },
  { id: 'pine', name: 'Alpine Pine', family: 'pine', variant: 0, minMinutes: 16, unlockForest: 1, tagline: 'Classic 25m Pomodoro conifer' },
  { id: 'bonsai', name: 'Sculpted Bonsai', family: 'bonsai', variant: 0, minMinutes: 31, unlockForest: 1, tagline: 'Patience shaped in ink' },
  { id: 'cypress', name: 'Monolith Cypress', family: 'cypress', variant: 0, minMinutes: 56, unlockForest: 1, tagline: 'Tall unbroken concentration' },
  { id: 'oak', name: 'Ancient Oak', family: 'oak', variant: 0, minMinutes: 76, unlockForest: 1, tagline: '1:30 hr deep-work crown' },

  // Forest 2..25 signature unlocks
  { id: 'bamboo', name: 'Mist Bamboo', family: 'bamboo', variant: 0, minMinutes: 20, unlockForest: 2, tagline: 'Hollow stalks, quiet mind' },
  { id: 'sakura', name: 'Ink Sakura', family: 'sakura', variant: 0, minMinutes: 25, unlockForest: 3, tagline: 'Monochrome spring blossoms' },
  { id: 'cedar', name: 'Highland Cedar', family: 'pine', variant: 1, minMinutes: 40, unlockForest: 4, tagline: 'Layered mountain evergreen' },
  { id: 'willow', name: 'Weeping Willow', family: 'willow', variant: 0, minMinutes: 45, unlockForest: 5, tagline: 'Cascading ink fronds' },
  { id: 'redwood', name: 'Giant Redwood', family: 'redwood', variant: 0, minMinutes: 75, unlockForest: 6, tagline: 'Towering cathedral trunk' },
  { id: 'ginkgo', name: 'Fan Ginkgo', family: 'ginkgo', variant: 0, minMinutes: 30, unlockForest: 7, tagline: 'Living fossil fan canopy' },
  { id: 'birch', name: 'Silver Birch', family: 'birch', variant: 0, minMinutes: 25, unlockForest: 8, tagline: 'Striped pale bark grove' },
  { id: 'maple', name: 'Autumn Maple', family: 'maple', variant: 0, minMinutes: 35, unlockForest: 9, tagline: 'Crisp star-shaped crown' },
  { id: 'palm', name: 'Oasis Palm', family: 'palm', variant: 0, minMinutes: 25, unlockForest: 10, tagline: 'Sunlit desert fronds' },
  { id: 'baobab', name: 'Great Baobab', family: 'baobab', variant: 0, minMinutes: 70, unlockForest: 11, tagline: 'Ancient bottle trunk' },
  { id: 'saguaro', name: 'Dune Saguaro', family: 'cactus', variant: 0, minMinutes: 20, unlockForest: 12, tagline: 'Stoic desert sentinel' },
  { id: 'banyan', name: 'Temple Banyan', family: 'banyan', variant: 0, minMinutes: 80, unlockForest: 13, tagline: 'Aerial roots of wisdom' },
  { id: 'spruce', name: 'Frost Spruce', family: 'pine', variant: 2, minMinutes: 30, unlockForest: 14, tagline: 'Sharp alpine needles' },
  { id: 'zen_bonsai', name: 'Wind-Swept Bonsai', family: 'bonsai', variant: 1, minMinutes: 50, unlockForest: 15, tagline: 'Bent by mountain winds' },
  { id: 'cloud_cypress', name: 'Cloud Cypress', family: 'cypress', variant: 1, minMinutes: 60, unlockForest: 16, tagline: 'Twin spires in fog' },
  { id: 'jade_bamboo', name: 'Emperor Bamboo', family: 'bamboo', variant: 1, minMinutes: 40, unlockForest: 17, tagline: 'Dense five-stalk thicket' },
  { id: 'moon_sakura', name: 'Midnight Sakura', family: 'sakura', variant: 1, minMinutes: 55, unlockForest: 18, tagline: 'Crescent-draped blooms' },
  { id: 'river_willow', name: 'Lantern Willow', family: 'willow', variant: 1, minMinutes: 60, unlockForest: 19, tagline: 'Wide riverfront arches' },
  { id: 'iron_oak', name: 'Ironwood Oak', family: 'oak', variant: 1, minMinutes: 85, unlockForest: 20, tagline: 'Unshakeable deep work' },
  { id: 'obsidian_maple', name: 'Obsidian Maple', family: 'maple', variant: 1, minMinutes: 45, unlockForest: 21, tagline: 'High-contrast ink foliage' },
  { id: 'white_aspen', name: 'Whispering Aspen', family: 'birch', variant: 1, minMinutes: 35, unlockForest: 22, tagline: 'Triple slender trunks' },
  { id: 'royal_palm', name: 'Coastal Royal Palm', family: 'palm', variant: 1, minMinutes: 50, unlockForest: 23, tagline: 'Twin curved coastal palms' },
  { id: 'crown_banyan', name: 'Sanctuary Banyan', family: 'banyan', variant: 1, minMinutes: 85, unlockForest: 24, tagline: 'Sprawling sacred canopy' },
  { id: 'starlight_sequoia', name: 'Starlight Sequoia', family: 'redwood', variant: 1, minMinutes: 90, unlockForest: 25, tagline: 'Pinnacle 1:30 hr monolith' },
];

const DESIGNED_FORESTS: Omit<ForestBiome, 'isRandomized'>[] = [
  { number: 1, name: 'Pine Ridge', subtitle: 'Your starting highland clearing', terrain: 'grid', unlockedSpeciesId: 'pine' },
  { number: 2, name: 'Bamboo Mist', subtitle: 'Quiet stalks in morning fog', terrain: 'zen', unlockedSpeciesId: 'bamboo' },
  { number: 3, name: 'Sakura Hollow', subtitle: 'Still petals on pale stone', terrain: 'stipple', unlockedSpeciesId: 'sakura' },
  { number: 4, name: 'Cedar Valley', subtitle: 'Terraced mountain slopes', terrain: 'terrace', unlockedSpeciesId: 'cedar' },
  { number: 5, name: 'Willow Marsh', subtitle: 'Reflections along calm water', terrain: 'contour', unlockedSpeciesId: 'willow' },
  { number: 6, name: 'Redwood Spire', subtitle: 'Ancient vertical stillness', terrain: 'hatch', unlockedSpeciesId: 'redwood' },
  { number: 7, name: 'Ginkgo Courtyard', subtitle: 'Raked gravel & fan leaves', terrain: 'zen', unlockedSpeciesId: 'ginkgo' },
  { number: 8, name: 'Birch Clearing', subtitle: 'High-contrast winter light', terrain: 'grid', unlockedSpeciesId: 'birch' },
  { number: 9, name: 'Maple Ridge', subtitle: 'Crisp autumn elevation', terrain: 'contour', unlockedSpeciesId: 'maple' },
  { number: 10, name: 'Mirage Oasis', subtitle: 'Solitary palms on sand', terrain: 'stipple', unlockedSpeciesId: 'palm' },
  { number: 11, name: 'Baobab Savanna', subtitle: 'Wide horizon, deep roots', terrain: 'terrace', unlockedSpeciesId: 'baobab' },
  { number: 12, name: 'Monolith Desert', subtitle: 'Stark silence under noon sun', terrain: 'stipple', unlockedSpeciesId: 'saguaro' },
  { number: 13, name: 'Temple Courtyard', subtitle: 'Pillars of aerial roots', terrain: 'grid', unlockedSpeciesId: 'banyan' },
  { number: 14, name: 'Glacier Timberline', subtitle: 'Sharp frost & pine needles', terrain: 'hatch', unlockedSpeciesId: 'spruce' },
  { number: 15, name: 'Cliffside Pavilion', subtitle: 'Wind-carved bonsai terrace', terrain: 'zen', unlockedSpeciesId: 'zen_bonsai' },
  { number: 16, name: 'Cloud Sanctuary', subtitle: 'Spire silhouettes above mist', terrain: 'contour', unlockedSpeciesId: 'cloud_cypress' },
  { number: 17, name: 'Emperor Grove', subtitle: 'Dense ink-wash bamboo', terrain: 'zen', unlockedSpeciesId: 'jade_bamboo' },
  { number: 18, name: 'Midnight Garden', subtitle: 'Blossoms under dark sky', terrain: 'stipple', unlockedSpeciesId: 'moon_sakura' },
  { number: 19, name: 'Lantern Riverbank', subtitle: 'Arched canopies over stone', terrain: 'contour', unlockedSpeciesId: 'river_willow' },
  { number: 20, name: 'Ironwood Bastion', subtitle: 'Endurance forged in oak', terrain: 'terrace', unlockedSpeciesId: 'iron_oak' },
  { number: 21, name: 'Obsidian Glade', subtitle: 'Razor-sharp autumn leaves', terrain: 'hatch', unlockedSpeciesId: 'obsidian_maple' },
  { number: 22, name: 'Aspen Summit', subtitle: 'Slender trunks at altitude', terrain: 'grid', unlockedSpeciesId: 'white_aspen' },
  { number: 23, name: 'Atoll Horizon', subtitle: 'Twin palms in sea breeze', terrain: 'stipple', unlockedSpeciesId: 'royal_palm' },
  { number: 24, name: 'Ancient Cloister', subtitle: 'Sprawling sanctuary shade', terrain: 'terrace', unlockedSpeciesId: 'crown_banyan' },
  { number: 25, name: 'Celestial Sanctuary', subtitle: 'The 25th summit — starlight sequoias', terrain: 'contour', unlockedSpeciesId: 'starlight_sequoia' },
];

const RANDOM_ADJECTIVES = [
  'Silent', 'Monolith', 'Velvet', 'Obsidian', 'Chalk', 'Ephemeral', 'Solstice',
  'Zenith', 'Drift', 'Aether', 'Nocturne', 'Granite', 'Ivory', 'Silver',
];
const RANDOM_NOUNS = [
  'Atoll', 'Plateau', 'Sanctum', 'Terrace', 'Hollow', 'Basin', 'Meadow',
  'Ridge', 'Grove', 'Steppe', 'Crag', 'Horizon', 'Garden', 'Canopy',
];
const TERRAINS: TerrainPattern[] = ['grid', 'contour', 'zen', 'terrace', 'stipple', 'hatch'];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getForestBiome(forestNumber: number): ForestBiome {
  if (forestNumber <= 25) {
    const found = DESIGNED_FORESTS[Math.max(0, forestNumber - 1)];
    return { ...found, isRandomized: false };
  }
  // Forest #26+ procedurally randomized (deterministic per forest number)
  const rng = seededRandom(forestNumber * 7919 + 104729);
  const adj = RANDOM_ADJECTIVES[Math.floor(rng() * RANDOM_ADJECTIVES.length)];
  const noun = RANDOM_NOUNS[Math.floor(rng() * RANDOM_NOUNS.length)];
  const terrain = TERRAINS[Math.floor(rng() * TERRAINS.length)];
  const species = TREE_CATALOG[Math.floor(rng() * TREE_CATALOG.length)];
  return {
    number: forestNumber,
    name: `${adj} ${noun}`,
    subtitle: `Procedural endless biome #${forestNumber}`,
    terrain,
    unlockedSpeciesId: species.id,
    isRandomized: true,
  };
}

export function getSpeciesById(id: string): TreeSpecies {
  return TREE_CATALOG.find((t) => t.id === id) ?? TREE_CATALOG[1];
}

export function getUnlockedSpecies(highestForestUnlocked: number): TreeSpecies[] {
  return TREE_CATALOG.filter((t) => t.unlockForest <= highestForestUnlocked);
}

/** Auto-picks a reward tree for the focus duration, favoring the current forest's signature species for medium/long blocks. */
export function getAutoSpeciesForDuration(
  minutes: number,
  currentForest: ForestBiome
): TreeSpecies {
  if (minutes <= 15) return getSpeciesById('sprout');
  if (minutes >= 76) {
    // Deep work 1:30 hr unlocks the grandest tree or signature if high-tier
    const sig = getSpeciesById(currentForest.unlockedSpeciesId);
    if (sig.minMinutes >= 70) return sig;
    return getSpeciesById('oak');
  }
  // For 16..75m, if current forest > 1, reward the forest's signature unlocked species!
  if (currentForest.number > 1 && minutes >= 20) {
    return getSpeciesById(currentForest.unlockedSpeciesId);
  }
  if (minutes <= 30) return getSpeciesById('pine');
  if (minutes <= 55) return getSpeciesById('bonsai');
  return getSpeciesById('cypress');
}
