// Companion Bond & Keepsake lore: per-chibi resonance dialogue, keepsakes and wishes.
// Pure data, no DOM. Mirrored 1:1 by the native game (see HANDOFF-NATIVE-SWIFT.md).

export type BondTier = 'acquaintance' | 'trusted' | 'soulbound';
export type WishKind = 'landmark' | 'shrine' | 'treat';

export interface Keepsake {
  emoji: string;
  name: string;
  /** The small blessing the keepsake carries, shown in the Chibidex. */
  blessing: string;
}

export interface WishLore {
  title: string;
  /** Lore memory note unlocked in the Chibidex and the Violet Archive when the wish is granted. */
  memory: string;
}

export interface CompanionBondLore {
  /** A non-portal overworld spot (see SPOTS in world.ts) the chibi loves to visit. */
  landmarkSpotID: string;
  /** Heartfelt line spoken during a bond moment, by the tier reached. */
  dialogue: Record<BondTier, string>;
  keepsakes: Record<BondTier, Keepsake>;
  wishes: Record<WishKind, WishLore>;
}

export const BOND_LORE: Record<string, CompanionBondLore> = {
  'luna-breeze': {
    landmarkSpotID: 'meadow-violet-archive',
    dialogue: {
      acquaintance: 'The wind keeps circling back to you. I think it likes you. I might too.',
      trusted: "I used to chase the breeze alone. It's nicer when someone laughs along.",
      soulbound: "Wherever the wind takes us, I'll always drift back to your side.",
    },
    keepsakes: {
      acquaintance: { emoji: '🌬️', name: 'Dandelion Puff', blessing: 'Make a wish and the wind carries it a little farther.' },
      trusted: { emoji: '🪁', name: 'Ribbon Kite', blessing: 'Its tail always points toward a friend.' },
      soulbound: { emoji: '🍃', name: 'Updraft Feather', blessing: 'Steps feel lighter on the windiest days.' },
    },
    wishes: {
      landmark: { title: 'Read the wind maps in the Violet Archive', memory: 'Luna pressed a dandelion seed between the pages of a wind atlas so the Archive would always smell like spring.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: "At the shrine, Luna stopped running for once. She said the quiet felt like the moment before a gust." },
      treat: { title: 'Share honeyed dandelions', memory: "Luna ate half, then let the wind take the rest. 'It deserves a treat too,' she said." },
    },
  },
  'hana-petal': {
    landmarkSpotID: 'meadow-violet-archive',
    dialogue: {
      acquaintance: 'Every flower here blooms a little brighter when you walk by. Did you notice?',
      trusted: "You never step on the petals. That's how I knew you were kind.",
      soulbound: "Let's dance through every spring there is, partner. I've saved you every waltz.",
    },
    keepsakes: {
      acquaintance: { emoji: '🌸', name: 'Pressed Blossom', blessing: 'Never wilts, even in winter.' },
      trusted: { emoji: '🎀', name: 'Petal Ribbon', blessing: 'Hums a waltz when the breeze is warm.' },
      soulbound: { emoji: '💐', name: 'Everbloom Corsage', blessing: 'Buds open wherever you rest.' },
    },
    wishes: {
      landmark: { title: 'Visit the Violet Archive garden beds', memory: 'Hana planted a single violet by the Archive steps and named it after the day you met.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Hana taught the shrine flowers a slow dance. They still sway in time when nobody is watching.' },
      treat: { title: 'Share candied cherry blossoms', memory: 'Hana tucked one candied petal behind your ear and said it was a medal for good friendship.' },
    },
  },
  'sora-sky': {
    landmarkSpotID: 'meadow-violet-archive',
    dialogue: {
      acquaintance: 'That cloud looks like you. The little one, next to the bunny. See it?',
      trusted: "Fluffbun says you're allowed to nap on our cloud now. That's a big deal.",
      soulbound: "I don't need to float away anymore. The ground's nice when you're on it.",
    },
    keepsakes: {
      acquaintance: { emoji: '☁️', name: 'Pocket Cumulus', blessing: 'A tiny cloud that rains only on thirsty flowers.' },
      trusted: { emoji: '🐰', name: 'Fluffbun Plush', blessing: 'Smells like rain and vanilla.' },
      soulbound: { emoji: '🌈', name: 'Daydream Prism', blessing: 'Turns any sky into a picture worth watching.' },
    },
    wishes: {
      landmark: { title: 'Find the cloud almanac in the Violet Archive', memory: 'Sora drew every cloud she had ever loved in the margins of the almanac. You are in the last one.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Sora fell asleep at the shrine with her feet on the ground for the first time anyone can remember.' },
      treat: { title: 'Share star-dew cloud puffs', memory: "The cloud puffs melted before Sora could finish. She called it 'the best dew of the season'." },
    },
  },
  'mochi-cozy': {
    landmarkSpotID: 'grove-mushroom',
    dialogue: {
      acquaintance: "You look like you could use a warm cup. Sit, sit, I'll pour.",
      trusted: "I've started brewing a blend just for you. It's not ready yet. It will be.",
      soulbound: 'Your mug has its own hook in my cafe now. That means forever, you know.',
    },
    keepsakes: {
      acquaintance: { emoji: '🍵', name: 'Acorn Teacup', blessing: 'Keeps any drink warm for a whole walk.' },
      trusted: { emoji: '🥄', name: 'Frothing Spoon', blessing: 'Stirs a little calm into every cup.' },
      soulbound: { emoji: '☕', name: 'Name-Etched Mug', blessing: 'Always full when you need it most.' },
    },
    wishes: {
      landmark: { title: 'Picnic under the Giant Mushroom', memory: 'Mochi set up a pop-up cafe under the Giant Mushroom and served exactly one customer: you.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Mochi left a thermos at the shrine for travelers. A note on it says "Rest first. Then go."' },
      treat: { title: 'Share oat milk with cinnamon', memory: 'Mochi drew a tiny leaf in the foam and admitted she had been practicing it for weeks.' },
    },
  },
  'tsubaki-ember': {
    landmarkSpotID: 'ember-hollow-tree',
    dialogue: {
      acquaintance: "My ember likes you! It only sparkles like that for good people. Or marshmallows.",
      trusted: "I haven't toasted anything by accident all day. You're a calming influence!",
      soulbound: "You're my best friend. Even better than my ember. Don't tell it I said that.",
    },
    keepsakes: {
      acquaintance: { emoji: '🔥', name: 'Ember Charm', blessing: 'Warms cold hands without ever burning.' },
      trusted: { emoji: '🍡', name: 'Toasting Stick', blessing: 'Marshmallows come out perfectly golden.' },
      soulbound: { emoji: '🏮', name: 'Twin-Spark Lantern', blessing: 'Holds a spark split from her own ember.' },
    },
    wishes: {
      landmark: { title: 'Visit the Hollow Tree in Emberglade', memory: 'Tsubaki carved both your names into the Hollow Tree, then panicked and asked the tree if that was okay.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'At the shrine, Tsubaki held her ember very still and it glowed steady for the first time.' },
      treat: { title: 'Share roasted purple sweet potatoes', memory: "Tsubaki roasted them on purpose this time. 'Totally intentional,' she said, very proud." },
    },
  },
  'rin-frost': {
    landmarkSpotID: 'shore-driftwood',
    dialogue: {
      acquaintance: 'The chimes changed key when you arrived. A warmer key. Curious.',
      trusted: "I wrote a melody about you. It's mostly quiet notes. Those are my favorite.",
      soulbound: "Your warmth doesn't melt me anymore. It just makes the music softer.",
    },
    keepsakes: {
      acquaintance: { emoji: '🎐', name: 'Permafrost Chime', blessing: 'Rings softly when a storm is passing by.' },
      trusted: { emoji: '🧊', name: 'Tuned Icicle', blessing: 'Never melts, always in tune.' },
      soulbound: { emoji: '🎼', name: 'Shoreline Score', blessing: 'The sea plays it back whenever you are sad.' },
    },
    wishes: {
      landmark: { title: 'Listen to the driftwood on Stardust Shore', memory: 'Rin hung a chime from the driftwood. It plays your footsteps back to you, a half-step higher.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Rin said the shrine hums at 432 Hz, same as her chimes. She stayed until the tide turned.' },
      treat: { title: 'Share frozen mint berries', memory: 'Rin glazed the berries in sea salt and watched you try one before she trusted her own recipe.' },
    },
  },
  'yuki-snow': {
    landmarkSpotID: 'shore-driftwood',
    dialogue: {
      acquaintance: '...Hi.',
      trusted: "...You don't fill the quiet. I like that. A lot.",
      soulbound: "I made you a snowflake that says everything I don't. Keep it, okay?",
    },
    keepsakes: {
      acquaintance: { emoji: '❄️', name: 'First Snowflake', blessing: 'Cool to the touch on a hot afternoon.' },
      trusted: { emoji: '🧣', name: 'Hush Scarf', blessing: 'Muffles noise so you can hear yourself think.' },
      soulbound: { emoji: '🔮', name: 'Story Flake', blessing: 'Tells the tale of the day you became friends.' },
    },
    wishes: {
      landmark: { title: 'Sit by the driftwood without talking', memory: 'Yuki and you sat by the driftwood for an hour. She counted it as the best conversation of the year.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Yuki left a snowflake on the shrine. It has not melted, and it never will.' },
      treat: { title: 'Share snow dumplings', memory: 'Yuki pushed the last dumpling toward you, then smiled. That was the whole message.' },
    },
  },
  'kaede-leaf': {
    landmarkSpotID: 'grove-mushroom',
    dialogue: {
      acquaintance: 'The leaves are falling slower today. I think they wanted to meet you.',
      trusted: "I saved you a leaf from every season. That's four. Well, five, I cheated.",
      soulbound: "Old oaks grow together over centuries. Let's do it in less time than that.",
    },
    keepsakes: {
      acquaintance: { emoji: '🍁', name: 'Amber Leaf', blessing: 'Smells like the first cool evening of autumn.' },
      trusted: { emoji: '☂️', name: 'Leaf Parasol', blessing: 'Turns a fall into a gentle glide.' },
      soulbound: { emoji: '🌰', name: 'Heart Acorn', blessing: 'Will grow into an oak if you ever need shade.' },
    },
    wishes: {
      landmark: { title: 'Rake leaves by the Giant Mushroom', memory: 'Kaede built a leaf pile by the Giant Mushroom, then made you jump in first.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Kaede caught a falling leaf at the shrine and said it was the softest landing of the year.' },
      treat: { title: 'Share maple taffy', memory: 'The taffy stuck to both your teeth. Kaede laughed until leaves fell from her hair.' },
    },
  },
  'aoi-current': {
    landmarkSpotID: 'shore-driftwood',
    dialogue: {
      acquaintance: 'You came to the water again. The deep remembers people who return.',
      trusted: 'I surfaced twice this week. Both times, to see if you were here.',
      soulbound: 'I will share even the deepest trench with you. No one else has seen it.',
    },
    keepsakes: {
      acquaintance: { emoji: '🐚', name: 'Glowing Conch', blessing: 'Holds the sound of the deep sea.' },
      trusted: { emoji: '🫧', name: 'Bubble Locket', blessing: 'Lets you breathe a little easier.' },
      soulbound: { emoji: '🪸', name: 'Abyss Pearl', blessing: 'Glows with magic the surface forgot.' },
    },
    wishes: {
      landmark: { title: 'Watch the tide from the driftwood', memory: 'Aoi named a new current after you. It runs warm and always finds its way home.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Aoi stayed on dry land at the shrine longer than ever before, just to keep you company.' },
      treat: { title: 'Share sea-kelp crackers', memory: 'Aoi broke the last cracker exactly in half. She said the deep teaches you to share.' },
    },
  },
  'hikari-stardust': {
    landmarkSpotID: 'crystal-star-pool',
    dialogue: {
      acquaintance: 'Hypothesis: you make experiments more fun. Testing ongoing!',
      trusted: 'Data confirms it! My explosions are 40% more colorful when you are here.',
      soulbound: "Conclusion: you're my favorite constant in the whole universe. Peer review not needed.",
    },
    keepsakes: {
      acquaintance: { emoji: '🧪', name: 'Stardust Vial', blessing: 'Chimes when the constellations align.' },
      trusted: { emoji: '🍬', name: 'Crystal Candy', blessing: 'Crackles with a tiny spark of courage.' },
      soulbound: { emoji: '🔭', name: 'Pocket Telescope', blessing: 'Always finds your star first.' },
    },
    wishes: {
      landmark: { title: 'Collect starlight at the Star Pool', memory: 'Hikari bottled starlight from the Star Pool and labeled it "Sample: Best Day".' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Hikari forgot to take notes at the shrine. She said some results you just remember.' },
      treat: { title: 'Share star-sugar rock candy', memory: 'The candy crackled so loudly that both of you jumped, then laughed for a full minute.' },
    },
  },
  'kumo-cloud': {
    landmarkSpotID: 'meadow-violet-archive',
    dialogue: {
      acquaintance: "Oh! I wove a little extra fluff into today's clouds. Just in case you looked up.",
      trusted: "I finished the sky-bed! Well, half of it. Your half. Mine is still a cumulus.",
      soulbound: "Every cloud I weave now has a thread of you in it. That's the strongest yarn I know.",
    },
    keepsakes: {
      acquaintance: { emoji: '🧶', name: 'Fog Yarn', blessing: 'Soft as mist, strong as rope.' },
      trusted: { emoji: '🛏️', name: 'Cloud Pillow', blessing: 'You only dream of flying on it.' },
      soulbound: { emoji: '🌥️', name: 'Woven Sky Thread', blessing: 'Rain that falls near you tastes like nectar.' },
    },
    wishes: {
      landmark: { title: 'Study weaving patterns in the Violet Archive', memory: 'Kumo found her grandmother’s loom pattern in the Archive and wove it into a cloud just for you.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Kumo stopped weaving at the shrine and simply watched the clouds go by. She said it felt new.' },
      treat: { title: 'Share lavender meringue clouds', memory: 'Kumo insisted on testing whether the meringue clouds could float. They could not. She ate the evidence.' },
    },
  },
  'akane-crimson': {
    landmarkSpotID: 'ember-hollow-tree',
    dialogue: {
      acquaintance: 'Your heart still burns brightly. Good. Walk with me a while.',
      trusted: 'I lowered my guard for you. Few have earned that. Do not make me regret it.',
      soulbound: 'My flame is yours to warm by, always. That is a guardian’s oath.',
    },
    keepsakes: {
      acquaintance: { emoji: '🌺', name: 'Fire Petal', blessing: 'Warms without burning.' },
      trusted: { emoji: '🛡️', name: 'Forge Crest Pin', blessing: 'A little braver in the dark.' },
      soulbound: { emoji: '❤️‍🔥', name: 'Hearth Heart', blessing: 'Keeps your spirit kindled on the hardest days.' },
    },
    wishes: {
      landmark: { title: 'Visit the Hollow Tree in Emberglade', memory: 'Akane lit the Hollow Tree’s lanterns herself and said the glade had never looked so safe.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'At the shrine, Akane let her fire dim to embers. She admitted rest is a kind of strength.' },
      treat: { title: 'Share magma-nectar cinnamon truffles', memory: 'Akane watched you eat a truffle without flinching and declared you worthy of the forge.' },
    },
  },
  'tsuki-moon': {
    landmarkSpotID: 'crystal-star-pool',
    dialogue: {
      acquaintance: 'The moon is gentle tonight. It must have heard you were coming.',
      trusted: "I keep a spot by the pool for you now. The crystals expect you.",
      soulbound: 'As long as the moon rises, there will be light on your path. I promise.',
    },
    keepsakes: {
      acquaintance: { emoji: '🌙', name: 'Crescent Ornament', blessing: 'Glints softly when you need to find your way.' },
      trusted: { emoji: '🪷', name: 'Crystal Lily', blessing: 'Floats on any water, glowing pale violet.' },
      soulbound: { emoji: '🌕', name: 'Moonstone Charm', blessing: 'Brightest on the darkest nights.' },
    },
    wishes: {
      landmark: { title: 'Watch the reflections at the Star Pool', memory: 'Tsuki counted the stars in the pool and said one was new. She thinks it is yours.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Tsuki scooted over to make room at the shrine, as if she had been saving the spot all along.' },
      treat: { title: 'Share purple bean moon-cakes', memory: 'Tsuki cut the moon-cake into perfect crescents and gave you the bigger half.' },
    },
  },
  'koko-barrel': {
    landmarkSpotID: 'grove-mushroom',
    dialogue: {
      acquaintance: '*yawn* ...You can stay. Just keep your voice down. Naps are sacred.',
      trusted: "...I saved you the comfy side of the barrel. Don't tell the squirrels.",
      soulbound: "Zzz... mm. Best nap buddy ever. That's the highest honor I give.",
    },
    keepsakes: {
      acquaintance: { emoji: '🪵', name: 'Barrel Stave', blessing: 'Smells like cider and sleepy afternoons.' },
      trusted: { emoji: '🛌', name: 'Tactical Nap Pillow', blessing: 'Amplifies wisdom by a little bit. Not 300%.' },
      soulbound: { emoji: '💤', name: 'Dreamcatcher Acorn', blessing: 'Only sweet dreams get through.' },
    },
    wishes: {
      landmark: { title: 'Nap under the Giant Mushroom', memory: 'Koko declared the Giant Mushroom an official second nap spot, as long as you are there too.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Koko fell asleep at the shrine within seconds. She called it her best work.' },
      treat: { title: 'Share blackberry jam biscuits', memory: 'Koko woke up just long enough to eat a biscuit, said "perfect," and went back to sleep.' },
    },
  },
  'suzu-bell': {
    landmarkSpotID: 'crystal-bell',
    dialogue: {
      acquaintance: 'Ding! That was the "new friend" chime. I only ring it for special people!',
      trusted: "I wrote you your own chime! It goes ding-ding-DONG. The DONG is you.",
      soulbound: "Every bell in the Hollow knows your name now. They'll ring it forever!",
    },
    keepsakes: {
      acquaintance: { emoji: '🔔', name: 'Tiny Bell', blessing: 'Rings before rain so you can find shelter.' },
      trusted: { emoji: '🍋', name: 'Humming Lemon Drop', blessing: 'Hums a happy tune when tapped.' },
      soulbound: { emoji: '🎶', name: 'Crystal Chime of Friendship', blessing: 'Echoes across the realm when you are near.' },
    },
    wishes: {
      landmark: { title: 'Ring the Cracked Bell together', memory: 'Suzu let you ring the Cracked Bell. It sounded a little off, and she said that made it perfect.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Suzu was completely silent at the shrine for one whole minute. It was a record.' },
      treat: { title: 'Share golden lemon drops', memory: 'Suzu tapped every lemon drop to hear its note before eating it. You did too.' },
    },
  },
  'hotaru-firefly': {
    landmarkSpotID: 'ember-hollow-tree',
    dialogue: {
      acquaintance: "Th-the fireflies blinked hello. That means they think you're okay.",
      trusted: 'I taught the fireflies a new message. It blinks your name.',
      soulbound: "I'm not scared of the dark when you're here. I'll always light your way.",
    },
    keepsakes: {
      acquaintance: { emoji: '✨', name: 'Firefly Glow', blessing: 'A soft light for dark paths.' },
      trusted: { emoji: '🏮', name: 'Acorn Lantern', blessing: 'Guides lost travelers home.' },
      soulbound: { emoji: '💌', name: 'Blink Letter', blessing: 'A firefly message that says "you are not alone."' },
    },
    wishes: {
      landmark: { title: 'Visit the mossy Hollow Tree', memory: 'Hotaru showed you her secret nook in the Hollow Tree, the first time she has ever shown anyone.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Hotaru’s fireflies gathered at the shrine and spelled out a heart. She swears it was their idea.' },
      treat: { title: 'Share clover nectar berries', memory: 'Hotaru shared her berries with the fireflies first, then with you, then shyly took the last one.' },
    },
  },
  'nami-tide': {
    landmarkSpotID: 'shore-driftwood',
    dialogue: {
      acquaintance: 'Splash! The waves rolled in early. They knew you were coming!',
      trusted: "I'm writing a tide-song about us. It's got a big crescendo in the middle!",
      soulbound: "Every tide I conduct comes back to you. That's the rhythm of the sea now.",
    },
    keepsakes: {
      acquaintance: { emoji: '🌊', name: 'Wave Ribbon', blessing: 'Moves like water in the breeze.' },
      trusted: { emoji: '🎚️', name: 'Conch Baton', blessing: 'Brings a gentle rhythm to busy days.' },
      soulbound: { emoji: '🫶', name: 'Tidecaller’s Pearl', blessing: 'The sea always helps you home.' },
    },
    wishes: {
      landmark: { title: 'Conduct the waves from the driftwood', memory: 'Nami let you hold the conch baton at the driftwood. The waves followed you almost perfectly.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'Nami slowed the tide to a lullaby at the shrine so you could both rest.' },
      treat: { title: 'Share sea-pearl plum drops', memory: 'Nami sent the drops across the water in a tiny whirlpool. Only one landed in the sea.' },
    },
  },
  'hoshi-star': {
    landmarkSpotID: 'crystal-star-pool',
    dialogue: {
      acquaintance: "The ground is surprisingly nice! Especially with a friend to explore it with.",
      trusted: "I don't miss the sky as much anymore. You're a pretty good constellation yourself.",
      soulbound: 'Falling here was the happiest accident in the whole cosmos. Because I found you.',
    },
    keepsakes: {
      acquaintance: { emoji: '⭐', name: 'Star Fragment', blessing: 'Shines a little brighter when you are brave.' },
      trusted: { emoji: '🍯', name: 'Eclipse Honey Jar', blessing: 'One taste and the night feels warm.' },
      soulbound: { emoji: '🌠', name: 'Wishing Comet Tail', blessing: 'Grants one small wish, every night.' },
    },
    wishes: {
      landmark: { title: 'Look for her old constellation at the Star Pool', memory: 'Hoshi found the gap in the sky where she used to be. She said it looks better empty, now that she is here.' },
      shrine: { title: 'Rest at a sanctuary shrine together', memory: 'At the shrine, Hoshi said the ground is the coziest place in the universe, as long as you are on it.' },
      treat: { title: 'Share celestial eclipse honey', memory: 'Hoshi drizzled honey in the shape of a star on your biscuit, then on hers, then on the plate.' },
    },
  },
};
