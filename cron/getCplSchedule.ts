import cplColors from '../cpl_colors.json'
import {
	assertKnownTeams,
	keepCurrentSeasons,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

const API_URL = 'https://api-sdp.cplsoccer.com/v1/cpl/football'
const COMPETITION_ID =
	'cpl::Football_Competition::85e0d583bc894bb592558598d36c1328'

interface CplSeason {
	seasonId: string
	seasonName: string // The year, like "2026"
}

interface CplTeam {
	acronymName: string
	isTeamFake: boolean
}

interface CplMatch {
	seasonId: string
	matchDateUtc: string | null
	home: CplTeam
	away: CplTeam
}

interface CplSchedule {
	matches: CplMatch[]
}

async function fetchCpl<T>(endpoint: string): Promise<T> {
	const response = await fetch(`${API_URL}/${endpoint}`)
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status} for ${endpoint}`)
	}
	return response.json()
}

// Playoff spots can be undecided. The app needs two real teams.
const hasTeams = ({ home, away }: CplMatch) =>
	[home, away].every((team) => team?.acronymName && !team.isTeamFake)

runScheduleFetch('cpl', async () => {
	const now = new Date()
	const { seasons } = await fetchCpl<{ seasons: CplSeason[] }>(
		`competitions/${COMPETITION_ID}/seasons`
	)
	const years = new Map(
		seasons.map((season) => [season.seasonId, parseInt(season.seasonName)])
	)
	const newestFirst = [...years.keys()].sort(
		(a, b) => years.get(b)! - years.get(a)!
	)

	// A new season can be published while the last one is still being played, so
	// go back until we reach one that has kicked off.
	const schedules: CplSchedule[] = []
	for (const seasonId of newestFirst) {
		// Until a season is loaded it has no teams, and asking for its matches is
		// an HTTP 500 instead of an empty list.
		const { teams } = await fetchCpl<{ teams: CplTeam[] }>(
			`seasons/${seasonId}/teams`
		)
		if (teams.length === 0) continue

		const schedule = await fetchCpl<CplSchedule>(`seasons/${seasonId}/matches`)
		schedule.matches = schedule.matches.filter(hasTeams)
		schedules.unshift(schedule) // The app expects games in date order
		if (
			schedule.matches.some(
				({ matchDateUtc }) => matchDateUtc && new Date(matchDateUtc) < now
			)
		) {
			break
		}
	}

	const matches = keepCurrentSeasons(
		schedules.flatMap((schedule) => schedule.matches),
		(match) => match.matchDateUtc,
		(match) => years.get(match.seasonId)!,
		now
	)
	const seasonYears = Object.fromEntries(
		matches.map((match) => [match.seasonId, years.get(match.seasonId)])
	)

	await saveSchedule(
		'cpl',
		{ ...schedules.at(-1), matches, seasonYears },
		(schedule) => schedule.matches.map((match) => match.matchDateUtc)
	)

	// Games against a team we don't list are saved too. Without them, its
	// opponents would count down to the wrong game.
	assertKnownTeams(
		matches.flatMap(({ home, away }) => [home.acronymName, away.acronymName]),
		cplColors.map((team) => team.abbreviation)
	)
})
