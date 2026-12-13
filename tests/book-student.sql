-- Only for an empty disposable test database after applying book.sql and
-- book-student.sql. All test identities and PDF bytes are generated locally.
begin;
do $test$
declare
  test_gate text := encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex');
  teacher text := encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex');
  reader text := encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex');
  peer text := encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex');
  payload bytea := convert_to('synthetic reader fixture', 'UTF8');
begin
  if exists (select 1 from chemistry_private.gateway) or exists (select 1 from chemistry_private.book_part)
     or exists (select 1 from chemistry_private.student_access) then
    raise exception 'An empty test database is required';
  end if;
  insert into chemistry_private.gateway(gate_hash) values(encode(sha256(convert_to(test_gate, 'UTF8')),'hex'));
  insert into chemistry_private.teacher(owner_hash) values(teacher);
  insert into chemistry_private.student_access(owner_hash, teacher_hash, alias)
    values(reader, teacher, 'Reader'), (peer, teacher, 'Peer');
  insert into chemistry_private.book_part(part, content) values
    (1, substring(payload from 6)), (0, substring(payload from 1 for 5));
  if public.chem_book_request(test_gate, reader) is not null then
    raise exception 'Default grant is not permitted';
  end if;
  insert into chemistry_private.book_student(student_hash) values(reader);
  if decode(public.chem_book_request(test_gate, reader), 'base64') is distinct from payload
     or public.chem_book_request(test_gate, peer) is not null
     or public.chem_book_request(test_gate, teacher) is not null
     or public.chem_book_request(test_gate, null) is not null
     or public.chem_book_request(test_gate, 'invalid') is not null then
    raise exception 'Unexpected individual reader permissions';
  end if;
  begin
    perform public.chem_book_request(repeat('0',64), reader);
    raise exception 'Unexpected access with invalid gateway';
  exception when insufficient_privilege then null;
  end;
  if has_table_privilege('anon','chemistry_private.book_student','SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('authenticated','chemistry_private.book_student','SELECT,INSERT,UPDATE,DELETE') then
    raise exception 'Unexpected API table privileges';
  end if;
  delete from chemistry_private.student_access where owner_hash = reader;
  if exists(select 1 from chemistry_private.book_student where student_hash = reader)
     or public.chem_book_request(test_gate, reader) is not null then
    raise exception 'Grant persisted after deletion';
  end if;
  insert into chemistry_private.book_classroom(teacher_hash) values(teacher);
  if public.chem_book_request(test_gate, peer) is null or public.chem_book_request(test_gate, teacher) is null then
    raise exception 'Classroom grant regressed';
  end if;
end;
$test$;
rollback;
