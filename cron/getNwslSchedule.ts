import nwslColors from '../nwsl_colors.json'
import { fetchEspnSoccerSchedule, getEventTeams } from './espnSoccer'
import {
	assertKnownTeams,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

runScheduleFetch('nwsl', async () => {
	// Only has the regular season and playoffs. The Challenge Cup is a separate
	// ESPN league.
	const schedule = await fetchEspnSoccerSchedule('usa.nwsl')

	await saveSchedule('nwsl', schedule, (saved) =>
		saved.events.map((event) => event.date)
	)

	assertKnownTeams(
		schedule.events.flatMap(getEventTeams),
		nwslColors.map((team) => team.abbreviation)
	)
})
