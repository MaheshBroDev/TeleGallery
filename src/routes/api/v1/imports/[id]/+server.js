import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { getImportJob } from '#lib/server/importJobs.js';
import { getFile } from '#lib/server/files.js';

export async function GET(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const job = getImportJob(user.id, event.params.id);
	if (!job) return json({ error: 'Import job not found.' }, 404);
	let file = null;
	if (job.fileId) {
		try {
			file = getFile(user.id, job.fileId);
		} catch {
			file = null;
		}
	}
	return json({ job, file: file || null });
}
