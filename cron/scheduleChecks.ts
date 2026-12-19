import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { addMonths, differenceInDays, isFuture } from 'date-fns'
import { getNextGame } from '../app/lib/getNextGame'
import { getTeamAndGames } from '../app/lib/getTeamAndGames'
import { getTeams } from '../app/lib/getTeams'
import { teamLogo } from '../app/lib/leagues'

const publicDir = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	'../public'
)

interface CheckedGame {
	time: string | null
	/** Year the season started. Left out when the feed doesn't say. */
	seasonYear?: number
	isPlayoff?: boolean
}

interface LeagueCheck {
	script: string
	teamCount: number
	/** Regular season games in a full schedule, less a few for cancellations. */
	minGames: number
	/** First month (1-12) a season's games can be in. */
	seasonStartMonth: number
	/**
	 * Every league needs an upcoming game, except one that hasn't published its
	 * next schedule yet. Confirm that with the league, then set the date we
	 * should stop accepting it.
	 */
	awaitingScheduleUntil?: string
	// Method syntax, so each league can describe its own file's shape
	getGames(schedule: unknown): CheckedGame[]
}

interface EspnSchedule {
	events: { date: string; season: { year: number; slug: string } }[]
}

interface NbaSchedule {
	leagueSchedule: {
		seasonYear: string
		gameDates: {
			games: { gameDateTimeUTC: string; gameLabel: string; gameId: string }[]
		}[]
	}
}

// For feeds whose season IDs don't say the year, the fetcher saves what each
// ID means alongside the games.
interface SeasonYears {
	seasonYears: Record<string, number>
}

interface FifaSchedule extends SeasonYears {
	Results: { Date: string; IdSeason: string }[]
}

const getEspnGames = ({ events }: EspnSchedule) =>
	events.map((event) => ({
		time: event.date,
		seasonYear: event.season.year,
		isPlayoff: !/regular-season|sprint-season/.test(event.season.slug),
	}))

// Both leagues put the game type in the ID's third digit: 1 is preseason, 2 is
// the regular season and 4 is the playoffs.
const getNbaGames = ({ leagueSchedule }: NbaSchedule) =>
	leagueSchedule.gameDates
		.flatMap((gameDate) => gameDate.games)
		.map((game) => ({
			time: game.gameDateTimeUTC,
			seasonYear: parseInt(leagueSchedule.seasonYear),
			isPlayoff: game.gameId[2] === '4',
		}))

const getFifaGames = ({ Results, seasonYears }: FifaSchedule) =>
	Results.map((match) => ({
		time: match.Date,
		seasonYear: seasonYears[match.IdSeason] ?? NaN,
	}))

export const LEAGUE_CHECKS: Record<string, LeagueCheck> = {
	nba: {
		script: 'getNbaSchedule.ts',
		teamCount: 30,
		minGames: 1200,
		seasonStartMonth: 9,
		getGames: getNbaGames,
	},
	wnba: {
		script: 'getWnbaSchedule.ts',
		teamCount: 15,
		minGames: 320,
		seasonStartMonth: 1,
		getGames: getNbaGames,
	},
	nfl: {
		script: 'getNflSchedule.ts',
		teamCount: 32,
		minGames: 270,
		seasonStartMonth: 8,
		getGames: ({
			games,
		}: {
			games: { time: string; season: number; seasonType: string }[]
		}) =>
			games.map((game) => ({
				time: game.time,
				seasonYear: game.season,
				isPlayoff: game.seasonType === 'POST',
			})),
	},
	mlb: {
		script: 'getMlbSchedule.ts',
		teamCount: 30,
		minGames: 2400,
		seasonStartMonth: 1,
		getGames: ({
			dates,
		}: {
			dates: {
				games: { gameDate: string; season: string; gameType: string }[]
			}[]
		}) =>
			dates
				.flatMap((date) => date.games)
				.map((game) => ({
					time: game.gameDate,
					seasonYear: Number(game.season),
					isPlayoff: game.gameType !== 'R',
				})),
	},
	nhl: {
		script: 'getNhlSchedule.ts',
		teamCount: 32,
		minGames: 1300,
		seasonStartMonth: 9,
		getGames: ({
			games,
		}: {
			games: { startTimeUTC: string; season: number; gameType: number }[]
		}) =>
			games.map((game) => ({
				time: game.startTimeUTC,
				seasonYear: Math.floor(game.season / 10000), // 20262027
				isPlayoff: game.gameType === 3,
			})),
	},
	cpl: {
		script: 'getCplSchedule.ts',
		teamCount: 8,
		minGames: 100,
		seasonStartMonth: 1,
		awaitingScheduleUntil: '2027-03-01',
		getGames: ({
			matches,
			seasonYears,
		}: SeasonYears & {
			matches: { matchDateUtc: string; seasonId: string }[]
		}) =>
			matches.map((match) => ({
				time: match.matchDateUtc,
				seasonYear: seasonYears[match.seasonId] ?? NaN,
			})),
	},
	cfl: {
		script: 'getCflSchedule.ts',
		teamCount: 9,
		minGames: 80,
		seasonStartMonth: 1,
		getGames: ({
			rounds,
		}: {
			rounds: { type: string; tournaments: { date: string; year: number }[] }[]
		}) =>
			rounds.flatMap((round) =>
				round.tournaments.map((game) => ({
					time: game.date,
					seasonYear: game.year,
					isPlayoff: round.type === 'POST',
				}))
			),
	},
	nsl: {
		script: 'getNslSchedule.ts',
		teamCount: 6,
		minGames: 70,
		seasonStartMonth: 1,
		awaitingScheduleUntil: '2027-03-15',
		getGames: getEspnGames,
	},
	cebl: {
		script: 'getCeblSchedule.ts',
		teamCount: 11,
		minGames: 115,
		seasonStartMonth: 1,
		getGames: ({
			season,
			games,
		}: {
			season: number
			games: { start_time_utc: string; competition: string }[]
		}) =>
			games.map((game) => ({
				time: game.start_time_utc,
				seasonYear: season ?? NaN,
				isPlayoff: game.competition !== 'REGULAR',
			})),
	},
	mls: {
		script: 'getMlsSchedule.ts',
		teamCount: 30,
		minGames: 205,
		seasonStartMonth: 1,
		getGames: getEspnGames,
	},
	nwsl: {
		script: 'getNwslSchedule.ts',
		teamCount: 16,
		minGames: 235,
		seasonStartMonth: 1,
		getGames: getEspnGames,
	},
	pwhl: {
		script: 'getPwhlSchedule.ts',
		teamCount: 12,
		minGames: 175,
		seasonStartMonth: 9,
		getGames: ({
			SiteKit,
			seasonYears,
		}: SeasonYears & {
			SiteKit: { Scorebar: { GameDateISO8601: string; SeasonID: string }[] }
		}) =>
			SiteKit.Scorebar.map((game) => ({
				time: game.GameDateISO8601,
				seasonYear: seasonYears[game.SeasonID] ?? NaN,
			})),
	},
	cfb: {
		script: 'getCfbSchedule.ts',
		teamCount: 68,
		minGames: 470,
		seasonStartMonth: 8,
		getGames: getEspnGames,
	},
	worldcup: {
		script: 'getWorldCupSchedule.ts',
		teamCount: 48,
		minGames: 104,
		seasonStartMonth: 1,
		awaitingScheduleUntil: '2030-01-01',
		getGames: getFifaGames,
	},
	wwc: {
		script: 'getWwcSchedule.ts',
		teamCount: 29, // 32 once the last qualifiers are known
		minGames: 64,
		seasonStartMonth: 1,
		getGames: getFifaGames,
	},
}

// Teams finish the regular season on different days, so near the end it's fine
// for some to have nothing left.
const SEASON_WIND_DOWN_DAYS = 10

/**
 * Checks data/<league>_schedule.json in the current folder the way the site
 * reads it. Returns what's wrong, in plain words, or an empty list.
 */
export async function findScheduleProblems(league: string): Promise<string[]> {
	const check = LEAGUE_CHECKS[league]
	const raw = await readFile(`data/${league}_schedule.json`, 'utf8')
	const games = check.getGames(JSON.parse(raw))
	if (games.length === 0) return ['No games at all']

	const problems: string[] = []
	if (games.length < check.minGames) {
		problems.push(
			`Only ${games.length} games, expected at least ${check.minGames}`
		)
	}

	const outOfSeason = games.filter(({ time, seasonYear }) => {
		if (!time || seasonYear === undefined) return false
		if (Number.isNaN(seasonYear)) return true
		const start = new Date(Date.UTC(seasonYear, check.seasonStartMonth - 1, 1))
		return new Date(time) < start || new Date(time) >= addMonths(start, 12)
	})
	if (outOfSeason.length > 0) {
		problems.push(`${outOfSeason.length} games have dates outside their season`)
	}

	const teams = await getTeams(league)
	if (teams.length !== check.teamCount) {
		problems.push(`${teams.length} teams, expected ${check.teamCount}`)
	}
	const teamsWithoutLogo = teams
		.map((team) => team.abbreviation)
		.filter(
			(abbreviation) =>
				!existsSync(
					path.join(
						publicDir,
						teamLogo(league.toUpperCase(), abbreviation.toLowerCase())
					)
				)
		)
	if (teamsWithoutLogo.length > 0) {
		problems.push(`Unknown teams, or no logo: ${teamsWithoutLogo.join(', ')}`)
	}

	const lastGame = (candidates: CheckedGame[]) =>
		new Date(
			Math.max(
				...candidates.map(({ time }) => (time ? new Date(time).getTime() : 0))
			)
		)

	if (!isFuture(lastGame(games))) {
		const lastGameDate = lastGame(games).toISOString().slice(0, 10)
		if (
			!check.awaitingScheduleUntil ||
			!isFuture(check.awaitingScheduleUntil)
		) {
			problems.push(`No upcoming games, the last one was ${lastGameDate}`)
		} else if (
			league !== 'worldcup' &&
			!isFuture(addMonths(lastGame(games), 11))
		) {
			problems.push(`A season out of date, the last game was ${lastGameDate}`)
		}
		return problems
	}

	// Once only playoff games are left, teams that are out have no next game.
	const regularSeasonDaysLeft = differenceInDays(
		lastGame(games.filter((game) => !game.isPlayoff)),
		new Date()
	)
	if (regularSeasonDaysLeft > SEASON_WIND_DOWN_DAYS) {
		const teamsWithNextGame = await Promise.all(
			teams.map(async (team) => {
				// Same rule as the team page
				const { games } = await getTeamAndGames(league, team.abbreviation)
				return getNextGame(games, league.toUpperCase())
			})
		)
		const stuckTeams = teams.filter((_, index) => !teamsWithNextGame[index])
		if (stuckTeams.length > 0) {
			problems.push(
				`"No upcoming games" on: ${stuckTeams
					.map((team) => team.abbreviation)
					.join(', ')}`
			)
		}
	}

	return problems
}
