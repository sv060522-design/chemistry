begin;
-- Only grants and the user-supplied PDF are stored here. Neither is in the public schema.
create table chemistry_private.book_classroom (
  teacher_hash text primary key references chemistry_private.teacher(owner_hash) on delete cascade
);
create table chemistry_private.book_part (
  part smallint primary key check (part between 0 and 63),
  content bytea not null check (octet_length(content) between 1 and 1048576)
);
alter table chemistry_private.book_classroom enable row level security;
alter table chemistry_private.book_part enable row level security;
revoke all on chemistry_private.book_classroom, chemistry_private.book_part from public, anon, authenticated;

create function chemistry_private.chem_book_request(gate text, actor text)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if gate is null or length(gate) <> 64 or not exists (
    select 1 from chemistry_private.gateway g where g.gate_hash = encode(sha256(convert_to(gate, 'UTF8')), 'hex')
  ) then raise insufficient_privilege; end if;
  if actor is null or actor !~ '^[a-f0-9]{64}$' then return null; end if;
  if not exists (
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
revoke all on function chemistry_private.chem_book_request(text,text) from public, anon, authenticated;
grant execute on function chemistry_private.chem_book_request(text,text) to anon;

create function public.chem_book_request(gate text, actor text)
returns text language sql stable security invoker set search_path = '' as $$
  select chemistry_private.chem_book_request(gate,actor);
$$;
revoke all on function public.chem_book_request(text,text) from public, anon, authenticated;
grant execute on function public.chem_book_request(text,text) to anon;
commit;
