# Game Night precons

Ready-made decks for formats Forge has no precons for. The deck list has them as "Game Night formats", beside Forge's own precons.

Each format has a folder. A deck is a Forge `.dck` file whose `Tags=format:<code>` line names its format (the codes in `DeclaredFormats`). Ids are the file name alone, so no two files may share a name, whatever their folder.

## Standards

Every precon keeps to these. Game Night's precon standards (`src/precons.mjs`) check them: `node scripts/check-precons.mjs` lists every precon that does, with each deck's worth (it starts Forge to read the cards). Advice is only shown.

Every precon:

- Is for exactly one of the formats we keep precons for, named by its `format:` tag, and sits in that format's folder.
- Has the name of its file.
- Is legal in its format, by the same check the lobby uses.
- Has no Universes Beyond cards, except Dungeons & Dragons and The Lord of the Rings (and The Hobbit): no card printed only in crossover sets or Secret Lair. A card of Magic's own reprinted in one of those is fine.
- Names every card's printing (`1 Card Name|SET`), so its sets and prices are the ones checked, and names none from a crossover set or Secret Lair: a card of Magic's own reprinted there is named in another printing. Our own cards, such as Horde tokens, have no printings to name.
- Has only cards Forge's AI plays (no `RemAIDeck` in the card's script). A random seat can get a precon, and the AI plays many of those. Horde precons are the exception: the Horde's rules cast the deck's cards and Forge's AI only makes the choices they leave, so a card the AI doesn't play is advice, and a published Horde keeps such cards. Horde token cards never count.

### Limits

Every precon keeps to the general limits unless its format has an exception. An exception can loosen a limit, tighten it, or make it advice.

| Limit | General | Pauper, Pauper Commander, Pendragon, Tiny Leaders | Creature Feature | Horde |
| --- | --- | --- | --- | --- |
| Sets the main deck's cards come from, basic lands aside | 1 | Up to 3 | Any number | Any number |
| Most any one card is worth | $100 | $100 | $100 | $100, as advice |
| Most the whole deck is worth | $350 | $350 | $350 | $350, as advice |

Duel Commander, Brawl, Oathbreaker and PreDH keep to the general limits. A card's set is the printing the deck names, so a reprint counts as the set it is printed in. A set's Commander product counts as the set itself: The Lord of the Rings and its Commander decks (LTR and LTC) are one set, so a deck limited to three sets can take them, The Hobbit and one more.

`node scripts/check-precons.mjs` reads which Commander product goes with which set, and which sets are Universes Beyond or mix them in (Secret Lair), from `scripts/precon-sets.json`. It is data for our checks, not part of the app: add each new set to it when it comes out.mjs` before committing it.

Pauper, Pauper Commander, Pendragon and Tiny Leaders draw on a thin pool, commons or cards of mana value 3 or less, so they may use up to three sets; the sets should be related, a block where they can. Creature Feature has no set limit because a creature type's cards are spread over many sets. A Horde deck is a hundred to three hundred cards from many sets, often a published list, so it has no set limit and its prices are advice. The limits and exceptions are `GENERAL` and `EXCEPTIONS` in `PreconRules`.

Prices are Scryfall's, in US dollars, for the printing the deck names: its `usd`, else its foil price. A printing Scryfall has no price for is priced by the card's name. A card with no price at all counts as nothing, and the check says so; when Scryfall can't be reached, the price limits can't be checked, and the check says that instead of stopping a save. Prices are kept for a week, in Forge's cache folder (`gamenight/card-prices.json`).

### Each format

Creature Feature precons:

- Are exactly 60 cards, with no sideboard.
- Name their featured creature type in the comment line `Featured type: <type>`, and have exactly 20 creatures that print that type on their type line, though the format allows more. Changeling and other every-type abilities don't count. The format's own rules still need 30 creatures, so the rest are supporting creatures.
- Name a key card of the featured type on Forge's own header line `KeyCards=<card>`: the deck's tile shows that card's art, so it shows what the deck features. Socket Forge shows the first key card the deck plays, in the printing it plays.

### Guidance

What a precon aims for that no check can judge. The editor shows it with the standards; nothing enforces it. It is `GUIDANCE` and `FORMAT_GUIDANCE` in `src/precons.mjs`.

- Every precon shows off its format: someone who plays it should come away knowing what the format is about.
- Creature Feature: demonstrate supporting a creature type, with the 20 featured creatures and supporting creatures and spells chosen for a cool thematic approach. Make the 10 supporting creatures flavor fits: creatures from the featured type's world, or bigger and stranger versions of it (Drakes beside Birds, Bats beside Rats). Keep it low power for Creature Feature: at most 4 removal or interaction cards, thematic where possible, and no 1-mana answers unless they are on theme. Aim to win about half its games against the five mono-color precons, which set the power level, and never less than 35% in the power pass (`npm run sim`): a deck Forge's AI plays badly is changed until it gets there, not excused. Take support cards from the featured type's own sets where they do the job.
- Pendragon: build around the commander and its Excalibur, with commons from sets that go together.
- Horde: a Horde plays itself, so choose cards that do something when cast with no one deciding for them. A published Horde keeps its list as published, and its comment names its source page and any difference from it.

## Pauper

`pauper/`, for Pauper: 60 cards, commons only. Each deck draws from up to three related sets.

| Deck | Sets | Colors | Plan |
| --- | --- | --- | --- |
| Steel Tide | MRD, DST, 5DN | Blue | Artifact lands and Welding Jars make Frogmite and Myr Enforcer cheap, Thoughtcast refills the hand, and Somber Hoverguard and Spire Golem fly over |
| Kor Sky Patrol | ZEN, WWK, ROE | White | Cheap fliers led by Kor Skyfisher and landfall creatures, with Journey to Nowhere to clear the way |
| Asphodel Dirge | THS, BNG, JOU | Black | Black permanents build devotion, then Gray Merchant of Asphodel drains for the total |
| Red Deck Wins | M10, M11, M12 | Red | Cheap hasty creatures, then Lightning Bolt and burn to the face |

## Pauper Commander

`pauper-commander/`, for Pauper Commander: an uncommon creature leads 99 commons. Each deck draws from up to three related sets.

| Deck | Commander | Sets | Plan |
| --- | --- | --- | --- |
| Seedglaive Militia | Seedglaive Mentor | BLB, BLC, FDN | Mice attack early; Equipment and tricks that target your own creatures set off valiant |
| Sadistic Pilgrimage | Elas il-Kor, Sadistic Pilgrim | DMU, DOM, DMR | Creatures come and go: gain life as they arrive, drain as they're sacrificed |
| Uruk-hai Warband | Mauhúr, Uruk-hai Captain | LTR, LTC, WAR | Amass an Orc Army, with black and red removal |
| Beanstalk Climb | Troyan, Gutsy Explorer | WOE, WOC, ELD | Land auras and mana creatures ramp into big spells, with counterspells |

## Duel Commander

`duel-commander/`, for Duel Commander: one-on-one Commander at 20 life. Each deck comes from one set.

| Deck | Commander | Set | Plan |
| --- | --- | --- | --- |
| Long Live the King | King Darien XLVIII | DMU | Soldier tokens go wide under King Darien's anthem, with exile removal |
| Into the Caverns | Inti, Seneschal of the Sun | LCI | Cheap red attackers grow as Inti discards; discover and Caves refill the hand |
| Prime Numbers | Zimone, All-Questioning | DSK | Ramp out lands so Zimone makes a big Primo, with counterspells and bounce |
| Ride Again | Alesha, Who Laughs at Fate | FDN | Attack every turn; Alesha returns the small creatures that die |

## Brawl

`brawl/`, for Brawl: 100 cards from Forge's Brawl card pool. Each deck comes from one set.

| Deck | Commander | Set | Plan |
| --- | --- | --- | --- |
| Cragflame Company | Mabel, Heir to Cragflame | BLB | Mice with valiant and Equipment behind Mabel, with cheap burn and tricks |
| Toy Box Uprising | Arabella, Abandoned Doll | DSK | Go wide with small creatures, convoke big spells, and drain with Arabella |
| Stampede of the Deep | Ghalta, Stampede Tyrant | LCI | Explore and land search ramp into Dinosaurs, then Ghalta drops the rest of the hand |
| The Phyrexian Answer | Ertai Resurrected | DMU | Counterspells, removal and card draw, then fliers finish |

## Oathbreaker

`oathbreaker/`, for Oathbreaker: 60 cards led by a planeswalker and its signature spell. Each deck comes from one set.

| Deck | Oathbreaker | Signature spell | Set | Plan |
| --- | --- | --- | --- | --- |
| Servo Workshop | Saheeli, Sublime Artificer | Ral's Outburst | WAR | Cheap spells make Servos; Ral's Outburst burns and digs again and again |
| Pride of the Plains | Ajani, Caller of the Pride | Claws Out | FDN | Go wide with Cats, grow them with Ajani, then Claws Out for the swing |
| Oil and Bone | Tyvar, Jubilant Brawler | Vat Emergence | ONE | Creatures that recur or leave value when they die; Vat Emergence reanimates the best |
| Monks of the Flame | Jaya, Fiery Negotiator | Lightning Strike | DMU | Jaya makes prowess Monks while cheap burn pumps them |

## Tiny Leaders

`tiny-leaders/`, for Tiny Leaders: 50 cards, every one mana value 3 or less. Each deck draws from up to three related sets.

| Deck | Commander | Sets | Plan |
| --- | --- | --- | --- |
| Uninvited Guests | Ash, Party Crasher | WOE, WOC, ELD | Two or more permanents a turn for celebration: hasty creatures, Roles, Food and Treasure |
| Nine Lives | Ajani, Nacatl Pariah | MH1, MH2, MH3 | White Cats and changelings; Ajani flips when a Cat dies |
| Hide and Seek | Nashi, Searcher in the Dark | DSK, DSC | Evasive creatures get Nashi's hits through; enchantment creatures come back to hand |
| Leapfrog | Clement, the Worrywort | BLB, BLC | Creatures with enter abilities, bounced by Clement and replayed |

## Pendragon

`pendragon/`, for [Pendragon](https://sites.google.com/view/pendragonmtg). Each deck's commons other than the commander and Excalibur come from up to three sets that go together, no Universes Beyond except Dungeons & Dragons and The Lord of the Rings.

| Deck | Commanders | Sets | Plan |
| --- | --- | --- | --- |
| Wave After Wave | Keldon Raider, Helm of the Host | DOM, DMU, DMR | The Helm makes a hasty copy of Keldon Raider every combat, with burn and red creatures |
| The Daisho Oath | Kitsune Blademaster, Oathkeeper, Takeno's Daisho | CHK, BOK, NEO | Bushido Samurai and fliers; Oathkeeper brings the Blademaster back when it dies, and Neon Dynasty's Samurai reward attacking alone |
| Stitched Sky | Sewn-Eye Drake, Unscythe, Killer of Kings | ALA, CFX, ARB | The hasty flying Drake swings with Unscythe, and what it kills comes back as your Zombies; Grixis removal, unearth creatures and fliers do the rest |
| Second Breakfast | Brandywine Farmer, Sting, the Glinting Dagger | LTR, LTC, HOB, BLB, BLC | Sting makes the Farmer hasty and untaps it each combat; elves and land search ramp, and Food from the Shire and Bloomburrow feeds pump spells and forage |

## Creature Feature

`creature-feature/`, for [Creature Feature](../docs/creature-feature.md). Each deck is 60 cards and keeps to the format's deck rules; its `Comment=Featured type: <type>` line names the type it features.

The precons are low power for the format, and each color combination has at most one. The five mono-color decks feature animals and set the power level: they win about half their games against each other in the power pass (`npm run sim -- creature-feature`), and every later precon aims to win about half against them, and at least 35%. Two-color decks are to feature fantasy monsters; three-color decks guilds and armies, the class-like types such as Soldiers and Knights; four-color decks strange, eldritch or divine beings. There is one five-color deck and one colorless deck.

| Deck | Type | Colors | Plan |
| --- | --- | --- | --- |
| Sunmane Pride | Cat | White | Lifelink Cats grow Ajani's Pridemate, token makers and Cat lords go wide; savannah herds and birds support them, and Pacifism and Smite the Monstrous bring down big game |
| Sea-Cliff Rookery | Bird | Blue | A flock of sturdy fliers on a curve, Warden of Evos Isle making them cheaper and Thieving Magpie, Strix Lookout and Winged Words drawing cards; Drakes and Wishcoin Crab from the shore support them, with Frost Trickster and Into the Roil |
| Something in the Walls | Rat | Black | A swarm of Rats and Rat tokens with discard on the side; Bats, Insects, Leeches and Ratcatcher support them, and Rat Out and Feed the Swarm eat blockers |
| Sunbaked Scales | Lizard | Red | Bloomburrow's Lizards ping and reward the opponent losing life; Salamanders, fire Elementals and a few Dinosaurs support them, with Rabid Gnaw, Volcanic Hammer and Trumpet Blast |
| Mirkwood Webs | Spider | Green | Reach and deathtouch Spiders hold the sky and make Spider tokens, then Gaea's Anthem and Overrun turn them loose; Huorns, Fungus, Scorpions and Insects support them, and Stingerfling Spider and Arachnus Web catch fliers |
| Riddles of the High Sky | Sphinx | White-blue | Birds and Pegasi hold the early turns, then a riddling Sphinx lands every turn from the fourth; Confounding Riddle and Divine Verdict answer threats |
| Twilight Court | Faerie | Blue-black | Lorwyn's flash Faeries ambush and fly over, Oona and Glen Elendra Liege on top; Specters, Bats and Phyrexian Rager from the night wood support them, with Peppersmoke and Nameless Inversion |
| Pact of the Burning Pit | Demon | Black-red | Cheap Demons and Devils hold the line until flying Demons strike a bargain: Desecration Demon, Archfiend of Ifnir, Bloodgift Demon; Demon Bolt and Terminate clear the way |
| Rumbling Deep | Wurm | Red-green | Birds, Sakura-Tribe Elder and Wall of Roots ramp into trampling Wurms; Ravager Wurm and Ram Through bite blockers |
| Heartwood of the Elders | Treefolk | Green-white | Big-toughness Treefolk grow with Forests and hit for their toughness with Assault Formation; Unicorns and Elk support them, with Ent's Fury and Conclave Tribunal |
| The Dusk Rose Court | Vampire | White-black | Lifelink Vampires and their Bats drain the opponent; Bishop of Binding and Moment of Craving answer threats |
| Skyfire Stormbrood | Dragon | Blue-red | Whelps and Izzet's Dragons fly in over Frostburn Weirds and storm Elementals; Dragon's Hoard ramps, Dragon's Fire and Dragon Turtle answer |
| Under the Mossbridge | Troll | Black-green | Regenerating Trolls keep coming back, the bridge Trolls and Rancor finish; Oozes, Fungus and a Leech from the swamp support them, with Rabid Bite and Murder |
| Skyreach Talons | Griffin | Red-white | A flock of Griffins with Pegasi and Phoenixes beside them, Zuberi and Heraldic Banner to pump them; Lightning Strike and Divine Verdict |
| Many-Headed Grove | Hydra | Green-blue | X-cost Hydras cast small early or huge late, with Snakes, Frogs and Birds of Paradise; Voracious Hydra, Polukranos and Ram Through bite |

