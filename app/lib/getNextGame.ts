import { addHours, isFuture } from 'date-fns'
import { gameDurationHours } from './schema-helpers'
import { Game } from './types'

/**
 * The game a team page counts down to: the first one that isn't over. When the
 * only games left don't have a time yet (the NFL sets its last weeks late),
 * it's the first of those.
 */
export function getNextGame(games: Game[], LEAGUE: string): Game | undefined {
	return (
		games.find(
			(g) => g.time && isFuture(addHours(g.time, gameDurationHours(LEAGUE)))
		) ?? games.find((g) => !g.time)
	)
}
