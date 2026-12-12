// Season rules that colour the standings. Edit here when the rules change; nothing else hardcodes them.
//
// Sources (checked 10 Dec 2026):
//  - Playoffs: "participan los ocho mejores clasificados" (Flashscore, ACB 2026-27 guide).
//  - Copa del Rey 2027 (Valencia, Roig Arena, 18-21 Feb 2027): host Valencia Basket plus "los otros siete mejores
//    equipos de la acb en la primera parte de la temporada" (same guide); the cut is after round 17 of 34.
//  - Relegation: the two last teams go down to Primera FEB (Wikipedia "Liga ACB"; in 2025-26 Dreamland Gran Canaria
//    and Covirán Granada went down while Leyma Coruña and Monbus Obradoiro came up, keeping 18 teams).
//    NOT confirmed in an official 2026-27 regulation text: if the ACB changes it, change `relegation.places`.
//  - Table points: 2 for a win, 1 for a loss (ACB competition rules; acb.com's table doesn't publish the column).
export const LEAGUE_RULES = {
  playoffs: { places: 8 },
  points: { win: 2, loss: 1 },
  relegation: { places: 2 },
  copa: {
    places: 8, // including the host
    hostName: 'Valencia Basket', // host qualifies whatever its position; matched against the team name
    cutRound: 17, // table after this round decides; before that the zone is provisional
    lastDay: '2027-02-21', // the final; after it the qualified teams lose their trophy mark
  },
};

export type LeagueRules = typeof LEAGUE_RULES;
