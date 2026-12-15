import 'dotenv/config';
import mongoose from 'mongoose';
import { connectMongo } from './db.ts';
import { hashPassword } from './auth.ts';
import { Session, User } from './models/index.ts';

function parseArgs(argv: string[]): { email: string; password: string; name: string } {
  let email = '';
  let password = '';
  let name = 'MediNear Super Admin';
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--email' || arg === '-e') {
      email = argv[i + 1] ?? '';
      i += 1;
    } else if (arg === '--password' || arg === '-p') {
      password = argv[i + 1] ?? '';
      i += 1;
    } else if (arg === '--name' || arg === '-n') {
      name = argv[i + 1] ?? name;
      i += 1;
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    }
  }

  if (!email && positional[0]) email = positional[0];
  if (!password && positional[1]) password = positional[1];

  return {
    email: email.trim().toLowerCase(),
    password,
    name: name.trim() || 'MediNear Super Admin',
  };
}

async function main() {
  const { email, password, name } = parseArgs(process.argv.slice(2));

  if (!email || !email.includes('@') || password.length < 8) {
    console.error(
      'Usage: npm run create-superadmin -- --email <email> --password <min-8-chars> [--name "<Full Name>"]'
    );
    process.exit(1);
  }

  await connectMongo();

  const existingAdmins = await User.find({ role: 'admin' }).select('_id').lean();
  const existingIds = existingAdmins.map((u) => u._id);
  if (existingIds.length > 0) {
    await Session.deleteMany({ user_id: { $in: existingIds } });
    await User.deleteMany({ role: 'admin' });
  }

  const { hash, salt } = hashPassword(password);
  const nowIso = new Date().toISOString();

  await User.create({
    _id: 'usr_super_admin',
    email,
    password_hash: hash,
    password_salt: salt,
    role: 'admin',
    full_name: name,
    phone: '',
    address: 'Operations HQ',
    city: 'Hyderabad',
    lat: 17.385,
    lng: 78.4867,
    preferred_radius_km: 25,
    allergies: '',
    status: 'active',
    mfa_enabled: false,
    created_at: nowIso,
  });

  console.log(`Super Admin ready: ${email} (replaced ${existingIds.length} existing admin account(s)).`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Failed to create Super Admin:', err instanceof Error ? err.message : err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
