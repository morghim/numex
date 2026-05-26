/**
 * CLI Output Utilities
 * Formatters for console output
 */

import { toErrorMessage as toErrorMessageImpl } from '../../utils/errors.js';

/** Re-export shared error normalization for CLI display. */
export const toErrorMessage = toErrorMessageImpl;

export function formatTable(data: Record<string, unknown>[], columns: string[]): void {
  if (data.length === 0) {
    console.log('No data to display');
    return;
  }

  // Calculate column widths
  const widths: Record<string, number> = {};
  for (const col of columns) {
    widths[col] = Math.max(
      col.length,
      ...data.map((row) => String(row[col] || '').length)
    );
  }

  // Print header
  const header = columns.map((col) => col.padEnd(widths[col])).join(' | ');
  console.log(header);
  console.log(columns.map((col) => '-'.repeat(widths[col])).join('-+-'));

  // Print rows
  for (const row of data) {
    const rowStr = columns.map((col) => String(row[col] || '').padEnd(widths[col])).join(' | ');
    console.log(rowStr);
  }
}

export function formatJSON(data: unknown, pretty = true): void {
  if (pretty) {
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.log(JSON.stringify(data));
  }
}

export function formatSuccess(message: string): void {
  console.log(`✅ ${message}`);
}

export function formatError(message: string): void {
  console.error(`❌ ${message}`);
}

export function formatWarning(message: string): void {
  console.warn(`⚠️  ${message}`);
}

export function formatInfo(message: string): void {
  console.log(`ℹ️  ${message}`);
}

export function formatSection(title: string): void {
  console.log('');
  console.log(`📋 ${title}`);
  console.log('─'.repeat(50));
}
