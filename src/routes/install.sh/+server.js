const script = (base) => `#!/usr/bin/env bash
set -euo pipefail

BASE="\${TELEDRIVE_URL:-${base}}"
TOKEN="\${TELEDRIVE_TOKEN:-}"

while [ $# -gt 0 ]; do
	case "$1" in
		--token) TOKEN="\${2:-}"; shift 2 ;;
		--base) BASE="\${2:-}"; shift 2 ;;
		*) shift ;;
	esac
done

if [ -z "$TOKEN" ]; then
	echo "teledrive installer: pass --token tgd_... (create one on the Helper page)" >&2
	exit 1
fi

DIR="\${TELEDRIVE_INSTALL:-$HOME/.local/bin}"
mkdir -p "$DIR"

command -v curl >/dev/null 2>&1 || { echo "teledrive installer: curl is required" >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "teledrive installer: node 18 or newer is required" >&2; exit 1; }

curl -fsSL "$BASE/cli/teledrive.mjs" -o "$DIR/teledrive"
chmod 755 "$DIR/teledrive"

"$DIR/teledrive" login --token "$TOKEN" --base "$BASE"

case ":$PATH:" in
	*":$DIR:"*) ;;
	*) echo "Installed to $DIR. Add it to PATH: export PATH=\\"$DIR:\\$PATH\\"" ;;
esac
echo "Run: teledrive put ./some-file.zip"
`;

export function GET({ url }) {
	const origin = (process.env.ORIGIN || url.origin).replace(/\/+$/, '');
	return new Response(script(origin), {
		headers: {
			'content-type': 'text/x-shellscript; charset=utf-8',
			'cache-control': 'no-store'
		}
	});
}
