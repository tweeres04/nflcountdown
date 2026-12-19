import cfbColors from '../cfb_colors.json'
import { getEventTeams, type EspnEvent } from './espnSoccer'
import {
	keepCurrentSeasons,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

// Group 80 is the FBS, college football's top division
const SCOREBOARD_URL =
	'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?groups=80'
const REGULAR_SEASON = '2'
const POSTSEASON = '3'

// We only have pages for the Power 4 and Notre Dame
const listedTeams = cfbColors.map((team) => team.abbreviation)

interface CfbEvent extends EspnEvent {
	id: string
}

interface CfbScoreboard {
	leagues: {
		season: { year: number }
		calendar: { value: string; entries: { value: string }[] }[]
	}[]
	events: CfbEvent[]
}

async function fetchScoreboard(params: string): Promise<CfbScoreboard> {
	const url = `${SCOREBOARD_URL}&${params}`
	console.log(`Fetching ${url}...`)
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`HTTP ${response.status} from ${url}`)
	}
	return response.json()
}

async function fetchSeason(year: number): Promise<CfbEvent[]> {
	// The calendar is the requested season's, and empty until it's published.
	// Always ask for a week, or ESPN adds games from other seasons.
	const { leagues } = await fetchScoreboard(
		`dates=${year}&seasontype=${REGULAR_SEASON}&week=1&limit=1`
	)
	const weeks = leagues[0].calendar
		.filter(({ value }) => [REGULAR_SEASON, POSTSEASON].includes(value))
		.flatMap(({ value, entries }) =>
			entries.map(
				(week) =>
					`dates=${year}&seasontype=${value}&week=${week.value}&limit=500`
			)
		)

	// Playoff games are in both postseason "weeks" (Bowls and CFP), so key by ID
	const events = new Map<string, CfbEvent>()
	const batchSize = 4
	for (let i = 0; i < weeks.length; i += batchSize) {
		const scoreboards = await Promise.all(
			weeks.slice(i, i + batchSize).map(fetchScoreboard)
		)
		for (const event of scoreboards.flatMap(({ events }) => events)) {
			if (getEventTeams(event).some((team) => listedTeams.includes(team))) {
				events.set(event.id, event)
			}
		}
	}

	return [...events.values()]
}

runScheduleFetch('cfb', async () => {
	const scoreboard = await fetchScoreboard('limit=1')
	const { year } = scoreboard.leagues[0].season

	const games = [...(await fetchSeason(year)), ...(await fetchSeason(year + 1))]
	// ESPN starts a new season year in February, before its schedule is out
	if (games.length === 0) games.push(...(await fetchSeason(year - 1)))

	const events = keepCurrentSeasons(
		games,
		(event) => event.date,
		(event) => event.season.year,
		new Date()
	).sort((a, b) => a.date.localeCompare(b.date)) // The site takes the first upcoming game
	await saveSchedule('cfb', { ...scoreboard, events }, (schedule) =>
		schedule.events.map((event) => event.date)
	)

	// Most of the feed's teams are unlisted on purpose, so assertKnownTeams can't
	// help. But if ESPN renames a listed team, all its games drop out above.
	const regularSeason = events.filter(
		(event) => event.season.slug === 'regular-season'
	)
	const teamsWithGames = new Set(regularSeason.flatMap(getEventTeams))
	const missingTeams = listedTeams.filter((team) => !teamsWithGames.has(team))
	if (regularSeason.length > 0 && missingTeams.length > 0) {
		throw new Error(
			`Saved, but some teams have no games. Check if ESPN changed their abbreviations: ${missingTeams.join(
				', '
			)}`
		)
	}
})
