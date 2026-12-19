import nslColors from '../nsl_colors.json'
import { fetchEspnSoccerSchedule, getEventTeams } from './espnSoccer'
import {
	assertKnownTeams,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

runScheduleFetch('nsl', async () => {
	const schedule = await fetchEspnSoccerSchedule('can.w.nsl')

	await saveSchedule('nsl', schedule, ({ events }) =>
		events.map((event) => event.date)
	)

	assertKnownTeams(
		schedule.events.flatMap(getEventTeams),
		nslColors.map((team) => team.abbreviation)
	)
})
