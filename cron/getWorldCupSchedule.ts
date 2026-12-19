import worldCupColors from '../worldcup_colors.json'
import { fetchFifaSchedule, getFifaTeams } from './fifa'
import {
	assertKnownTeams,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

const MENS_WORLD_CUP = '17'

runScheduleFetch('worldcup', async () => {
	const schedule = await fetchFifaSchedule(MENS_WORLD_CUP)

	await saveSchedule('worldcup', schedule, ({ Results }) =>
		Results.map((match) => match.Date)
	)
	assertKnownTeams(
		getFifaTeams(schedule),
		worldCupColors.map((team) => team.abbreviation)
	)
})
