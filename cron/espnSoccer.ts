import { keepCurrentSeasons } from './saveSchedule'

interface EspnCompetitor {
	homeAway: string
	team: { abbreviation: string; displayName: string; isActive: boolean }
}

export interface EspnEvent {
	date: string
	season: { year: number; slug: string }
	competitions: { competitors: EspnCompetitor[] }[]
}

export interface EspnSchedule {
	events: EspnEvent[]
}

export const getEventTeams = (event: EspnEvent) =>
	event.competitions[0].competitors.map(({ team }) => team.abbreviation)

// Leaves out All-Star games, which ESPN files under the regular season, so only
// the team names tell. Also leaves out games whose teams aren't decided yet:
// ESPN fills those spots with inactive "TBD" teams.
const isLeagueGame = (event: EspnEvent) =>
	event.competitions[0].competitors.every(
		({ team }) => team.isActive && !team.displayName.includes('All-Stars')
	)

/**
 * Fetches a soccer league's current season, plus the next one if it's out.
 * ESPN rejects date ranges, so this asks for whole years. Last year covers
 * seasons that run over New Year.
 */
export async function fetchEspnSoccerSchedule(
	espnLeague: string
): Promise<EspnSchedule> {
	const now = new Date()
	const year = now.getUTCFullYear()

	const schedules: EspnSchedule[] = await Promise.all(
		[year - 1, year, year + 1].map(async (dates) => {
			const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${espnLeague}/scoreboard?limit=1000&dates=${dates}`
			console.log(`Fetching ${url}...`)
			const response = await fetch(url)
			if (!response.ok) {
				throw new Error(`HTTP ${response.status} from ${url}`)
			}
			return response.json()
		})
	)

	return {
		...schedules[1],
		events: keepCurrentSeasons(
			schedules.flatMap((schedule) => schedule.events).filter(isLeagueGame),
			(event) => event.date,
			(event) => event.season.year,
			now
		),
	}
}
