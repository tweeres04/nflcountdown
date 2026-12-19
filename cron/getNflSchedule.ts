import crypto from 'node:crypto'
import {
	keepCurrentSeasons,
	runScheduleFetch,
	saveSchedule,
} from './saveSchedule'

interface Game {
	time: string | null // null until the NFL picks a kickoff time
	season: number
	seasonType: string
}

// nfl.com gets an anonymous access token by POSTing these public client
// credentials (baked into its frontend) to the identity endpoint. Replicating
// that request directly avoids spinning up a headless browser just to sniff it.
// These are stable, public web-client creds, but if NFL ever rotates them this
// request will start 401ing (the verify-schedules test will catch it). To
// refresh: open nfl.com/schedules, watch the POST to identity/v3/token in
// devtools, and copy the new clientKey/clientSecret from the request body.
const NFL_TOKEN_URL = 'https://api.nfl.com/identity/v3/token'
const NFL_CLIENT_KEY = '4cFUW6DmwJpzT9L7LrG3qRAcABG5s04g'
const NFL_CLIENT_SECRET = 'CZuvCL49d9OwfGsR'

async function getAccessToken(): Promise<string> {
	const deviceInfo = Buffer.from(
		JSON.stringify({
			model: 'desktop',
			osName: 'macOS',
			osVersion: '10.15.7',
			version: 'Chrome',
		})
	).toString('base64')

	const response = await fetch(NFL_TOKEN_URL, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			clientKey: NFL_CLIENT_KEY,
			clientSecret: NFL_CLIENT_SECRET,
			deviceId: crypto.randomUUID(),
			deviceInfo,
			networkType: 'other',
		}),
	})

	if (!response.ok) {
		throw new Error(`Failed to get NFL access token: ${response.status}`)
	}

	const { accessToken } = (await response.json()) as { accessToken: string }
	return accessToken
}

async function fetchGames(season: number, accessToken: string) {
	const url = new URL('https://api.nfl.com/experience/v1/games')
	url.searchParams.set('season', String(season))
	url.searchParams.set('limit', '10000')

	const response = await fetch(url, {
		headers: {
			Authorization: `Bearer ${accessToken}`,
		},
	})

	if (!response.ok) {
		throw new Error(`Failed to get ${season} NFL games: ${response.status}`)
	}

	const { games } = (await response.json()) as { games: Game[] }
	// Leaves out the preseason (PRE) and Pro Bowls (PRO)
	return games.filter((game) => ['REG', 'POST'].includes(game.seasonType))
}

runScheduleFetch('nfl', async () => {
	const accessToken = await getAccessToken()

	// Seasons are named for the year they start in and end the next February.
	// The API has no season list, and returns no games for unpublished seasons.
	const year = new Date().getUTCFullYear()
	const seasons = await Promise.all(
		[year - 1, year].map((season) => fetchGames(season, accessToken))
	)

	const games = keepCurrentSeasons(
		seasons.flat(),
		(game) => game.time,
		(game) => game.season,
		new Date()
	)
	await saveSchedule('nfl', { games }, (schedule) =>
		schedule.games.map((game) => game.time)
	)
})
