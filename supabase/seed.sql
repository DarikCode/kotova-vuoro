-- Local development seed (runs on `supabase db reset`, never in production).
--
-- One company and three open invitations. Sign in at http://localhost:5174
-- with one of these addresses; the sign-in link arrives in the local test
-- inbox at http://127.0.0.1:55324 (nothing is really sent).
--
-- Addresses use the reserved .example domain (RFC 2606), so they can never
-- belong to a real person.

insert into public.companies (id, name, country, time_zone, locale)
values ('10000000-0000-4000-a000-000000000001', 'Kotova Oy', 'FI', 'Europe/Helsinki', 'fi');

insert into public.invitations (company_id, email, display_name, roles) values
  ('10000000-0000-4000-a000-000000000001', 'owner@vuorokone.example', 'Paula Paavola', '{owner,admin,dispatcher}'),
  ('10000000-0000-4000-a000-000000000001', 'supervisor@vuorokone.example', 'Olli Ojala', '{supervisor}'),
  ('10000000-0000-4000-a000-000000000001', 'aino@vuorokone.example', 'Aino Lehtinen', '{cleaner}');
