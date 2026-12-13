-- Independent of the older individually licensed copy. No book bytes in Git.
-- Apply after the school/reader schema using a migration transaction.
create table chemistry_private.book_2021_part (
  part smallint primary key check (part between 0 and 63),
  content bytea not null check (octet_length(content) between 1 and 524288)
);
alter table chemistry_private.book_2021_part enable row level security;
revoke all on chemistry_private.book_2021_part from public, anon, authenticated;

-- Keep the publication switch off until the complete edition has been verified.
-- Reversing the switch immediately disables future reads without changing any accounts.
create table chemistry_private.book_2021_release (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
alter table chemistry_private.book_2021_release enable row level security;
revoke all on chemistry_private.book_2021_release from public, anon, authenticated;
insert into chemistry_private.book_2021_release(enabled) values(false);

create function chemistry_private.chem_book_2021_request(gate text, actor text)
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
     or not exists (select 1 from chemistry_private.book_2021_release where enabled)
  then return null; end if;
  select string_agg(p.content, ''::bytea order by p.part) into pdf
    from chemistry_private.book_2021_part p;
  if pdf is null or octet_length(pdf) <> 2086736 or
     encode(sha256(pdf), 'hex') <> 'ebda361474199505ca76b84192a1f0e9e3476ed46a16b132a4931bf719a627bd'
  then return null; end if;
  return replace(encode(pdf, 'base64'), E'\n', '');
end;
$$;
revoke all on function chemistry_private.chem_book_2021_request(text,text) from public, anon, authenticated;
grant execute on function chemistry_private.chem_book_2021_request(text,text) to anon;

create function public.chem_book_2021_request(gate text, actor text)
returns text language sql stable security invoker set search_path = '' as $$
  select chemistry_private.chem_book_2021_request(gate,actor);
$$;
revoke all on function public.chem_book_2021_request(text,text) from public, anon, authenticated;
grant execute on function public.chem_book_2021_request(text,text) to anon;
