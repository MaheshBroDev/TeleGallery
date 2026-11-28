export function GET({ url }) {
	const origin = url.origin;
	const body = [
		'User-agent: *',
		'Allow: /$',
		'Allow: /privacy',
		'Allow: /terms',
		'Allow: /login',
		'Disallow: /connect',
		'Disallow: /chats',
		'Disallow: /saved',
		'Disallow: /drive',
		'Disallow: /admin',
		'Disallow: /api',
		'Disallow: /s',
		'',
		`Sitemap: ${origin}/sitemap.xml`,
		''
	].join('\n');
	return new Response(body, {
		headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' }
	});
}
