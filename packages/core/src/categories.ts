import type { CategorySeed } from './types'

/** System category seeds — slug is the AI/rules vocabulary. */
export const SYSTEM_CATEGORIES: CategorySeed[] = [
  { slug: 'food.dining', nameZh: '餐饮', nameEn: 'Dining', kind: 'expense', sortOrder: 10, icon: '🍜' },
  { slug: 'food.takeout', nameZh: '外卖', nameEn: 'Takeout', kind: 'expense', sortOrder: 20, icon: '🥡' },
  { slug: 'transport', nameZh: '交通', nameEn: 'Transport', kind: 'expense', sortOrder: 30, icon: '🚇' },
  { slug: 'shopping', nameZh: '购物', nameEn: 'Shopping', kind: 'expense', sortOrder: 40, icon: '🛍️' },
  { slug: 'housing', nameZh: '住房', nameEn: 'Housing', kind: 'expense', sortOrder: 50, icon: '🏠' },
  { slug: 'utilities', nameZh: '水电煤网', nameEn: 'Utilities', kind: 'expense', sortOrder: 60, icon: '💡' },
  { slug: 'entertainment', nameZh: '娱乐', nameEn: 'Entertainment', kind: 'expense', sortOrder: 70, icon: '🎮' },
  { slug: 'health', nameZh: '医疗', nameEn: 'Health', kind: 'expense', sortOrder: 80, icon: '💊' },
  { slug: 'education', nameZh: '学习', nameEn: 'Education', kind: 'expense', sortOrder: 90, icon: '📚' },
  { slug: 'fee.other', nameZh: '其他支出', nameEn: 'Other', kind: 'expense', sortOrder: 100, icon: '📦' },
  { slug: 'income.salary', nameZh: '工资', nameEn: 'Salary', kind: 'income', sortOrder: 10, icon: '💰' },
  { slug: 'income.transfer', nameZh: '转入', nameEn: 'Transfer in', kind: 'income', sortOrder: 20, icon: '📥' },
  { slug: 'income.other', nameZh: '其他收入', nameEn: 'Other income', kind: 'income', sortOrder: 30, icon: '➕' },
]
