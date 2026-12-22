export function GET({ url }) {
	const today = new Date().toISOString().slice(0, 10);
	const pages = [
		{ path: '/', priority: '1.0' },
		{ path: '/privacy', priority: '0.7' },
		{ path: '/terms', priority: '0.5' },
		{ path: '/api-doc', priority: '0.6' },
		{ path: '/login', priority: '0.4' }
	];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
	.map(
		(page) =>
			`  <url><loc>${url.origin}${page.path}</loc><lastmod>${today}</lastmod><priority>${page.priority}</priority></url>`
	)
	.join('\n')}
</urlset>
`;
	return new Response(body, {
		headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
	});
}
