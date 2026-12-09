begin;

create table if not exists chemistry_private.student_access (
    owner_hash text primary key,
    id uuid not null unique default gen_random_uuid(),
    teacher_hash text not null references chemistry_private.teacher(owner_hash) on delete cascade,
    alias text not null check (char_length(alias) between 1 and 24),
    note text not null default '' check (char_length(note) <= 1500),
    imported jsonb,
    created_at timestamptz not null default now()
);

create index if not exists student_teacher_idx on chemistry_private.student_access(teacher_hash);
alter table chemistry_private.assignment add column if not exists assigned_student_hash text references chemistry_private.student_access(owner_hash) on delete cascade;
create index if not exists assignment_student_idx on chemistry_private.assignment(assigned_student_hash) where assigned_student_hash is not null;

create table if not exists chemistry_private.student_read (
    student_hash text not null references chemistry_private.student_access(owner_hash) on delete cascade,
    lesson text not null check (char_length(lesson) between 1 and 64),
    primary key (student_hash,lesson)
);
create table if not exists chemistry_private.student_attempt (
    id uuid primary key,
    student_hash text not null references chemistry_private.student_access(owner_hash) on delete cascade,
    exercise text not null check (char_length(exercise) between 1 and 64),
    correct boolean not null,
    details jsonb not null check (octet_length(details::text) <= 16000),
    created_at timestamptz not null default now()
);
create index if not exists student_attempt_history on chemistry_private.student_attempt(student_hash,created_at desc);
alter table chemistry_private.student_read enable row level security;
alter table chemistry_private.student_attempt enable row level security;

create table if not exists chemistry_private.written_work (
    id uuid primary key,
    code text not null references chemistry_private.assignment(code) on delete cascade,
    student_hash text not null references chemistry_private.student_access(owner_hash) on delete cascade,
    alias text not null check (char_length(alias) between 1 and 24),
    created_at timestamptz not null default now(),
    reviewed_at timestamptz,
    feedback text check (char_length(feedback) <= 1500),
    score integer,
    max_score integer,
    constraint valid_score check (
        (score is null and max_score is null) or
        (score is not null and max_score is not null and score between 0 and max_score and max_score between 1 and 1000)
    ),
    unique (student_hash, code)
);
create index if not exists written_work_assignment on chemistry_private.written_work(code, created_at desc);

create table if not exists chemistry_private.work_file (
    id uuid primary key default gen_random_uuid(),
    work_id uuid not null references chemistry_private.written_work(id) on delete cascade,
    side text not null check (side in ('student','teacher')),
    position integer not null check (position between 1 and 4),
    name text not null check (char_length(name) between 1 and 110),
    mime text not null check (mime in ('image/jpeg','image/png','image/webp','application/pdf')),
    content bytea not null check (octet_length(content) between 12 and 2097152),
    size_bytes integer generated always as (octet_length(content)) stored,
    unique (work_id, side, position)
);

create table if not exists chemistry_private.authored_written_solution (
    exercise text primary key check (char_length(exercise) between 1 and 64),
    steps jsonb not null check (jsonb_typeof(steps)='array' and jsonb_array_length(steps)>0)
);
alter table chemistry_private.authored_written_solution enable row level security;

alter table chemistry_private.student_access enable row level security;
alter table chemistry_private.written_work enable row level security;
alter table chemistry_private.work_file enable row level security;

create or replace function chemistry_private.chem_work_request(
    gate text, operation text, actor text, payload jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    result jsonb;
    work_row chemistry_private.written_work%rowtype;
    invitation text;
    file_batch jsonb;
    byte_count bigint;
    used_bytes bigint;
    file_side text;
    reviewer text;
begin
    if gate is null or length(gate) <> 64 or not exists (
        select 1 from chemistry_private.gateway g where g.gate_hash = encode(sha256(convert_to(gate, 'UTF8')), 'hex')
    ) then raise insufficient_privilege; end if;
    if actor is null or actor !~ '^[a-f0-9]{64}$' then return null; end if;

    if operation in ('student-list', 'teacher-list') then
        if operation = 'student-list' and not exists (select 1 from chemistry_private.student_access s where s.owner_hash = actor) then return null; end if;
        if operation = 'teacher-list' and not exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) then return null; end if;
        select coalesce(jsonb_agg(entry order by submitted desc), '[]'::jsonb) into result from (
            select w.created_at as submitted, jsonb_build_object(
                'id',w.id,'code',w.code,'title',a.content->>'title','alias',w.alias,
                'createdAt',w.created_at,'reviewedAt',w.reviewed_at,'feedback',w.feedback,
                'score',w.score,'maxScore',w.max_score,'reviewSources',
                    case when operation = 'teacher-list' or w.reviewed_at is not null then a.content else null end,
                'authoredSolutions',case when operation = 'teacher-list' or w.reviewed_at is not null then (
                    select coalesce(jsonb_object_agg(c.exercise,c.steps),'{}'::jsonb)
                    from chemistry_private.authored_written_solution c
                    where c.exercise in (select jsonb_array_elements_text(a.content->'builtIn'))
                ) else null end,
                'files',coalesce((
                    select jsonb_agg(jsonb_build_object('id',f.id,'side',f.side,'name',f.name,'bytes',f.size_bytes) order by f.side,f.position)
                    from chemistry_private.work_file f where f.work_id = w.id
                ), '[]'::jsonb)
            ) as entry
            from chemistry_private.written_work w join chemistry_private.assignment a on a.code = w.code
            where (operation = 'student-list' and w.student_hash = actor)
               or (operation = 'teacher-list' and a.owner_hash = actor)
            order by w.created_at desc limit 200
        ) as visible_work;
        return result;
    end if;

    if operation in ('student-file','teacher-file') then
        select jsonb_build_object('name',f.name,'mime',f.mime,'data',replace(encode(f.content,'base64'), E'\n','')) into result
        from chemistry_private.work_file f
        join chemistry_private.written_work w on w.id = f.work_id
        join chemistry_private.assignment a on a.code = w.code
        where f.id = (payload->>'file')::uuid and (
            (operation = 'student-file' and w.student_hash = actor)
            or (operation = 'teacher-file' and a.owner_hash = actor)
        );
        return result;
    end if;

    if operation = 'withdraw' then
        delete from chemistry_private.written_work w
        where w.id = (payload->>'id')::uuid and w.student_hash = actor and w.reviewed_at is null;
        return to_jsonb(found);
    end if;

    if operation not in ('send','send-bank','review') then return null; end if;
    file_batch := payload->'files';
    if jsonb_typeof(file_batch) is distinct from 'array' or jsonb_array_length(file_batch) > 4 then return null; end if;
    if operation in ('send','send-bank') and jsonb_array_length(file_batch) = 0 then return null; end if;
    select coalesce(sum(octet_length(decode(item->>'data','base64'))), 0)
    into byte_count from jsonb_array_elements(file_batch) as item;
    if byte_count > 2097152 then return jsonb_build_object('status','limit'); end if;

    -- Serialize writes that change the shared upload quota, alongside submission-id checks.
    perform pg_advisory_xact_lock(91674203);
    select coalesce(sum(f.size_bytes),0) into used_bytes from chemistry_private.work_file f;
    if operation in ('send','send-bank') then
        invitation := payload->>'code';
        if operation = 'send-bank' then
            select coalesce((select p.teacher_hash from chemistry_private.progress_access p where p.student_hash=actor
                order by p.granted_at desc,p.teacher_hash limit 1),s.teacher_hash)
            into reviewer from chemistry_private.student_access s where s.owner_hash=actor;
            if not found then return null; end if;
        else
            if not exists (
                select 1 from chemistry_private.assignment a join chemistry_private.student_access s on s.owner_hash=actor
                where a.code = invitation and a.content->>'reviewMode' = 'written'
                  and (a.assigned_student_hash = actor or (a.assigned_student_hash is null and a.owner_hash=s.teacher_hash))
                  and (a.owner_hash=s.teacher_hash or exists(
                      select 1 from chemistry_private.progress_access p where p.student_hash=actor and p.teacher_hash=a.owner_hash
                  ))
            ) then return null; end if;
        end if;
        select * into work_row from chemistry_private.written_work w where w.student_hash = actor and w.code = invitation;
        if found then
            return jsonb_build_object('status',case when work_row.id = (payload->>'id')::uuid then 'ok' else 'duplicate' end);
        end if;
        if used_bytes + byte_count > 100663296
            or (select count(*) from chemistry_private.written_work w where w.code = invitation) >= 60
            or (select count(*) from chemistry_private.written_work w where w.student_hash = actor) >= 120
        then return jsonb_build_object('status','limit'); end if;
        if operation='send-bank' then
            insert into chemistry_private.assignment(code,owner_hash,content,assigned_student_hash)
            values(invitation,reviewer,payload->'assignment',actor) on conflict (code) do nothing;
            if not exists(select 1 from chemistry_private.assignment a
                where a.code=invitation and a.assigned_student_hash=actor and a.content->>'bankExercise'=payload->>'exercise') then
                return null;
            end if;
            -- After withdrawal, a fresh submission goes to the currently linked reviewer.
            update chemistry_private.assignment a set owner_hash=reviewer where a.code=invitation and a.owner_hash<>reviewer;
        end if;
        insert into chemistry_private.written_work(id,code,student_hash,alias)
        select (payload->>'id')::uuid,invitation,actor,s.alias from chemistry_private.student_access s where s.owner_hash=actor returning * into work_row;
        file_side := 'student';
    else
        select w.* into work_row
        from chemistry_private.written_work w join chemistry_private.assignment a on a.code = w.code
        where w.id = (payload->>'id')::uuid and a.owner_hash = actor for update of w;
        if not found then return null; end if;
        if used_bytes + byte_count - (
            select coalesce(sum(f.size_bytes),0) from chemistry_private.work_file f where f.work_id = work_row.id and f.side = 'teacher'
        ) > 100663296 then return jsonb_build_object('status','limit'); end if;
        update chemistry_private.written_work
        set feedback = payload->>'feedback', score = (payload->>'score')::integer,
            max_score = (payload->>'maxScore')::integer, reviewed_at = now()
        where id = work_row.id;
        if jsonb_array_length(file_batch) > 0 then
            delete from chemistry_private.work_file where work_id = work_row.id and side = 'teacher';
        end if;
        file_side := 'teacher';
    end if;

    insert into chemistry_private.work_file(work_id,side,position,name,mime,content)
    select work_row.id,file_side,position::integer,item->>'name',item->>'mime',decode(item->>'data','base64')
    from jsonb_array_elements(file_batch) with ordinality as batch(item,position);
    return jsonb_build_object('status','ok');
end;
$$;
revoke all on function chemistry_private.chem_work_request(text,text,text,jsonb) from public, anon, authenticated;
grant usage on schema chemistry_private to anon;
grant execute on function chemistry_private.chem_work_request(text,text,text,jsonb) to anon;

create or replace function public.chem_work_request(gate text, operation text, actor text, payload jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
    select chemistry_private.chem_work_request(gate, operation, actor, payload);
$$;
revoke all on function public.chem_work_request(text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.chem_work_request(text,text,text,jsonb) to anon;

commit;
