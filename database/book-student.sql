-- Run after database/book.sql. No student is enrolled by this migration.
-- Individual access is independent of classroom membership and is not inherited.
-- Refuse to overwrite any later change to the original private reader.
do $check$
begin
  if (select md5(prosrc) from pg_proc where oid = 'chemistry_private.chem_book_request(text,text)'::regprocedure)
      is distinct from 'ac3eff5c13845c8b4e1f614cc257e0cc' then
    raise exception 'Unexpected reader version';
  end if;
end;
$check$;

create table chemistry_private.book_student (
  student_hash text primary key references chemistry_private.student_access(owner_hash) on delete cascade
);
alter table chemistry_private.book_student enable row level security;
revoke all on chemistry_private.book_student from public, anon, authenticated;

-- Keep the existing gateway, actor checks, classroom grants and PDF assembly.
-- CREATE OR REPLACE preserves the routine's existing owner and privileges.
create or replace function chemistry_private.chem_book_request(gate text, actor text)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if gate is null or length(gate) <> 64 or not exists (
    select 1 from chemistry_private.gateway g where g.gate_hash = encode(sha256(convert_to(gate, 'UTF8')), 'hex')
  ) then raise insufficient_privilege; end if;
  if actor is null or actor !~ '^[a-f0-9]{64}$' then return null; end if;
  if not exists (
    select 1 from chemistry_private.book_student b where b.student_hash = actor
  ) and not exists (
    select 1 from chemistry_private.book_classroom c
    where c.teacher_hash = actor or exists (
      select 1 from chemistry_private.student_access s
      where s.owner_hash = actor and (s.teacher_hash = c.teacher_hash or exists (
        select 1 from chemistry_private.progress_access a
        where a.student_hash = actor and a.teacher_hash = c.teacher_hash
      ))
    )
  ) then return null; end if;
  return (select replace(encode(string_agg(p.content, ''::bytea order by p.part), 'base64'), E'\n', '')
          from chemistry_private.book_part p);
end;
$$;
