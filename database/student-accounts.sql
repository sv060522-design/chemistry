begin;
alter table chemistry_private.student_attempt add column if not exists task_title text check (char_length(task_title) <= 120);
alter table chemistry_private.submission add column if not exists student_hash text references chemistry_private.student_access(owner_hash) on delete cascade;
create unique index if not exists submission_student_assignment on chemistry_private.submission(student_hash,code) where student_hash is not null;

create or replace function chemistry_private.student_activity(student_owner text, imported jsonb)
returns jsonb language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'reads', (select count(*) from chemistry_private.student_read r where r.student_hash=student_owner),
        'attempts', (select count(*) from chemistry_private.student_attempt a where a.student_hash=student_owner)
            + coalesce((select sum((entry.value->>'count')::int) from jsonb_each(imported) as entry),0),
        'written', (select count(*) from chemistry_private.written_work w where w.student_hash=student_owner),
        'submitted', (select count(*) from chemistry_private.submission b where b.student_hash=student_owner),
        'assigned', (select count(*) from chemistry_private.assignment a where a.assigned_student_hash=student_owner and not (a.content ? 'bankExercise'))
    );
$$;
revoke all on function chemistry_private.student_activity(text,jsonb) from public, anon, authenticated;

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
    shared_note text;
    assigned_codes jsonb;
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
            select 1 from chemistry_private.student_access s join chemistry_private.assignment a on a.code=target_code
            where s.owner_hash=actor and (a.owner_hash=s.teacher_hash or (
                a.assigned_student_hash=actor and exists(select 1 from chemistry_private.progress_access p
                    where p.student_hash=actor and p.teacher_hash=a.owner_hash)
            ))
        ) then
            insert into chemistry_private.student_attempt(id,student_hash,exercise,task_title,correct,details)
            select (entry->>'id')::uuid,actor,entry->>'exercise',entry->>'title',
                (entry->>'correct')::boolean,entry->'details'
            from jsonb_array_elements(coalesce(payload->'attempts','[]'::jsonb)) as entry;
        end if;
        return to_jsonb(was_submitted);
    end if;
        if actor is null then return null; end if;

    if operation = 'share-progress' then
        insert into chemistry_private.progress_invitation(student_hash,code_hash,expires_at)
        select s.owner_hash,payload->>'codeHash',now()+interval '30 minutes'
        from chemistry_private.student_access s where s.owner_hash=actor
        on conflict (student_hash) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at;
        return to_jsonb(found);
    end if;

    if operation in ('connect-progress','recover-progress') then
        perform pg_advisory_xact_lock(hashtextextended(actor,7));
        if not exists(select 1 from chemistry_private.teacher t where t.owner_hash=actor) then return null; end if;
        if operation='connect-progress' then
            select s.* into student from chemistry_private.progress_invitation i
            join chemistry_private.student_access s on s.owner_hash=i.student_hash
            where i.code_hash=payload->>'codeHash' and i.expires_at>now() for update of i;
        else
            select s.* into student from chemistry_private.student_access s
            where s.owner_hash=payload->>'studentHash' for update of s;
        end if;
        if not found then return null; end if;
        if student.teacher_hash<>actor then
            if not exists(select 1 from chemistry_private.progress_access p where p.student_hash=student.owner_hash and p.teacher_hash=actor)
            and (select count(*) from chemistry_private.progress_access p where p.teacher_hash=actor) >=12 then
                return jsonb_build_object('status','limit');
            end if;
            insert into chemistry_private.progress_access(student_hash,teacher_hash) values(student.owner_hash,actor)
            on conflict (student_hash,teacher_hash) do update set granted_at=now();
        end if;
        if operation='connect-progress' then
            delete from chemistry_private.progress_invitation i where i.student_hash=student.owner_hash;
        end if;
        return jsonb_build_object('id',student.id,'alias',student.alias,'createdAt',student.created_at,'owned',student.teacher_hash=actor);
    end if;

    if operation = 'revoke-progress' then
        if not exists(select 1 from chemistry_private.student_access s where s.owner_hash=actor) then return null; end if;
        delete from chemistry_private.progress_invitation i where i.student_hash=actor;
        delete from chemistry_private.progress_access p where p.student_hash=actor;
        return 'true'::jsonb;
    end if;

    if operation = 'teacher-add-student' then
        perform pg_advisory_xact_lock(hashtextextended(actor, 7));
        if not exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) then return null; end if;
        if (select count(*) from chemistry_private.student_access s where s.teacher_hash = actor) >= 12 then
            return jsonb_build_object('status','limit');
        end if;
        insert into chemistry_private.student_access(owner_hash,teacher_hash,alias)
        values (payload->>'owner',actor,payload->>'alias') returning * into student;
        return jsonb_build_object('id',student.id,'alias',student.alias,'createdAt',student.created_at,'owned',student.teacher_hash=actor);
    end if;

    if operation = 'teacher-list-students' then
        if not exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) then return null; end if;
        select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'alias',s.alias,'createdAt',s.created_at,'owned',s.teacher_hash=actor)
            order by s.created_at,s.id),'[]'::jsonb) into result
        from chemistry_private.student_access s where s.teacher_hash = actor
            or exists(select 1 from chemistry_private.progress_access p where p.student_hash=s.owner_hash and p.teacher_hash=actor);
        return result;
    end if;

    if operation = 'teacher-disconnect-student' then
        delete from chemistry_private.progress_access p using chemistry_private.student_access s
        where s.id=(payload->>'studentId')::uuid and s.owner_hash=p.student_hash and p.teacher_hash=actor;
        return to_jsonb(found);
    end if;

    if operation = 'teacher-delete-student' then
        perform pg_advisory_xact_lock(91674203);
        select s.* into student from chemistry_private.student_access s
        where s.id=(payload->>'studentId')::uuid and s.teacher_hash=actor for update of s;
        if not found then return null; end if;
        if student.alias is distinct from payload->>'alias'
            or chemistry_private.student_activity(student.owner_hash,student.imported) is distinct from payload->'activity' then
            return jsonb_build_object('status','changed');
        end if;
        select coalesce(jsonb_agg(a.code),'[]'::jsonb) into assigned_codes
        from chemistry_private.assignment a where a.assigned_student_hash=student.owner_hash and a.owner_hash=actor;
        delete from chemistry_private.student_access s where s.owner_hash=student.owner_hash and s.teacher_hash=actor;
        return jsonb_build_object('removedAssignments',assigned_codes);
    end if;

    if operation = 'teacher-assign' then
        perform pg_advisory_xact_lock(hashtextextended(actor, 0));
        if not exists (select 1 from chemistry_private.teacher t where t.owner_hash = actor) then return null; end if;
        if payload->>'studentId' is not null then
            select s.owner_hash into target_hash from chemistry_private.student_access s
            where s.id = (payload->>'studentId')::uuid and (s.teacher_hash = actor or exists(
                select 1 from chemistry_private.progress_access p where p.student_hash=s.owner_hash and p.teacher_hash=actor
            ));
            if not found then return null; end if;
        end if;
        insert into chemistry_private.assignment(code, owner_hash, content, assigned_student_hash)
        select target_code, actor, payload->'assignment', target_hash
        where octet_length((payload->'assignment')::text) <= 40000
          and (select count(*) from chemistry_private.assignment a where a.owner_hash = actor and not (a.content ? 'bankExercise')) < 30;
        return to_jsonb(found);
    end if;

    if operation in ('teacher-student','teacher-note') then
        select s.* into student from chemistry_private.student_access s
        where s.id = (payload->>'studentId')::uuid and (s.teacher_hash = actor or exists(
                select 1 from chemistry_private.progress_access p where p.student_hash=s.owner_hash and p.teacher_hash=actor
            ));
    else
        select s.* into student from chemistry_private.student_access s where s.owner_hash = actor;
    end if;
    if not found then return null; end if;

    case operation
        when 'teacher-note' then
            if student.teacher_hash<>actor then
                update chemistry_private.progress_access p set note=payload->>'note'
                where p.student_hash=student.owner_hash and p.teacher_hash=actor;
                return to_jsonb(found);
            end if;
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
                select p.note into shared_note from chemistry_private.progress_access p
                where p.student_hash=student.owner_hash and p.teacher_hash=actor;
                return result || jsonb_build_object(
                    'createdAt',student.created_at,'owned',student.teacher_hash=actor,
                    'activity',case when student.teacher_hash=actor then chemistry_private.student_activity(student.owner_hash,student.imported) else null end,
                    'note',case when student.teacher_hash=actor then student.note else coalesce(shared_note,'') end,
                    'writtenProgress',(
                        select coalesce(jsonb_object_agg(a.content->>'bankExercise',
                            case when w.reviewed_at is null then 'pending' else 'reviewed' end),'{}'::jsonb)
                        from chemistry_private.written_work w join chemistry_private.assignment a on a.code=w.code
                        where w.student_hash=student.owner_hash and a.content ? 'bankExercise'
                    ),
                    'personalVariants',(
                        select coalesce(jsonb_agg(jsonb_build_object(
                            'code',a.code,'title',a.content->>'title',
                            'status',case when w.reviewed_at is not null then 'reviewed' when w.id is not null then 'pending'
                                when b.student_hash is not null then 'done' else 'assigned' end,
                            'score',coalesce(w.score,b.correct),'maxScore',coalesce(w.max_score,b.total)
                        ) order by a.created_at desc),'[]'::jsonb)
                        from chemistry_private.assignment a
                        left join chemistry_private.written_work w on w.code=a.code and w.student_hash=student.owner_hash
                        left join chemistry_private.submission b on b.code=a.code and b.student_hash=student.owner_hash
                        where a.assigned_student_hash=student.owner_hash and a.owner_hash=actor and not (a.content ? 'bankExercise')
                    ),
                    'history',(
                    select coalesce(jsonb_agg(entry order by submitted desc),'[]'::jsonb) from (
                        select a.created_at as submitted, jsonb_build_object(
                            'id',a.id,'exercise',a.exercise,'title',a.task_title,'correct',a.correct,'details',a.details,'at',a.created_at
                        ) as entry from chemistry_private.student_attempt a where a.student_hash=student.owner_hash
                        order by a.created_at desc,a.id desc limit 120
                    ) as recent
                ));
            end if;
            return result || jsonb_build_object('connectedTeachers',(
                select count(*) from chemistry_private.progress_access p where p.student_hash=student.owner_hash
            ),'assignments',(
                select coalesce(jsonb_agg(jsonb_build_object(
                    'code',a.code,'title',a.content->>'title','written',a.content->>'reviewMode'='written',
                    'submitted',exists(select 1 from chemistry_private.written_work w where w.code=a.code and w.student_hash=student.owner_hash)
                        or exists(select 1 from chemistry_private.submission b where b.code=a.code and b.student_hash=student.owner_hash),
                    'score',(select b.correct from chemistry_private.submission b where b.code=a.code and b.student_hash=student.owner_hash),
                    'maxScore',(select b.total from chemistry_private.submission b where b.code=a.code and b.student_hash=student.owner_hash)
                ) order by a.created_at desc),'[]'::jsonb)
                from chemistry_private.assignment a where a.assigned_student_hash=student.owner_hash and not (a.content ? 'bankExercise')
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
