/**
 * Authentication Service
 * Handles user authentication, authorization, and session management
 */

import * as crypto from 'crypto';
import { logger } from '../utils/logger.js';
import * as bcrypt from 'bcryptjs';
import { Database } from 'better-sqlite3';
import { createProjectDatabase } from '../database/db.js';
import { config } from '../config/index.js';
import { join } from 'path';

const SALT_ROUNDS = 10;
const ACCESS_TOKEN_EXPIRY = 15 * 60 * 1000; // 15 minutes
const REFRESH_TOKEN_EXPIRY = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION = 15 * 60 * 1000; // 15 minutes

// Global database path for authentication (shared across all projects)
// Use DATABASE_PATH environment variable if set, otherwise use default location
const AUTH_DB_PATH = process.env.DATABASE_PATH || join(process.cwd(), '.opencode', 'auth.db');

export interface User {
  id: string;
  username: string;
  email: string;
  fullName?: string;
  role: string;
  status: 'active' | 'inactive' | 'locked';
  createdAt: string;
  updatedAt: string;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface SessionInfo {
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
}

class AuthService {
  private _db: Database | null = null;
  private dbManager: any = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  constructor() {
    // Lazy initialization — database is created on first use.
    // This avoids crashes when the module is imported in test environments
    // where the database directory may not exist.
  }

  private async init() {
    try {
      if (!this.dbManager) {
        this.dbManager = createProjectDatabase(AUTH_DB_PATH);
      }
      await this.dbManager.initialize();
      this._db = this.dbManager.db!;
      // Run auth migrations if needed
      await this.ensureAuthTables();
      this.initialized = true;
    } catch (err: any) {
      // Reset so next call can retry
      this.initPromise = null;
      logger.error('Failed to initialize auth database:', err);
      throw err;
    }
  }

  private async ensureAuthTables() {
    if (!this._db) return;
    
    // Check if users table exists
    const usersTable = this._db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get();
    if (!usersTable) {
      // Run auth migration
      const migrationPath = join(process.cwd(), 'src', 'database', 'migrations', '008_auth_users.sql');
      const { readFileSync } = await import('fs');
      try {
        const migrationSQL = readFileSync(migrationPath, 'utf-8');
        this._db.exec(migrationSQL);
        logger.info('✅ Auth tables created');
      } catch (err) {
        logger.error('Failed to run auth migration:', err);
      }
    }
  }

  private get db(): BetterSqlite3.Database {
    if (!this._db) {
      throw new Error('Database not initialized. Call init() first.');
    }
    return this._db;
  }

  private async ensureInitialized() {
    if (this.initialized) return;
    if (!this.initPromise) {
      this.initPromise = this.init();
    }
    await this.initPromise;
  }

  /**
   * Hash password using bcrypt
   */
  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
  }

  /**
   * Verify password against hash
   */
  async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  /**
   * Generate random token
   */
  private generateToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Hash token for storage
   */
  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Create user
   */
  async createUser(
    username: string,
    email: string,
    password: string,
    fullName?: string,
    role: string = 'user'
  ): Promise<User> {
    await this.ensureInitialized();
    
    // Check if user exists
    const existing = this.db
      .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
      .get(username, email) as { id: string } | undefined;

    if (existing) {
      throw new Error('User already exists');
    }

    // Hash password
    const passwordHash = await this.hashPassword(password);

    // Create user
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO users (id, username, email, password_hash, full_name, role, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`
      )
      .run(id, username, email, passwordHash, fullName || null, role, now, now);

    const user = await this.getUserById(id);
    if (!user) throw new Error('User not found');
    return user;
  }

  /**
   * Get user by ID
   */
  async getUserById(id: string): Promise<User | null> {
    await this.ensureInitialized();
    const row = this.db
      .prepare('SELECT id, username, email, full_name as fullName, role, status, created_at as createdAt, updated_at as updatedAt FROM users WHERE id = ?')
      .get(id) as any;

    if (!row) return null;

    return {
      id: row.id,
      username: row.username,
      email: row.email,
      fullName: row.fullName,
      role: row.role,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  /**
   * Get user by username
   */
  async getUserByUsername(username: string): Promise<User | null> {
    await this.ensureInitialized();
    const row = this.db
      .prepare('SELECT id, username, email, full_name as fullName, role, status, created_at as createdAt, updated_at as updatedAt FROM users WHERE username = ?')
      .get(username) as any;

    if (!row) return null;

    return {
      id: row.id,
      username: row.username,
      email: row.email,
      fullName: row.fullName,
      role: row.role,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  /**
   * Get user with password hash (for authentication)
   */
  private async getUserWithPassword(username: string): Promise<(User & { passwordHash: string; failedLoginAttempts: number; lockedUntil: string | null }) | null> {
    await this.ensureInitialized();
    const row = this.db
      .prepare('SELECT id, username, email, full_name as fullName, role, status, password_hash as passwordHash, failed_login_attempts as failedLoginAttempts, locked_until as lockedUntil, created_at as createdAt, updated_at as updatedAt FROM users WHERE username = ?')
      .get(username) as any;

    if (!row) return null;

    return {
      id: row.id,
      username: row.username,
      email: row.email,
      fullName: row.fullName,
      role: row.role,
      status: row.status,
      passwordHash: row.passwordHash,
      failedLoginAttempts: row.failedLoginAttempts,
      lockedUntil: row.lockedUntil,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  /**
   * Check if account is locked
   */
  private isAccountLocked(lockedUntil: string | null): boolean {
    if (!lockedUntil) return false;
    return new Date(lockedUntil) > new Date();
  }

  /**
   * Lock account
   */
  private lockAccount(userId: string): void {
    const lockUntil = new Date(Date.now() + LOCKOUT_DURATION).toISOString();
    this.db
      .prepare('UPDATE users SET locked_until = ?, updated_at = ? WHERE id = ?')
      .run(lockUntil, new Date().toISOString(), userId);
  }

  /**
   * Increment failed login attempts
   */
  private incrementFailedAttempts(userId: string): void {
    const user = this.db
      .prepare('SELECT failed_login_attempts FROM users WHERE id = ?')
      .get(userId) as { failed_login_attempts: number };

    const newAttempts = (user.failed_login_attempts || 0) + 1;

    if (newAttempts >= MAX_LOGIN_ATTEMPTS) {
      this.lockAccount(userId);
    }

    this.db
      .prepare('UPDATE users SET failed_login_attempts = ?, updated_at = ? WHERE id = ?')
      .run(newAttempts, new Date().toISOString(), userId);
  }

  /**
   * Reset failed login attempts
   */
  private resetFailedAttempts(userId: string): void {
    this.db
      .prepare('UPDATE users SET failed_login_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?')
      .run(new Date().toISOString(), userId);
  }

  /**
   * Login user
   */
  async login(credentials: LoginCredentials, sessionInfo: SessionInfo): Promise<{ user: User; tokens: AuthTokens }> {
    await this.ensureInitialized();
    
    // Verify database is ready
    if (!this._db) {
      throw new Error('Database not initialized. Please check server logs.');
    }
    
    const { username, password } = credentials;
    const user = await this.getUserWithPassword(username);

    if (!user) {
      logger.error(`Login attempt failed: User "${username}" not found`);
      throw new Error('Invalid credentials');
    }

    // Check if account is locked
    if (this.isAccountLocked(user.lockedUntil)) {
      throw new Error('Account is locked. Please try again later.');
    }

    // Check if account is active
    if (user.status !== 'active') {
      throw new Error('Account is not active');
    }

    // Verify password
    const isValid = await this.verifyPassword(password, user.passwordHash);

    if (!isValid) {
      logger.error(`Login attempt failed: Invalid password for user "${username}"`);
      this.incrementFailedAttempts(user.id);
      throw new Error('Invalid credentials');
    }

    // Reset failed attempts on successful login
    this.resetFailedAttempts(user.id);

    // Update last login
    this.db
      .prepare('UPDATE users SET last_login = ?, updated_at = ? WHERE id = ?')
      .run(new Date().toISOString(), new Date().toISOString(), user.id);

    // Generate tokens
    const tokens = await this.createSession(user.id, sessionInfo);

    // Return user (without password)
    const { passwordHash, failedLoginAttempts, lockedUntil, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword as User,
      tokens,
    };
  }

  /**
   * Create session and generate tokens
   */
  async createSession(userId: string, sessionInfo: SessionInfo): Promise<AuthTokens> {
    await this.ensureInitialized();
    const accessToken = this.generateToken();
    const refreshToken = this.generateToken();
    const expiresAt = Date.now() + ACCESS_TOKEN_EXPIRY;

    const accessTokenHash = this.hashToken(accessToken);
    const refreshTokenHash = this.hashToken(refreshToken);

    // Store session
    const sessionId = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO user_sessions (id, user_id, token_hash, refresh_token_hash, ip_address, user_agent, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sessionId,
        userId,
        accessTokenHash,
        refreshTokenHash,
        sessionInfo.ipAddress || null,
        sessionInfo.userAgent || null,
        new Date(expiresAt).toISOString()
      );

    return {
      accessToken,
      refreshToken,
      expiresAt,
    };
  }

  /**
   * Verify access token
   */
  verifyAccessToken(token: string): { userId: string; sessionId: string } | null {
    const tokenHash = this.hashToken(token);

    const session = this.db
      .prepare('SELECT id, user_id, expires_at FROM user_sessions WHERE token_hash = ?')
      .get(tokenHash) as { id: string; user_id: string; expires_at: string } | undefined;

    if (!session) return null;

    // Check expiration
    if (new Date(session.expires_at) < new Date()) {
      return null;
    }

    return {
      userId: session.user_id,
      sessionId: session.id,
    };
  }

  /**
   * Refresh access token
   */
  async refreshAccessToken(refreshToken: string, sessionInfo: SessionInfo): Promise<AuthTokens> {
    await this.ensureInitialized();
    const refreshTokenHash = this.hashToken(refreshToken);

    const session = this.db
      .prepare('SELECT id, user_id FROM user_sessions WHERE refresh_token_hash = ?')
      .get(refreshTokenHash) as { id: string; user_id: string } | undefined;

    if (!session) {
      throw new Error('Invalid refresh token');
    }

    // Generate new tokens
    const newAccessToken = this.generateToken();
    const newRefreshToken = this.generateToken();
    const expiresAt = Date.now() + ACCESS_TOKEN_EXPIRY;

    const newAccessTokenHash = this.hashToken(newAccessToken);
    const newRefreshTokenHash = this.hashToken(newRefreshToken);

    // Update session with new tokens
    this.db
      .prepare(
        `UPDATE user_sessions 
         SET token_hash = ?, refresh_token_hash = ?, ip_address = ?, user_agent = ?, expires_at = ?
         WHERE id = ?`
      )
      .run(
        newAccessTokenHash,
        newRefreshTokenHash,
        sessionInfo.ipAddress || null,
        sessionInfo.userAgent || null,
        new Date(expiresAt).toISOString(),
        session.id
      );

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      expiresAt,
    };
  }

  /**
   * Logout (delete session)
   */
  logout(token: string): void {
    const tokenHash = this.hashToken(token);
    this.db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(tokenHash);
  }

  /**
   * Logout all sessions for user
   */
  logoutAll(userId: string): void {
    this.db.prepare('DELETE FROM user_sessions WHERE user_id = ?').run(userId);
  }

  /**
   * Clean expired sessions
   */
  cleanExpiredSessions(): void {
    this.db.prepare('DELETE FROM user_sessions WHERE expires_at < ?').run(new Date().toISOString());
  }

  /**
   * Check user permissions
   */
  async hasPermission(userId: string, permission: string): Promise<boolean> {
    await this.ensureInitialized();
    const user = await this.getUserById(userId);
    if (!user) return false;

    // Admin has all permissions
    if (user.role === 'admin') return true;

    // Get role permissions
    const role = this.db
      .prepare('SELECT permissions FROM roles WHERE name = ?')
      .get(user.role) as { permissions: string } | undefined;

    if (!role) return false;

    const permissions = JSON.parse(role.permissions) as string[];

    // Check for wildcard
    if (permissions.includes('*')) return true;

    // Check specific permission
    return permissions.includes(permission);
  }

  /**
   * Log audit event
   */
  logAudit(
    userId: string | null,
    action: string,
    resourceType?: string,
    resourceId?: string,
    details?: any,
    ipAddress?: string,
    userAgent?: string
  ): void {
    const id = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, ip_address, user_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        userId || null,
        action,
        resourceType || null,
        resourceId || null,
        details ? JSON.stringify(details) : null,
        ipAddress || null,
        userAgent || null
      );
  }
}

export const authService = new AuthService();
