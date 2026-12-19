const API_URL = 'https://api.fifa.com/api/v3'

interface FifaTournament {
	IdSeason: string
	StartDate: string
}

interface FifaTeam {
	IdTeam: string | null
	Abbreviation: string | null
}

interface FifaMatch {
	Date: string
	Home: FifaTeam | null
	Away: FifaTeam | null
}

export interface FifaSchedule {
	Results: FifaMatch[]
	seasonYears: Record<string, number>
}

async function fetchFifa<T>(pathAndParams: string): Promise<{ Results: T[] }> {
	const url = `${API_URL}/${pathAndParams}`
	console.log(`Fetching ${url}...`)
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`HTTP ${response.status} from ${url}`)
	}
	return response.json()
}

/**
 * Fetches the newest tournament that has matches. FIFA lists a tournament years
 * before its matches are out, and until then we keep the last one.
 */
export async function fetchFifaSchedule(
	idCompetition: string
): Promise<FifaSchedule> {
	const { Results: tournaments } = await fetchFifa<FifaTournament>(
		`seasons?idCompetition=${idCompetition}&language=en&count=50`
	)
	tournaments.sort((a, b) => Date.parse(b.StartDate) - Date.parse(a.StartDate))

	for (const { IdSeason, StartDate } of tournaments) {
		const schedule = await fetchFifa<FifaMatch>(
			`calendar/matches?language=en&count=500&idSeason=${IdSeason}`
		)
		if (schedule.Results.length > 0) {
			const year = new Date(StartDate).getUTCFullYear()
			return { ...schedule, seasonYears: { [IdSeason]: year } }
		}
	}

	throw new Error(
		`No matches in any tournament of competition ${idCompetition}`
	)
}

/** Every nation in the schedule. Leaves out spots nobody has qualified for yet. */
export const getFifaTeams = ({ Results }: FifaSchedule) =>
	Results.flatMap(({ Home, Away }) => [Home, Away]).flatMap((team) =>
		team?.IdTeam && team.Abbreviation ? [team.Abbreviation] : []
	)
