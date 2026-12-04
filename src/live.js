const pageTables = {
  home: ['profiles', 'cvs', 'jobs', 'saved_jobs', 'applications', 'external_job_applications', 'career_events', 'career_activity'],
  insights: ['profiles', 'cvs', 'jobs', 'saved_jobs', 'applications', 'external_job_applications', 'career_events'],
  calendar: ['career_events', 'applications'],
  activity: ['career_activity'],
  jobs: ['jobs', 'job_leads', 'saved_jobs', 'external_job_applications'],
  swipe: ['jobs', 'saved_jobs'],
  job: ['jobs', 'saved_jobs', 'applications', 'cvs'],
  matching: ['jobs', 'profiles'],
  cpd: ['cpd_listings', 'saved_cpd'],
  'cpd-swipe': ['cpd_listings', 'saved_cpd'],
  cv: ['cvs', 'profiles'],
  nfc: ['cvs', 'profiles'],
  subscription: ['purchase_requests'],
  purchases: ['purchase_requests'],
  profile: ['profiles'],
  settings: ['cvs'],
  contact: ['tickets'],
  applications: ['applications', 'jobs', 'external_job_applications'],
  alerts: ['notifications'],
  employer: ['jobs', 'applications', 'employer_application_alerts'],
  'job-editor': [],
  'job-listings': ['jobs', 'applications'],
  'recruitment-calendar': ['jobs', 'applications'],
  admin: ['members', 'profiles', 'jobs', 'cpd_listings', 'tickets'],
};
const publicTables = new Set(['jobs', 'job_leads', 'cpd_listings']);
const nurseTables = new Set(['cvs', 'saved_jobs', 'saved_cpd', 'external_job_applications', 'notifications', 'career_events', 'career_activity']);
const nurseColumns = {saved_jobs: 'nurse_id', saved_cpd: 'nurse_id', applications: 'nurse_id',
  external_job_applications: 'nurse_id', notifications: 'nurse_id', career_events: 'nurse_id', career_activity: 'nurse_id'};

export function pageBindings(page, member) {
  if (!Object.hasOwn(pageTables, page)) return [];
  const tables = page === 'home' && member?.role !== 'nurse' ? [] : pageTables[page];
  if (!member) return tables.filter((table) => publicTables.has(table)).map((table) => ({table}));
  const administrator = member.role === 'admin' && page === 'admin';
  if (member.suspended) return [{table: 'members', filter: 'id=eq.' + member.id}];
  return [...new Set(['members', ...tables, ...(member.role === 'nurse' ? ['notifications'] : [])])].flatMap((table) => {
    if (nurseTables.has(table) && member.role !== 'nurse') return [];
    if (publicTables.has(table) || administrator || (table === 'purchase_requests' && member.role === 'admin')
      || (table === 'applications' && member.role === 'employer')) return [{table}];
    const column = table === 'tickets' ? 'member_id' : table === 'employer_application_alerts' ? 'employer_id'
      : table === 'purchase_requests' ? 'nurse_id' : nurseColumns[table] ?? 'id';
    return [{table, filter: column + '=eq.' + member.id}];
  });
}

export function liveView(client, refresh, interval) {
  let channel;
  let number = 0;
  let key = '';
  let timer;
  let queued;
  let enabled = false;

  function wake(announced = false) {
    if (enabled && !document.hidden) refresh(announced);
  }

  document.addEventListener('visibilitychange', () => wake());
  window.addEventListener('online', () => wake());

  return {
    watch(bindings, poll = bindings.length > 0) {
      const next = poll ? JSON.stringify(bindings) : '';
      if (key === next) return;
      key = next;
      enabled = poll;
      clearInterval(timer);
      clearTimeout(queued);
      if (channel) {
        void client.removeChannel(channel);
        channel = null;
      }
      if (!poll) return;
      timer = setInterval(() => wake(), interval);
      if (!bindings.length) return;

      const watching = client.channel('nursync-view-' + ++number);
      channel = watching;
      const receive = () => {
        if (watching !== channel) return;
        clearTimeout(queued);
        queued = setTimeout(() => wake(true), 150);
      };
      for (const binding of bindings) {
        for (const event of ['INSERT', 'UPDATE']) {
          watching.on('postgres_changes', {schema: 'public', event, ...binding}, receive);
        }
      }
      watching.subscribe((status) => {
        if (watching === channel && status === 'SUBSCRIBED') wake();
      });
    },
  };
}
