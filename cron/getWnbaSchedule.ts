import wnbaColors from '../wnba_colors.json'
import {
	assertKnownTeams,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

// Serves one season at a time, and moves to the next once it's published.
const WNBA_SCHEDULE_URL =
	'https://cdn.wnba.com/static/json/staticData/scheduleLeagueV2.json'

interface WnbaGame {
	gameId: string
	gameDateTimeUTC: string
	homeTeam: { teamTricode: string | null }
	awayTeam: { teamTricode: string | null }
}

interface WnbaSchedule {
	leagueSchedule: { gameDates: { games: WnbaGame[] }[] }
}

const getGames = ({ leagueSchedule }: WnbaSchedule) =>
	leagueSchedule.gameDates.flatMap((gameDate) => gameDate.games)

// The game type is the ID's third digit: 1 is preseason and 3 is All-Star, the
// only games with teams from outside the league. A game with no tricodes
// doesn't have its teams yet.
const isLeagueGame = ({ gameId, homeTeam, awayTeam }: WnbaGame) =>
	!['1', '3'].includes(gameId[2]) &&
	homeTeam.teamTricode &&
	awayTeam.teamTricode

runScheduleFetch('wnba', async () => {
	// cdn.wnba.com is behind Akamai, which returns 403 without a Referer.
	const response = await fetch(WNBA_SCHEDULE_URL, {
		headers: { Referer: 'https://www.wnba.com/' },
	})
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status}`)
	}

	const schedule: WnbaSchedule = await response.json()
	for (const gameDate of schedule.leagueSchedule.gameDates) {
		gameDate.games = gameDate.games.filter(isLeagueGame)
	}

	await saveSchedule('wnba', schedule, (saved) =>
		getGames(saved).map((game) => game.gameDateTimeUTC)
	)

	// Games against a team we don't list are saved too. Without them, its
	// opponents would count down to the wrong game.
	assertKnownTeams(
		getGames(schedule).flatMap((game) => [
			game.homeTeam.teamTricode!,
			game.awayTeam.teamTricode!,
		]),
		wnbaColors.map((team) => team.abbreviation)
	)
})
