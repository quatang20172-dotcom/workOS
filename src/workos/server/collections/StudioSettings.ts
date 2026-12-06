import { defaultAiBudget } from '@/workos/lib/ai-budget'
import { legalDefaults } from '@/workos/lib/legal'
import type { GlobalConfig } from '@/workos/server/payload-lite'
import { authenticated, permitted } from '@/workos/server/appAccess'

export const StudioSettings: GlobalConfig = {
  slug: 'studio-settings',
  admin: {
    group: 'AI Studio',
  },
  access: {
    read: authenticated,
    update: permitted('settings.manage'),
  },
  fields: [
    ...Object.entries(legalDefaults).map(([name, defaultValue]) => ({ name, type: 'textarea' as const, defaultValue })),
    { name: 'notificationOutbox', type: 'json' },
    { name: 'agentDefaults', type: 'json' },
    { name: 'settingsAudit', type: 'json' },
    { name: 'studioName', type: 'text' },
    { name: 'logoUrl', type: 'text' },
    { name: 'monthlyBudgetUsd', type: 'number' },
    { name: 'orderBudgetUsd', type: 'number' },
    { name: 'passwordMinLength', type: 'number' },
    { name: 'sessionMinutes', type: 'number' },
    { name: 'productionPlanning', type: 'json' },
    { name: 'supportContact', type: 'text' },
    { name: 'taxId', type: 'text' },
    { name: 'notificationDefaults', type: 'group', fields: [
      { name: 'draft', type: 'checkbox', defaultValue: true },
      { name: 'payment', type: 'checkbox', defaultValue: true },
      { name: 'marketing', type: 'checkbox', defaultValue: false },
    ] },
    { name: 'depositPct', type: 'number', required: true, min: 20, max: 100, defaultValue: 50 },
    { name: 'smallOrder', type: 'number', required: true, min: 0, max: 10_000_000, defaultValue: 500_000 },
    { name: 'extraRevision', type: 'number', required: true, min: 0, max: 5_000_000, defaultValue: 200_000 },
    { name: 'qrTtlMin', type: 'number', required: true, min: 5, max: 60, defaultValue: 15 },
    { name: 'quoteTtlH', type: 'number', required: true, min: 1, max: 168, defaultValue: 24 },
    { name: 'monthlyAiBudgetUsd', type: 'number', min: 0, max: 10_000, defaultValue: defaultAiBudget.monthlyAiBudgetUsd },
    { name: 'aiAlertPcts', type: 'json', defaultValue: defaultAiBudget.aiAlertPcts },
    { name: 'aiHardStop', type: 'checkbox', defaultValue: defaultAiBudget.aiHardStop },
    { name: 'usdVndRate', type: 'number', min: 10_000, max: 40_000, defaultValue: defaultAiBudget.usdVndRate },
    { name: 'modelBudgetPct', type: 'number', required: true, min: 5, max: 30, defaultValue: 12 },
    {
      name: 'gateway',
      type: 'select',
      required: true,
      defaultValue: 'payOS',
      options: ['payOS', 'SePay'],
    },
    { name: 'bankName', type: 'text', required: true, defaultValue: 'MB Bank · Ngân hàng Quân Đội' },
    { name: 'bankAccount', type: 'text', required: true, defaultValue: '0901 2345 6789' },
    { name: 'accountName', type: 'text', required: true, defaultValue: 'HKD AI STUDIO' },
    { name: 'businessName', type: 'text', required: true, defaultValue: 'HKD AI Studio' },
    { name: 'hours', type: 'text', required: true, defaultValue: '8:00–21:00' },
    { name: 'aiEnabled', type: 'checkbox', required: true, defaultValue: true },
  ],
  versions: false,
}
