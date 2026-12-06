export const accounts = {
  admin: { name: 'Studio E2E', email: 'studio@example.test', password: 'LocalFixtureOnly123' },
  customer: { name: 'Khách E2E', email: 'customer@example.test', password: 'LocalFixtureOnly123' },
}

export const projectNames = ['desktop-chrome', 'mobile-chrome'] as const
export const reviewCases = ['approve', 'changes'] as const
export const reviewBrand = (project: string, decision: (typeof reviewCases)[number]) => `Mẫu duyệt ${project} ${decision}`
export const pipelineBrand = (project: string) => `Đơn pipeline ${project}`
export const proofLabel = 'Bản nháp E2E'
