import { db } from './db.js';

const BOTS = /bot|crawl|spider|preview|facebookexternalhit|slack|discord|whatsapp|telegrambot|curl|wget/i;
const today = () => new Date().toISOString().slice(0, 10);
const sinceDay = (days) => new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);

export function bump(name, amount = 1) {
	if (!name) return;
	db.prepare(
		`INSERT INTO metrics_daily (day, name, count) VALUES (?,?,?)
		 ON CONFLICT(day, name) DO UPDATE SET count = count + excluded.count`
	).run(today(), String(name), Number(amount) || 1);
}

export function countVisit(name, userAgent = '') {
	if (BOTS.test(String(userAgent || ''))) return false;
	bump(name);
	return true;
}

export function daily(name, days = 14) {
	const rows = db
		.prepare('SELECT day, count FROM metrics_daily WHERE name = ? AND day >= ? ORDER BY day')
		.all(name, sinceDay(days));
	const byDay = new Map(rows.map((r) => [r.day, r.count]));
	const out = [];
	for (let i = days - 1; i >= 0; i--) {
		const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
		out.push({ day, count: byDay.get(day) || 0 });
	}
	return out;
}

export function totals(days = 14) {
	const rows = db.prepare('SELECT name, SUM(count) AS total FROM metrics_daily WHERE day >= ? GROUP BY name').all(sinceDay(days));
	return Object.fromEntries(rows.map((r) => [r.name, Number(r.total)]));
}

export function funnel(days = 14) {
	const t = totals(days);
	const visits = t['landing.view'] || 0;
	const starts = t['login.start'] || 0;
	const done = t['login.complete'] || 0;
	const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
	return {
		days,
		visits,
		starts,
		done,
		startRate: pct(starts, visits),
		doneRate: pct(done, starts),
		endToEnd: pct(done, visits),
		loginViews: t['login.view'] || 0,
		connectViews: t['connect.view'] || 0,
		dailyVisits: daily('landing.view', days),
		dailyDone: daily('login.complete', days)
	};
}
