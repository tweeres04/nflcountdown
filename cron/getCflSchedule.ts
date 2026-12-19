import cflColors from '../cfl_colors.json'
import {
	assertKnownTeams,
	keepCurrentSeasons,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

// What cfl.ca/schedule loads. The league's scoreboard feed (rounds.json) has the
// same games, but it was still on the old season weeks after the next one was
// published here.
const API_URL = 'https://cfl.ca/api/v1/content'

interface CflSeason {
	ID: number
	year: number
}

interface CflTeam {
	ID: number
	name: string
	region_label: string
	abbreviation: string
	genius: { id: number } // The team's ID in the scoreboard feed
}

interface CflFixture {
	ID: number
	kind: string // 'preseason' | 'regularSeason' | 'postSeason' | 'greyCup'
	start_at: string
	// Null until a playoff matchup is set
	home_team_id: number | null
	away_team_id: number | null
}

async function fetchCfl<T>(endpoint: string): Promise<T> {
	const response = await fetch(`${API_URL}/${endpoint}`)
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status} for ${endpoint}`)
	}
	return response.json()
}

runScheduleFetch('cfl', async () => {
	const [schedulePages, teamPages] = await Promise.all([
		fetchCfl<{ items: { enrichedData: { seasons: CflSeason[] } }[] }>(
			'types/pageSchedule'
		),
		fetchCfl<{ items: { fields: { pimsEntry: { data: CflTeam } } }[] }>(
			'types/team'
		),
	])

	const squads = new Map(
		teamPages.items.map(({ fields }) => {
			const { ID, name, region_label, abbreviation, genius } =
				fields.pimsEntry.data
			return [
				ID,
				{
					id: genius.id,
					name: `${region_label} ${name}`,
					shortName: abbreviation,
				},
			]
		})
	)

	// The list goes back years. The next season comes out after the Grey Cup, so
	// the newest two always include the current one.
	const newestSeasons = schedulePages.items[0].enrichedData.seasons
		.sort((a, b) => a.year - b.year)
		.slice(-2)
	const games = await Promise.all(
		newestSeasons.map(async ({ ID, year }) => {
			const { fixtures } = await fetchCfl<{ fixtures: CflFixture[] }>(
				`data/schedule?seasonId=${ID}`
			)
			return fixtures
				.filter(
					(fixture) =>
						fixture.kind !== 'preseason' &&
						fixture.home_team_id &&
						fixture.away_team_id
				)
				.map((fixture) => ({
					year,
					type: fixture.kind === 'regularSeason' ? 'REG' : 'POST',
					id: fixture.ID,
					date: fixture.start_at,
					homeSquad: squads.get(fixture.home_team_id!)!,
					awaySquad: squads.get(fixture.away_team_id!)!,
				}))
		})
	)

	const currentGames = keepCurrentSeasons(
		games.flat(),
		(game) => game.date,
		(game) => game.year,
		new Date()
	).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))

	await saveSchedule(
		'cfl',
		{
			// The app counts down to the first upcoming game in file order
			rounds: newestSeasons.flatMap(({ year }) =>
				['REG', 'POST'].map((type) => ({
					type,
					tournaments: currentGames.filter(
						(game) => game.year === year && game.type === type
					),
				}))
			),
		},
		({ rounds }) =>
			rounds.flatMap((round) => round.tournaments.map((game) => game.date))
	)
	assertKnownTeams(
		currentGames.flatMap((game) => [
			game.homeSquad.shortName,
			game.awaySquad.shortName,
		]),
		cflColors.map((team) => team.abbreviation)
	)
})
