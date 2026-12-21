-- 수업도우미 · Supabase 설정 (SQL Editor 에 붙여 넣고 Run 한 번)
-- 학생마다 자기 개인 설정과 노트만 보고 고칠 수 있어요 (행 단위 보안, RLS)

-- 1) 개인 설정: 첫 설정(필요한 도움·번역 언어·자막 크기)과 이름
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  school text not null default '',
  needs text[] not null default '{}',
  lang text not null default 'off',
  cap int not null default 32,
  theme text not null default 'system',
  onboarded boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 2) 수업 노트: 앱의 노트 한 장을 그대로 (칠판 사진은 용량 때문에 기기에만 남겨요)
create table if not exists public.notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id bigint not null,
  subject text not null default '',
  date bigint not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists notes_user_date on public.notes (user_id, date desc);

alter table public.profiles enable row level security;
alter table public.notes enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own notes" on public.notes;
create policy "own notes" on public.notes
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
