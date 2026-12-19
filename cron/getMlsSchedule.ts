import mlsColors from '../mls_colors.json'
import { fetchEspnSoccerSchedule, getEventTeams } from './espnSoccer'
import {
	assertKnownTeams,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

runScheduleFetch('mls', async () => {
	const schedule = await fetchEspnSoccerSchedule('usa.1')

	await saveSchedule('mls', schedule, ({ events }) =>
		events.map((event) => event.date)
	)

	assertKnownTeams(
		schedule.events.flatMap(getEventTeams),
		mlsColors.map((team) => team.abbreviation)
	)
})
