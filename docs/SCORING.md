# Scoring formulas - SCORING_VERSION v1

Every round max 1000. Daily max 22,000 (5+5+5+7 rounds). Formulas are configurable and versioned; historical rows store the version, so rebalancing never rewrites history.

## ORBIT (distance)
`score = 1000 * exp(-(km/1500)^0.65)`, perfect (<=50 m) = 1000, continent hint caps round at 800.
Sanity: 10 km ~961, 100 km ~842, 1,000 km ~464, 5,000 km ~112, 10,000 km ~32.
Implemented: `scoreOrbit` in `src/engine/scoring.ts`, tested monotonic.

## SCALE (percentage error)
`err = |guess-truth|/|truth|` (truth=0 falls back to absolute error; dataset validation forbids truth=0 in v1).
`score = round(1000 * exp(-3*err))`. 10% error ~741, 25% ~472, 50% ~223, 100% ~50. Negative/non-finite guesses score 0.

## ORIGIN (accepted-origin tiers)
Exact country (any accepted exact origin) = 1000; same region = 600; same continent = 300; else 0.
Challenge data separates `kind`: domestication / invention / production / distribution - these are never conflated in seeding or scoring.

## MAJORITY (popularity / rarity)
Answers normalized (case, diacritics, punctuation, aliases) and matched against the accepted set; unmatched = 0.
- Majority variant: `score = 1000 * share / topShare`.
- Rarity variant: `score = 1000 * (1 - share)` for a valid answer (invalid = 0).
Prototype distributions are seeded respondent shares per challenge. Production accumulates real answer distributions (`answer_distributions`); multiplayer rooms score against the room distribution and say so in the UI.

## XP / progression
XP = round(total/10) per finished session, identical across modes. XP never modifies competitive score. Levels/streaks derive from XP and daily completion.
