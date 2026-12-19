import wwcColors from '../wwc_colors.json'
import { fetchFifaSchedule, getFifaTeams } from './fifa'
import {
	assertKnownTeams,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

const WOMENS_WORLD_CUP = '103'

runScheduleFetch('wwc', async () => {
	const schedule = await fetchFifaSchedule(WOMENS_WORLD_CUP)

	await saveSchedule('wwc', schedule, ({ Results }) =>
		Results.map((match) => match.Date)
	)
	assertKnownTeams(
		getFifaTeams(schedule),
		wwcColors.map((team) => team.abbreviation)
	)
})
