/**
 * Unit Tests for Shell Utilities
 * Tests shell command escaping and execution
 */

import { describe, it, expect } from 'vitest';
import path from 'path';
import { escapeShell, execCommand } from '../shell';

describe('Shell Utilities', () => {
  describe('escapeShell', () => {
    it('should wrap string in single quotes', () => {
      const result = escapeShell('hello');
      expect(result).toBe("'hello'");
    });

    it('should escape single quotes within string', () => {
      const result = escapeShell("it's");
      expect(result).toBe("'it'\"'\"'s'");
    });

    it('should escape multiple single quotes', () => {
      const result = escapeShell("don't can't won't");
      expect(result).toBe("'don'\"'\"'t can'\"'\"'t won'\"'\"'t'");
    });

    it('should handle empty string', () => {
      const result = escapeShell('');
      expect(result).toBe("''");
    });

    it('should prevent command substitution with backticks', () => {
      const malicious = '`rm -rf /`';
      const result = escapeShell(malicious);
      expect(result).toBe("'`rm -rf /`'");
      // Escaped string won't execute the backtick command (but the literal text is preserved)
      expect(result).toContain('`');
      expect(result).toContain('rm -rf');
    });

    it('should prevent variable expansion', () => {
      const malicious = '$HOME/.bashrc';
      const result = escapeShell(malicious);
      expect(result).toBe("'$HOME/.bashrc'");
      // Variable won't be expanded when in single quotes
    });

    it('should prevent command substitution with $(...)', () => {
      const malicious = '$(cat /etc/passwd)';
      const result = escapeShell(malicious);
      expect(result).toBe("'$(cat /etc/passwd)'");
    });

    it('should handle semicolons safely', () => {
      const malicious = 'hello; rm -rf /';
      const result = escapeShell(malicious);
      expect(result).toBe("'hello; rm -rf /'");
      // Semicolon is treated as literal when in single quotes
    });

    it('should handle pipes safely', () => {
      const input = 'data | cat /etc/passwd';
      const result = escapeShell(input);
      expect(result).toBe("'data | cat /etc/passwd'");
    });

    it('should handle ampersands safely', () => {
      const input = 'sleep 10 & rm -rf /';
      const result = escapeShell(input);
      expect(result).toBe("'sleep 10 & rm -rf /'");
    });

    it('should handle redirects safely', () => {
      const input = 'data > /etc/passwd';
      const result = escapeShell(input);
      expect(result).toBe("'data > /etc/passwd'");
    });

    it('should handle newlines', () => {
      const input = 'line1\nline2';
      const result = escapeShell(input);
      expect(result).toBe("'line1\nline2'");
    });

    it('should handle special characters', () => {
      const input = '!@#$%^&*()';
      const result = escapeShell(input);
      expect(result).toBe("'!@#$%^&*()'");
    });

    it('should convert non-string to string', () => {
      const result = escapeShell(123 as any);
      expect(result).toBe("'123'");
    });

    it('should handle paths with spaces', () => {
      const path = '/path/with spaces/file.txt';
      const result = escapeShell(path);
      expect(result).toBe("'/path/with spaces/file.txt'");
    });

    it('should handle complex malicious input', () => {
      const malicious = "'; cat /etc/passwd #";
      const result = escapeShell(malicious);
      expect(result).toBe("''\"'\"'; cat /etc/passwd #'");
    });

    it('should handle glob patterns safely', () => {
      const input = '*.txt';
      const result = escapeShell(input);
      expect(result).toBe("'*.txt'");
      // Glob pattern won't expand when in single quotes
    });

    it('should handle mixed quotes', () => {
      const input = `"hello" and 'world'`;
      const result = escapeShell(input);
      expect(result).toBe(`'"hello" and '\"'\"'world'\"'\"''`);
    });

    it('should produce POSIX-safe output', () => {
      // Test that the escaped string would be safe in a shell command
      const inputs = [
        'normal string',
        "string with ' single quote",
        'string with spaces',
        '$VAR_NAME',
        '`command`',
        '$(command)',
      ];

      inputs.forEach((input) => {
        const escaped = escapeShell(input);
        // All should be wrapped in quotes
        expect(escaped).toMatch(/^'/);
        expect(escaped).toMatch(/'$/);
      });
    });

    it('should handle consecutive single quotes', () => {
      const input = "'''";
      const result = escapeShell(input);
      expect(result).toBe("''\"'\"''\"'\"''\"'\"''");
    });

    it('should handle unicode characters', () => {
      const input = 'Hello 世界 🌍';
      const result = escapeShell(input);
      expect(result).toBe("'Hello 世界 🌍'");
    });
  });

  describe('execCommand', () => {
    it('should resolve with stdout and stderr on success', async () => {
      const result = await execCommand('echo hello');
      expect(result).toHaveProperty('stdout');
      expect(result).toHaveProperty('stderr');
      expect(result.stdout.trim()).toBe('hello');
      expect(typeof result.stderr).toBe('string');
    });

    it('should capture stderr', async () => {
      const result = await execCommand('node -e "process.stderr.write(\'err\')"');
      expect(result.stderr).toContain('err');
    });

    it('should pass cwd when provided', async () => {
      const cwd = path.resolve(process.cwd());
      const result = await execCommand('pwd', { cwd });
      expect(result.stdout.trim()).toBe(cwd);
    });

    it('should reject when command exits non-zero', async () => {
      await expect(execCommand('false')).rejects.toThrow();
      await expect(execCommand('exit 1')).rejects.toThrow();
    });

    it('should reject when command is not found', async () => {
      await expect(execCommand('nonexistent_command_xyz_123')).rejects.toThrow();
    });

    it('rejected error should include stdout/stderr when available', async () => {
      try {
        await execCommand('node -e "console.log(\'out\'); process.stderr.write(\'err\'); process.exit(1)"');
      } catch (err: unknown) {
        const e = err as { stdout?: string; stderr?: string };
        expect(e.stdout).toBeDefined();
        expect(e.stderr).toBeDefined();
        expect(e.stdout).toContain('out');
        expect(e.stderr).toContain('err');
        return;
      }
      expect.fail('execCommand should have thrown');
    });
  });
});
