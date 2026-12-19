import nbaColors from '../nba_colors.json'
import {
	assertKnownTeams,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

interface NbaGame {
	gameId: string
	gameDateTimeUTC: string
	homeTeam: { teamTricode: string }
	awayTeam: { teamTricode: string }
}

interface NbaSchedule {
	leagueSchedule: { gameDates: { games: NbaGame[] }[] }
}

// Only ever has one season. The next one replaces it around mid-August.
const NBA_SCHEDULE_URL =
	'https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json'

const getGames = ({ leagueSchedule }: NbaSchedule) =>
	leagueSchedule.gameDates.flatMap((gameDate) => gameDate.games)

// The game type is the ID's third digit: 1 is preseason and 3 is All-Star, the
// only games with teams from outside the league. Don't go by the "Preseason"
// label, which some years is missing at first. A game with blank tricodes
// doesn't have its teams yet.
const isLeagueGame = ({ gameId, homeTeam, awayTeam }: NbaGame) =>
	!['1', '3'].includes(gameId[2]) &&
	homeTeam.teamTricode &&
	awayTeam.teamTricode

runScheduleFetch('nba', async () => {
	// cdn.nba.com is behind Akamai, which returns 403 without a Referer.
	const response = await fetch(NBA_SCHEDULE_URL, {
		headers: { Referer: 'https://www.nba.com/' },
	})
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status}`)
	}

	const schedule: NbaSchedule = await response.json()
	for (const gameDate of schedule.leagueSchedule.gameDates) {
		gameDate.games = gameDate.games.filter(isLeagueGame)
	}

	await saveSchedule('nba', schedule, (saved) =>
		getGames(saved).map((game) => game.gameDateTimeUTC)
	)

	// Games against a team we don't list are saved too. Without them, its
	// opponents would count down to the wrong game.
	assertKnownTeams(
		getGames(schedule).flatMap((game) => [
			game.homeTeam.teamTricode,
			game.awayTeam.teamTricode,
		]),
		nbaColors.map((team) => team.abbreviation)
	)
})
