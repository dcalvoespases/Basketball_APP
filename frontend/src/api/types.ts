// Shapes of the backend REST API (backend/app/api.py). Fields the backend cannot fill are the TODO marker.
export const TODO_MARKER = 'TO DO: SEARCH INFORMATION';

export type TeamBrief = {
  id: number; name: string; short_name: string; abbr: string;
  logo: string | null; color: string | null; text_color: string | null;
};

export type Standing = {
  position: number; team: TeamBrief; played: number; wins: number; losses: number;
  points_for: number; points_against: number; plus_minus: number;
  home: { wins: number; losses: number }; away: { wins: number; losses: number };
  streak: { type: 'W' | 'L' | null; count: number | null };
};

export type MatchState = 'scheduled' | 'unscheduled' | 'live' | 'finished';

export type Match = {
  id: number; round: number; start_utc: string | null; date: string | null; time: string | null;
  status: string; state: MatchState; status_label: string; quarter: number | null; time_left: string | null;
  quarter_scores: { quarter: number; home: number; away: number }[];
  home: { team: TeamBrief | null; score: number | null };
  away: { team: TeamBrief | null; score: number | null };
};

export type BoxTotals = {
  points: number; rebounds: number; off_rebounds: number; assists: number; steals: number; blocks: number;
  turnovers: number; fouls: number; plus_minus: number | null; rating: number | null;
  fg: [number, number]; fg2: [number, number]; fg3: [number, number]; ft: [number, number];
};
export type BoxPlayer = {
  player_id: number; name: string | null; number: string | null; photo: string | null; minutes: string | null;
  points: number; rebounds: number; off_rebounds: number; assists: number; steals: number; blocks: number;
  turnovers: number; fouls: number; plus_minus: number | null; rating: number | null;
  fg2: [number, number]; fg3: [number, number]; ft: [number, number]; started: boolean; on_court: boolean;
};
export type BoxSide = {
  totals: BoxTotals; coach: string | null; on_court: BoxPlayer[]; bench: BoxPlayer[];
  not_playing: { player_id: number; name: string | null; number: string | null; photo: string | null; status: PlayerStatus | null }[];
};
/** Team fouls in this quarter, and timeouts taken out of those allowed in this half. */
export type SideCounters = { fouls: number | null; timeouts: number | null; timeouts_max: number };
/** One match with its full box score (null until the server has fetched it). `counters`: only while live, missing on an older server. */
export type MatchDetail = Match & { boxscore: { home: BoxSide; away: BoxSide } | null; counters?: { home: SideCounters; away: SideCounters } | null };

/** A game of a team's recent form, with its best player (highest rating). */
export type FormGame = {
  match_id: number; date: string | null; is_home: boolean; opponent: TeamBrief | null;
  score: { team: number; opponent: number }; result: 'W' | 'L';
  best: { player_id: number; name: string | null; last_name: string | null; number: string | null; photo: string | null;
    points: number; rebounds: number | null; assists: number | null; valuation: number } | null;
};
/** Before a game: both teams' standings, earlier meetings, last five games and an estimated result. */
export type MatchPreview = {
  match: Match; venue: string | null;
  standings: { home: Standing | null; away: Standing | null };
  head_to_head: Match[];
  form: { home: FormGame[]; away: FormGame[] };
  estimate: { home: number; away: number; home_win_pct: number; away_win_pct: number; home_advantage: number; games: number } | null;
};

export type TeamDetail = TeamBrief & {
  founded: number | null; web_url: string | null;
  stadium: { name: string | null; address: string | null; capacity: number | null; photo: string | null };
  standing: { position: number; played: number; wins: number; losses: number; plus_minus: number;
    streak: { type: 'W' | 'L' | null; count: number | null } } | null;
};

export type CalendarEntry = {
  match_id: number; round: number; date: string | null; time: string | null; start_utc: string | null;
  is_home: boolean; opponent: TeamBrief | null; score: { team: number; opponent: number } | null;
  state: MatchState; status_label: string; result: 'W' | 'L' | null;
};

export type Stats = {
  games?: number | null; minutes?: string | null; points?: number | null; rebounds?: number | null;
  offensive_rebounds?: number | null; assists?: number | null; steals?: number | null; blocks?: number | null;
  turnovers?: number | null; fouls?: number | null; fouls_received?: number | null; valuation?: number | null;
  fg2_made?: number | null; fg2_attempted?: number | null; fg2_pct?: number | null;
  fg3_made?: number | null; fg3_attempted?: number | null; fg3_pct?: number | null;
  ft_made?: number | null; ft_attempted?: number | null; ft_pct?: number | null; plus_minus?: number | null;
};

export type PlayerStatus = {
  state: 'healthy' | 'injured'; label: string; reason: string | null; source_url: string | null;
  source: string | null; date: string | null; details: string | null;
};

export type Position = { code: string | null; label: string | null; raw: string | null };

export type RosterPlayer = {
  id: number; name: string; first_name?: string | null; number: string | null; photo: string | null; photo_transparent: string | null;
  position: Position; averages: Stats | null; status: PlayerStatus | null;
};

/** One line of the league leaders: the player, his team and the average that ranks him. */
export type LeaderEntry = { player: RosterPlayer; team_id: number; value: number };
export type FormerPlayer = RosterPlayer & {
  games: number; last_game: string | null;
  reason: { type: 'team' | 'news' | 'unknown'; team: TeamBrief | null; headline: string | null; link: string | null };
};

export type Zone = { zone: string; attempts: number; made: number; pct: number | null; label: string };
export type Shot = { match_id: number; x: number; y: number; made: number; points: number; quarter: number; zone: string };

export type GameRow = {
  match_id: number; date: string | null; round: number; is_home: boolean; opponent: TeamBrief | null;
  score: { team: number | null; opponent: number | null }; result: 'W' | 'L' | null;
  minutes: string | null; points: number | null; rebounds: number | null; assists: number | null;
  steals: number | null; blocks: number | null; plus_minus: number | null; valuation: number | null;
};

export type Player = {
  id: number; name: string; number: string | null; photo: string | null; photo_transparent: string | null;
  position: Position; team: TeamBrief | null;
  bio: { birth_date?: string; birth_place?: string; nationality?: string; height_m?: string } | null;
  season: { source: string; totals: Stats | null; averages: Stats | null };
  plus_minus: { total: number | null; per_game: number | null; source: string } | string;
  status: PlayerStatus;
  hot_zones: { zones: Zone[]; total_shots: number; shots: Shot[] };
  last5: GameRow[];
};

export type NewsItem = {
  id: number; title: string; link: string; source: string; published_at: string; image: string | null;
  category: 'injury' | 'transfer' | 'general'; category_label: string; teams: TeamBrief[];
  player: { id: number; name: string; number: string | null; photo: string | null } | null;
};

export type EventType = 'match_start' | 'quarter_end' | 'match_end' | 'top_player' | 'injury' | 'trade'
  | 'team_news' | 'coach' | 'round_done' | 'new_leader' | 'copa_set';
/** Notification switches; the server filters pushes with them ("injury_all": every team's injuries). */
export type NotifType = 'match_start' | 'quarter_end' | 'match_end' | 'top_player' | 'trade' | 'team_news'
  | 'injury' | 'injury_all' | 'round_done' | 'copa_set' | 'coach';

export type ApiEvent = {
  id: number; type: EventType; created_at: string; match_id: number | null; team: TeamBrief | null;
  player_id: number | null; title: string; body: string;
  data: { link?: string; source?: string; published_at?: string; [k: string]: unknown };
};
