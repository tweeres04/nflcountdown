import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Mailgun from 'mailgun.js'

type GameTime = string | null | undefined

const cronDir = path.dirname(fileURLToPath(import.meta.url))

// In the cron container the scripts sit next to the mounted data folder. The
// smoke test sets SCHEDULE_DATA_DIR so it never touches real data.
function getDataDir() {
	return (
		process.env.SCHEDULE_DATA_DIR ??
		(process.env.NODE_ENV === 'production'
			? path.join(cronDir, 'data')
			: path.join(cronDir, '..', 'data'))
	)
}

// Late in the playoffs "if necessary" games drop off in bunches, so a big
// relative drop only means trouble when there were plenty of games to lose.
const MIN_UPCOMING_TO_COMPARE = 30

// Rescheduling can move the end of a season a little. Moving it further than
// this means we got an older season.
const MAX_DAYS_EARLIER = 90

/**
 * Throws if replacing the saved schedule would lose games we still need.
 * Compares upcoming games instead of totals, so a finished season can always
 * be replaced by a new one that's only partly published.
 */
export function assertSafeToReplace(
	savedTimes: GameTime[],
	newTimes: GameTime[],
	now: Date
) {
	if (newTimes.length === 0) {
		throw new Error('Refusing to save a schedule with no games')
	}

	const lastGameTime = (times: GameTime[]) =>
		Math.max(0, ...times.map((time) => (time ? Date.parse(time) : 0)))
	const daysEarlier =
		(lastGameTime(savedTimes) - lastGameTime(newTimes)) / (24 * 60 * 60 * 1000)
	if (daysEarlier > MAX_DAYS_EARLIER) {
		throw new Error(
			`Refusing to go back to an older season. It ends ${Math.round(
				daysEarlier
			)} days before the saved one`
		)
	}

	const countUpcoming = (times: GameTime[]) =>
		times.filter((time) => time && new Date(time) > now).length
	const savedUpcoming = countUpcoming(savedTimes)
	const newUpcoming = countUpcoming(newTimes)

	if (
		savedUpcoming >= MIN_UPCOMING_TO_COMPARE &&
		newUpcoming < savedUpcoming / 2
	) {
		throw new Error(
			`Refusing to drop from ${savedUpcoming} to ${newUpcoming} upcoming games. If that's right, delete the saved file and run this again`
		)
	}
}

// The nightly run lands in the evening in North America, so a game that started
// recently may still be on, and it could be the last one of the season.
const RECENTLY_STARTED_MS = 12 * 60 * 60 * 1000

/** Whether a game is still to come, or could still be in progress. */
export const isUpcoming = (time: GameTime, now: Date) =>
	!!time && Date.parse(time) > now.getTime() - RECENTLY_STARTED_MS

/**
 * Keeps the season of the next game, plus any later seasons that are already
 * published. With nothing upcoming, keeps the latest season. Finished seasons
 * have to go, or the season page thinks we're mid-season all winter.
 */
export function keepCurrentSeasons<T>(
	games: T[],
	getTime: (game: T) => GameTime,
	getSeason: (game: T) => number,
	now: Date
): T[] {
	const upcoming = games.filter((game) => isUpcoming(getTime(game), now))
	const currentSeason =
		upcoming.length > 0
			? Math.min(...upcoming.map(getSeason))
			: Math.max(...games.map(getSeason))

	return games.filter((game) => getSeason(game) >= currentSeason)
}

/**
 * Saves data/<league>_schedule.json, unless that would lose games. Writes to a
 * temp file first so the site never reads a half-written schedule.
 */
export async function saveSchedule<T>(
	league: string,
	schedule: T,
	getGameTimes: (schedule: T) => GameTime[]
) {
	const dataDir = getDataDir()
	const outputFile = path.join(dataDir, `${league}_schedule.json`)

	const savedSchedule = await readFile(outputFile, 'utf8').catch((error) => {
		if (error.code === 'ENOENT') return null // First run for this league
		throw error
	})
	const newTimes = getGameTimes(schedule)
	assertSafeToReplace(
		savedSchedule ? getGameTimes(JSON.parse(savedSchedule)) : [],
		newTimes,
		new Date()
	)

	await mkdir(dataDir, { recursive: true })
	await writeFile(`${outputFile}.tmp`, JSON.stringify(schedule))
	await rename(`${outputFile}.tmp`, outputFile)
	console.log(`Saved ${newTimes.length} ${league} games to ${outputFile}`)
}

/**
 * Throws if the feed has teams we don't list, which is how expansion teams
 * used to go missing without anyone noticing. Call it after saving, so the
 * teams we do know about still get their games.
 */
export function assertKnownTeams(
	feedTeams: Iterable<string>,
	knownTeams: string[]
) {
	const unknownTeams = [...new Set(feedTeams)].filter(
		(team) => !knownTeams.includes(team)
	)
	if (unknownTeams.length > 0) {
		throw new Error(
			`Saved, but the feed has teams we don't list yet. Add their colors and logos: ${unknownTeams.join(
				', '
			)}`
		)
	}
}

async function sendFailureAlert(league: string, error: unknown) {
	const { SCHEDULE_ALERT_EMAIL, MAILGUN_API_KEY } = process.env
	if (!SCHEDULE_ALERT_EMAIL || !MAILGUN_API_KEY) {
		console.error(
			'No alert sent. Set SCHEDULE_ALERT_EMAIL and MAILGUN_API_KEY to get one'
		)
		return
	}

	const mg = new Mailgun(FormData).client({
		username: 'api',
		key: MAILGUN_API_KEY,
	})
	await mg.messages.create('mg.teamcountdown.com', {
		from: 'Team Countdown <noreply@teamcountdown.com>',
		to: SCHEDULE_ALERT_EMAIL,
		subject: `${league.toUpperCase()} schedule fetch failed`,
		text: `${error}\n\nThe site keeps serving whatever was saved last. Check the cron logs for more.`,
		'o:tag': ['teamcountdown_schedule_error'],
	})
}

/** Runs a fetcher. If it fails, logs it, sends an alert and exits non-zero. */
export async function runScheduleFetch(
	league: string,
	fetchSchedule: () => Promise<void>
) {
	try {
		await fetchSchedule()
	} catch (error) {
		console.error(`Failed to update the ${league} schedule:`, error)
		process.exitCode = 1
		await sendFailureAlert(league, error)
	}
}
