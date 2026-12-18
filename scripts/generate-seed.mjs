#!/usr/bin/env node
// Generates supabase/seed.sql: local-dev overrides plus a deterministic set of
// dummy churches, people, groups and follow-up history.
//
//   node scripts/generate-seed.mjs            # rewrite supabase/seed.sql
//   node scripts/generate-seed.mjs --check    # exit 1 if seed.sql is out of date
//
// Rules (see docs/guides/dummy-data.md):
// - Nothing here may come from production. Every person is invented.
// - Phone numbers use Ofcom's drama range (07700 900000-900999), London numbers use
//   020 7946 0000-0999 and emails use example.com, so nothing can reach a real person.
// - Every auth user has raw_app_meta_data.seed = true. dev-impersonate-user only
//   works on users with that flag.
// - Output is deterministic (fixed PRNG seed, fixed base date), so the file only
//   changes when this script changes.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEED_PATH = path.join(ROOT, 'supabase', 'seed.sql');
const BASE_DATE = Date.parse('2026-12-01T09:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------- helpers

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261207);
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Stable UUIDs derived from a name, so ids don't shift when data is added elsewhere.
// Version nibble 8 marks a custom (RFC 9562) UUID built from a SHA-256 hash.
function uuid(name) {
  const h = crypto
    .createHash('sha256')
    .update(`vineme-seed:${name}`)
    .digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const iso = (ms) => new Date(ms).toISOString();
const daysAgo = (d, hour = 0) =>
  iso(BASE_DATE - d * DAY + hour * 60 * 60 * 1000);

function lit(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return `ARRAY[${v.map(lit).join(', ')}]::text[]`;
  if (typeof v === 'object') return `${lit(JSON.stringify(v))}::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

function insert(table, rows, { onConflict = 'DO NOTHING' } = {}) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const values = rows
    .map((r) => `  (${cols.map((c) => lit(r[c])).join(', ')})`)
    .join(',\n');
  return `INSERT INTO ${table} (${cols.map((c) => `"${c}"`).join(', ')}) VALUES\n${values}\nON CONFLICT ${onConflict};\n`;
}

// ---------------------------------------------------------------- source data

const FIRST = [
  'Amara',
  'Ben',
  'Chloe',
  'Daniel',
  'Esther',
  'Femi',
  'Grace',
  'Harry',
  'Isla',
  'Jonah',
  'Kemi',
  'Liam',
  'Maya',
  'Noah',
  'Olivia',
  'Priya',
  'Reuben',
  'Sofia',
  'Theo',
  'Uche',
  'Hannah',
  'Wei',
  'Yasmin',
  'Zach',
  'Abigail',
  'Callum',
  'Deborah',
  'Ethan',
  'Funmi',
  'Gabriel',
  'Imogen',
  'Joel',
  'Keziah',
  'Lucy',
  'Matthew',
  'Naomi',
  'Oscar',
  'Phoebe',
  'Rachel',
  'Samuel',
  'Tobi',
  'Rosie',
  'Victor',
  'Willow',
  'Adam',
  'Bethany',
  'Caleb',
  'Dami',
  'Eliza',
  'Finn',
];
const LAST = [
  'Adebayo',
  'Baker',
  'Chen',
  'Davies',
  'Evans',
  'Fletcher',
  'Green',
  'Hughes',
  'Iqbal',
  'Jones',
  'Khan',
  'Lewis',
  'Mensah',
  'Nowak',
  'Okafor',
  'Patel',
  'Quinn',
  'Roberts',
  'Smith',
  'Taylor',
  'Usman',
  'Vaughan',
  'Walker',
  'Xu',
  'Young',
  'Zielinski',
  'Morris',
  'Clarke',
  'Wright',
  'Ali',
];
const GENDERS = ['male', 'female'];
const BIOS = [
  'New to London and looking for community.',
  'Love cooking for people and long walks.',
  'Student, coffee enthusiast, learning guitar.',
  'Parent of two, keen gardener.',
  'Work in healthcare, enjoy board games.',
  null,
  null,
];
const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const GROUP_KINDS = [
  'Young Adults',
  'Students',
  'Parents & Toddlers',
  "Men's Breakfast",
  "Women's Bible Study",
  'Alpha',
  'Prayer',
  'Book Club',
  'Walking',
  'Young Professionals',
  'Over 60s',
  'Worship Night',
];
const NOTE_TEXTS = [
  'Sent a WhatsApp to say hello.',
  'Left a voicemail, will try again on Sunday.',
  'Had a good chat after the service.',
  'Prefers evenings, works shifts.',
  'Coming along next week with a friend.',
];

const CHURCHES = [
  {
    key: 'aidan',
    name: "St Aidan's Church (Demo)",
    address: '1 Demo Street, London, SE1 0AA',
    phone: '020 7946 0001',
    lat: 51.5033,
    lng: -0.1047,
    services: [
      ['Morning', 'Sunday', '10:30'],
      ['Evening', 'Sunday', '18:00'],
    ],
  },
  {
    key: 'riverside',
    name: 'Riverside Community Church (Demo)',
    address: '2 Sample Road, London, E14 0AA',
    phone: '020 7946 0002',
    lat: 51.5054,
    lng: -0.0235,
    services: [
      ['Morning', 'Sunday', '10:00'],
      ['Midweek', 'Wednesday', '19:30'],
    ],
  },
  {
    key: 'grace',
    name: 'Grace Chapel (Demo)',
    address: '3 Example Lane, London, N1 0AA',
    phone: '020 7946 0003',
    lat: 51.5362,
    lng: -0.1033,
    services: [
      ['Morning', 'Sunday', '11:00'],
      ['Afternoon', 'Sunday', '16:00'],
    ],
  },
];

// Fixed accounts that docs and testers can refer to by name. Their phones get fixed
// test OTPs (see TEST_OTP below and supabase/config.toml).
const PERSONAS = [
  {
    key: 'superadmin',
    first: 'Sam',
    last: 'Super',
    church: 'aidan',
    roles: ['user', 'superadmin'],
  },
  {
    key: 'admin-aidan',
    first: 'Alex',
    last: 'Admin',
    church: 'aidan',
    roles: ['user', 'church_admin'],
  },
  {
    key: 'admin-riverside',
    first: 'Robin',
    last: 'Admin',
    church: 'riverside',
    roles: ['user', 'church_admin'],
  },
  {
    key: 'leader-aidan',
    first: 'Lee',
    last: 'Leader',
    church: 'aidan',
    roles: ['user'],
  },
  {
    key: 'member-aidan',
    first: 'Mo',
    last: 'Member',
    church: 'aidan',
    roles: ['user'],
  },
  {
    key: 'newcomer-aidan',
    first: 'Nat',
    last: 'Newcomer',
    church: 'aidan',
    roles: ['user'],
    newcomer: true,
  },
  {
    key: 'no-church',
    first: 'Pat',
    last: 'Fresh',
    church: null,
    roles: ['user'],
    newcomer: true,
    noOnboarding: true,
  },
];
const TEST_OTP = '123456';

// ---------------------------------------------------------------- build

let phoneCounter = 0;
const nextPhone = () => `447700900${String(phoneCounter++).padStart(3, '0')}`;

const churches = [];
const services = [];
const authUsers = [];
const identities = [];
const users = [];
const safeguarding = [];
const groups = [];
const memberships = [];
const notes = [];
const referrals = [];
const friendships = [];

for (const c of CHURCHES) {
  c.id = uuid(`church:${c.key}`);
  churches.push({
    id: c.id,
    name: c.name,
    address: c.address,
    phone: c.phone,
    email: `hello@${c.key}.example.com`,
    visible: true,
    location: { text: c.address, lat: c.lat, lng: c.lng },
    created_at: daysAgo(400),
  });
  c.serviceIds = c.services.map(([name, day, time]) => {
    const id = uuid(`service:${c.key}:${name}`);
    services.push({
      id,
      church_id: c.id,
      name,
      day_of_week: day,
      start_time: time,
      description: null,
      location: { text: c.address, lat: c.lat, lng: c.lng },
      created_at: daysAgo(400),
    });
    return id;
  });
}
const churchByKey = Object.fromEntries(CHURCHES.map((c) => [c.key, c]));

function addPerson({
  key,
  first,
  last,
  church,
  service,
  roles = ['user'],
  newcomer = false,
  onboarding = true,
  createdDaysAgo,
}) {
  const id = uuid(`user:${key}`);
  const phone = nextPhone();
  const email =
    `${first}.${last}.${phoneCounter}`
      .toLowerCase()
      .replace(/[^a-z0-9.]/g, '') + '@example.com';
  const created = daysAgo(createdDaysAgo ?? int(5, 380));
  authUsers.push({
    instance_id: '00000000-0000-0000-0000-000000000000',
    id,
    aud: 'authenticated',
    role: 'authenticated',
    email,
    phone,
    encrypted_password: '',
    email_confirmed_at: created,
    phone_confirmed_at: created,
    raw_app_meta_data: { provider: 'phone', providers: ['phone'], seed: true },
    raw_user_meta_data: {},
    created_at: created,
    updated_at: created,
    confirmation_token: '',
    recovery_token: '',
    email_change_token_new: '',
    email_change: '',
    phone_change: '',
    phone_change_token: '',
    email_change_token_current: '',
    reauthentication_token: '',
    is_sso_user: false,
    is_anonymous: false,
  });
  identities.push({
    id: uuid(`identity:${key}`),
    provider_id: id,
    user_id: id,
    provider: 'phone',
    identity_data: {
      sub: id,
      phone,
      phone_verified: true,
      email_verified: false,
    },
    created_at: created,
    updated_at: created,
    last_sign_in_at: null,
  });
  const c = church ? churchByKey[church] : null;
  users.push({
    id,
    first_name: first,
    last_name: last,
    church_id: c?.id ?? null,
    service_id: c ? (service ?? pick(c.serviceIds)) : null,
    roles,
    newcomer,
    onboarding_complete: onboarding,
    gender: pick(GENDERS),
    bio: pick(BIOS),
    avatar_url: null,
    marketing_opt_in: chance(0.3),
    cannot_find_group: false,
    cannot_find_group_requested_at: null,
    cannot_find_group_contacted_at: null,
    cannot_find_group_resolved_at: null,
    created_at: created,
    updated_at: created,
  });
  return { id, phone, church: c, user: users[users.length - 1] };
}

const personas = {};
for (const p of PERSONAS) {
  personas[p.key] = addPerson({
    key: p.key,
    first: p.first,
    last: p.last,
    church: p.church,
    roles: p.roles,
    newcomer: !!p.newcomer,
    onboarding: !p.noOnboarding,
    createdDaysAgo: 200,
  });
}

const peopleByChurch = {};
for (const c of CHURCHES) {
  peopleByChurch[c.key] = [];
  for (let i = 0; i < 45; i++) {
    const person = addPerson({
      key: `${c.key}:${i}`,
      first: pick(FIRST),
      last: pick(LAST),
      church: c.key,
      newcomer: chance(0.35),
    });
    peopleByChurch[c.key].push(person);
  }
}
peopleByChurch.aidan.push(personas['member-aidan'], personas['newcomer-aidan']);

// A few people asked for help finding a group, at different stages.
for (const [i, p] of peopleByChurch.riverside
  .filter((x) => x.user.newcomer)
  .slice(0, 4)
  .entries()) {
  p.user.cannot_find_group = true;
  p.user.cannot_find_group_requested_at = daysAgo(20 - i * 4);
  if (i >= 1) p.user.cannot_find_group_contacted_at = daysAgo(15 - i * 4);
  if (i >= 3) p.user.cannot_find_group_resolved_at = daysAgo(2);
}

// Safeguarding: two vulnerable adults per church.
for (const c of CHURCHES) {
  for (const p of peopleByChurch[c.key].slice(3, 5)) {
    safeguarding.push({
      user_id: p.id,
      is_vulnerable: true,
      updated_at: daysAgo(30),
    });
  }
}

// Groups, leaders, members and requests at every follow-up stage.
let groupNo = 0;
for (const c of CHURCHES) {
  const pool = shuffle(peopleByChurch[c.key]);
  const kinds = shuffle(GROUP_KINDS).slice(0, 7);
  kinds.forEach((kind, gi) => {
    const id = uuid(`group:${c.key}:${gi}`);
    const status =
      gi === 5
        ? 'pending'
        : gi === 6 && c.key === 'grace'
          ? 'closed'
          : 'approved';
    const leader =
      c.key === 'aidan' && gi === 0
        ? personas['leader-aidan']
        : pool[(gi * 6) % pool.length];
    const created = daysAgo(int(60, 360));
    groups.push({
      id,
      title: `${kind} (${c.services[gi % 2][0]})`,
      church_id: c.id,
      service_id: c.serviceIds[gi % 2],
      description: `A friendly ${kind.toLowerCase()} group that meets weekly. Demo data.`,
      meeting_day: pick(DAYS),
      meeting_time: `${pick(['10', '12', '18', '19', '20'])}:${pick(['00', '30'])}:00`,
      location: {
        address: `${10 + groupNo} Demo Street, London`,
        coordinates: {
          latitude: +(c.lat + (rand() - 0.5) * 0.04).toFixed(5),
          longitude: +(c.lng + (rand() - 0.5) * 0.06).toFixed(5),
        },
      },
      status,
      at_capacity: gi === 3,
      created_by: leader.id,
      image_url: null,
      whatsapp_link: null,
      created_at: created,
      updated_at: created,
    });
    groupNo++;
    const add = (person, fields) => {
      const mid = uuid(`membership:${id}:${person.id}`);
      memberships.push({
        id: mid,
        group_id: id,
        user_id: person.id,
        role: 'member',
        status: 'active',
        journey_status: 3,
        joined_at: null,
        referral_id: null,
        created_at: daysAgo(int(1, 50)),
        ...fields,
      });
      return mid;
    };
    add(leader, { role: 'leader', joined_at: created, created_at: created });
    if (status === 'pending') return;

    const used = new Set([leader.id]);
    const take = () => {
      for (const p of pool)
        if (!used.has(p.id)) {
          used.add(p.id);
          return p;
        }
      return null;
    };
    // Active members
    for (let m = 0; m < int(3, 7); m++) {
      const p = take();
      if (!p) break;
      const joined = daysAgo(int(10, 200));
      add(p, { joined_at: joined, created_at: joined });
    }
    // Pending requests, one per stage: not contacted, reached out, spoken to, attended.
    for (const stage of [null, 1, 2, 3]) {
      const p = take();
      if (!p) break;
      const ageDays = stage === null ? int(1, 4) : int(5, 30);
      const mid = add(p, {
        status: 'pending',
        journey_status: stage,
        created_at: daysAgo(ageDays),
      });
      for (let s = 1; s <= (stage ?? 0); s++) {
        notes.push({
          id: uuid(`note:${mid}:${s}`),
          membership_id: mid,
          group_id: id,
          user_id: p.id,
          created_by_user_id: leader.id,
          note_type: 'journey_status_change',
          previous_journey_status: s === 1 ? null : s - 1,
          new_journey_status: s,
          note_text: null,
          reason: null,
          previous_status: null,
          new_status: null,
          previous_role: null,
          new_role: null,
          created_at: daysAgo(ageDays - s),
        });
      }
      if (stage !== null) {
        notes.push({
          id: uuid(`note:${mid}:manual`),
          membership_id: mid,
          group_id: id,
          user_id: p.id,
          created_by_user_id: leader.id,
          note_type: 'manual',
          note_text: pick(NOTE_TEXTS),
          previous_journey_status: null,
          new_journey_status: null,
          reason: null,
          previous_status: null,
          new_status: null,
          previous_role: null,
          new_role: null,
          created_at: daysAgo(Math.max(ageDays - 1, 0)),
        });
      }
    }
    // Someone who left, and an archived request.
    const left = take();
    if (left) {
      const mid = add(left, {
        status: 'inactive',
        joined_at: daysAgo(150),
        created_at: daysAgo(150),
      });
      notes.push({
        id: uuid(`note:${mid}:left`),
        membership_id: mid,
        group_id: id,
        user_id: left.id,
        created_by_user_id: left.id,
        note_type: 'member_left',
        note_text: null,
        reason: 'Moved away',
        previous_status: 'active',
        new_status: 'inactive',
        previous_journey_status: null,
        new_journey_status: null,
        previous_role: null,
        new_role: null,
        created_at: daysAgo(40),
      });
    }
    const archived = take();
    if (archived) {
      const mid = add(archived, {
        status: 'archived',
        journey_status: 1,
        created_at: daysAgo(90),
      });
      notes.push({
        id: uuid(`note:${mid}:archived`),
        membership_id: mid,
        group_id: id,
        user_id: archived.id,
        created_by_user_id: leader.id,
        note_type: 'request_archived',
        note_text: null,
        reason: 'No response after several attempts',
        previous_status: 'pending',
        new_status: 'archived',
        previous_journey_status: null,
        new_journey_status: null,
        previous_role: null,
        new_role: null,
        created_at: daysAgo(60),
      });
    }
  });
}
// The member persona belongs to the leader persona's group.
{
  const g = groups.find((x) => x.created_by === personas['leader-aidan'].id);
  if (
    !memberships.some(
      (m) => m.group_id === g.id && m.user_id === personas['member-aidan'].id
    )
  ) {
    memberships.push({
      id: uuid(`membership:${g.id}:${personas['member-aidan'].id}`),
      group_id: g.id,
      user_id: personas['member-aidan'].id,
      role: 'member',
      status: 'active',
      journey_status: 3,
      joined_at: daysAgo(100),
      referral_id: null,
      created_at: daysAgo(100),
    });
  }
}

// Referrals: a member refers a friend at the same church.
for (const c of CHURCHES) {
  const [a, b, d] = peopleByChurch[c.key].slice(10, 13);
  const g = groups.find((x) => x.church_id === c.id && x.status === 'approved');
  referrals.push({
    id: uuid(`referral:${c.key}:1`),
    church_id: c.id,
    group_id: g.id,
    referred_by_user_id: a.id,
    referred_user_id: b.id,
    status: 'pending',
    note: 'Met at the welcome lunch.',
    created_at: daysAgo(6),
  });
  referrals.push({
    id: uuid(`referral:${c.key}:2`),
    church_id: c.id,
    group_id: null,
    referred_by_user_id: a.id,
    referred_user_id: d.id,
    status: 'approved',
    note: null,
    created_at: daysAgo(45),
  });
}

// Friendships
for (const c of CHURCHES) {
  const ppl = peopleByChurch[c.key];
  for (let i = 0; i < 12; i++) {
    const a = ppl[i];
    const b = ppl[(i * 7 + 3) % ppl.length];
    if (a.id === b.id) continue;
    friendships.push({
      id: uuid(`friend:${a.id}:${b.id}`),
      user_id: a.id,
      friend_id: b.id,
      status: pick(['accepted', 'accepted', 'pending']),
      created_at: daysAgo(int(1, 90)),
      updated_at: daysAgo(1),
    });
  }
}

// ---------------------------------------------------------------- write

const header = `-- GENERATED by scripts/generate-seed.mjs. Do not edit by hand: change the script and
-- run \`node scripts/generate-seed.mjs\`. Applied after migrations on \`supabase db reset\`
-- and \`supabase start\`, and loaded into the shared dev project. Never run against prod.
--
-- Every person, church and phone number here is invented. See docs/guides/dummy-data.md
-- for the named test accounts.

-- Point DB-trigger webhook calls at the local edge functions gateway instead of
-- production. host.docker.internal lets the local Postgres container reach the host's
-- exposed Kong gateway port, where \`supabase start\` serves edge functions.
-- Skipped when loading into the hosted dev project (SET vineme.seed_target = 'hosted'),
-- whose Vault values point at its own functions URL.
SELECT vault.update_secret(id, 'http://host.docker.internal:54321/functions/v1')
FROM vault.secrets
WHERE name = 'edge_functions_base_url'
  AND current_setting('vineme.seed_target', true) IS DISTINCT FROM 'hosted';

-- Run the ChurchSuite vulnerable-tags sync every minute locally instead of the prod
-- 24-hour cadence, so you don't have to wait a day to see it fire.
SELECT vault.update_secret(id, '* * * * *')
FROM vault.secrets
WHERE name = 'churchsuite_vulnerable_tags_sync_schedule'
  AND current_setting('vineme.seed_target', true) IS DISTINCT FROM 'hosted';

SELECT public.reschedule_churchsuite_vulnerable_tags_sync();

-- Seed users must not trigger ChurchSuite contact creation.
ALTER TABLE public.users DISABLE TRIGGER sync_churchsuite_contact_on_insert;
ALTER TABLE public.users DISABLE TRIGGER sync_churchsuite_contact_on_church_set;
-- These take service_id and created_by from auth.uid() and add the creator as a
-- leader, which a seed run (no signed-in user) can't satisfy. Memberships are seeded
-- explicitly below instead.
ALTER TABLE public.groups DISABLE TRIGGER trg_set_group_service_id;
ALTER TABLE public.groups DISABLE TRIGGER trg_groups_creator_leader;
`;

const footer = `
ALTER TABLE public.users ENABLE TRIGGER sync_churchsuite_contact_on_insert;
ALTER TABLE public.users ENABLE TRIGGER sync_churchsuite_contact_on_church_set;
ALTER TABLE public.groups ENABLE TRIGGER trg_set_group_service_id;
ALTER TABLE public.groups ENABLE TRIGGER trg_groups_creator_leader;
`;

const featureFlags = [
  {
    id: '5acae23b-dba8-4520-a7a6-a93b5a3677ac',
    name: 'churchsuite',
    description: null,
    value: true,
    strategy: 'global',
    percentage: 100,
    public: false,
    created_at: daysAgo(100),
  },
];

const churchAdmins = users
  .filter((u) => Array.isArray(u.roles) && u.roles.includes('church_admin') && u.church_id)
  .map((u) => ({
    user_id: u.id,
    church_id: u.church_id,
    service_id: u.service_id ?? null,
    created_at: u.created_at,
    updated_at: u.updated_at,
  }));

const sql = [
  header,
  insert('public.feature_flag', featureFlags),
  `\n-- ${churches.length} churches, ${services.length} services\n`,
  insert('public.churches', churches),
  insert('public.services', services),
  `\n-- ${authUsers.length} people (all with raw_app_meta_data.seed = true)\n`,
  insert('auth.users', authUsers),
  insert('auth.identities', identities),
  insert('public.users', users, { onConflict: '(id) DO NOTHING' }),
  insert('public.church_admins', churchAdmins, {
    onConflict: '(user_id, church_id) DO NOTHING',
  }),
  insert('public.user_safeguarding', safeguarding),
  `\n-- ${groups.length} groups, ${memberships.length} memberships, ${notes.length} follow-up notes\n`,
  insert('public.groups', groups),
  insert('public.group_memberships', memberships),
  insert('public.group_membership_notes', notes),
  insert('public.referrals', referrals),
  insert('public.friendships', friendships),
  footer,
].join('\n');

const personaDoc = PERSONAS.map((p) => {
  const u = personas[p.key];
  return `--   +${u.phone}  ${p.first} ${p.last} (${p.key})`;
}).join('\n');
const out = `${sql}\n-- Named test accounts (OTP ${TEST_OTP} via [auth.sms.test_otp] in config.toml):\n${personaDoc}\n`;

if (process.argv.includes('--check')) {
  const current = fs.existsSync(SEED_PATH)
    ? fs.readFileSync(SEED_PATH, 'utf8')
    : '';
  if (current !== out) {
    console.error(
      'supabase/seed.sql is out of date. Run: node scripts/generate-seed.mjs'
    );
    process.exit(1);
  }
  console.log('supabase/seed.sql is up to date.');
} else {
  fs.writeFileSync(SEED_PATH, out);
  console.log(
    `Wrote ${path.relative(ROOT, SEED_PATH)}: ${authUsers.length} people, ${groups.length} groups, ${memberships.length} memberships.`
  );
  console.log('Personas:');
  for (const p of PERSONAS)
    console.log(`  +${personas[p.key].phone}  ${p.key}`);
}
