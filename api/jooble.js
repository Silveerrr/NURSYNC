const provider = 'https://ph.jooble.org';

function listing(job) {
  if (typeof job?.title !== 'string' || !/\b(?:nurse|nurses|nursing|rn)\b/i.test(job.title)) return null;
  try {
    const link = new URL(job.link);
    if (link.origin !== provider || link.username || link.password) return null;
    const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
    return {
      title: text(job.title, 160), company: text(job.company, 160),
      location: text(job.location, 160), salary: text(job.salary, 100), link: link.href,
    };
  } catch {
    return null;
  }
}

export async function GET(request) {
  const uncached = {'Cache-Control': 'no-store'};
  if (new URL(request.url).search) {
    return Response.json({error: 'Unexpected query parameters.'}, {status: 400, headers: uncached});
  }
  const key = process.env.JOOBLE_API_KEY?.trim();
  if (!key) return Response.json({enabled: false, jobs: []}, {headers: uncached});
  try {
    const response = await fetch(provider + '/api/' + encodeURIComponent(key), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({keywords: 'nurse', location: 'Philippines', page: 1, ResultOnPage: 30}),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Jooble request failed.');
    const {jobs} = await response.json();
    if (!Array.isArray(jobs)) throw new Error('Invalid Jooble response.');
    const listings = new Map();
    for (const job of jobs.slice(0, 30)) {
      const entry = listing(job);
      if (entry && !listings.has(entry.link)) listings.set(entry.link, entry);
    }
    return Response.json({enabled: true, jobs: [...listings.values()]}, {
      headers: {'Cache-Control': 'public, max-age=60', 'Vercel-CDN-Cache-Control': 'public, s-maxage=3600'},
    });
  } catch {
    return Response.json({enabled: true, jobs: [], unavailable: true}, {
      status: 503, headers: {'Cache-Control': 'public, max-age=30', 'Vercel-CDN-Cache-Control': 'public, s-maxage=60'},
    });
  }
}
