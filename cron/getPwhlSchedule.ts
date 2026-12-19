import pwhlColors from '../pwhl_colors.json'
import {
	assertKnownTeams,
	keepCurrentSeasons,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

// HockeyTech API — powers thepwhl.com (key is publicly embedded in their page source)
const API_URL =
	'https://lscluster.hockeytech.com/feed/index.php?feed=modulekit&key=446521baf8c38984&client_code=pwhl&fmt=json&site_id=0&lang=en&league_id=1'

// The API only counts days that have games, and a season has about 110. Don't go
// back much further: past the limit, it's the newest games that get cut off.
const SCOREBAR_PARAMS =
	'view=scorebar&numberofdaysahead=365&numberofdaysback=200&limit=1000'

interface PwhlSeason {
	season_id: string
	career: string
	end_date: string
}

interface PwhlGame {
	SeasonID: string
	GameDateISO8601: string
	HomeCode: string
	VisitorCode: string
}

async function fetchSiteKit<T>(params: string): Promise<T> {
	const response = await fetch(`${API_URL}&${params}`)
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status}`)
	}
	return (await response.json()).SiteKit
}

runScheduleFetch('pwhl', async () => {
	const { Seasons } = await fetchSiteKit<{ Seasons: PwhlSeason[] }>(
		'view=seasons'
	)
	const siteKit = await fetchSiteKit<{ Scorebar: PwhlGame[] }>(SCOREBAR_PARAMS)

	// The regular season and playoffs have separate IDs, but both end in the
	// spring after the season started. Preseason doesn't count for career stats.
	const startYears = new Map(
		Seasons.filter((season) => season.career === '1').map((season) => [
			season.season_id,
			parseInt(season.end_date) - 1,
		])
	)

	const games = keepCurrentSeasons(
		siteKit.Scorebar.filter((game) => startYears.has(game.SeasonID)),
		(game) => game.GameDateISO8601,
		(game) => startYears.get(game.SeasonID)!,
		new Date()
	)
	const seasonYears = Object.fromEntries(
		games.map((game) => [game.SeasonID, startYears.get(game.SeasonID)])
	)

	await saveSchedule(
		'pwhl',
		{ SiteKit: { ...siteKit, Scorebar: games }, seasonYears },
		(schedule) => schedule.SiteKit.Scorebar.map((game) => game.GameDateISO8601)
	)
	assertKnownTeams(
		games.flatMap((game) => [game.HomeCode, game.VisitorCode]),
		pwhlColors.map((team) => team.abbreviation)
	)
})
