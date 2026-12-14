/**
 * Original Meaning Tables in English. Generic vocabulary of our own, grouped by theme; it is not
 * taken from the book (docs/04-decisiones-abiertas.md, D1).
 */
import { type ContentPack, table, words } from './schema.ts';

const ID = 'gme-core-en';

const ACTION_VERBS = words(`
  Approach, Wander, Chase, Follow, Retreat, Cross, Climb, Descend, Arrive, Vanish,
  Strike, Ambush, Duel, Besiege, Sabotage, Disarm, Overpower, Resist, Surrender, Avenge,
  Persuade, Bribe, Flatter, Insult, Negotiate, Recruit, Betray, Forgive, Befriend, Court,
  Investigate, Uncover, Decipher, Remember, Forget, Teach, Learn, Spy, Eavesdrop, Reveal,
  Build, Forge, Repair, Plant, Craft, Burn, Shatter, Bury, Erode, Demolish,
  Command, Obey, Rebel, Seize, Claim, Crown, Exile, Imprison, Liberate, Rule,
  Trade, Steal, Gift, Borrow, Hoard, Squander, Smuggle, Ransom, Owe, Share,
  Shelter, Guard, Heal, Poison, Curse, Bless, Warn, Endanger, Rescue, Abandon,
  Doubt, Hope, Fear, Desire, Mourn, Celebrate, Confess, Deny, Hesitate, Gamble,
  Awaken, Transform, Delay, Hasten, Return, Begin, End, Repeat, Interrupt, Prepare
`);

const ACTION_SUBJECTS = words(`
  A promise, An oath, A debt, A secret, A rumor, A map, A key, A letter, A border, A bridge,
  The law, The crown, The guild, The temple, The market, The harvest, The army, The council, The family, The stranger,
  Trust, Loyalty, Pride, Grief, Greed, Ambition, Mercy, Revenge, Honor, Shame,
  Knowledge, Memory, Faith, Tradition, Progress, Freedom, Order, Chaos, Balance, Fate,
  Wealth, Hunger, Shelter, Water, Fire, Weather, Disease, Medicine, Tools, Weapons,
  An ally, A rival, A mentor, A child, A lover, A leader, A servant, A traitor, A witness, A messenger,
  The past, The future, A prophecy, A dream, A ritual, A festival, A journey, A battle, A trial, A contest,
  Power, Status, Reputation, Inheritance, Property, A contract, A ransom, A reward, A punishment, A sacrifice,
  Nature, Beasts, The sea, The road, The wild, The city, The underworld, The sky, Ruins, Darkness,
  Technology, Magic, Art, Music, Food, Sleep, Silence, Light, Time, Death
`);

const ADVERBS = words(`
  Quietly, Loudly, Swiftly, Slowly, Carefully, Recklessly, Openly, Secretly, Gently, Brutally,
  Proudly, Humbly, Eagerly, Reluctantly, Calmly, Nervously, Boldly, Shyly, Warmly, Coldly,
  Strangely, Ordinarily, Suddenly, Gradually, Briefly, Endlessly, Rarely, Constantly, Barely, Completely,
  Cleverly, Clumsily, Gracefully, Awkwardly, Wisely, Foolishly, Honestly, Deceptively, Faithfully, Treacherously,
  Joyfully, Sadly, Angrily, Fearfully, Hopefully, Bitterly, Lovingly, Jealously, Curiously, Indifferently,
  Richly, Poorly, Lavishly, Simply, Neatly, Messily, Brightly, Darkly, Faintly, Vividly,
  Violently, Peacefully, Wildly, Tamely, Fiercely, Tenderly, Harshly, Softly, Sharply, Smoothly,
  Mysteriously, Plainly, Oddly, Naturally, Unnaturally, Magically, Mechanically, Instinctively, Deliberately, Accidentally,
  Generously, Selfishly, Politely, Rudely, Patiently, Impatiently, Loyally, Grudgingly, Playfully, Seriously,
  Desperately, Confidently, Hopelessly, Triumphantly, Wearily, Energetically, Silently, Publicly, Privately, Strongly
`);

const ADJECTIVES = words(`
  Ancient, New, Broken, Pristine, Hidden, Obvious, Tiny, Vast, Heavy, Light,
  Hot, Frozen, Wet, Dusty, Rotten, Fresh, Fragrant, Foul, Noisy, Hushed,
  Beautiful, Ugly, Elegant, Crude, Ornate, Bare, Colorful, Gray, Shining, Shadowy,
  Sacred, Profane, Cursed, Blessed, Haunted, Enchanted, Mundane, Exotic, Familiar, Alien,
  Valuable, Worthless, Rare, Common, Stolen, Borrowed, Forgotten, Famous, Lost, Found,
  Friendly, Hostile, Wary, Trusting, Cruel, Kind, Wounded, Healthy, Starving, Wealthy,
  Young, Old, Dying, Reborn, Growing, Fading, Restless, Sleeping, Awake, Feral,
  Military, Royal, Rebel, Merchant, Religious, Scholarly, Criminal, Rural, Urban, Nomadic,
  Dangerous, Safe, Fragile, Sturdy, Sharp, Blunt, Twisted, Straight, Hollow, Solid,
  Strange, Ordinary, Chaotic, Orderly, Wild, Tame, Bitter, Sweet, Empty, Crowded
`);

const CHARACTERS = words(`
  Soldier, Merchant, Priest, Thief, Noble, Farmer, Scholar, Healer, Hunter, Sailor,
  Blacksmith, Innkeeper, Guard, Spy, Courier, Judge, Beggar, Bard, Miner, Smuggler,
  Child, Elder, Widow, Orphan, Twin, Heir, Exile, Pilgrim, Hermit, Refugee,
  Leader, Rebel, Tyrant, Advisor, Traitor, Rival, Mentor, Apprentice, Champion, Coward,
  Stranger, Neighbor, Old friend, Former lover, Creditor, Debtor, Witness, Suspect, Victim, Informant,
  Mercenary, Assassin, Bounty hunter, Duelist, Veteran, Recruit, Deserter, Captain, Scout, Quartermaster,
  Wizard, Witch, Cultist, Oracle, Shaman, Alchemist, Inventor, Engineer, Pilot, Hacker,
  Monster, Beast, Spirit, Ghost, Construct, Shapeshifter, Giant, Swarm, Machine, Alien,
  Official, Tax collector, Diplomat, Envoy, Banker, Landlord, Artist, Performer, Gambler, Collector,
  Guardian, Prisoner, Servant, Captive, Prophet, Fanatic, Impostor, Survivor, Wanderer, Nobody
`);

const LOCATIONS = words(`
  Market, Tavern, Temple, Library, Harbor, Bridge, Gate, Tower, Palace, Prison,
  Forest, Swamp, Desert, Mountain pass, Cave, River, Lake, Beach, Island, Glacier,
  Village, City square, Slums, Sewers, Rooftops, Alley, Warehouse, Workshop, Mill, Farm,
  Ruins, Tomb, Crypt, Battlefield, Shrine, Monastery, Observatory, Lighthouse, Mine, Quarry,
  Road, Crossroads, Camp, Outpost, Fortress, Wall, Watchtower, Barracks, Armory, Stable,
  Ship, Train, Caravan, Airship, Station, Hangar, Laboratory, Factory, Hospital, School,
  Garden, Orchard, Graveyard, Field, Meadow, Hill, Valley, Canyon, Cliff, Waterfall,
  Underground lake, Abandoned house, Mansion, Throne room, Ballroom, Kitchen, Cellar, Attic, Bedroom, Hidden room,
  Court, Bank, Theater, Arena, Bathhouse, Embassy, Guildhall, Archive, Vault, Office,
  Portal, Dreamscape, Otherworld, Void, Wasteland, Border, Frontier, Wilderness, Edge of the map, Home
`);

const OBJECTS = words(`
  Sword, Dagger, Bow, Shield, Helmet, Armor, Spear, Axe, Hammer, Rope,
  Key, Lock, Chest, Box, Bag, Purse, Coin, Gem, Ring, Necklace,
  Book, Scroll, Letter, Map, Diary, Painting, Statue, Mask, Mirror, Candle,
  Lantern, Torch, Compass, Telescope, Clock, Bell, Drum, Flute, Harp, Dice,
  Potion, Poison, Herb, Bandage, Bottle, Wine, Bread, Seed, Feather, Bone,
  Crown, Scepter, Seal, Banner, Medal, Badge, Uniform, Cloak, Boots, Gloves,
  Wand, Staff, Orb, Amulet, Talisman, Relic, Idol, Rune stone, Crystal, Skull,
  Cart, Boat, Wheel, Ladder, Chain, Net, Trap, Cage, Shovel, Pickaxe,
  Device, Battery, Cable, Engine part, Data chip, Radio, Gun, Medkit, Drone, Terminal,
  Blanket, Doll, Toy, Photograph, Lock of hair, Ticket, Invitation, Contract, Deed, Will
`);

const DUNGEONS = words(`
  Damp, Collapsed, Flooded, Narrow, Echoing, Cramped, Vaulted, Crumbling, Moss-covered, Smoky,
  Pitch black, Dimly lit, Torchlit, Glowing fungi, Dripping, Freezing, Stifling, Foul-smelling, Silent, Whispering,
  Trapdoor, Pit, Spikes, Pressure plate, Falling block, Poison darts, Rolling boulder, Collapsing floor, Flooding room, Swinging blade,
  Locked door, Secret door, Portcullis, Iron bars, Rusted gate, Sealed vault, Broken stairs, Spiral stairs, Ladder down, Chasm,
  Bones, Cobwebs, Rubble, Old campfire, Bloodstains, Scratches, Graffiti, Carvings, Mural, Inscription,
  Altar, Throne, Sarcophagus, Statue, Fountain, Well, Cell, Torture rack, Treasure pile, Empty pedestal,
  Guarded, Abandoned, Lair, Nest, Shrine, Barracks, Storeroom, Library, Laboratory, Kennel,
  Labyrinthine, Symmetrical, Sloping, Uneven, Natural cave, Worked stone, Ancient brick, Fused glass, Living roots, Bone walls,
  Magical ward, Illusion, Teleporter, Strange light, Humming, Shifting walls, Gravity shift, Time distortion, Cursed air, Summoning circle,
  Recently disturbed, Footprints, Fresh tracks, Distant noise, Draft of air, Water sounds, Smell of food, Treasure glint, Warning sign, Dead end
`);

const STARSHIPS = words(`
  Sleek, Battered, Patched hull, Gleaming, Rusted, Military, Civilian, Experimental, Ancient, Stolen,
  Cramped, Spacious, Modular, Armored, Stealthy, Fast, Sluggish, Overloaded, Underpowered, Overgunned,
  Bridge, Engine room, Cargo bay, Med bay, Airlock, Escape pod, Reactor, Hangar, Brig, Galley,
  Jump drive, Shield generator, Life support, Sensor array, Tractor beam, Cloaking device, Weapon turret, Docking clamp, Navigation computer, Comms relay,
  Hull breach, Power failure, Fire, Coolant leak, Radiation, Malfunctioning AI, Stowaway, Infestation, Mutiny, Sabotage,
  Corporate, Pirate, Smuggler, Colony ship, Freighter, Explorer, Warship, Luxury liner, Research vessel, Derelict,
  Alien design, Organic, Crystalline, Hand-built, Salvaged parts, Prototype, Decommissioned, Refitted, Haunted, Legendary,
  Distress signal, Encrypted transmission, Strange cargo, Locked compartment, Missing crew, Hidden passenger, False registry, Bounty on it, Debt-ridden, Wanted,
  Quiet, Humming, Creaking, Flickering lights, Cold, Overheated, Sterile, Cluttered, Smelly, Cozy,
  Long range, Short hop, Atmospheric, Deep space, Orbital, Planetbound, Asteroid miner, Courier, Tug, Carrier
`);

const UNDEAD = words(`
  Rotting, Skeletal, Ghostly, Bloated, Withered, Mummified, Headless, Faceless, Burned, Drowned,
  Hungry, Thirsting, Mournful, Vengeful, Confused, Bound, Restless, Silent, Wailing, Whispering,
  Chains, Grave dirt, Funeral shroud, Burial coin, Rusted armor, Broken crown, Wedding dress, Noose, Lantern, Coffin nails,
  Pale glow, Cold mist, Green fire, Empty eyes, Black blood, Stench of decay, Flies, Crows, Rats, Worms,
  Possession, Paralysis, Fear aura, Life drain, Disease, Curse, Regeneration, Mimicry, Flight, Passing through walls,
  Guards a treasure, Seeks its killer, Repeats its death, Protects family, Hates the living, Wants to rest, Serves a master, Hunts at night, Bound to a place, Bound to an object,
  Former king, Former soldier, Former priest, Former child, Former lover, Former villain, Former hero, Plague victim, Sacrifice, Unknown,
  Swarm, Horde, Lone, Pack, Giant, Tiny, Fast, Slow, Clever, Mindless,
  Sunlight, Running water, Silver, Salt, Holy symbol, True name, Fire, Iron, Music, Mirror,
  Crypt, Battlefield, Shipwreck, Abandoned village, Tower, Swamp, Desert tomb, Frozen lake, Old mine, Haunted manor
`);

export const PACK_EN: ContentPack = {
  id: ID,
  name: 'GME original tables',
  version: '1',
  locale: 'en',
  source: 'original',
  tables: [
    table(ID, 'actions', 'Actions', 'actions', [ACTION_VERBS, ACTION_SUBJECTS]),
    table(ID, 'descriptions', 'Descriptions', 'descriptions', [ADVERBS, ADJECTIVES]),
    table(ID, 'characters', 'Characters', 'elements', [CHARACTERS]),
    table(ID, 'locations', 'Locations', 'elements', [LOCATIONS]),
    table(ID, 'objects', 'Objects', 'elements', [OBJECTS]),
    table(ID, 'dungeon-descriptors', 'Dungeons', 'elements', [DUNGEONS]),
    table(ID, 'starship-descriptors', 'Starships', 'elements', [STARSHIPS]),
    table(ID, 'undead-descriptors', 'Undead', 'elements', [UNDEAD]),
  ],
};
