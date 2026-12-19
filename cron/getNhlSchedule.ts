import nhlColors from '../nhl_colors.json'
import {
	assertKnownTeams,
	keepCurrentSeasons,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

const NHL_API_BASE = 'https://api-web.nhle.com/v1'
const PRESEASON = 1
const REGULAR_SEASON = 2

const nhlTeamAbbreviations = nhlColors.map((team) => team.abbreviation)

interface NhlGame {
	id: number
	season: number // 20262027
	gameType: number // 1=preseason, 2=regular, 3=playoffs
	startTimeUTC: string
	homeTeam: { abbrev: string }
	awayTeam: { abbrev: string }
}

interface TeamScheduleResponse {
	currentSeason: number
	nextSeason?: number // Only there once the next season has games
	games: NhlGame[]
}

async function fetchTeamSchedule(
	teamAbbrev: string,
	season: number | 'now'
): Promise<TeamScheduleResponse> {
	const url = `${NHL_API_BASE}/club-schedule-season/${teamAbbrev}/${season}`
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`${url} responded with ${response.status}`)
	}
	return response.json()
}

async function fetchSeason(season: number): Promise<NhlGame[]> {
	console.log(`Fetching the ${season} NHL schedule for all teams...`)
	// Both teams list the same game, so key by ID
	const games = new Map<number, NhlGame>()

	// Fetch in small batches with a pause between, or the API rate limits us
	const batchSize = 2
	for (let i = 0; i < nhlTeamAbbreviations.length; i += batchSize) {
		if (i > 0) await new Promise((resolve) => setTimeout(resolve, 1000))

		const schedules = await Promise.all(
			nhlTeamAbbreviations
				.slice(i, i + batchSize)
				.map((teamAbbrev) => fetchTeamSchedule(teamAbbrev, season))
		)
		for (const game of schedules.flatMap((schedule) => schedule.games)) {
			if (game.gameType !== PRESEASON) games.set(game.id, game)
		}
	}

	return [...games.values()]
}

runScheduleFetch('nhl', async () => {
	const now = new Date()

	// We don't know when /now moves on to a new season, and a new season can
	// start out empty or preseason only. So start from the newest one, and get
	// the one before it too unless the newest is already under way.
	const { currentSeason, nextSeason } = await fetchTeamSchedule(
		nhlTeamAbbreviations[0],
		'now'
	)
	const newestSeason = nextSeason ?? currentSeason
	const games = await fetchSeason(newestSeason)
	if (!games.some((game) => new Date(game.startTimeUTC) < now)) {
		games.push(...(await fetchSeason(newestSeason - 10001))) // 20262027 -> 20252026
	}

	const currentGames = keepCurrentSeasons(
		games,
		(game) => game.startTimeUTC,
		(game) => game.season,
		now
	).sort(
		(a, b) =>
			new Date(a.startTimeUTC).getTime() - new Date(b.startTimeUTC).getTime()
	)

	await saveSchedule('nhl', { games: currentGames }, (schedule) =>
		schedule.games.map((game) => game.startTimeUTC)
	)

	assertKnownTeams(
		currentGames
			.filter((game) => game.gameType === REGULAR_SEASON)
			.flatMap((game) => [game.homeTeam.abbrev, game.awayTeam.abbrev]),
		nhlTeamAbbreviations
	)
})
