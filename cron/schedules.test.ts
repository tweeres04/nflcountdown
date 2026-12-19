import { afterAll, beforeAll, expect, it } from 'vitest'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findScheduleProblems, LEAGUE_CHECKS } from './scheduleChecks'

// Fetches every league's live schedule and checks it the way the site reads
// it. This makes live network calls, so it's deliberately kept out of the
// default `vitest` run (see vite.config.ts) and is invoked on demand with `npm
// run verify-schedules`. It's the tripwire for upstream breakage like a CDN
// starting to 403, an API rotating credentials or a new season we don't pick up.

const execFileAsync = promisify(execFile)

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const tsx = path.join(repoRoot, 'cron', 'node_modules', '.bin', 'tsx')

const TIMEOUT = 120_000

// Everything happens in a temp folder, so running this never touches data/.
let workDir: string

beforeAll(async () => {
	workDir = await mkdtemp(path.join(tmpdir(), 'verify-schedules-'))
	process.chdir(workDir) // The app reads schedules from ./data
})

afterAll(async () => {
	process.chdir(repoRoot)
	await rm(workDir, { recursive: true })
})

it('covers every league fetcher', async () => {
	const fetchers = (await readdir(path.join(repoRoot, 'cron'))).filter((file) =>
		/^get.+Schedule\.ts$/.test(file)
	)
	const covered = Object.values(LEAGUE_CHECKS).map((check) => check.script)
	expect(covered.sort()).toEqual(fetchers.sort())
})

it.concurrent.each(Object.entries(LEAGUE_CHECKS))(
	'fetches a good %s schedule',
	async (league, { script }) => {
		// Getters exit non-zero on failure, so a clean run means the fetch worked.
		await execFileAsync(tsx, [path.join('cron', script)], {
			cwd: repoRoot,
			timeout: TIMEOUT - 10_000,
			env: {
				...process.env,
				SCHEDULE_DATA_DIR: path.join(workDir, 'data'),
				SCHEDULE_ALERT_EMAIL: '', // Never email anyone from a test
			},
		})

		expect(await findScheduleProblems(league)).toEqual([])
	},
	TIMEOUT
)
