import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
	assertKnownTeams,
	assertSafeToReplace,
	keepCurrentSeasons,
	saveSchedule,
} from './saveSchedule'

const NOW = new Date('2026-12-18T12:00:00Z')
const PAST = '2026-06-01T00:00:00Z'
const FUTURE = '2027-06-01T00:00:00Z'
const times = (count: number, time: string) => Array<string>(count).fill(time)

describe('assertSafeToReplace', () => {
	it('refuses an empty schedule, even on the first run', () => {
		expect(() => assertSafeToReplace([], [], NOW)).toThrow('no games')
	})

	it('refuses to lose more than half the upcoming games', () => {
		expect(() =>
			assertSafeToReplace(times(100, FUTURE), times(49, FUTURE), NOW)
		).toThrow('from 100 to 49')
	})

	it('refuses a finished season in place of upcoming games', () => {
		expect(() =>
			assertSafeToReplace(times(100, FUTURE), times(200, PAST), NOW)
		).toThrow('older season')
	})

	it('refuses to go back a season, even with few games left', () => {
		expect(() =>
			assertSafeToReplace(
				[PAST, '2026-12-19T00:00:00Z'],
				times(200, '2025-12-19T00:00:00Z'),
				NOW
			)
		).toThrow('older season')
	})

	it('accepts a partly published new season once the old one is over', () => {
		expect(() =>
			assertSafeToReplace(times(200, PAST), times(5, FUTURE), NOW)
		).not.toThrow()
	})

	it('accepts "if necessary" playoff games dropping off', () => {
		expect(() =>
			assertSafeToReplace(times(12, FUTURE), times(3, FUTURE), NOW)
		).not.toThrow()
	})
})

describe('keepCurrentSeasons', () => {
	const game = (season: number, time: string) => ({ season, time })
	const keep = (games: { season: number; time: string }[]) =>
		keepCurrentSeasons(
			games,
			(g) => g.time,
			(g) => g.season,
			NOW
		)

	it('drops the finished season once the next one is published', () => {
		const next = game(2027, FUTURE)
		expect(keep([game(2026, PAST), next])).toEqual([next])
	})

	it('keeps both seasons while the current one still has games', () => {
		const games = [
			game(2026, PAST),
			game(2026, '2026-12-19T02:00:00Z'),
			game(2027, FUTURE),
		]
		expect(keep(games)).toEqual(games)
	})

	it('keeps a season whose final is being played', () => {
		const final = game(2026, '2026-12-18T11:00:00Z')
		const next = game(2027, FUTURE)
		expect(keep([final, next])).toEqual([final, next])
	})

	it('keeps the latest season when nothing is upcoming', () => {
		const latest = game(2026, PAST)
		expect(keep([game(2025, '2025-06-01T00:00:00Z'), latest])).toEqual([latest])
	})
})

describe('assertKnownTeams', () => {
	it('names the teams we are missing', () => {
		expect(() => assertKnownTeams(['BOS', 'DET', 'DET'], ['BOS'])).toThrow(
			/: DET$/
		)
	})
})

describe('saveSchedule', () => {
	let dataDir: string

	beforeEach(async () => {
		dataDir = await mkdtemp(path.join(tmpdir(), 'schedules-'))
		vi.stubEnv('SCHEDULE_DATA_DIR', dataDir)
	})

	afterEach(async () => {
		vi.unstubAllEnvs()
		await rm(dataDir, { recursive: true })
	})

	it('leaves the saved schedule alone when the new one is empty', async () => {
		const save = (games: string[]) =>
			saveSchedule('nba', { games }, (schedule) => schedule.games)
		const inAYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
		const good = [inAYear.toISOString()]

		await save(good)
		await expect(save([])).rejects.toThrow('no games')

		expect(await readdir(dataDir)).toEqual(['nba_schedule.json'])
		const saved = await readFile(
			path.join(dataDir, 'nba_schedule.json'),
			'utf8'
		)
		expect(JSON.parse(saved)).toEqual({ games: good })
	})
})
