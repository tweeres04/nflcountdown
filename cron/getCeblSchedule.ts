import ceblColors from '../cebl_colors.json'
import {
	assertKnownTeams,
	isUpcoming,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

const CEBL_API_BASE = 'https://api.data.cebl.ca'
// Public client key baked into the CEBL stats hub's JS bundle
// (cebl-stats-hub.web.app) — same situation as the PWHL HockeyTech key.
// If fetches start returning 401, re-extract it from the stats hub bundle.
const CEBL_API_KEY = '800chyzv2hvur3z0ogh39cve2zok0c'

interface CeblTeam {
	id: number
	name_en: string
}

interface CeblGame {
	start_time_utc: string
	status: string // The feed spells cancelled games 'CANELLED'
	home_team_id: number
	away_team_id: number
}

interface CeblSchedule {
	season: number
	games: CeblGame[]
}

async function fetchJson<T>(pathname: string): Promise<T> {
	const response = await fetch(`${CEBL_API_BASE}${pathname}`, {
		headers: { 'X-Api-Key': CEBL_API_KEY },
	})
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status} for ${pathname}`)
	}
	return response.json()
}

runScheduleFetch('cebl', async () => {
	const seasons = await fetchJson<{ year: number }[]>('/seasons/')
	const teams = await fetchJson<CeblTeam[]>('/teams/')

	// Lists every club there's ever been, but not All-Star sides. Their game is
	// marked as regular season, so this is the only way to tell.
	const teamNames = new Map(
		teams.map((team) => [team.id, `${team.name_en} (team id ${team.id})`])
	)

	// Work back from the newest season to one that's over. We want the season
	// that's under way, or else the next one, or else the last one. A season can
	// be listed, and even marked active, before it has any games.
	let schedule: CeblSchedule | undefined
	for (const { year } of seasons.sort((a, b) => b.year - a.year)) {
		const seasonGames = await fetchJson<CeblGame[]>(`/games/${year}/`)
		const games = seasonGames.filter(
			(game) =>
				teamNames.has(game.home_team_id) &&
				teamNames.has(game.away_team_id) &&
				!game.status.startsWith('CAN')
		)
		if (games.length === 0) continue

		const isOver = !games.some((game) =>
			isUpcoming(game.start_time_utc, new Date())
		)
		if (!schedule || !isOver) schedule = { season: year, games }
		if (isOver) break
	}
	if (!schedule) throw new Error('No season has any games')

	await saveSchedule('cebl', schedule, (saved) =>
		saved.games.map((game) => game.start_time_utc)
	)
	assertKnownTeams(
		schedule.games.flatMap((game) => [
			teamNames.get(game.home_team_id)!,
			teamNames.get(game.away_team_id)!,
		]),
		ceblColors.map((team) => teamNames.get(team.teamId)!)
	)
})
