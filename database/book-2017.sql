-- Apply after book-student.sql. Preserve the existing file and individual grants.
-- Initial audience matches the previous individual release. Only the operator
-- may switch to 'students' after checking the complete authorised file.
do $check$
begin
  if (select md5(prosrc) from pg_proc where oid = 'chemistry_private.chem_book_request(text,text)'::regprocedure)
      is distinct from '0962cf5054005848d6f3b23913934508' then
    raise exception 'Unexpected reader version';
  end if;
end;
$check$;

create table chemistry_private.book_2017_release (
  singleton boolean primary key default true check (singleton),
  audience text not null default 'off' check (audience in ('off','individual','students'))
);
alter table chemistry_private.book_2017_release enable row level security;
revoke all on chemistry_private.book_2017_release from public, anon, authenticated;
insert into chemistry_private.book_2017_release(audience) values('individual');

-- This private function retains the existing RPC and its privileges. Neither
-- a classroom grant nor an old individual grant can bypass the student check.
create or replace function chemistry_private.chem_book_request(gate text, actor text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  pdf bytea;
begin
  if gate is null or length(gate) <> 64 or not exists (
    select 1 from chemistry_private.gateway g where g.gate_hash = encode(sha256(convert_to(gate, 'UTF8')), 'hex')
  ) then raise insufficient_privilege; end if;
  if actor is null or actor !~ '^[a-f0-9]{64}$'
     or not exists (select 1 from chemistry_private.student_access s where s.owner_hash = actor)
     or exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor)
     or not exists (
       select 1 from chemistry_private.book_2017_release r
       where r.audience = 'students' or (r.audience = 'individual' and exists (
         select 1 from chemistry_private.book_student b where b.student_hash = actor
       ))
     )
  then return null; end if;
  select string_agg(p.content, ''::bytea order by p.part) into pdf
    from chemistry_private.book_part p;
  if pdf is null or octet_length(pdf) <> 3162629 or
     encode(sha256(pdf), 'hex') <> '0df9b97dfd4611a310e3e6d57c2863396c7b823de9a6f65712c5a811797a27b1'
  then return null; end if;
  return replace(encode(pdf, 'base64'), E'\n', '');
end;
$$;
