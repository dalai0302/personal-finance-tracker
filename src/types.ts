/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface User {
  id: string;
  email: string;
}

export interface Transaction {
  id: string;
  userId: string;
  description: string;
  normalizedDescription: string;
  amount: number; // integer MNT
  direction: 'income' | 'expense' | 'transfer';
  category: string;
  occurredAt: string; // YYYY-MM-DD
  account: string;
  note?: string;
  externalHash: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'income' | 'expense';
  isCustom: boolean;
  userId?: string; // Present for custom user categories
}

export interface Budget {
  id: string;
  userId: string;
  category: string; // Name of category from Expense list
  categoryId?: string;
  month?: string;
  limit: number;
  limitAmount?: number;
}

export interface SavingsGoal {
  id: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string;
  createdAt: string;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
}

export interface ImportPreviewItem {
  key: string;
  date: string;
  occurredAt?: string;
  description: string;
  rawDescription?: string;
  normalizedDescription: string;
  normalizedMerchant?: string;
  amount: number;
  direction: 'income' | 'expense' | 'transfer';
  category: string;
  suggestedCategoryId?: string;
  confidence?: number;
  source?: 'rule' | 'history' | 'ai' | 'manual';
  status?: 'ready' | 'duplicate' | 'invalid' | 'needs_review';
  account: string;
  externalHash: string;
  isDuplicate: boolean;
  isValid: boolean;
}

export interface ImportSummary {
  totalRows: number;
  validRows: number;
  duplicateRows: number;
  invalidRows: number;
  needsReviewRows: number;
}
