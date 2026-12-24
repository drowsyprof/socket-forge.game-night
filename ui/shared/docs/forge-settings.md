# Forge's settings

Which of Forge's preferences (`ForgePreferences.FPref`) we offer, where, and whose they are. `src/app/forgePrefs.js` has the choices.

## A game's rules

The lobby sets these for its own games. Options → Game Rules sets what a lobby starts from, and what Forge's solo modes use. Only the admin can change those.

| Setting | Preference | Choices | Default |
| --- | --- | --- | --- |
| Mulligan rule | `MULLIGAN_RULE` | London, Vancouver, Paris, Original, Houston | London |
| Undo | `UI_UNDO_MODE` | Free, Single step, Off | Free |
| Filtered hands | `FILTERED_HANDS` | On, off | Off |
| AI sideboarding | `MATCH_AI_SIDEBOARDING_MODE` | AI, Off, Human for AI | AI |
| AI cheating | `UI_ENABLE_AI_CHEATS` | On, off | Off |
| AI time limit | `MATCH_AI_TIMEOUT` | 5, 10, 60, 120, 240, 300, 600 seconds | 5 |

- Each applies to everyone at the table.
- Filtered hands deals two opening hands to every player, and keeps the one whose number of lands is closest to the deck's average.
- AI cheating lets the AI players whose profile cheats rig their shuffles. Adventure never uses it.

## Each person's own

Options → Prompts. Kept in the browser, and sent to the server for the person's seat.

| Setting | Preference | Choices | Default |
| --- | --- | --- | --- |
| What stops a yield | `YIELD_INTERRUPT_ON_ATTACKERS`, `_ON_OPPONENT_SPELL`, `_ON_TARGETING`, `_ON_TRIGGERS`, `_ON_REVEAL`, `_ON_MASS_REMOVAL` | A switch each | Attackers and an opponent's spell |
| Warning before mana empties | `UI_MANA_LOST_PROMPT` | On, off | On (Forge's is off) |
| Ordering cards going to the graveyard | `UI_ALLOW_ORDER_GRAVEYARD_WHEN_NEEDED` | Never, Only with relevant cards, Always | Only with relevant cards (Forge's is Never) |

## The server's

Only the admin can change these. They are in Forge's preferences file, shared with any Forge on that computer.

- **Ante** for Quest and Adventure: `UI_ANTE`, `UI_ANTE_MATCH_RARITY`, `UI_ANTE_INCLUDE_BASIC_LANDS`. All off by default.
- **Card art:** `UI_PREFERRED_ART` and `UI_SMART_CARD_ART` choose the printing where a deck names none.
- **Language of card pictures:** `UI_CARD_DOWNLOAD_LANG`, in Options → Card Images.
- **Random AI decks the AI plays well:** `UI_AUTO_AIDECK_SELECTION`, on by default.
- **Forge's own sound and music:** `UI_ENABLE_SOUNDS`, `UI_ENABLE_MUSIC`, `UI_VOL_SOUNDS`, `UI_VOL_MUSIC`. Only Adventure's screen uses them. The admin's Options → Sound sets them with the person's own.

## Left out

- `YIELD_AUTO_PASS_RESPECTS_INTERRUPTS`, `YIELD_SUPPRESS_ON_OWN_TURN`, `YIELD_SUPPRESS_AFTER_END`: they change only Forge's own automatic passing, which Socket Forge turns off.
- `UI_REMIND_ON_PRIORITY`: nothing in Forge reads it.
- `UI_HIDE_REMINDER_TEXT`: only Forge's phone app reads it.
- Anything for Forge's own windows, such as skins and docking.
