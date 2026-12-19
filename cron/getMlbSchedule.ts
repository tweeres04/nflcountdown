import mlbTeams from '../mlb_teams.json'
import {
	assertKnownTeams,
	keepCurrentSeasons,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

const MLB_SCHEDULE_URL = 'https://statsapi.mlb.com/api/v1/schedule'

interface MlbGame {
	gameDate: string
	gameType: string
	season: string
	status: { codedGameState: string }
	teams: {
		home: { team: { id: number } }
		away: { team: { id: number } }
	}
}

interface MlbSchedule {
	dates: { games: MlbGame[] }[]
}

const getGames = ({ dates }: MlbSchedule) => dates.flatMap((date) => date.games)

// A postponed game (D) stays listed on its old date as well as its new one, and
// a cancelled game (C) stays listed too. Either could pass for the next game.
const isCalledOff = (game: MlbGame) =>
	['D', 'C'].includes(game.status.codedGameState)

runScheduleFetch('mlb', async () => {
	const url = new URL(MLB_SCHEDULE_URL)
	url.searchParams.append('sportId', '1')
	// A season is named for the calendar year it's played in. Seasons that
	// aren't published yet just add no games.
	const year = new Date().getUTCFullYear()
	url.searchParams.append('season', String(year - 1))
	url.searchParams.append('season', String(year))
	url.searchParams.append('season', String(year + 1))
	url.searchParams.append('timeZone', 'UTC')
	url.searchParams.append('gameType', 'R')
	url.searchParams.append('gameType', 'F')
	url.searchParams.append('gameType', 'D')
	url.searchParams.append('gameType', 'L')
	url.searchParams.append('gameType', 'W')
	url.searchParams.append('language', 'en')
	url.searchParams.append('leagueId', '104')
	url.searchParams.append('leagueId', '103')
	url.searchParams.append('leagueId', '160')
	url.searchParams.append('leagueId', '590')
	url.searchParams.append('sortBy', 'gameDate,gameType')

	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status}`)
	}

	const schedule: MlbSchedule = await response.json()
	const games = keepCurrentSeasons(
		getGames(schedule).filter((game) => !isCalledOff(game)),
		(game) => game.gameDate,
		(game) => Number(game.season),
		new Date()
	)
	const keptGames = new Set(games)
	schedule.dates = schedule.dates
		.map((date) => ({
			...date,
			games: date.games.filter((game) => keptGames.has(game)),
		}))
		.filter((date) => date.games.length > 0)

	await saveSchedule('mlb', schedule, (saved) =>
		getGames(saved).map((game) => game.gameDate)
	)

	// Playoff games can have placeholders like "AL Wild Card #1" for teams, but
	// every real team plays in the regular season.
	assertKnownTeams(
		games
			.filter((game) => game.gameType === 'R')
			.flatMap(({ teams }) => [teams.home.team.id, teams.away.team.id])
			.map(String),
		mlbTeams.teams.map((team) => String(team.id))
	)
})
