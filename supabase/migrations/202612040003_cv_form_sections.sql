begin;

create or replace function nursync_private.cv_fields(d jsonb, contacts boolean) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from jsonb_each(d)
  where jsonb_typeof(value) = 'string' and (
    key in ('name','headline','location','institution','summary','education','recognitions',
      'qualifications','experience','skills','technical_skills','languages','general_care',
      'critical_care','research','seminars','leadership','certifications')
    or (contacts and key in ('email','phone'))
  );
$$;

commit;
