import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const ids = Object.fromEntries(['nurse', 'stranger', 'employer', 'otherEmployer', 'admin', 'unconfirmed']
  .map((user, index) => [user, '20000000-0000-4000-8000-00000000000' + (index + 1)]));

test('NURSYNC migration and cross-role workflows', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(
    "create role anon; create role authenticated; create schema auth;" +
    "create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);" +
    "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;" +
    "create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;" +
    "grant usage on schema auth to anon, authenticated;"
  );
  const migration = new URL('../supabase/migrations/202612010001_nursync.sql', import.meta.url);
  await db.exec(await readFile(migration, 'utf8'));
  const publication = await readFile(new URL('../supabase/migrations/202612010002_realtime.sql', import.meta.url), 'utf8');
  await db.exec(publication);
  await db.exec(publication);
  await db.exec(await readFile(new URL('../supabase/migrations/202612040001_saved_cpd.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040002_executive_cv.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040003_cv_form_sections.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040004_nursing_cv_nfc_photo.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040005_cv_colors.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040006_source_catalog.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040007_catalog_listings.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040008_external_job_applications.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040009_career_workspace.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040010_admin_nurse_names.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040011_vacancy_contact_photo_messages.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612040012_employer_listing_workspace.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612050001_membership_and_cv_photo.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612050002_nfc_card_designs_and_pins.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612050003_nfc_cardholder_name.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/202612050004_cancel_plus_subscription.sql', import.meta.url), 'utf8'));

  const who = async (user, amr = []) => {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)",
      [ids[user] ?? '', JSON.stringify({amr})]);
    await db.exec(user ? 'set role authenticated' : 'set role anon');
  };
  const query = (sql, ...args) => db.query(sql, args);
  const rows = async (sql, ...args) => (await query(sql, ...args)).rows;
  const one = async (sql, ...args) => (await rows(sql, ...args))[0];
  const share = async (token, card = false) => (await one('select public.read_shared_cv($1,$2) as cv', token, card)).cv;
  assert.deepEqual((await rows("select tablename from pg_publication_tables where pubname='supabase_realtime' order by tablename"))
    .map(({tablename}) => tablename), ['applications', 'career_activity', 'career_events', 'cpd_listings', 'cvs', 'employer_application_alerts', 'external_job_applications', 'job_leads', 'jobs', 'members', 'notifications', 'profiles', 'purchase_requests', 'saved_cpd', 'saved_jobs', 'tickets']);
  for (const [user, id] of Object.entries(ids)) {
    await query('insert into auth.users values ($1, $2, case when $4 then now() end, $3::jsonb)',
      id, user + '@example.test', JSON.stringify({name: user, role: user.toLowerCase().includes('employer') ? 'employer' : 'admin'}),
      user !== 'unconfirmed');
  }
  assert.equal((await one('select role from public.members where id=$1', ids.nurse)).role, 'nurse');
  await query("update public.members set role = 'admin' where id = $1", ids.admin);
  await query("update public.members set plus_until = now() + interval '1 month' where id=$1",ids.nurse);

  await t.test('Only approved Plus unlocks premium templates and NFC, and delivery data stays private', async () => {
    await who('stranger');
    await assert.rejects(query("update public.cvs set template='executive'"),/NURSYNC Plus/);
    await assert.rejects(query("select public.set_nfc_card('activate')"),/NURSYNC Plus/);
    const {id} = await one("select public.request_purchase('plus','membership','','') as id");
    await assert.rejects(query("select public.request_purchase('plus','membership','','')"),/pending request/);
    await assert.rejects(query("select public.resolve_purchase($1,'confirmed','')",id),/Administrator/);
    await who('nurse');
    assert.deepEqual(await rows('select * from public.purchase_requests where id=$1',id),[]);
    await who('admin');
    await query("select public.resolve_purchase($1,'message','Payment instructions')",id);
    assert.equal((await one('select status from public.purchase_requests where id=$1',id)).status,'pending');
    await query("select public.resolve_purchase($1,'confirmed','Payment received')",id);
    await who('stranger');
    await query("update public.cvs set template='executive', data='{\"name\":\"Example Nurse\"}'::jsonb, photo_override='data:image/jpeg;base64,/9j/2Q=='");
    await query('select public.set_cv_sharing(true,false,true)');
    const {card} = await one("select public.set_nfc_card('activate') as card");
    const {share_id: direct} = await one('select share_id from public.cvs where id=$1',ids.stranger);
    const {plus_until: expiry} = await one('select plus_until::text from public.members where id=$1',ids.stranger);
    const cancel = (until = expiry) => query('select public.cancel_plus_subscription($1,$2)',ids.stranger,until);
    await assert.rejects(cancel(),/Administrator/);
    await who();
    assert.equal((await share(card,true)).photo,'data:image/jpeg;base64,/9j/2Q==');
    await assert.rejects(cancel(),/permission denied/);
    await who('admin');
    await assert.rejects(cancel('2099-01-01T00:00:00Z'),/changed or ended/);
    await cancel();
    await assert.rejects(cancel(),/changed or ended/);
    assert.equal((await one('select status from public.purchase_requests where id=$1',id)).status,'confirmed');
    await who();
    assert.equal(await share(card,true),null);
    assert.equal((await share(direct)).data.name,'Example Nurse');
    await who('stranger');
    assert.deepEqual(await one('select plus_until,suspended from public.members where id=$1',ids.stranger),{plus_until:null,suspended:false});
    await assert.rejects(query("update public.cvs set template='executive', data='{}'::jsonb"),/NURSYNC Plus/);
    await assert.rejects(query("select public.set_nfc_card('activate')"),/NURSYNC Plus/);
    await assert.rejects(query("select public.request_nfc_card('delivery','09123456789','Sample delivery address','pearl',null,null)"), /valid pin/);
    await assert.rejects(query("select public.request_nfc_card('delivery','09123456789','Sample delivery address','invalid',14.33,120.95)"), /card design/);
    await assert.rejects(query("select public.request_nfc_card('delivery','09123456789','Sample delivery address','pearl',14.33,120.95,repeat('x',41))"),/40 characters/);
    const order = await one("select public.request_nfc_card('delivery','09123456789','Sample delivery address','pearl',14.33,120.95,' Ada Cruz, RN ') as id");
    const savedOrder = await one('select price_pesos,card_design,delivery_lat,delivery_lng,cardholder_name from public.purchase_requests where id=$1',order.id);
    assert.deepEqual([savedOrder.price_pesos,savedOrder.card_design,Number(savedOrder.delivery_lat),Number(savedOrder.delivery_lng),savedOrder.cardholder_name],
      [149,'pearl',14.33,120.95,'Ada Cruz, RN']);
    await who('nurse');
    assert.deepEqual(await rows('select address from public.purchase_requests where id=$1',order.id),[]);
  });

  await t.test('Admin account directory returns nurse names only to active administrators', async () => {
    const directory = (members) => rows('select * from public.admin_nurse_names($1::uuid[])', members);
    await who('admin');
    assert.deepEqual(await directory([ids.nurse, ids.employer]), [{id: ids.nurse, name: 'nurse'}]);
    assert.deepEqual(await rows('select * from public.profiles where id=$1', ids.nurse), []);
    await who('nurse');
    assert.deepEqual(await directory([ids.stranger]), []);
    await who('employer');
    assert.deepEqual(await directory([ids.nurse]), []);
    await who();
    await assert.rejects(directory([ids.nurse]), /permission denied/);
  });

  await t.test('Calendar entries and activity are private and due reminders are deduplicated', async () => {
    await who('stranger');
    const insert = "insert into public.career_events (title,category,starts_at,ends_at,reminder_minutes) values ('License reminder','credential',now()+interval '5 minutes',now()+interval '1 hour',15)";
    await query(insert);
    await query('select public.sync_career_reminders()');
    await query('select public.sync_career_reminders()');
    const notices = await rows("select id, message from public.notifications where category='calendar'");
    assert.equal(notices.length, 1);
    await query('update public.notifications set dismissed=true where id=$1', notices[0].id);
    await query('select public.sync_career_reminders()');
    assert.equal((await rows("select id from public.notifications where category='calendar' and not dismissed")).length, 0);
    assert.equal((await one("select detail from public.career_activity where kind='calendar'")).detail, 'License reminder');
    await assert.rejects(query('update public.career_events set cpd_units=5'), /check constraint/);
    await who('nurse');
    assert.deepEqual(await rows('select * from public.career_events'), []);
    assert.deepEqual(await rows('select * from public.career_activity'), []);
    await who('employer');
    await assert.rejects(query(insert), /row-level security/);
  });

  await t.test('External application tracking is private to each nurse', async () => {
    const insert = "insert into public.external_job_applications (listing_key, title, listing_url) values ('lead:1', 'Nurse I', 'https://example.test/job')";
    await who('nurse');
    await query(insert);
    await assert.rejects(query(insert), /duplicate key/);
    assert.equal((await one('select title from public.external_job_applications')).title, 'Nurse I');
    await who('stranger');
    assert.deepEqual(await rows('delete from public.external_job_applications returning listing_key'), []);
    await query(insert);
    assert.equal((await rows('select listing_key from public.external_job_applications')).length, 1);
    await who('employer');
    assert.deepEqual(await rows('select * from public.external_job_applications'), []);
    await assert.rejects(query(insert), /row-level security/);
    await who();
    await assert.rejects(query('select * from public.external_job_applications'), /permission denied/);
    await who('nurse');
    assert.equal((await rows('delete from public.external_job_applications returning listing_key')).length, 1);
  });

  await t.test('CV privacy, stable links, revision checks, and NFC revocation', async () => {
    await who('unconfirmed');
    assert.deepEqual(await rows('select * from public.profiles'), []);
    await who('nurse');
    const {share_id, revision} = await one('select share_id, revision from public.cvs');
    assert.equal(revision, 0);
    await assert.rejects(query('select public.set_cv_sharing(true, false)'), /Save your CV/);
    await query("update public.cvs set data=$1, template='modern'", JSON.stringify({
      name: 'Ada Cruz, RN', email: 'personal@example.test', phone: '09123456789', experience: 'Community nursing',
      institution: 'Teaching College', technical_skills: 'Clinical charting', languages: 'English and Filipino',
      recognitions: 'Academic distinction', general_care: 'Vital signs', critical_care: 'Airway assessment',
      research: 'Patient education study', seminars: 'Infection prevention', leadership: 'Student council',
    }));
    await assert.rejects(query("update public.cvs set data='{\"private\":\"unexpected field\"}'"), /cv_document_fields/);
    await who();
    assert.equal(await share(share_id), null);
    await assert.rejects(query('select * from public.cvs'), /permission denied/);
    await who('stranger');
    assert.deepEqual(await rows('select * from public.cvs where id=$1', ids.nurse), []);
    await assert.rejects(query('update public.cvs set visible=true'), /permission denied/);
    await who('nurse');
    await query('select public.set_cv_sharing(true, false)');
    const photo = 'data:image/jpeg;base64,/9j/2Q==';
    await query('update public.profiles set photo=$1', photo);
    const {card_id} = await one("select public.set_nfc_card('activate') as card_id");
    assert.equal((await one("select public.set_nfc_card('activate') as card_id")).card_id, card_id);
    assert.notEqual(card_id, share_id);
    await who();
    const visible = await share(share_id);
    assert.deepEqual(visible.data, {name: 'Ada Cruz, RN', experience: 'Community nursing',
      institution: 'Teaching College', technical_skills: 'Clinical charting', languages: 'English and Filipino',
      recognitions: 'Academic distinction', general_care: 'Vital signs', critical_care: 'Airway assessment',
      research: 'Patient education study', seminars: 'Infection prevention', leadership: 'Student council'});
    assert.equal(visible.template, 'modern');
    assert.deepEqual(await share(card_id, true), visible);
    assert.equal(await share(card_id), null);
    await who('nurse');
    await assert.rejects(query("update public.cvs set data = data || '{\"colors\":{\"nursing\":{\"header\":\"red\"}}}'::jsonb"), /cv_document_fields/);
    await assert.rejects(query("update public.cvs set data = data || '{\"colors\":{\"classic\":{\"sidebar\":\"#ffffff\"}}}'::jsonb"), /cv_document_fields/);
    const colors = {nursing: {header: '#5e354b', 'photo-border': '#f4b860'}, modern: {name: '#400030'}};
    await query("update public.cvs set template='nursing', data = data || $1::jsonb where revision=1",
      JSON.stringify({experience: 'Ward and community nursing', colors}));
    assert.deepEqual(await rows("update public.cvs set template='classic' where revision=1 returning revision"), []);
    await query('select public.set_cv_sharing(true, true, true)');
    await who();
    assert.equal((await share(share_id)).data.experience, 'Ward and community nursing');
    assert.equal((await share(share_id)).template, 'nursing');
    assert.equal((await share(share_id)).photo, undefined);
    assert.deepEqual((await share(share_id)).data.colors, colors);
    assert.equal((await share(card_id, true)).data.email, 'personal@example.test');
    assert.equal((await share(card_id, true)).template, 'nursing');
    assert.equal((await share(card_id, true)).photo, photo);
    await assert.rejects(query('select public.set_cv_sharing(true, true, true)'), /permission denied/);
    await who('nurse');
    await query("select public.set_nfc_card('revoke')");
    const newCard = (await one("select public.set_nfc_card('activate') as card_id")).card_id;
    assert.notEqual(newCard, card_id);
    await who();
    assert.equal(await share(card_id, true), null);
    assert.ok(await share(share_id));
    assert.ok(await share(newCard, true));
    await who('nurse');
    await query('select public.set_cv_sharing(false, false)');
    await who();
    assert.equal(await share(share_id), null);
    assert.equal(await share(newCard, true), null);
    await who('nurse');
    await query('select public.set_cv_sharing(true, false)');
  });

  await t.test('Verified employers post vacancies and administrators approve publication', async () => {
    const post = (company) => one(
      "insert into public.jobs (company,title,location,market,work_type,description,qualifications,skills,min_years,contact_name,contact_email,contact_phone,contact_url,listing_photo) " +
      "values ($1,'Staff nurse','Manila','Philippines','Full-time','Provide patient care','RN and BLS',array['BLS'],2,'Nursing HR','hr@example.test','+63 2 1234 5678','https://example.test/recruiting',$2) returning id",
      company, 'data:image/jpeg;base64,/9j/2Q==');
    await who('employer');
    await query("update public.profiles set data='{\"organization\":\"Teaching Clinic\"}'");
    await assert.rejects(post('Teaching Clinic'), /row-level security/);
    await assert.rejects(query("update public.members set employer_status='verified'"), /permission denied/);
    await assert.rejects(query("select public.manage_member($1,'verified',false)", ids.employer), /Administrator/);
    await who('otherEmployer');
    await query("update public.profiles set data='{\"organization\":\"City Clinic\"}'");
    await who('admin');
    assert.equal((await rows('select * from public.members')).length, 6);
    assert.deepEqual(await rows('select * from public.profiles where id=$1', ids.nurse), []);
    await query("select public.manage_member($1,'verified',false)", ids.employer);
    await query("select public.manage_member($1,'verified',false)", ids.otherEmployer);
    await who('employer');
    await assert.rejects(post('Impersonated Clinic'), /row-level security/);
    const {id} = await post('Teaching Clinic');
    await assert.rejects(query("select public.review_job($1,'published','')", id), /unavailable/);
    await who();
    assert.deepEqual(await rows('select * from public.jobs'), []);
    await who('admin');
    await query("select public.review_job($1,'published','')", id);
    await who();
    assert.deepEqual(await one('select id, contact_name, contact_email, listing_photo from public.jobs'),
      {id, contact_name: 'Nursing HR', contact_email: 'hr@example.test', listing_photo: 'data:image/jpeg;base64,/9j/2Q=='});
  });

  await t.test('Job saves, attached CVs, interviews, and application changes respect ownership', async () => {
    await who('nurse');
    const job = (await one('select id from public.jobs')).id;
    await query('insert into public.saved_jobs (job_id) values ($1)', job);
    assert.equal((await one('select job_id from public.saved_jobs')).job_id, job);
    await query('delete from public.saved_jobs where job_id=$1', job);
    const application = (await one("select public.submit_application($1,'Application note',true) as id", job)).id;
    await assert.rejects(query("select public.submit_application($1,'',false)", job), /already exists/);
    await query('update public.members set notify_applications=false');
    await who('stranger');
    assert.deepEqual(await rows('select * from public.applications'), []);
    await who('otherEmployer');
    assert.deepEqual(await rows('select * from public.applications'), []);
    await assert.rejects(query("select public.change_application($1,'shortlisted',null,null,'Unauthorized message')", application), /unavailable/);
    await who('employer');
    const submitted = await one('select * from public.applications');
    assert.equal(submitted.candidate_email, 'nurse@example.test');
    assert.ok(!('email' in submitted.cv.data));
    assert.equal(submitted.cv.data.experience, 'Ward and community nursing');
    await query("select public.change_application($1,'shortlisted',null,null)", application);
    await assert.rejects(query("select public.change_application($1,'interview',now()-interval '1 hour','Room 4')", application), /future interview/);
    await assert.rejects(query("select public.change_application($1,'interview',now()+interval '1 day','Room 4',repeat('x',2001))", application), /2000 characters/);
    await query("select public.change_application($1,'interview',now()+interval '1 day','Room 4',' Please join us for an interview. ')", application);
    await query("select public.review_job($1,'closed','')", job);
    await who();
    assert.deepEqual(await rows('select * from public.jobs'), []);
    await who('nurse');
    assert.equal((await one('select interview_message from public.applications')).interview_message, 'Room 4');
    assert.equal((await one('select decision_message from public.applications')).decision_message, 'Please join us for an interview.');
    assert.match((await one("select message from public.notifications where message like 'Application submitted%'")).message, /Application submitted/);
    const notification = await one("select * from public.notifications where message like 'Interview invitation%'");
    assert.match(notification.message, /Interview invitation/);
    assert.equal(notification.detail, 'Please join us for an interview.');
    await query('update public.notifications set read=true where id=$1', notification.id);
    assert.equal((await one('select read from public.notifications where id=$1', notification.id)).read, true);
    await query("select public.respond_to_interview($1,'accepted')", application);
    assert.equal((await one('select interview_response from public.applications')).interview_response, 'accepted');
    await who('stranger');
    await assert.rejects(query("select public.respond_to_interview($1,'declined')", application), /Interview unavailable/);
    await who('nurse');
    await assert.rejects(query("select public.respond_to_interview($1,'reschedule')", application), /Provide a note/);
    await query("select public.respond_to_interview($1,'reschedule','Available after 2 PM')", application);
    await who('employer');
    assert.equal((await one('select interview_reply from public.applications')).interview_reply, 'Available after 2 PM');
    await who('nurse');
    assert.equal((await one('select status from public.jobs')).status, 'closed');
    await query("select public.change_application($1,'withdrawn',null,null)", application);
    assert.equal((await one('select status from public.applications')).status, 'withdrawn');
  });

  await t.test('Listing drafts, screening, private pay and recruiting actions respect ownership', async () => {
    const listingId = '50000000-0000-4000-8000-000000000001';
    const editId = '50000000-0000-4000-8000-000000000002';
    const details = {pay_visibility:'confidential', minimum_salary:'30000', require_cv:true, require_cover_letter:true,
      questions:[{text:'Available for night duty?', type:'yes_no', required:true, options:[]}]};
    const payload = {title:'Night shift nurse',location:'Manila',market:'Philippines',work_type:'Full-time',
      description:'Oversee patient care.',qualifications:'Nursing license',skills:['BLS'],min_years:0,salary:'30000',
      openings:2,contact_name:'',contact_email:'',contact_phone:'',contact_url:'',listing_details:details,
      publish_at: new Date(Date.now() + 86400000).toISOString()};
    await who('employer');
    await query('insert into public.job_listing_drafts (id,data) values ($1,$2::jsonb)', listingId, '{"minimum_salary":"30000"}');
    await who('otherEmployer');
    assert.deepEqual(await rows('select * from public.job_listing_drafts where id=$1', listingId), []);
    await assert.rejects(query('select public.submit_job_listing($1,$2::jsonb)',listingId, JSON.stringify(payload)), /Save your draft/);
    await who('employer');
    assert.equal((await one('select public.submit_job_listing($1,$2::jsonb) as id', listingId, JSON.stringify(payload))).id, listingId);
    assert.deepEqual(await rows('select * from public.job_listing_drafts where id=$1', listingId), []);
    assert.equal(Number((await one('select minimum_salary from public.job_listing_compensation where job_id=$1',listingId)).minimum_salary),30000);
    await who('nurse');
    assert.deepEqual(await rows('select * from public.jobs where id=$1',listingId), []);
    assert.deepEqual(await rows('select * from public.job_listing_compensation where job_id=$1',listingId), []);
    await who('admin');
    await query("select public.review_job($1,'published','')",listingId);
    await who('nurse');
    assert.deepEqual(await rows('select * from public.jobs where id=$1',listingId), []);
    await assert.rejects(query("select public.submit_application($1,'Cover letter',true)",listingId),/no longer accepting/);
    await who('employer');
    await query('insert into public.job_listing_drafts (id,target_job,data) values ($1,$2,$3::jsonb)',editId,listingId,'{"minimum_salary":"30000"}');
    await query('select public.submit_job_listing($1,$2::jsonb)',editId,JSON.stringify({...payload,publish_at:null}));
    await who('admin');
    await query("select public.review_job($1,'published','')",listingId);
    await who('nurse');
    const publicListing = await one('select salary,listing_details from public.jobs where id=$1',listingId);
    assert.equal(publicListing.salary, 'Confidential');
    assert.equal(publicListing.listing_details.minimum_salary, undefined);
    await query('select public.record_job_view($1)',listingId);
    await query('select public.record_job_view($1)',listingId);
    assert.equal((await one('select signed_in_views from public.jobs where id=$1', listingId)).signed_in_views, 1);
    await assert.rejects(query("select public.submit_application($1,'Cover letter',true)",listingId),/Answer all required/);
    const answers = '{"0":"Yes"}';
    await assert.rejects(query("select public.submit_application($1,'Cover letter',false,$2::jsonb)",listingId,answers),/Attach your saved/);
    await assert.rejects(query("select public.submit_application($1,'',true,$2::jsonb)",listingId,answers),/Include a cover letter/);
    const {id: appId} = await one("select public.submit_application($1,'Cover letter',true,$2::jsonb) as id",listingId,answers);
    await who('otherEmployer');
    assert.deepEqual(await rows('select * from public.employer_application_alerts where application_id=$1', appId), []);
    await assert.rejects(query("select public.manage_job_listing($1,'pause')",listingId),/unavailable/);
    await who('employer');
    assert.equal((await one('select screening_answers from public.applications where id=$1',appId)).screening_answers[0].value,'Yes');
    assert.equal((await one('select title from public.employer_application_alerts where application_id=$1',appId)).title,'Night shift nurse');
    await query("select public.extend_job_deadline($1,(now() at time zone 'Asia/Manila')::date+1)",listingId);
    await assert.rejects(query("select public.extend_job_deadline($1,(now() at time zone 'Asia/Manila')::date)",listingId),/later deadline/);
    await query("select public.manage_job_listing($1,'pause')",listingId);
    await who('stranger');
    assert.deepEqual(await rows('select * from public.jobs where id=$1',listingId), []);
    await assert.rejects(query("select public.submit_application($1,'Cover letter',true,$2::jsonb)",listingId,answers),/no longer accepting/);
    await who('employer');
    await query("select public.manage_job_listing($1,'resume')",listingId);
    await query("select public.manage_job_listing($1,'close')",listingId);
    await query("select public.manage_job_listing($1,'archive')",listingId);
    await assert.rejects(query("select public.manage_job_listing($1,'delete')",listingId),/applications can be archived/);
  });

  await t.test('CPD and support workflows scope unpublished and private records', async () => {
    const addCourse = () => one(
      "insert into public.cpd_listings (title,provider,mode,kind,start_date,fee,registration_url) " +
      "values ('Patient Safety','Training Center','Online','Webinar','2027-01-01','Free','https://example.test/course') returning id");
    await who('nurse');
    await assert.rejects(addCourse(), /row-level security/);
    const {ticket} = await one("select public.open_ticket(null,'Referral request','Referral assistance','Please help me find a referral.') as ticket");
    await who();
    assert.equal((await rows('select * from public.job_leads')).length, 26);
    await assert.rejects(query("update public.job_leads set title='Unauthorized edit'"), /permission denied/);
    assert.equal((await rows('select * from public.cpd_listings where source_listing')).length, 22);
    assert.deepEqual(await rows('select * from public.cpd_listings where not source_listing'), []);
    await assert.rejects(query("select public.open_ticket('guest@example.test','Referral request','Referral assistance','Please help me find a referral.')"), /Sign in/);
    await query("select public.open_ticket('guest+nfctest@example.test','Report a problem','NFC help','The card link needs review.')");
    await who('admin');
    const {id} = await addCourse();
    const saveProgram = () => query('insert into public.saved_cpd (cpd_id) values ($1)', id);
    await who('nurse');
    await assert.rejects(saveProgram(), /row-level security/);
    await who('admin');
    await assert.rejects(query('update public.cpd_listings set published=true where id=$1', id), /check constraint/);
    await query("update public.cpd_listings set published=true, units=3, accreditation='TEST-CPD' where id=$1", id);
    await query("update public.tickets set reply='Please send the vacancy details.',status='in_progress' where id=$1", ticket);
    assert.equal((await rows('select * from public.tickets')).length, 2);
    await who('stranger');
    assert.deepEqual(await rows('select * from public.tickets'), []);
    await who('nurse');
    assert.equal((await one('select reply from public.tickets')).reply, 'Please send the vacancy details.');
    await saveProgram();
    assert.equal((await one('select cpd_id from public.saved_cpd')).cpd_id, id);
    await who('stranger');
    assert.deepEqual(await rows('select * from public.saved_cpd'), []);
    await query('delete from public.saved_cpd where cpd_id=$1', id);
    await who('employer');
    await assert.rejects(saveProgram(), /row-level security/);
    await who();
    await assert.rejects(query('select * from public.saved_cpd'), /permission denied/);
    assert.equal(Number((await one('select units from public.cpd_listings where id=$1', id)).units), 3);
    await who('nurse');
    assert.equal((await one('select cpd_id from public.saved_cpd')).cpd_id, id);
  });

  await t.test('Suspension and account deletion remove access to cloud records', async () => {
    await who('nurse');
    const {share_id} = await one('select share_id from public.cvs');
    await who('admin');
    await query('select public.manage_member($1,null,true)', ids.nurse);
    await who();
    assert.equal(await share(share_id), null);
    await who('admin');
    await query('select public.manage_member($1,null,false)', ids.nurse);
    await who('nurse');
    await assert.rejects(query('select public.delete_my_account()'), /Confirm your password/);
    await who('nurse', [{method: 'password', timestamp: Math.floor(Date.now() / 1000)}]);
    await query('select public.delete_my_account()');
    assert.deepEqual(await rows('select * from public.cvs'), []);
    await who();
    assert.equal(await share(share_id), null);
    await db.exec('reset role');
    assert.equal((await one('select count(*)::int as count from public.applications')).count, 0);
    assert.equal((await one('select count(*)::int as count from public.saved_cpd')).count, 0);
    assert.equal((await one('select count(*)::int as count from public.tickets')).count, 1);
  });
});
