import source from '../../../../cli/teledrive.mjs?raw';

export function GET() {
	return new Response(source, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=300'
		}
	});
}
