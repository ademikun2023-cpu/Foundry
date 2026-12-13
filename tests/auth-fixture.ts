export const authFields = `
  alter table auth.users add column email text, add column email_confirmed_at timestamptz,
    add column last_sign_in_at timestamptz, add column created_at timestamptz default now(),
    add column deleted_at timestamptz, add column banned_until timestamptz;
  create table auth.identities(user_id uuid, provider text, last_sign_in_at timestamptz);
`;
