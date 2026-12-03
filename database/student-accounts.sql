begin;
alter table chemistry_private.student_attempt add column if not exists task_title text check (char_length(task_title) <= 120);
alter table chemistry_private.submission add column if not exists student_hash text references chemistry_private.student_access(owner_hash) on delete cascade;
create unique index if not exists submission_student_assignment on chemistry_private.submission(student_hash,code) where student_hash is not null;

create or replace function chemistry_private.chem_student_request(
    gate text, operation text, actor text, payload jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    student chemistry_private.student_access%rowtype;
    result jsonb;
    attempts jsonb;
    was_submitted boolean;
    read_lessons jsonb;
    target_hash text;
    target_code text := payload->>'code';
begin
    if gate is null or length(gate) <> 64 or not exists (
        select 1 from chemistry_private.gateway g where g.gate_hash = encode(sha256(convert_to(gate, 'UTF8')), 'hex')
    ) then raise insufficient_privilege; end if;
    if actor is not null and actor !~ '^[a-f0-9]{64}$' then return null; end if;

    if operation = 'open-assignment' then
        select a.content into result from chemistry_private.assignment a
        where a.code = target_code and (a.assigned_student_hash is null or a.assigned_student_hash = actor);
        return result;
    end if;
    if operation = 'submit-auto' then
        perform pg_advisory_xact_lock(hashtextextended(target_code,1));
        select a.content into result from chemistry_private.assignment a
        where a.code=target_code and coalesce(a.content->>'reviewMode','auto')='auto'
          and (a.assigned_student_hash is null or a.assigned_student_hash=actor);
        if not found then return null; end if;
        if actor is not null and not exists(select 1 from chemistry_private.student_access s where s.owner_hash=actor) then return null; end if;
        if actor is not null and exists(select 1 from chemistry_private.submission b where b.code=target_code and b.student_hash=actor) then
            return jsonb_build_object('status','duplicate');
        end if;
        insert into chemistry_private.submission(code,alias,correct,total,student_hash)
        select target_code,coalesce((select s.alias from chemistry_private.student_access s where s.owner_hash=actor),payload->>'alias'),
            (payload->>'correct')::integer,(payload->>'total')::integer,actor
        where (select count(*) from chemistry_private.submission b where b.code=target_code)<150;
        was_submitted := found;
        if was_submitted and actor is not null and exists (
            select 1 from chemistry_private.student_access s join chemistry_private.assignment a on a.owner_hash=s.teacher_hash
            where s.owner_hash=actor and a.code=target_code
        ) then
            insert into chemistry_private.student_attempt(id,student_hash,exercise,task_title,correct,details)
            select (entry->>'id')::uuid,actor,entry->>'exercise',entry->>'title',
                (entry->>'correct')::boolean,entry->'details'
            from jsonb_array_elements(coalesce(payload->'attempts','[]'::jsonb)) as entry;
        end if;
        return to_jsonb(was_submitted);
    end if;
        if actor is null then return null; end if;

    if operation = 'teacher-add-student' then
        perform pg_advisory_xact_lock(hashtextextended(actor, 7));
        if not exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) then return null; end if;
        if (select count(*) from chemistry_private.student_access s where s.teacher_hash = actor) >= 12 then
            return jsonb_build_object('status','limit');
        end if;
        insert into chemistry_private.student_access(owner_hash,teacher_hash,alias)
        values (payload->>'owner',actor,payload->>'alias') returning * into student;
        return jsonb_build_object('id',student.id,'alias',student.alias);
    end if;

    if operation = 'teacher-list-students' then
        if not exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) then return null; end if;
        select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'alias',s.alias) order by s.created_at),'[]'::jsonb) into result
        from chemistry_private.student_access s where s.teacher_hash = actor;
        return result;
    end if;

    if operation = 'teacher-assign' then
        perform pg_advisory_xact_lock(hashtextextended(actor, 0));
        if not exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) then return null; end if;
        if payload->>'studentId' is not null then
            select s.owner_hash into target_hash from chemistry_private.student_access s
            where s.id = (payload->>'studentId')::uuid and s.teacher_hash = actor;
            if not found then return null; end if;
        end if;
        insert into chemistry_private.assignment(code, owner_hash, content, assigned_student_hash)
        select target_code, actor, payload->'assignment', target_hash
        where octet_length((payload->'assignment')::text) <= 40000
          and (select count(*) from chemistry_private.assignment a where a.owner_hash = actor) < 30;
        return to_jsonb(found);
    end if;

    if operation in ('teacher-student','teacher-note') then
        select s.* into student from chemistry_private.student_access s
        where s.id = (payload->>'studentId')::uuid and s.teacher_hash = actor;
    else
        select s.* into student from chemistry_private.student_access s where s.owner_hash = actor;
    end if;
    if not found then return null; end if;

    case operation
        when 'teacher-note' then
            update chemistry_private.student_access s set note=payload->>'note' where s.owner_hash = student.owner_hash;
            return to_jsonb(found);
        when 'student-name' then
            update chemistry_private.student_access s set alias=payload->>'alias' where s.owner_hash = student.owner_hash;
            return to_jsonb(found);
        when 'student-import' then
            update chemistry_private.student_access s set imported=payload->'attempts'
            where s.owner_hash=student.owner_hash and s.imported is null;
            if found then
                insert into chemistry_private.student_read(student_hash,lesson)
                select student.owner_hash, lesson from jsonb_array_elements_text(payload->'read') as lesson on conflict do nothing;
            end if;
            return 'true'::jsonb;
        when 'lesson' then
            if (payload->>'read')::boolean then
                insert into chemistry_private.student_read(student_hash,lesson)
                values (student.owner_hash,payload->>'lesson') on conflict do nothing;
            else
                delete from chemistry_private.student_read r where r.student_hash=student.owner_hash and r.lesson=payload->>'lesson';
            end if;
            return 'true'::jsonb;
        when 'attempt' then
            insert into chemistry_private.student_attempt(id,student_hash,exercise,correct,details)
            select (entry->>'id')::uuid, student.owner_hash, entry->>'exercise',
                (entry->>'correct')::boolean, entry->'details'
            from jsonb_array_elements(payload->'attempts') as entry on conflict (id) do nothing;
            return 'true'::jsonb;
        when 'student-home', 'teacher-student' then
            select coalesce(jsonb_agg(r.lesson order by r.lesson),'[]'::jsonb)
            into read_lessons from chemistry_private.student_read r where r.student_hash=student.owner_hash;
            select coalesce(jsonb_object_agg(exercise, summary),'{}'::jsonb) into attempts from (
                select distinct on (a.exercise) a.exercise, jsonb_build_object(
                    'right',a.correct,'count',count(*) over(partition by a.exercise) + coalesce((student.imported->a.exercise->>'count')::integer,0)
                ) as summary
                from chemistry_private.student_attempt a where a.student_hash=student.owner_hash
                order by a.exercise,a.created_at desc,a.id desc
            ) as latest;
            result := jsonb_build_object('id',student.id,'alias',student.alias,'read',read_lessons,
                'attempts',coalesce(student.imported,'{}'::jsonb)||attempts);
            if operation = 'teacher-student' then
                return result || jsonb_build_object('note',student.note, 'history',(
                    select coalesce(jsonb_agg(entry order by submitted desc),'[]'::jsonb) from (
                        select a.created_at as submitted, jsonb_build_object(
                            'id',a.id,'exercise',a.exercise,'title',a.task_title,'correct',a.correct,'details',a.details,'at',a.created_at
                        ) as entry from chemistry_private.student_attempt a where a.student_hash=student.owner_hash
                        order by a.created_at desc,a.id desc limit 120
                    ) as recent
                ));
            end if;
            return result || jsonb_build_object('assignments',(
                select coalesce(jsonb_agg(jsonb_build_object(
                    'code',a.code,'title',a.content->>'title','written',a.content->>'reviewMode'='written',
                    'submitted',exists(select 1 from chemistry_private.written_work w where w.code=a.code and w.student_hash=student.owner_hash)
                        or exists(select 1 from chemistry_private.submission b where b.code=a.code and b.student_hash=student.owner_hash),
                    'score',(select b.correct from chemistry_private.submission b where b.code=a.code and b.student_hash=student.owner_hash),
                    'maxScore',(select b.total from chemistry_private.submission b where b.code=a.code and b.student_hash=student.owner_hash)
                ) order by a.created_at desc),'[]'::jsonb)
                from chemistry_private.assignment a where a.assigned_student_hash=student.owner_hash
            ));
        else
            return null;
    end case;
end;
$$;
revoke all on function chemistry_private.chem_student_request(text,text,text,jsonb) from public, anon, authenticated;
grant execute on function chemistry_private.chem_student_request(text,text,text,jsonb) to anon;

create or replace function public.chem_student_request(gate text, operation text, actor text, payload jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
    select chemistry_private.chem_student_request(gate, operation, actor, payload);
$$;
revoke all on function public.chem_student_request(text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.chem_student_request(text,text,text,jsonb) to anon;
commit;
