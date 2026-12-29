/**
 * What Lofi is secretly soft about. One is picked per round and its hash is
 * locked in on Sui before the player speaks. `mood` is said out loud and hints
 * at it; `spot` is never sent to the browser until the round is over.
 */
export interface WeakSpot {
  id: string;
  spot: string;
  mood: string;
}

export const WEAK_SPOTS: readonly WeakSpot[] = [
  {
    id: "brother",
    spot: "He misses his little brother, who left the mountain and never writes.",
    mood: "Shh. I thought I heard the mountain path. It was nobody. It's always nobody.",
  },
  {
    id: "soup",
    spot: "Nobody has cooked him a hot meal in a thousand years, and he dreams about soup.",
    mood: "My stomach growled and started an avalanche. Make it quick.",
  },
  {
    id: "singing",
    spot: "He secretly sings, and is terrified someone will say he is bad at it.",
    mood: "I was not humming. The wind was humming. What do you want?",
  },
  {
    id: "birthday",
    spot: "Everyone has forgotten his birthday, and it is today.",
    mood: "Today is a completely normal day. Nothing special about today at all.",
  },
  {
    id: "small",
    spot: "He is the shortest yeti in his family and very sensitive about it.",
    mood: "You're looking at me funny. The ice makes me look smaller, all right?",
  },
  {
    id: "dark",
    spot: "He is afraid of the dark, and the nights in the ice are very long.",
    mood: "Sun's going down again. Not that I'm counting. Four hours, eleven minutes.",
  },
  {
    id: "snowman",
    spot: "His best friend was a snowman who melted, and he blames himself.",
    mood: "Don't step there! That's a carrot. It's a very important carrot.",
  },
  {
    id: "retire",
    spot: "He is tired of guarding things and wants somebody to tell him he is allowed to rest.",
    mood: "Thousand years, no day off. Go on, then. You're the four millionth visitor.",
  },
];

export function pickWeakSpot(random: () => number = Math.random): WeakSpot {
  return WEAK_SPOTS[Math.floor(random() * WEAK_SPOTS.length)] ?? WEAK_SPOTS[0]!;
}

export function weakSpotById(id: string): WeakSpot {
  const found = WEAK_SPOTS.find((w) => w.id === id);
  if (!found) throw new Error(`Unknown weak spot: ${id}`);
  return found;
}
