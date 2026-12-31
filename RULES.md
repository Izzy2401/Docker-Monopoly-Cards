# Rules comparison and implementation notes

This project follows the supplied community guide and the official **Hasbro G0351** rule sheet where they agree. Where the community site is internally inconsistent, the implementation uses the official sheet and the community site’s detailed card-count section.

Official sources:

- [Hasbro G0351 rule sheet](https://instructions.hasbro.com/api/download/G0351_en-us_monopoly-deal-card-game-quick-playing-family-card-game-for-2-5-players-ages-8.pdf)
- [Community Monopoly Deal rules guide](https://monopolydealrules.com/index.php?page=play)

## Comparison

| Rule | Previous community guide | Official G0351 sheet | Deal House |
|---|---|---|---|
| Players | 2–5 in the detailed general rules | 2–5 | **2–5 in local and online play** |
| Deck | 110 cards including four reference cards | 110 cards | **106 playable cards** after removing four reference cards |
| Empty-hand turn | Draw five | Draw five | **Draw five**; otherwise draw two |
| Direction | Clockwise | To the left | Next player in the displayed seating order |
| First player | Not specified in the quick guide | Youngest player | Host or local Player 1, a digital convenience |
| Forced Deal | Detailed community guidance allows some swaps from complete sets | May not take a property from a complete set | **Cannot take from complete or improved sets** |
| Houses and Hotels | Community site discusses both +$4M and +$7M interpretations | House adds $3M; Hotel adds another $4M | **+$7M total** |
| Payment with property | Goes to the creditor’s property collection | Properties never go in the Bank | **Creditor’s property collection** |
| Payment with Bank cards | Payer chooses; no change | Payer chooses; no change | Payer chooses table cards; no change |
| Draw-pile exhaustion | Shuffle the discard pile | Standard card-table behavior | **Shuffle discard into a new draw pile** |
| Hand limit | Seven | Seven | Seven, with guided discarding |
| Victory | Three different complete sets | Three different complete sets | Three different complete sets |

## Deck-count discrepancy

The community site’s **card gallery** lists four Forced Deals and three Hotels, while its **general rules deck list** lists three Forced Deals and two Hotels. The latter produces the stated 34 action cards and 106-card play deck; the gallery counts would produce 36 action cards and 108 playable cards.

Deal House therefore uses **three Forced Deals and two Hotels**, together with two Deal Breakers, three Sly Deals, three Just Say No, three Debt Collectors, three Birthdays, ten Pass Go, two Double the Rent, and three Houses.

## Additional community rules implemented

- Two-color rent charges every opponent; multicolor wild rent targets one chosen opponent.
- Debt Collector collects $5M from one player; It’s My Birthday collects $2M from every other player. Each card’s bank value matches its print ($3M and $2M).
- Just Say No can cancel a Just Say No, repeatedly, without using one of the turn’s three plays.
- Rent and Double the Rent each consume a play.
- Money, action, rent and property cards all carry cash value and may be banked. The two multicolor wildcards have no value and cannot be banked or used to pay. **House rule:** property cards are bankable in Deal House, unlike the Hasbro sheet, which keeps properties out of the Bank.
- Two-color property wildcards use the value printed on the card (e.g. Light Blue/Railroad and Green/Railroad are $4M), not the higher of their two colors.
- Multicolor property wildcards have no payment value and cannot be used to pay.
- A set that stops being complete discards its House and Hotel.
- A set never holds more cards than its color needs: playing a property or moving a wildcard onto a complete set is rejected. Rent math still clamps to the top tier if a set is somehow over-filled by payment or a steal.

## “Chance cards” and running out

Monopoly Deal does **not** have a separate Chance deck. Rent and the other action cards are part of the main draw deck.

- When the draw pile is exhausted, the discard pile is shuffled to create a new draw pile.
- Cards in a player’s Bank remain there until used for payment; they are not discarded.
- Used action cards go to the discard pile and can return through reshuffling.
- Houses and Hotels attached to property sets remain attached unless paid, stolen with a complete set by Deal Breaker, or discarded when their set stops being complete.
- There is no special chance-card penalty or alternate pile.
