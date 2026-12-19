import { Team, Game } from './types'

export interface BreadcrumbItem {
	label: string
	href?: string // undefined = current page (no link)
}

export function getSportName(league: string): string {
	switch (league) {
		case 'NFL':
			return 'American Football'
		case 'NBA':
			return 'Basketball'
		case 'WNBA':
			return 'Basketball'
		case 'CEBL':
			return 'Basketball'
		case 'MLB':
			return 'Baseball'
		case 'NHL':
			return 'Ice Hockey'
		case 'MLS':
			return 'Soccer'
		case 'CPL':
			return 'Soccer'
		case 'NSL':
			return 'Soccer'
		case 'CFL':
			return 'Canadian Football'
		case 'NWSL':
			return 'Soccer'
		case 'PWHL':
			return 'Ice Hockey'
		case 'CFB':
			return 'American Football'
		case 'WORLDCUP':
			return 'Soccer'
		case 'WWC':
			return 'Soccer'
		default:
			return 'Sports'
	}
}

// Short display name shown in UI (breadcrumbs, titles, body copy).
// Most leagues use the abbreviation as-is; only multi-word names override.
export function getLeagueDisplayName(league: string): string {
	switch (league) {
		case 'WORLDCUP':
			return 'World Cup'
		case 'WWC':
			return "Women's World Cup"
		default:
			return league
	}
}

// Soccer leagues — used to drop the "the" prefix in countdown copy
// (e.g. "till Seattle play next" vs "till the Sounders play next").
export const SOCCER_LEAGUES = new Set([
	'CPL',
	'MLS',
	'NWSL',
	'NSL',
	'WORLDCUP',
	'WWC',
])

// We go off the schedule rather than live game state, so a game counts as in
// progress for a guessed span after its scheduled start.
export function gameDurationHours(LEAGUE: string) {
	return SOCCER_LEAGUES.has(LEAGUE) ? 2 : 3
}

// Tournaments, not recurring seasons — copy drops the word "season"
// ("the 2027 Women's World Cup", not "the 2027 Women's World Cup season").
export const TOURNAMENT_LEAGUES = new Set(['WORLDCUP', 'WWC'])

// What the start of play is called in each sport. A game page counts down to
// one specific game, so it says "till kickoff" rather than "till the next CFB
// game". Football and soccer both kick off, so that's the default.
const START_OF_PLAY: Record<string, string> = {
	NBA: 'tip-off',
	WNBA: 'tip-off',
	CEBL: 'tip-off',
	NHL: 'puck drop',
	PWHL: 'puck drop',
	MLB: 'first pitch',
}

export function getStartOfPlay(league: string): string {
	return START_OF_PLAY[league] ?? 'kickoff'
}

export function getLeagueFullName(league: string): string {
	switch (league) {
		case 'NFL':
			return 'National Football League'
		case 'NBA':
			return 'National Basketball Association'
		case 'WNBA':
			return 'Women\'s National Basketball Association'
		case 'MLB':
			return 'Major League Baseball'
		case 'NHL':
			return 'National Hockey League'
		case 'MLS':
			return 'Major League Soccer'
		case 'CPL':
			return 'Canadian Premier League'
		case 'CFL':
			return 'Canadian Football League'
		case 'NSL':
			return 'Northern Super League'
		case 'CEBL':
			return 'Canadian Elite Basketball League'
		case 'NWSL':
			return "National Women's Soccer League"
		case 'PWHL':
			return "Professional Women's Hockey League"
		case 'CFB':
			return 'College Football'
		case 'WORLDCUP':
			return 'FIFA World Cup'
		case 'WWC':
			return "FIFA Women's World Cup"
		default:
			return league
	}
}

export function getLeagueSameAs(league: string): string {
	const officialUrls: Record<string, string> = {
		NFL: 'https://www.nfl.com',
		NBA: 'https://www.nba.com',
		WNBA: 'https://www.wnba.com',
		MLB: 'https://www.mlb.com',
		NHL: 'https://www.nhl.com',
		MLS: 'https://www.mlssoccer.com',
		CPL: 'https://canpl.ca',
		CFL: 'https://www.cfl.ca',
		NSL: 'https://nsl.ca',
		CEBL: 'https://www.cebl.ca',
		NWSL: 'https://www.nwslsoccer.com',
		PWHL: 'https://www.thepwhl.com',
		CFB: 'https://www.ncaa.com/sports/football/fbs',
		WORLDCUP: 'https://www.fifa.com/en/tournaments/mens/worldcup',
		WWC: 'https://www.fifa.com/en/tournaments/womens/womensworldcup',
	}
	return officialUrls[league] || ''
}

export function extractCityFromTeamName(teamFullName: string): string {
	// Extract city/region from team name
	// Examples: "Philadelphia Eagles" -> "Philadelphia"
	// "New York Yankees" -> "New York"
	// "Tampa Bay Buccaneers" -> "Tampa Bay"
	const parts = teamFullName.split(' ')
	// Take all words except the last one (which is usually the nickname)
	return parts.slice(0, -1).join(' ')
}

export function generateSportsTeamSchema(
	team: Team,
	league: string,
	url: string
) {
	const lowercaseLeague = league.toLowerCase()
	const lowercaseAbbrev = team.abbreviation.toLowerCase()

	return {
		'@context': 'https://schema.org',
		'@type': 'SportsTeam',
		name: team.fullName,
		sport: getSportName(league),
		url,
		logo: `https://teamcountdown.com/logos/${
			league === 'NFL' ? '' : `${lowercaseLeague}/`
		}${lowercaseAbbrev}.svg`,
		memberOf: {
			'@type': 'SportsOrganization',
			name: getLeagueFullName(league),
			sport: getSportName(league),
		},
	}
}

export function generateSportsEventSchema(
	game: Game,
	team: Team,
	league: string,
	url: string
) {
	const homeTeam = game.homeTeam
	const awayTeam = game.awayTeam

	if (!homeTeam || !awayTeam || !game.time) {
		return null // Can't create valid schema without required data
	}

	const lowercaseLeague = league.toLowerCase()
	const city = extractCityFromTeamName(homeTeam.fullName)

	return {
		'@context': 'https://schema.org',
		'@type': 'SportsEvent',
		name: `${homeTeam.fullName} vs ${awayTeam.fullName}`,
		description: `${league} game between ${homeTeam.fullName} and ${awayTeam.fullName}`,
		startDate: game.time,
		eventStatus: 'https://schema.org/EventScheduled',
		sport: getSportName(league),
		url,
		location: {
			'@type': 'Place',
			name: city,
			address: {
				'@type': 'PostalAddress',
				addressLocality: city,
			},
		},
		homeTeam: {
			'@type': 'SportsTeam',
			name: homeTeam.fullName,
			sport: getSportName(league),
			url: homeTeam.unlisted
				? undefined
				: `https://teamcountdown.com/${lowercaseLeague}/${homeTeam.abbreviation.toLowerCase()}`,
		},
		awayTeam: {
			'@type': 'SportsTeam',
			name: awayTeam.fullName,
			sport: getSportName(league),
			url: awayTeam.unlisted
				? undefined
				: `https://teamcountdown.com/${lowercaseLeague}/${awayTeam.abbreviation.toLowerCase()}`,
		},
		organizer: {
			'@type': 'SportsOrganization',
			name: getLeagueFullName(league),
			url: `https://teamcountdown.com/${lowercaseLeague}`,
		},
	}
}

// Season/tournament-level SportsEvent for a league index page (e.g. /nfl, /worldcup).
// Individual matches get their own richer SportsEvent schema on their own pages,
// so this stays high-level and intentionally omits subEvents.
export function generateLeagueSportsEventSchema(
	league: string,
	seasonYear: string,
	seasonStartDate: string,
	url: string
) {
	const fullName = getLeagueFullName(league)

	return {
		'@context': 'https://schema.org',
		'@type': 'SportsEvent',
		// World Cups are tournaments — "2026 FIFA World Cup", not
		// "2026 FIFA World Cup Season"
		name: TOURNAMENT_LEAGUES.has(league)
			? `${seasonYear} ${fullName}`
			: `${seasonYear} ${fullName} Season`,
		startDate: seasonStartDate,
		eventStatus: 'https://schema.org/EventScheduled',
		sport: getSportName(league),
		location: { '@type': 'Place', name: 'North America' },
		organizer: {
			'@type': 'SportsOrganization',
			name: fullName,
		},
		url,
	}
}

export function generateSportsOrganizationSchema(league: string, url: string) {
	const lowercaseLeague = league.toLowerCase()
	
	const logoUrl = `https://teamcountdown.com/logos/${lowercaseLeague}.svg`
	
	return {
		'@context': 'https://schema.org',
		'@type': 'SportsOrganization',
		name: getLeagueFullName(league),
		alternateName: league,
		sport: getSportName(league),
		url,
		logo: logoUrl,
		sameAs: [getLeagueSameAs(league)],
	}
}

export function generateOrganizationSchema() {
	return {
		'@context': 'https://schema.org',
		'@type': 'Organization',
		'@id': 'https://teamcountdown.com/#organization',
		name: 'Team Countdown',
		url: 'https://teamcountdown.com',
		founder: {
			'@type': 'Person',
			name: 'Tyler Weeres',
			url: 'https://tweeres.ca',
		},
	}
}

export function generateWebSiteSchema() {
	return {
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		'@id': 'https://teamcountdown.com/#website',
		name: 'Team Countdown',
		url: 'https://teamcountdown.com',
		publisher: { '@id': 'https://teamcountdown.com/#organization' },
		description:
			"The fastest and prettiest way to check the next NFL, CFB, CFL, NBA, WNBA, CEBL, MLB, NHL, PWHL, MLS, NWSL, CPL, NSL, World Cup, or Women's World Cup game. Launches instantly from your home screen.",
		about: [
			{
				'@type': 'SportsOrganization',
				name: 'National Football League',
			},
			{
				'@type': 'SportsOrganization',
				name: 'College Football',
			},
			{
				'@type': 'SportsOrganization',
				name: 'Canadian Football League',
			},
			{
				'@type': 'SportsOrganization',
				name: 'National Basketball Association',
			},
			{
				'@type': 'SportsOrganization',
				name: 'Major League Baseball',
			},
			{
				'@type': 'SportsOrganization',
				name: 'National Hockey League',
			},
			{
				'@type': 'SportsOrganization',
				name: 'Women\'s National Basketball Association',
			},
			{
				'@type': 'SportsOrganization',
				name: 'Canadian Elite Basketball League',
			},
			{
				'@type': 'SportsOrganization',
				name: 'Major League Soccer',
			},
			{
				'@type': 'SportsOrganization',
				name: "National Women's Soccer League",
			},
			{
				'@type': 'SportsOrganization',
				name: 'Canadian Premier League',
			},
			{
				'@type': 'SportsOrganization',
				name: 'Northern Super League',
			},
			{
				'@type': 'SportsOrganization',
				name: "Professional Women's Hockey League",
			},
			{
				'@type': 'SportsOrganization',
				name: 'FIFA World Cup',
			},
			{
				'@type': 'SportsOrganization',
				name: "FIFA Women's World Cup",
			},
		],
	}
}

export function generateBreadcrumbSchema(items: BreadcrumbItem[]) {
	return {
		'@context': 'https://schema.org',
		'@type': 'BreadcrumbList',
		itemListElement: items.map((item, index) => ({
			'@type': 'ListItem',
			position: index + 1,
			name: item.label,
			// Last item (current page) should not have "item" property
			...(item.href && { item: `https://teamcountdown.com${item.href}` }),
		})),
	}
}
