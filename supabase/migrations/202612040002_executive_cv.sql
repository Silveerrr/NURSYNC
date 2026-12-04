begin;

alter table public.cvs
  drop constraint cvs_template_check,
  add constraint cvs_template_check check (template in ('clinical', 'classic', 'modern', 'executive'));

commit;
