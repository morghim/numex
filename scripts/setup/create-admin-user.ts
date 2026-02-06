/**
 * Create Admin User Script
 * Creates an initial admin user for the management UI
 */

import { authService } from '../../src/services/auth.service';

async function createAdminUser() {
  const args = process.argv.slice(2);

  if (args.length < 3) {
    console.error('Usage: tsx scripts/create-admin-user.ts <username> <email> <password> [fullName]');
    process.exit(1);
  }

  const [username, email, password, fullName] = args;

  try {

    // Check if admin already exists
    const existing = await authService.getUserByUsername(username);
    if (existing) {
      console.error(`❌ User "${username}" already exists`);
      process.exit(1);
    }

    // Create admin user
    const user = await authService.createUser(
      username,
      email,
      password,
      fullName || 'Administrator',
      'admin'
    );

    console.log('✅ Admin user created successfully!');
    console.log(`   Username: ${user.username}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Role: ${user.role}`);
    console.log(`   ID: ${user.id}`);
    console.log('\n⚠️  Please change the default password after first login!');
  } catch (error: any) {
    console.error('❌ Failed to create admin user:', error.message);
    process.exit(1);
  }
}

createAdminUser();
