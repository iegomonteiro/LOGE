-- Loge · contas de usuário (Supabase)
-- Cole este arquivo inteiro no SQL Editor do projeto LOGE e rode uma vez.
-- Cria a tabela de perfis ligada ao Auth, com RLS e trigger de cadastro.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (char_length(username) between 1 and 24),
  avatar_style text not null default 'notionists'
    check (avatar_style in ('notionists', 'notionists-neutral', 'micah', 'personas', 'lorelei', 'lorelei-neutral', 'dylan', 'miniavs', 'adventurer', 'adventurer-neutral', 'avataaars', 'avataaars-neutral', 'open-peeps', 'croodles', 'croodles-neutral', 'big-smile', 'big-ears', 'big-ears-neutral', 'bottts', 'bottts-neutral', 'fun-emoji', 'pixel-art', 'pixel-art-neutral', 'thumbs', 'shapes', 'rings', 'glass', 'identicon', 'initials')),
  avatar_seed text not null default 'loge'
    check (avatar_seed ~ '^[A-Za-z0-9_-]{1,64}$'),
  created_at timestamptz not null default now()
);

-- Nome de usuário único sem diferenciar maiúsculas/minúsculas
create unique index if not exists profiles_username_unico
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

-- Leitura pública (nome e avatar aparecem para os amigos na sala)
drop policy if exists "perfis sao publicos" on public.profiles;
create policy "perfis sao publicos"
  on public.profiles for select
  to anon, authenticated
  using (true);

-- Cada pessoa só cria/edita o próprio perfil
drop policy if exists "criar o proprio perfil" on public.profiles;
create policy "criar o proprio perfil"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "editar o proprio perfil" on public.profiles;
create policy "editar o proprio perfil"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;

-- Ao criar conta, já nasce o perfil com o nome escolhido no cadastro
-- (ou a parte do e-mail antes do @). Se o nome já existir, ganha um sufixo.
create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  nome text;
begin
  nome := nullif(trim(new.raw_user_meta_data ->> 'username'), '');
  if nome is null then
    nome := split_part(new.email, '@', 1);
  end if;
  nome := left(nome, 24);
  begin
    insert into public.profiles (id, username, avatar_style, avatar_seed)
    values (
      new.id,
      nome,
      coalesce(nullif(new.raw_user_meta_data ->> 'avatar_style', ''), 'notionists'),
      coalesce(nullif(new.raw_user_meta_data ->> 'avatar_seed', ''), 'loge')
    );
  exception when unique_violation then
    insert into public.profiles (id, username)
    values (new.id, left(nome, 17) || '-' || substr(new.id::text, 1, 6));
  end;
  return new;
end;
$$;

drop trigger if exists ao_criar_conta on auth.users;
create trigger ao_criar_conta
  after insert on auth.users
  for each row execute function public.criar_perfil();


-- Galeria expandida (29 estilos): para bancos onde a tabela já existe com o
-- check antigo de 3 estilos, rode este bloco uma vez para liberar os novos.
alter table public.profiles drop constraint if exists profiles_avatar_style_check;
alter table public.profiles add constraint profiles_avatar_style_check
  check (avatar_style in ('notionists', 'notionists-neutral', 'micah', 'personas', 'lorelei', 'lorelei-neutral', 'dylan', 'miniavs', 'adventurer', 'adventurer-neutral', 'avataaars', 'avataaars-neutral', 'open-peeps', 'croodles', 'croodles-neutral', 'big-smile', 'big-ears', 'big-ears-neutral', 'bottts', 'bottts-neutral', 'fun-emoji', 'pixel-art', 'pixel-art-neutral', 'thumbs', 'shapes', 'rings', 'glass', 'identicon', 'initials'));
