begin;
create table if not exists chemistry_private.progress_invitation (
    student_hash text primary key references chemistry_private.student_access(owner_hash) on delete cascade,
    code_hash text not null unique check (code_hash ~ '^[a-f0-9]{64}$'),
    expires_at timestamptz not null
);
create table if not exists chemistry_private.progress_access (
    student_hash text not null references chemistry_private.student_access(owner_hash) on delete cascade,
    teacher_hash text not null references chemistry_private.teacher(owner_hash) on delete cascade,
    granted_at timestamptz not null default now(),
    note text not null default '' check (char_length(note) <= 1500),
    primary key (student_hash, teacher_hash)
);
create index if not exists progress_access_teacher on chemistry_private.progress_access(teacher_hash);
alter table chemistry_private.progress_invitation enable row level security;
alter table chemistry_private.progress_access enable row level security;
commit;
