/** NPC dialogue. Lines are picked from context: nearest landmark, time of day and weather. */
import { LANDMARKS } from "./landmarks";

export const NPC_NAMES = ["Arjun", "Sneha", "Rahul", "Ananya", "Sourav", "Priya", "Debjit", "Ishita", "Aritra", "Meghna", "Subham", "Riya", "Tanmoy", "Shreya", "Kaustav", "Diya", "Soham", "Paromita", "Ayan", "Trisha"];

const NEAR: Record<string, string[]> = {
  "clock-tower": [
    "Everyone says \"meet at the Clock Tower\". Nobody ever says which side.",
    "The clock was a gift from Sir R. N. Mookerjee, class of 1883. The Mechanical department got it ticking again in 2024.",
    "It's a Gillett & Johnston movement — same makers as the New Market clock in Kolkata.",
  ],
  "main-building": [
    "I've got a class on the third floor in five minutes and the stairs are winning.",
    "The canteen inside does a decent ghugni. Go before the lab batches get out.",
    "You can walk in through the main door — press E at the entrance.",
  ],
  "madhusudan-bhavan": [
    "These are the old Bishop's College buildings. Michael Madhusudan Dutt studied here, long before the engineers moved in.",
    "This quadrangle is the oldest part of the campus. It's the quietest too.",
  ],
  library: ["Ramanujan Central Library. If you want a seat during end-sems, come before nine.", "They still have nineteenth-century journals upstairs. You can go in and look around."],
  oval: ["Inter-hall cricket this weekend at the Oval. Come and shout for us.", "Evening walk around the Oval is basically the campus social network."],
  lords: ["Lords is where the football happens. And the monsoon mud."],
  "first-gate": ["Heading out? The bus stop is right outside First Gate. The game stops at the wall, though."],
  "second-gate": ["Second Gate is the quickest way out to the Botanic Garden."],
  snt: ["Admin office is in the S&T building. Take every photocopy you own."],
  workshop: ["First-year workshop. I filed a block of mild steel for a month and it's still not square."],
  "west-hostels": ["Hostel food is… character building."],
  bidisha: ["Bidisha Lake is nicest just before sunset."],
  "neem-lake": ["People say you can hear frogs all night from Neem Lake in July."],
  "study-park": ["The shelter here is a quiet spot to watch the Neem Lake shoreline.", "The walking path follows parts of Neem Lake where the campus map leaves room for it."],
};

const GENERIC = [
  "The Hooghly is just past the south wall. You can smell the river when the wind turns.",
  "BE College, BESU, IIEST — the name changes, the banyan trees stay.",
  "This place has been teaching engineers since 1856. It moved to Shibpur in 1880.",
  "Press M if you get lost. I still do, and I'm in third year.",
  "The Botanic Garden with the Great Banyan is right next door, to the west.",
  "Have you seen the notice board? Mid-sems got preponed. Again.",
];
const MORNING = ["Morning! First class at eight is a human rights violation.", "Tea at the stall first. Then thermodynamics."];
const EVENING = ["Evening already. Adda at the Oval?", "The light on the old buildings is unreal at this hour."];
const NIGHT = ["Up late? The campus is at its best after midnight.", "Night canteen is open if you're hungry."];
const RAIN = ["Kalboishakhi weather. Should've brought the umbrella.", "Rain on the Oval means no practice today."];

export function pickDialogue(x: number, z: number, hour: number, raining: boolean, seed: number): string[] {
  const pick = <T,>(a: T[], k: number) => a[Math.abs(Math.floor(k)) % a.length];
  const lines: string[] = [];
  if (raining) lines.push(pick(RAIN, seed));
  else if (hour < 5 || hour >= 20) lines.push(pick(NIGHT, seed));
  else if (hour < 10) lines.push(pick(MORNING, seed));
  else if (hour >= 16.5) lines.push(pick(EVENING, seed));
  let near: string | null = null;
  let best = 90;
  for (const lm of LANDMARKS) {
    const d = Math.hypot(lm.position[0] - x, lm.position[1] - z);
    if (d < best && NEAR[lm.id]) {
      best = d;
      near = lm.id;
    }
  }
  if (near) lines.push(pick(NEAR[near], seed * 7 + 1));
  lines.push(pick(GENERIC, seed * 3 + 2));
  return lines.slice(0, 3);
}
