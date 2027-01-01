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
// - Output is deterministic (fixed PRNG seed), so the file only changes when this
//   script changes. Dates are written as SQL relative to now(), so they are always
//   fresh relative to when the seed is loaded ("last 30 days" numbers stay full).
// - Some of the data is messy on purpose (see "Messy on purpose" below), because real
//   data is. Keep it invented: never copy or adapt anything from production.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEED_PATH = path.join(ROOT, 'supabase', 'seed.sql');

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

// A raw SQL expression, written into the seed as is.
// `min` is roughly how many minutes ago it is, used to keep dates in order.
class Sql {
  constructor(text, min) {
    this.text = text;
    this.min = min;
  }
}
// Timestamps are relative to when the seed is loaded, so the data never goes stale.
const minutesAgo = (m) =>
  new Sql(`now() - interval '${Math.round(m)} minutes'`, Math.round(m));
const daysAgo = (d, hour = 0) => minutesAgo(d * 24 * 60 - hour * 60);
// A set clock time on a day d days ago, e.g. atTime(40, '02:47') for 2:47am. UTC.
const atTime = (d, hhmm) =>
  new Sql(
    `date_trunc('day', now()) - interval '${d} days' + interval '${hhmm}'`,
    d * 24 * 60
  );

function lit(v) {
  if (v === null || v === undefined) return 'NULL';
  if (v instanceof Sql) return v.text;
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
  // Messy names (emoji, other scripts, none at all) fall back to person.N.
  const base = [first, last]
    .filter(Boolean)
    .join('.')
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '');
  const email =
    `${base.replace(/^\.+|\.+$/g, '') || 'person'}.${phoneCounter}` +
    '@example.com';
  const createdDays = createdDaysAgo ?? int(5, 380);
  const created = daysAgo(createdDays);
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
  return {
    id,
    phone,
    church: c,
    user: users[users.length - 1],
    signedUpMin: createdDays * 24 * 60,
  };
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

// ---------------------------------------------------------------- messy on purpose
// Real church data is messy, and tidy dummy data hides design problems: names that
// overflow, photos in odd shapes, a leader with forty unanswered requests, a request
// made at 2am on Christmas Day. Everything below is still invented. It runs after the
// tidy data above and uses its own random sequence, so the tidy data doesn't change
// when this section does.

const mrand = mulberry32(552);
const mpick = (arr) => arr[Math.floor(mrand() * arr.length)];
const mint = (min, max) => min + Math.floor(mrand() * (max - min + 1));
const DAY_MIN = 24 * 60;

// Generated abstract shapes in supabase/seed-assets, served from the public repo.
// Never use photos of people here.
const ASSET_BASE =
  'https://raw.githubusercontent.com/VineMe-App/vineme2.0/dev/supabase/seed-assets';
const asset = (file) => `${ASSET_BASE}/${file}`;
const BROKEN_IMAGE = asset('this-file-does-not-exist.jpg');
const AVATARS = [
  'avatar-square.png',
  'avatar-square.png',
  'avatar-square.png',
  'avatar-tall.jpg',
  'avatar-wide.jpg',
  'avatar-tiny.png',
  'avatar-phone-photo.jpg',
  'avatar-transparent.png',
  'avatar-almost-white.png',
];
const GROUP_IMAGES = [
  'group-banner.jpg',
  'group-banner.jpg',
  'group-panorama.jpg',
  'group-tall.jpg',
  'group-small.png',
  'group-phone-photo.jpg',
];

// [first_name, last_name] as people really type them.
const MESSY_NAMES = [
  ['Oluwaseun', 'Adebayo-Fitzgerald-Montgomery'],
  ['Maximilian Alexander', 'Worthington-Smythe'],
  ['Christopher-Benedict', 'Featherstonehaugh-Cholmondeley'],
  ['Ade', 'Ogunleye-Richardson-Abernathy-Wolstenholme'],
  ['Nkechinyerem', 'Chukwuemeka-Okonkwo'],
  ['Rev. Dr. Jonathan', 'Ashworth-Pemberton III'],
  ['Anne-Marie', "O'Connor"],
  ['Kwame', "D'Souza"],
  ['Jess 🌻', 'Taylor'],
  ['✨Bella✨', null],
  ['Tom', 'Walker 🙏'],
  ['🙂', null],
  ['jordan', 'mcallister'],
  ['lucy', null],
  ['DAVID', 'OKONKWO'],
  ['Zoë', 'Brontë'],
  ['José María', 'Núñez'],
  ['Siân', 'Llywelyn'],
  ['Nguyễn', 'Thị Hương'],
  ['芳', '王'],
  ['Παύλος', 'Παπαδόπουλος'],
  ['مريم', 'الحسن'],
  ['Elizabeth (Lizzie)', 'Harrington'],
  ['Sarah Jane Thompson', null],
  ['Ahmad', 'Abdul-Rahman bin Ismail'],
  ['K', null],
  ['J.', 'B.'],
  ['  Chris ', ' Morgan  '],
  ['Mary  Kate', 'Smith'],
  ['Hannah', ''],
];

const MESSY_BIOS = [
  'Hi!! 👋 I moved to London in September for work (I am a junior doctor so my shifts are all over the place, sorry in advance if I miss things). Grew up in a small church in Yorkshire and have been church-hopping since I got here.\n\nThings I love: running along the canal, bad films, making far too much lasagne.\n\nLooking for: people to do life with, honestly. Instagram is @not.a.real.handle.example if you want to see my lasagne.',
  '🙏🙏🙏',
  '.',
  'see https://example.com/my-blog-about-gardening-and-faith-and-other-things',
  'LOOKING FOR A GROUP NEAR CANADA WATER ON TUESDAYS OR THURSDAYS',
  '',
  'Mum of 3 (twins + a teenager 😅). Free after 8pm most nights once the little ones are down.',
];

const MESSY_NOTES = [
  'Called twice, no answer. Texted instead.',
  'Spoke after the 6pm. Really keen but works Thursdays until Feb, so will start then 🙂',
  'Lovely chat over coffee!!! ☕️☕️',
  'Tried WhatsApp, two ticks but no reply.\nWill try again after Christmas.\nAlso mentioned to the welcome team.',
  'ok',
  "Came along on Tuesday and seemed a bit overwhelmed by how many of us there were. Going to check in 1:1 before next week rather than pushing. Said they might prefer a smaller group, so worth looking at the Wednesday one if this doesn't work out. Have their go-ahead to pass on their details to the Wednesday leader.",
];

// Rename tidy people so every messy name appears, spread across churches but
// mostly at St Aidan's, where the named test accounts are.
{
  const targets = [
    ...peopleByChurch.aidan.slice(13, 13 + 22),
    ...peopleByChurch.riverside.slice(13, 13 + 5),
    ...peopleByChurch.grace.slice(13, 13 + 5),
  ];
  MESSY_NAMES.forEach(([first, last], i) => {
    const u = targets[i % targets.length].user;
    u.first_name = first;
    u.last_name = last;
  });
}

// Bios and photos for everyone who isn't a named test account. Real data has a mix:
// many people never add a photo, and some photo links break.
for (const u of users) {
  if (Object.values(personas).some((p) => p.id === u.id)) continue;
  if (mrand() < 0.2) u.bio = mpick(MESSY_BIOS);
  const r = mrand();
  u.avatar_url =
    r < 0.45 ? null : r < 0.51 ? BROKEN_IMAGE : asset(mpick(AVATARS));
}
personas['leader-aidan'].user.avatar_url = asset('avatar-square.png');
personas['member-aidan'].user.avatar_url = asset('avatar-tall.jpg');
for (const g of groups) {
  const r = mrand();
  g.image_url =
    r < 0.45 ? null : r < 0.53 ? BROKEN_IMAGE : asset(mpick(GROUP_IMAGES));
}

// More people at St Aidan's for the big groups and the request pile-up below.
const extras = [];
for (let i = 0; i < 110; i++) {
  const p = addPerson({
    key: `aidan:extra:${i}`,
    first: pick(FIRST),
    last: pick(LAST),
    church: 'aidan',
    newcomer: chance(0.6),
    createdDaysAgo: mint(0, 420),
  });
  const r = mrand();
  p.user.avatar_url =
    r < 0.5 ? null : r < 0.55 ? BROKEN_IMAGE : asset(mpick(AVATARS));
  if (mrand() < 0.15) p.user.bio = mpick(MESSY_BIOS);
  extras.push(p);
}
peopleByChurch.aidan.push(...extras);
const takeExtra = (() => {
  let i = 0;
  return () => extras[i++];
})();

// People who started signing up and stopped before giving a name.
for (let i = 0; i < 6; i++) {
  const p = addPerson({
    key: `unnamed:${i}`,
    first: null,
    last: null,
    church: i < 3 ? 'aidan' : null,
    newcomer: true,
    onboarding: false,
    createdDaysAgo: mint(0, 200),
  });
  p.user.bio = null;
}

// People asking for help finding a group, including some left waiting a long time.
extras.slice(100, 108).forEach((p, i) => {
  const u = p.user;
  ensureSignedUpBefore(p, [1, 3, 9, 17, 40, 75, 130, 210][i] * DAY_MIN);
  u.cannot_find_group = true;
  u.cannot_find_group_requested_at = daysAgo(
    [1, 3, 9, 17, 40, 75, 130, 210][i]
  );
  if (i % 3 === 1)
    u.cannot_find_group_contacted_at = daysAgo(
      [1, 3, 9, 17, 40, 75, 130, 210][i] - 1
    );
  if (i === 7) u.cannot_find_group_resolved_at = daysAgo(150);
});

// Move a person's sign-up date back if needed, so nobody joins or asks for help
// before they had an account.
function ensureSignedUpBefore(person, min) {
  if (!min || person.signedUpMin > min) return;
  person.signedUpMin = min + mint(1, 30) * DAY_MIN;
  const at = minutesAgo(person.signedUpMin);
  const auth = authUsers.find((a) => a.id === person.id);
  for (const k of [
    'email_confirmed_at',
    'phone_confirmed_at',
    'created_at',
    'updated_at',
  ])
    auth[k] = at;
  const ident = identities.find((x) => x.user_id === person.id);
  ident.created_at = at;
  ident.updated_at = at;
  person.user.created_at = at;
  person.user.updated_at = at;
}

function addMembership(group, person, fields = {}) {
  ensureSignedUpBefore(
    person,
    Math.max(fields.created_at?.min ?? 0, fields.joined_at?.min ?? 0)
  );
  const id = uuid(`membership:${group.id}:${person.id}`);
  memberships.push({
    id,
    group_id: group.id,
    user_id: person.id,
    role: 'member',
    status: 'active',
    journey_status: 3,
    joined_at: null,
    referral_id: null,
    created_at: daysAgo(30),
    ...fields,
  });
  return id;
}

function addNote(key, mid, group, person, by, fields) {
  notes.push({
    id: uuid(`note:${mid}:${key}`),
    membership_id: mid,
    group_id: group.id,
    user_id: person.id,
    created_by_user_id: by.id,
    note_type: 'manual',
    note_text: null,
    reason: null,
    previous_status: null,
    new_status: null,
    previous_journey_status: null,
    new_journey_status: null,
    previous_role: null,
    new_role: null,
    ...fields,
  });
}

// A pending request with stage notes. stageAgo lists minutes-ago for each stage tap.
function addRequest(
  group,
  person,
  leader,
  { requestedAgo, stageAgo = [], note }
) {
  const mid = addMembership(group, person, {
    status: 'pending',
    journey_status: stageAgo.length ? stageAgo.length : null,
    created_at: minutesAgo(requestedAgo),
  });
  stageAgo.forEach((ago, s) =>
    addNote(`stage${s + 1}`, mid, group, person, leader, {
      note_type: 'journey_status_change',
      previous_journey_status: s === 0 ? null : s,
      new_journey_status: s + 1,
      created_at: minutesAgo(ago),
    })
  );
  if (note && stageAgo.length)
    addNote('manual', mid, group, person, leader, {
      note_text: note,
      created_at: minutesAgo(Math.max(stageAgo[stageAgo.length - 1] - 30, 1)),
    });
  return mid;
}

const aidan = churchByKey.aidan;
function addGroup(key, fields) {
  const id = uuid(`group:messy:${key}`);
  const g = {
    id,
    title: 'Untitled',
    church_id: aidan.id,
    service_id: aidan.serviceIds[0],
    description: 'Demo data.',
    meeting_day: mpick(DAYS),
    meeting_time: '19:30:00',
    location: {
      address: `${mint(1, 200)} Demo Street, London`,
      coordinates: {
        latitude: +(aidan.lat + (mrand() - 0.5) * 0.04).toFixed(5),
        longitude: +(aidan.lng + (mrand() - 0.5) * 0.06).toFixed(5),
      },
    },
    status: 'approved',
    at_capacity: false,
    created_by: null,
    image_url: null,
    whatsapp_link: null,
    created_at: daysAgo(mint(30, 400)),
    updated_at: daysAgo(mint(0, 29)),
    ...fields,
  };
  groups.push(g);
  return g;
}
// Lee Leader's group gets swamped: dozens of requests, a burst after a Sunday notice,
// odd hours, and some left untouched for months.
{
  const lee = personas['leader-aidan'];
  const g = groups.find((x) => x.created_by === lee.id);
  // Burst: eight requests within a few minutes of each other, three days ago.
  for (let i = 0; i < 8; i++)
    addRequest(g, takeExtra(), lee, {
      requestedAgo: 3 * DAY_MIN + i * 0.7 + 1,
    });
  // Just now.
  addRequest(g, takeExtra(), lee, { requestedAgo: 3 });
  // Untouched for months.
  for (const d of [95, 180, 240, 400])
    addRequest(g, takeExtra(), lee, {
      requestedAgo: d * DAY_MIN + mint(0, 600),
    });
  // At 2:47am, and late on last Christmas Day.
  {
    const pending = { status: 'pending', journey_status: null };
    addMembership(g, takeExtra(), {
      ...pending,
      created_at: atTime(12, '02:47'),
    });
    // Last year's Christmas is 7 to 372 days ago, depending on when the seed loads.
    addMembership(g, takeExtra(), {
      ...pending,
      created_at: new Sql(
        "make_timestamptz(extract(year from now())::int - 1, 12, 25, 23, 58, 0, 'UTC')",
        372 * DAY_MIN
      ),
    });
  }
  // A long tail at every stage, with notes of every length.
  for (let i = 0; i < 22; i++) {
    const requested = mint(1, 120) * DAY_MIN + mint(0, DAY_MIN);
    const stages = mint(0, 3);
    const stageAgo = [];
    let t = requested;
    for (let s = 0; s < stages; s++) {
      t -= mint(60, Math.max(61, Math.floor(t / (stages + 1))));
      stageAgo.push(Math.max(t, 5));
    }
    addRequest(g, takeExtra(), lee, {
      requestedAgo: requested,
      stageAgo,
      note: mpick(MESSY_NOTES),
    });
  }
  // A long back-and-forth: stage went backwards, and a mistaken tap undone in minutes.
  {
    const p = takeExtra();
    const mid = addMembership(g, p, {
      status: 'pending',
      journey_status: 2,
      created_at: daysAgo(60),
    });
    const steps = [
      [58, null, 1],
      [50, 1, 2],
      [41, 2, 1], // backwards: they went quiet
      [30, 1, 2],
      [12, 2, 3], // mistaken tap...
      [12 - 5 / DAY_MIN, 3, 2], // ...undone five minutes later
    ];
    steps.forEach(([d, from, to], i) =>
      addNote(`journey${i}`, mid, g, p, lee, {
        note_type: 'journey_status_change',
        previous_journey_status: from,
        new_journey_status: to,
        created_at: daysAgo(d),
      })
    );
    for (let i = 0; i < 12; i++)
      addNote(`chat${i}`, mid, g, p, lee, {
        note_text: MESSY_NOTES[i % MESSY_NOTES.length],
        created_at: daysAgo(57 - i * 4, -mint(0, 12)),
      });
  }
}

// Groups that look odd in lists and on cards.
const longLeaders = peopleByChurch.aidan.slice(13, 17);
{
  // Several co-leaders, all with long names, and an overfull membership.
  const g = addGroup('co-led', {
    title:
      '🌿 Thursday Night Young Adults & Recent Graduates Bible Study, Prayer and Pizza (Evening Service)',
    description:
      "We're a big, friendly, slightly chaotic group of twenty- and thirty-somethings.\n\nWe meet in Flat 12B (the buzzer is broken, so text when you arrive!) and alternate between Bible study, prayer and just eating pizza together.\n\nMore info: https://example.com/young-adults-thursdays-and-a-really-long-link?ref=church-notice-sheet\n\nAll welcome 🙌🙌🙌",
    service_id: aidan.serviceIds[1],
    meeting_day: 'Thursday',
    meeting_time: '19:45:00',
    location: {
      address:
        'Flat 12B, The Old Rectory Annexe, 45–47 Demo Street (ring the side door bell twice), London SE1 0AA',
      coordinates: { latitude: 51.5041, longitude: -0.1052 },
    },
    whatsapp_link: 'https://chat.whatsapp.com/SEEDDEMO0000000000000',
    image_url: asset('group-panorama.jpg'),
    at_capacity: true,
    created_by: longLeaders[0].id,
  });
  for (const l of longLeaders)
    addMembership(g, l, {
      role: 'leader',
      joined_at: g.created_at,
      created_at: g.created_at,
    });
  for (let i = 0; i < 48; i++) {
    const p = takeExtra();
    const joined = daysAgo(mint(1, 380));
    addMembership(g, p, { joined_at: joined, created_at: joined });
  }
}
{
  // Approved, but nobody in it except the leader.
  const leader = peopleByChurch.aidan[35];
  const g = addGroup('empty', {
    title: 'B',
    description: '.',
    meeting_time: '06:15:00',
    created_by: leader.id,
  });
  addMembership(g, leader, {
    role: 'leader',
    joined_at: g.created_at,
    created_at: g.created_at,
  });
}
{
  // The leader stepped down and nobody replaced them.
  const leader = peopleByChurch.aidan[36];
  const g = addGroup('leaderless', {
    title: "WOMEN'S GROUP – WEDNESDAYS (TERM TIME ONLY, NOT HALF TERMS)",
    description: '🙏📖☕️',
    meeting_day: 'Wednesday',
    meeting_time: '10:00:00',
    image_url: asset('group-tall.jpg'),
    created_by: leader.id,
  });
  const lm = addMembership(g, leader, {
    role: 'leader',
    status: 'inactive',
    joined_at: daysAgo(300),
    created_at: daysAgo(300),
  });
  addNote('left', lm, g, leader, leader, {
    note_type: 'member_left',
    reason: 'Stepping down as leader after three years',
    previous_status: 'active',
    new_status: 'inactive',
    created_at: daysAgo(20),
  });
  for (let i = 0; i < 4; i++) {
    const p = takeExtra();
    addMembership(g, p, { joined_at: daysAgo(200), created_at: daysAgo(200) });
  }
  // Requests still arriving, with no leader to answer them.
  for (let i = 0; i < 5; i++)
    addRequest(g, takeExtra(), leader, { requestedAgo: mint(1, 19) * DAY_MIN });
}
{
  // Late-night group with a short title and a tiny image.
  const leader = peopleByChurch.aidan[37];
  const g = addGroup('late', {
    title: 'Café Church ☕️',
    description: 'Late-night chats, decaf only after 10.',
    meeting_day: 'Friday',
    meeting_time: '23:30:00',
    image_url: asset('group-small.png'),
    created_by: leader.id,
  });
  addMembership(g, leader, {
    role: 'leader',
    joined_at: g.created_at,
    created_at: g.created_at,
  });
  for (let i = 0; i < 3; i++) {
    const p = takeExtra();
    addMembership(g, p, {
      joined_at: daysAgo(mint(5, 90)),
      created_at: daysAgo(mint(5, 90)),
    });
  }
}

// One person who asked to join lots of groups at once.
{
  const keen = takeExtra();
  const aidanGroups = groups.filter(
    (g) => g.church_id === aidan.id && g.status === 'approved'
  );
  let n = 0;
  for (const g of aidanGroups) {
    if (memberships.some((m) => m.group_id === g.id && m.user_id === keen.id))
      continue;
    addMembership(g, keen, {
      status: 'pending',
      journey_status: null,
      created_at: minutesAgo(2 * DAY_MIN + n * 3),
    });
    if (++n === 7) break;
  }
}

// A referral with a long note.
referrals.push({
  id: uuid('referral:aidan:messy'),
  church_id: aidan.id,
  group_id: null,
  referred_by_user_id: peopleByChurch.aidan[13].id,
  referred_user_id: peopleByChurch.aidan[14].id,
  status: 'pending',
  note: "Met at the Christmas carol service – they've just moved from Manchester and don't know anyone yet. Works nights at the hospital so daytime groups are better. Very shy at first but lovely once you get chatting! Please don't put them in a huge group.",
  created_at: daysAgo(2),
});

// The Clergy Dashboard views hide anyone whose name contains "test", to drop test
// accounts. Seeded names must never match, or seeded people silently disappear.
for (const u of users) {
  if (
    `${u.first_name ?? ''} ${u.last_name ?? ''}`.toLowerCase().includes('test')
  )
    throw new Error(
      `Seed name contains "test": ${u.first_name} ${u.last_name}`
    );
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
