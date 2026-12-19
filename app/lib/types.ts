export type Team = {
	id: number | string
	nickName: string
	fullName: string
	abbreviation: string
	primaryColor: string
	secondaryColor: string
	// An opponent we don't cover, so it has no page or logo to link to
	unlisted?: boolean
}

type IsoDateString = string

export type Game = {
	id: string
	time: IsoDateString | null
	homeTeam: Team | null
	awayTeam: Team | null
	startTimeTbd: boolean | null
	broadcast?: string | null
	/**
	 * True when the game is at neither team's home venue, so neither "vs" nor
	 * "at" describes it — see matchupPreposition. Only set for the leagues whose
	 * feeds report it; undefined elsewhere means "not known", not "not neutral".
	 */
	neutralSite?: boolean | null
}

// API Types for raw data parsing
export interface NflTeamApi {
	id: string
	fullName: string
	nickName: string
	abbreviation: string
	primaryColor?: string
	secondaryColor?: string
}

export interface NflScheduleApi {
	games: Array<{
		id: string
		time: string
		homeTeam: NflTeamApi
		awayTeam: NflTeamApi
	}>
}

export interface NbaTeamApi {
	teamId: number
	teamName: string
	teamCity: string
	teamTricode: string
}

export interface NbaScheduleApi {
	leagueSchedule: {
		gameDates: Array<{
			games: Array<{
				gameId: string
				gameDateTimeUTC: string
				gameLabel?: string
				homeTeam: NbaTeamApi
				awayTeam: NbaTeamApi
			}>
		}>
	}
}

export interface MlbTeamApi {
	id: number
	name: string
	clubName: string
	abbreviation: string
}

export interface MlbGameApi {
	gameGuid: string
	gameDate: string
	teams: {
		home: { team: { id: number; name: string } }
		away: { team: { id: number; name: string } }
	}
	status: { startTimeTBD: boolean }
}

export interface MlbScheduleApi {
	dates: Array<{
		games: Array<MlbGameApi>
	}>
}

export interface NhlTeamApi {
	id: number
	commonName: { default: string }
	placeName: { default: string }
	abbrev: string
}

export interface NhlGameApi {
	id: number
	gameDate: string
	startTimeUTC: string
	gameType: number // 1=preseason, 2=regular, 3=playoffs
	gameState: string
	homeTeam: NhlTeamApi & { score?: number }
	awayTeam: NhlTeamApi & { score?: number }
}

export interface NhlScheduleApi {
	games: NhlGameApi[]
}

// WNBA uses the same API format as NBA
export type WnbaTeamApi = NbaTeamApi
export type WnbaScheduleApi = NbaScheduleApi

export interface CplTeamApi {
	teamId: string
	officialName: string
	acronymName: string
}

export interface CplMatchApi {
	matchId: string
	matchDateUtc: string
	home: CplTeamApi
	away: CplTeamApi
	stadiumName: string
	status: string
}

export interface CplScheduleApi {
	matches: CplMatchApi[]
}

export interface MlsTeamApi {
	id: string
	abbreviation: string
	displayName: string
	shortDisplayName: string
	name: string
	color: string
	alternateColor: string
	logo: string
}

export interface MlsCompetitorApi {
	id: string
	type: string
	homeAway: 'home' | 'away'
	team: MlsTeamApi
}

export interface MlsCompetitionApi {
	id: string
	date: string
	timeValid?: boolean
	// ESPN sets this on CFB (bowls and kickoff games); absent from the MLS feed
	neutralSite?: boolean
	broadcasts?: Array<{
		market: string
		names: string[]
	}>
	competitors: MlsCompetitorApi[]
}

export interface MlsEventApi {
	id: string
	date: string
	name: string
	competitions: MlsCompetitionApi[]
}

export interface MlsScheduleApi {
	events: MlsEventApi[]
}

// NWSL uses the same ESPN API format as MLS
export type NwslTeamApi = MlsTeamApi
export type NwslCompetitorApi = MlsCompetitorApi
export type NwslCompetitionApi = MlsCompetitionApi
export type NwslEventApi = MlsEventApi
export type NwslScheduleApi = MlsScheduleApi

// CFL official scoreboard feed (cflscoreboard.cfl.ca/json/scoreboard/rounds.json).
// The raw feed is a top-level array of rounds; the cron wraps it in { rounds }.
export interface CflSquadApi {
	id: number
	name: string
	shortName: string
}

export interface CflGameApi {
	id: number
	date: string
	homeSquad: CflSquadApi
	awaySquad: CflSquadApi
}

export interface CflRoundApi {
	type: string // 'REG' | 'POST'
	tournaments: CflGameApi[]
}

export interface CflScheduleApi {
	rounds: CflRoundApi[]
}

// CEBL API (api.data.cebl.ca/games/{year}/). The raw feed is a top-level
// array of games with no team abbreviations — teams join to cebl_colors.json
// by team id. The cron wraps the array in { games }.
export interface CeblGameApi {
	id: number
	start_time_utc: string
	home_team_id: number
	home_team_name: string
	away_team_id: number
	away_team_name: string
	competition: string // 'REGULAR' | 'FINALS'
	status: string // 'SCHEDULED' | 'COMPLETE'
}

export interface CeblScheduleApi {
	games: CeblGameApi[]
}

// NSL (Northern Super League) uses the same ESPN API format as MLS
export type NslTeamApi = MlsTeamApi
export type NslCompetitorApi = MlsCompetitorApi
export type NslCompetitionApi = MlsCompetitionApi
export type NslEventApi = MlsEventApi
export type NslScheduleApi = MlsScheduleApi

// CFB uses the same ESPN API format as MLS
export type CfbTeamApi = MlsTeamApi
export type CfbCompetitorApi = MlsCompetitorApi
export type CfbCompetitionApi = MlsCompetitionApi
export type CfbEventApi = MlsEventApi
export type CfbScheduleApi = MlsScheduleApi

// PWHL uses the HockeyTech API (lscluster.hockeytech.com)
export interface PwhlGameApi {
	ID: string
	Date: string
	GameDateISO8601: string
	TimeTbd: string // '1' until the start time is set
	SeasonID: string
	HomeID: string
	HomeCode: string
	HomeCity: string
	HomeNickname: string
	HomeLongName: string
	VisitorID: string
	VisitorCode: string
	VisitorCity: string
	VisitorNickname: string
	VisitorLongName: string
	GameStatusString: string
}

export interface PwhlScheduleApi {
	SiteKit: {
		Scorebar: PwhlGameApi[]
	}
}

// FIFA World Cup API (api.fifa.com/api/v3/calendar/matches)
export interface WorldCupTeamApi {
	IdTeam: string | null
	IdCountry: string | null
	Abbreviation: string | null
	ShortClubName: string | null
	TeamName: Array<{ Locale: string; Description: string }>
	PictureUrl: string | null
}

export interface WorldCupStadiumApi {
	IdStadium: string
	Name: Array<{ Locale: string; Description: string }>
	CityName: Array<{ Locale: string; Description: string }>
	IdCountry: string | null
}

export interface WorldCupMatchApi {
	IdMatch: string
	IdCompetition: string
	IdSeason: string
	IdStage: string
	IdGroup: string | null
	Date: string
	LocalDate: string | null
	Home: WorldCupTeamApi | null
	Away: WorldCupTeamApi | null
	StageName: Array<{ Locale: string; Description: string }>
	GroupName: Array<{ Locale: string; Description: string }>
	Stadium: WorldCupStadiumApi | null
	PlaceHolderA: string | null
	PlaceHolderB: string | null
	MatchNumber: number
	MatchStatus: number
}

export interface WorldCupScheduleApi {
	Results: WorldCupMatchApi[]
}

// Women's World Cup uses the same FIFA API format as the men's World Cup
export type WwcTeamApi = WorldCupTeamApi
export type WwcMatchApi = WorldCupMatchApi
export type WwcScheduleApi = WorldCupScheduleApi
