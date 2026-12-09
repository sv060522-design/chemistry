create schema if not exists chemistry_private;
revoke all on schema chemistry_private from public, anon, authenticated;

create table if not exists chemistry_private.gateway (
    singleton boolean primary key default true check (singleton),
    gate_hash text not null check (length(gate_hash) = 64)
);
create table if not exists chemistry_private.backup (
    owner_hash text primary key,
    progress jsonb not null,
    updated_at timestamptz not null default now()
);
create table if not exists chemistry_private.teacher (
    owner_hash text primary key,
    created_at timestamptz not null default now()
);
create table if not exists chemistry_private.assignment (
    code text primary key,
    owner_hash text not null references chemistry_private.teacher(owner_hash) on delete cascade,
    content jsonb not null,
    created_at timestamptz not null default now()
);
create index if not exists assignment_owner_idx on chemistry_private.assignment(owner_hash, created_at desc);
create table if not exists chemistry_private.submission (
    id bigint generated always as identity primary key,
    code text not null references chemistry_private.assignment(code) on delete cascade,
    alias text not null check (char_length(alias) between 1 and 24),
    correct integer not null,
    total integer not null check (total between 1 and 30 and correct between 0 and total),
    created_at timestamptz not null default now()
);
create index if not exists submission_code_idx on chemistry_private.submission(code, created_at desc);
alter table chemistry_private.gateway enable row level security;
alter table chemistry_private.backup enable row level security;
alter table chemistry_private.teacher enable row level security;
alter table chemistry_private.assignment enable row level security;
alter table chemistry_private.submission enable row level security;

create or replace function chemistry_private.chem_school_request(
    gate text, operation text, owner text default null,
    invitation text default null, payload jsonb default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    result jsonb;
begin
    -- The gateway only grants access to the Next.js API. Every private read also checks its ownership key.
    if gate is null or length(gate) <> 64 or not exists (
        select 1 from chemistry_private.gateway g
        where g.gate_hash = encode(sha256(convert_to(gate, 'UTF8')), 'hex')
    ) then
        raise insufficient_privilege;
    end if;
    if owner is not null and owner !~ '^[a-f0-9]{64}$' then return null; end if;
    if invitation is not null and invitation !~ '^[a-f0-9]{24}$' then return null; end if;
    case operation
        when 'backup-create' then
            perform pg_advisory_xact_lock(91674201);
            insert into chemistry_private.backup(owner_hash, progress)
            select owner, payload where owner is not null and octet_length(payload::text) <= 80000
              and (select count(*) from chemistry_private.backup) < 1500;
            return to_jsonb(found);
        when 'backup-update' then
            update chemistry_private.backup b set progress = payload, updated_at = now()
            where b.owner_hash = owner and octet_length(payload::text) <= 80000;
            return to_jsonb(found);
        when 'backup-get' then
            select b.progress into result from chemistry_private.backup b where b.owner_hash = owner;
            return result;
        when 'backup-delete' then
            delete from chemistry_private.backup b where b.owner_hash = owner;
            return to_jsonb(found);
        when 'teacher-create' then
            perform pg_advisory_xact_lock(91674202);
            insert into chemistry_private.teacher(owner_hash)
            select owner where owner is not null and (select count(*) from chemistry_private.teacher) < 200;
            return to_jsonb(found);
        when 'teacher-list' then
            if not exists (select 1 from chemistry_private.teacher t where t.owner_hash = owner) then return null; end if;
            select coalesce(jsonb_agg(jsonb_build_object(
                'code', a.code, 'title', a.content->>'title', 'results', (
                    select coalesce(jsonb_agg(jsonb_build_object(
                        'alias', s.alias, 'correct', s.correct, 'total', s.total, 'created_at', s.created_at
                    ) order by s.created_at desc), '[]'::jsonb)
                    from chemistry_private.submission s where s.code = a.code
                )
            ) order by a.created_at desc), '[]'::jsonb)
            into result from chemistry_private.assignment a where a.owner_hash = owner and not (a.content ? 'bankExercise');
            return result;
        when 'assignment-create' then
            perform pg_advisory_xact_lock(hashtextextended(owner, 0));
            insert into chemistry_private.assignment(code, owner_hash, content)
            select invitation, owner, payload where invitation is not null and octet_length(payload::text) <= 40000
              and exists (select 1 from chemistry_private.teacher t where t.owner_hash = owner)
              and (select count(*) from chemistry_private.assignment a where a.owner_hash = owner) < 30;
            return to_jsonb(found);
        when 'assignment-get' then
            select a.content into result from chemistry_private.assignment a where a.code = invitation;
            return result;
        when 'submission-create' then
            perform pg_advisory_xact_lock(hashtextextended(invitation, 1));
            insert into chemistry_private.submission(code, alias, correct, total)
            select invitation, payload->>'alias', (payload->>'correct')::integer, (payload->>'total')::integer
            where exists (select 1 from chemistry_private.assignment a where a.code = invitation)
              and (select count(*) from chemistry_private.submission s where s.code = invitation) < 150;
            return to_jsonb(found);
        else
            return null;
    end case;
end;
$$;
revoke all on function chemistry_private.chem_school_request(text,text,text,text,jsonb) from public, anon, authenticated;
grant usage on schema chemistry_private to anon;
grant execute on function chemistry_private.chem_school_request(text,text,text,text,jsonb) to anon;

create or replace function public.chem_school_request(
    gate text, operation text, owner text default null,
    invitation text default null, payload jsonb default null
) returns jsonb language sql security invoker set search_path = '' as $$
    select chemistry_private.chem_school_request(gate, operation, owner, invitation, payload);
$$;
revoke all on function public.chem_school_request(text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.chem_school_request(text,text,text,text,jsonb) to anon;
