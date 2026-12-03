-- Profile photos. Each person may add one photo of themself in the profile;
-- it shows wherever their initials show now. Photos are private: only the
-- person and colleagues who share a company with them can open one, through
-- short-lived signed links.
--
-- Files live in the `avatars` bucket at `<user id>/<file>.jpg`. The app
-- shrinks a photo to a 512 px square JPEG before uploading it.

-- ---------------------------------------------------------------------------
-- Where a person's photo is
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column avatar_path text
  check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[a-z0-9-]{1,64}\.jpg$'));

grant update (avatar_path) on public.profiles to authenticated;
-- "edit own profile" already limits updates to the person's own row.

-- ---------------------------------------------------------------------------
-- The bucket
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The owner of a photo file: the user id its folder is named after, or null
-- for a name that does not follow the layout.
create function private.avatar_owner(object_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case
    when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9-]{1,64}\.jpg$'
    then split_part(object_name, '/', 1)::uuid
  end;
$$;
revoke all on function private.avatar_owner(text) from public;
grant execute on function private.avatar_owner(text) to authenticated;

-- Seeing a photo: your own, or a colleague's.
create policy "avatars: own and colleagues' photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and (private.avatar_owner(name) = (select auth.uid()) or private.shares_company(private.avatar_owner(name)))
  );

-- Adding, replacing and removing: only files in your own folder.
create policy "avatars: add own photo" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and private.avatar_owner(name) = (select auth.uid()));

create policy "avatars: replace own photo" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and private.avatar_owner(name) = (select auth.uid()))
  with check (bucket_id = 'avatars' and private.avatar_owner(name) = (select auth.uid()));

create policy "avatars: remove own photo" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and private.avatar_owner(name) = (select auth.uid()));
