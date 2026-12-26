-- Both editions retain their current release switches and student eligibility.
-- Operator-managed grants in book_classroom now authorize reading by teachers.

do $check$
begin
  if (select md5(prosrc) from pg_proc where oid = 'chemistry_private.chem_book_request(text,text)'::regprocedure)
      is distinct from 'f6fa06e177b46502bd25fa2062fea2d4' then
    raise exception 'Unexpected reader version for chem_book_request';
  end if;
end;
$check$;

create or replace function chemistry_private.chem_book_request(gate text, actor text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  pdf bytea;
  is_teacher boolean;
  can_read boolean;
begin
  if gate is null or length(gate) <> 64 or not exists (
    select 1 from chemistry_private.gateway g where g.gate_hash = encode(sha256(convert_to(gate, 'UTF8')), 'hex')
  ) then raise insufficient_privilege; end if;
  if actor is null or actor !~ '^[a-f0-9]{64}$' then return null; end if;
  select exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) into is_teacher;
  if is_teacher then
    select exists (select 1 from chemistry_private.book_classroom c where c.teacher_hash = actor) into can_read;
  else
    select exists (select 1 from chemistry_private.student_access s where s.owner_hash = actor) into can_read;
  end if;
  if not can_read then return null; end if;
  if not exists (
    select 1 from chemistry_private.book_2017_release r
    where r.audience = 'students'
       or (r.audience = 'individual' and (
         is_teacher or exists (select 1 from chemistry_private.book_student b where b.student_hash = actor)
       ))
  ) then return null; end if;
  select string_agg(p.content, ''::bytea order by p.part) into pdf
    from chemistry_private.book_part p;
  if pdf is null or octet_length(pdf) <> 3162629 or
     encode(sha256(pdf), 'hex') <> '0df9b97dfd4611a310e3e6d57c2863396c7b823de9a6f65712c5a811797a27b1'
  then return null; end if;
  return replace(encode(pdf, 'base64'), E'\n', '');
end;
$$;

do $check$
begin
  if (select md5(prosrc) from pg_proc where oid = 'chemistry_private.chem_book_2021_request(text,text)'::regprocedure)
      is distinct from '7e9ebecdb1bd3a8ab4b2c72c56aacaaa' then
    raise exception 'Unexpected reader version for chem_book_2021_request';
  end if;
end;
$check$;

create or replace function chemistry_private.chem_book_2021_request(gate text, actor text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  pdf bytea;
  is_teacher boolean;
  can_read boolean;
begin
  if gate is null or length(gate) <> 64 or not exists (
    select 1 from chemistry_private.gateway g where g.gate_hash = encode(sha256(convert_to(gate, 'UTF8')), 'hex')
  ) then raise insufficient_privilege; end if;
  if actor is null or actor !~ '^[a-f0-9]{64}$' then return null; end if;
  select exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) into is_teacher;
  if is_teacher then
    select exists (select 1 from chemistry_private.book_classroom c where c.teacher_hash = actor) into can_read;
  else
    select exists (select 1 from chemistry_private.student_access s where s.owner_hash = actor) into can_read;
  end if;
  if not can_read then return null; end if;
  if not exists (select 1 from chemistry_private.book_2021_release where enabled) then return null; end if;
  select string_agg(p.content, ''::bytea order by p.part) into pdf
    from chemistry_private.book_2021_part p;
  if pdf is null or octet_length(pdf) <> 2086736 or
     encode(sha256(pdf), 'hex') <> 'ebda361474199505ca76b84192a1f0e9e3476ed46a16b132a4931bf719a627bd'
  then return null; end if;
  return replace(encode(pdf, 'base64'), E'\n', '');
end;
$$;
