const provider = 'https://ph.jooble.org';
const resultsPerPage = 30;
const searches = [
  {keywords: 'nurse', page: 1},
  {keywords: 'nurse', page: 2},
  {keywords: 'registered nurse', page: 1},
  {keywords: 'company nurse, ICU nurse, clinic nurse', page: 1},
];

function listing(job) {
  if (typeof job?.title !== 'string' || !/\b(?:nurses?|nursing|rn|usrn|phrn|lpn|lvn)\b/i.test(job.title)) return null;
  try {
    const link = new URL(job.link);
    if (link.origin !== provider || link.username || link.password) return null;
    const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
    return {
      title: text(job.title, 160), company: text(job.company, 160),
      location: text(job.location, 160), salary: text(job.salary, 100), link: link.href,
      summary: text(typeof job.snippet === 'string' ? job.snippet.replace(/<[^>]*>/g, ' ') : '', 700),
    };
  } catch {
    return null;
  }
}

async function fetchPage(endpoint, search, signal) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({...search, location: 'Philippines', ResultOnPage: resultsPerPage}),
    redirect: 'error',
    signal,
  });
  if (!response.ok) throw new Error('Jooble request failed.');
  const {jobs} = await response.json();
  if (!Array.isArray(jobs)) throw new Error('Invalid Jooble response.');
  return jobs.slice(0, resultsPerPage);
}

export async function GET(request) {
  const uncached = {'Cache-Control': 'no-store'};
  if (new URL(request.url).search) {
    return Response.json({error: 'Unexpected query parameters.'}, {status: 400, headers: uncached});
  }
  const key = process.env.JOOBLE_API_KEY?.trim();
  if (!key) return Response.json({enabled: false, jobs: []}, {headers: uncached});
  const endpoint = provider + '/api/' + encodeURIComponent(key);
  const signal = AbortSignal.timeout(5000);
  const pages = await Promise.allSettled(searches.map((search) => fetchPage(endpoint, search, signal)));
  const available = pages.filter((page) => page.status === 'fulfilled');
  if (!available.length) {
    return Response.json({enabled: true, jobs: [], unavailable: true}, {
      status: 503, headers: {'Cache-Control': 'public, max-age=30', 'Vercel-CDN-Cache-Control': 'public, s-maxage=60'},
    });
  }

  const jobs = [];
  const seenIds = new Set();
  const seenPaths = new Set();
  for (const page of available) {
    for (const job of page.value) {
      const entry = listing(job);
      if (!entry) continue;
      const path = new URL(entry.link).pathname.replace(/\/$/, '');
      const id = typeof job.id === 'number' || typeof job.id === 'string' ? String(job.id) : '';
      if (seenPaths.has(path) || (id && seenIds.has(id))) continue;
      seenPaths.add(path);
      if (id) seenIds.add(id);
      jobs.push(entry);
    }
  }
  const cacheSeconds = available.length === pages.length ? 14400 : 7200;
  return Response.json({enabled: true, jobs}, {
    headers: {'Cache-Control': 'public, max-age=60', 'Vercel-CDN-Cache-Control': `public, s-maxage=${cacheSeconds}`},
  });
}
