begin;

create function nursync_private.valid_cv_colors(colors jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(colors) = 'object' and not exists (
    select 1
    from jsonb_each(case when jsonb_typeof(colors) = 'object' then colors else '{}'::jsonb end) as t(template, palette)
    where t.template not in ('clinical','classic','modern','executive','nursing')
      or jsonb_typeof(t.palette) <> 'object'
      or exists (
        select 1
        from jsonb_each(case when jsonb_typeof(t.palette) = 'object' then t.palette else '{}'::jsonb end) as c(element, value)
        where jsonb_typeof(c.value) <> 'string' or c.value #>> '{}' !~ '^#[0-9A-Fa-f]{6}$'
          or not (
            c.element in ('paper','body','name','headline','headings','contact','divider')
            or (t.template = 'executive' and c.element in ('gradient-start','gradient-end','photo-border'))
            or (t.template = 'nursing' and c.element in ('header','sidebar','timeline','marker','photo-border'))
          )
      )
  );
$$;

revoke all on function nursync_private.valid_cv_colors(jsonb) from public, anon;
grant execute on function nursync_private.valid_cv_colors(jsonb) to authenticated;

create or replace function nursync_private.cv_fields(d jsonb, contacts boolean) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from jsonb_each(d)
  where (jsonb_typeof(value) = 'string' and (
    key in ('name','headline','location','institution','summary','education','recognitions',
      'qualifications','experience','skills','technical_skills','languages','general_care',
      'critical_care','research','seminars','leadership','certifications')
    or (contacts and key in ('email','phone'))
  )) or (key = 'colors' and nursync_private.valid_cv_colors(value));
$$;

commit;
