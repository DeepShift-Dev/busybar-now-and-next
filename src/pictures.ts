// Which picture goes with a block, from the words a family typed for it ("Swimming lesson" is the swim picture).
// The pictures themselves are drawn by tools/make_art.py: a 14x14 one for now, a 7x7 one for next, and the animation
// that moves a picture from the Next spot to the Now spot. No device calls, so tests/pictures.test.ts can check every
// word; it keeps two things of its own: a cache of names already matched, and the pictures chosen on the bar.

/**
 * Every picture, by the name of its files, in the order the picker on the bar goes through them. "note" is the plain
 * one for words nothing matches.
 */
export const PICTURES = [
  "wake", "breakfast", "dressed", "teeth", "backpack", "shoes", "school", "bus", "car", "snack", "lunch", "dinner",
  "cook", "homework", "reading", "music", "art", "play", "games", "screen", "sport", "swim", "bike", "park", "shop",
  "chores", "pet", "house", "doctor", "rest", "bath", "bed", "work", "party", "drink", "potty", "hair", "medicine",
  "phone", "baby", "train", "plane", "camp", "garden", "puzzle", "dance", "theater", "science", "computer", "pizza",
  "treat", "gift", "beach", "snow", "horse", "money", "laundry", "dishes", "trash", "camera", "friends", "boat", "note",
] as const;

export type Picture = (typeof PICTURES)[number];

/**
 * The words for each picture, the more particular pictures first: the first picture with a word in the name wins,
 * so "Walk the dog" is the dog, "Feed the baby" the baby and "Piano practice" music, not sport. A word matches itself
 * and its plural; a word ending in * matches every word it begins ("swim*": swims, swimming); words joined by _ match
 * in a row. When no word matches, a word of four letters or more found inside one ("Afterschool") picks the picture,
 * the longest first.
 */
export const WORDS: readonly (readonly [Picture, string])[] = [
  ["baby", "baby babies bottle* infant* newborn* toddler*"],
  ["pet", "dog* puppy pupp* pet* cat kitten* fish feed* hamster* rabbit* bunny"],
  ["potty", "potty toilet* loo bathroom* pee wee"],
  ["medicine", "medicine* medication* meds pill pills vitamin* inhaler* syrup"],
  ["doctor", "doctor* dentist* nurse* appointment* checkup check_up clinic* therap* hospital*"],
  ["party", "party parties birthday* celebrat* cake*"],
  ["gift", "gift* present presents wrapping"],
  ["treat", "ice_cream icecream* dessert* treat* pudding* sweet* candy candies popsicle* cookie*"],
  ["pizza", "pizza*"],
  ["swim", "swim* pool*"],
  ["boat", "boat* sail* kayak* canoe* ferry ferries rowing"],
  ["beach", "beach* sand sandbox* sandcastle* sea seaside ocean* coast* surf*"],
  ["snow", "snow* sled* sledg* ski skis skiing winter"],
  ["horse", "horse* pony ponies riding"],
  ["bike", "bike* bicycl* cycl* scooter* skat*"],
  ["theater", "theat* drama* acting actor* rehears* stage musical*"],
  ["dance", "danc* ballet* disco*"],
  ["music", "music* piano* guitar* violin* cello* sing* song* choir* band drum* flute* recorder* instrument*"],
  ["art", "art draw* paint* craft* colo* sketch* watercolo*"],
  ["camera", "camera* photo* picture* selfie*"],
  ["puzzle", "puzzle* jigsaw* brick* build* construct*"],
  ["games", "game* gaming console*"],
  ["phone", "phone* telephone* call calls calling video_call"],
  ["screen", "screen* tv telly video* movie* film* show cartoon* tablet* watch*"],
  ["shop", "shop* store* grocer* market* errand* mall*"],
  ["money", "money allowance* pocket_money bank* savings piggy* coin* pay*"],
  ["sport", "sport* soccer football* basketball* baseball* hockey tennis* gym* karate* judo* gymnast* training practice* exercis* workout* yoga* stretch* run* jog* team* match*"],
  ["train", "train trains railway* subway* metro tram trams station*"],
  ["plane", "plane* airplane* aeroplane* airport* flight* fly flying"],
  ["bus", "bus buses"],
  ["car", "car drive* driving ride* pickup pick_up dropoff drop_off travel* trip* commut* carpool*"],
  ["camp", "camp* tent* scout*"],
  ["school", "school* homeschool* class* kindergarten* preschool* nursery daycare* lesson* tutor*"],
  ["science", "science* experiment* lab labs stem chemistry* physics* biology*"],
  ["computer", "computer* laptop* coding code typing online keyboard*"],
  ["homework", "homework* study* studying spelling* math* maths writ* worksheet* revis* learn*"],
  ["reading", "read* book* librar* story stories storytime*"],
  ["laundry", "laundry wash_clothes fold* ironing"],
  ["dishes", "dish* dishwasher* wash_up washing_up set_table set_the_table clear_table clear_the_table lay_the_table plates"],
  ["hair", "hair* comb* braid* ponytail* barber* salon brush_hair"],
  ["teeth", "teeth tooth* brush* floss*"],
  ["bath", "bath* shower* wash*"],
  ["trash", "trash garbage rubbish bin bins recycl* compost*"],
  ["garden", "garden* plant* flower* weed* water_plants watering* seed*"],
  ["drink", "drink* water juice milk coffee* smoothie* hydrat*"],
  ["breakfast", "breakfast* cereal* porridge oatmeal pancake* waffle* brunch"],
  ["lunch", "lunch* sandwich* picnic*"],
  ["snack", "snack* fruit* apple*"],
  ["dinner", "dinner* supper* tea teatime meal* eat eating food restaurant*"],
  ["cook", "cook* bak* kitchen*"],
  ["dressed", "dress* clothes cloth* uniform* outfit* get_ready"],
  ["shoes", "shoe* coat* jacket* boot* walk* leav*"],
  ["backpack", "pack* bag* backpack*"],
  ["chores", "chore* clean* tidy* tidying vacuum* sweep* job housework*"],
  ["park", "park* playground* outside outdoor* nature hike* hiking forest* woods"],
  ["friends", "friend* playdate* sleepover* buddy buddies"],
  ["house", "home* house* visit* grandma* grandpa* granny gran nana nan grandparent* family* cousin* aunt* uncle*"],
  ["work", "work* office* meeting* email* focus* desk*"],
  ["rest", "rest quiet* nap* calm* relax* chill* downtime break*"],
  ["bed", "bed* sleep* night* lights_out pyjama* pajama* pjs pillow*"],
  ["wake", "wake* waking get_up morning* rise* sunrise"],
  ["play", "play* toy* block* free fun"],
];

/** One word of a match: the letters, and whether longer words beginning with them count too. */
interface Part {
  readonly word: string;
  readonly prefix: boolean;
}

/**
 * The table above as an index, built once at start: the bar's JavaScript is slow at loops, and trying every phrase on
 * every name took over two seconds for a day. A picture's rank is its place in the table, and the lowest rank found
 * in a name wins, as reading the table in order would. `whole`: each single word to the rank of the first picture
 * that has it; `begins`: the same for the words ending in *, without it; `phrases`: the few of two or more words.
 * One entry a word, and nothing else kept: plurals, beginnings and parts of words are looked up as a name is read, as
 * a bigger index runs the app out of memory as it starts.
 */
const RANKS: readonly Picture[] = WORDS.map(([picture]) => picture);
const NONE = RANKS.length;
const whole = new Map<string, number>();
const begins = new Map<string, number>();
const phrases: (readonly [readonly Part[], number])[] = [];
WORDS.forEach(([, words], rank) => {
  for (const phrase of words.split(" ")) {
    if (phrase.indexOf("_") >= 0) {
      phrases.push([phrase.split("_").map((word) => (word.endsWith("*") ? { word: word.slice(0, -1), prefix: true } : { word, prefix: false })), rank]);
      continue;
    }
    const prefix = phrase.endsWith("*");
    const word = prefix ? phrase.slice(0, -1) : phrase;
    const index = prefix ? begins : whole;
    if (!index.has(word)) index.set(word, rank);
  }
});

/** The lower of a rank and the rank an index gives a word (NONE when it has none). */
function lower(rank: number, index: ReadonlyMap<string, number>, word: string): number {
  const found = index.get(word);
  return found !== undefined && found < rank ? found : rank;
}

/** The best rank of a word matched whole: itself or its plural with s or es, or any word of the table it begins with. */
function wholeRank(word: string): number {
  let best = lower(NONE, whole, word);
  if (word.endsWith("s")) best = lower(best, whole, word.slice(0, -1));
  if (word.endsWith("es")) best = lower(best, whole, word.slice(0, -2));
  for (let length = 1; length <= word.length; length += 1) best = lower(best, begins, word.slice(0, length));
  return best;
}

/**
 * For a name no word matches whole: the longest word of the table, of four letters or more, found inside one of its
 * words ("Afterschool" is school), the first in the table on a tie; NONE when there is none. Shorter words are never
 * looked for inside others: "cat" is not in "education", nor "art" in "start".
 */
const PARTIAL_LETTERS = 4;
function partialRank(words: readonly string[]): number {
  let longest = 0;
  let best = NONE;
  for (const word of words) {
    for (let length = word.length; length >= Math.max(PARTIAL_LETTERS, longest); length -= 1) {
      let found = NONE;
      for (let at = 0; at + length <= word.length; at += 1) {
        const part = word.slice(at, at + length);
        found = lower(lower(found, whole, part), begins, part);
      }
      if (found === NONE) continue;
      if (length > longest || found < best) best = found;
      longest = length;
      break;
    }
  }
  return best;
}

function matches(word: string, part: Part): boolean {
  if (part.prefix) return word.startsWith(part.word);
  return word === part.word || word === `${part.word}s` || word === `${part.word}es`;
}

function contains(words: readonly string[], phrase: readonly Part[]): boolean {
  for (let start = 0; start + phrase.length <= words.length; start += 1) {
    let all = true;
    for (let i = 0; i < phrase.length && all; i += 1) all = matches(words[start + i], phrase[i]);
    if (all) return true;
  }
  return false;
}

/** Names already matched: a day is read again whenever the settings change, with mostly the same names. */
const known = new Map<string, Picture>();
const KNOWN_AT_MOST = 200;

/**
 * Pictures chosen on the bar (holding OK), by a block's name in lower case, oldest first: they come before the words.
 * Changed only through useChosen() and choose().
 */
const chosen = new Map<string, Picture>();
/** The most chosen pictures kept: the oldest choice goes first. A family's two plans have twenty names at most. */
export const MOST_CHOSEN = 40;

/** The key a chosen picture is kept under: the same name, whatever its capitals and spaces. */
function chosenKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}

/** The pictures chosen before, as saved (src/store.ts), in place of any chosen so far. */
export function useChosen(saved: readonly (readonly [string, Picture])[]): void {
  chosen.clear();
  for (const [name, picture] of saved) chosen.set(name, picture);
}

/** The pictures chosen, oldest first, to save. */
export function chosenPictures(): [string, Picture][] {
  const out: [string, Picture][] = [];
  chosen.forEach((picture, name) => out.push([name, picture]));
  return out;
}

/**
 * Keeps a picture for every block of this name. The picture its words find is no choice at all: choosing it forgets
 * the choice. Says whether anything changed (and so needs saving).
 */
export function choose(name: string, picture: Picture): boolean {
  const key = chosenKey(name);
  const before = chosen.get(key);
  chosen.delete(key);
  if (picture !== matchedPicture(name)) chosen.set(key, picture);
  while (chosen.size > MOST_CHOSEN) chosen.delete(chosen.keys().next().value as string);
  return chosen.get(key) !== before;
}

/** The picture for a block's name: one chosen on the bar, or the one its words find; "note" when no word is known. */
export function pictureFor(name: string): Picture {
  return chosen.get(chosenKey(name)) ?? matchedPicture(name);
}

/** The picture a block's words find, whatever was chosen on the bar; "note" when no word of it is known. */
export function matchedPicture(name: string): Picture {
  const before = known.get(name);
  if (before !== undefined) return before;
  const words = name.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word !== "");
  let best = NONE;
  for (const word of words) {
    const rank = wholeRank(word);
    if (rank < best) best = rank;
  }
  for (const [phrase, rank] of phrases) if (rank < best && contains(words, phrase)) best = rank;
  if (best === NONE) best = partialRank(words);
  const picture = best < RANKS.length ? RANKS[best] : "note";
  if (known.size >= KNOWN_AT_MOST) known.clear();
  known.set(name, picture);
  return picture;
}
