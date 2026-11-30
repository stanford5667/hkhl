// Existing Academy lessons, linked from metric explainers. Lesson pages live at /academy/lesson/:id.
export const ACADEMY_LESSONS = {
  comparativeAnalysis: { id: '7868a10e-950b-415b-8cb1-293539a6a211', title: 'Comparative Analysis' },
  growthValuation: { id: '62925cfd-d9c6-4572-b947-06accc631123', title: 'Valuation For Growth Companies' },
  earningsAnalysis: { id: '7fe66db3-7d99-4764-ae89-e9b97986cf2d', title: 'Earnings Analysis' },
  grossNetProfit: { id: '88d557b6-dc3b-4d67-bad6-59dfcab1a838', title: 'Gross & Net Profit' },
  moat: { id: '7f3ebe13-bca0-4384-84e0-39a4eb7324a8', title: 'Look for a Moat' },
  findingGrowth: { id: '28acb86b-b593-4a67-90f7-409a7b8183ed', title: 'Finding Growth Stocks' },
  buyTheDip: { id: 'd117cca3-daa4-478a-a0b9-e9ed85b84ea9', title: 'When to Buy the Dip' },
  riskBasics: { id: '33218e35-3760-4387-aff3-329b38941dcb', title: 'Risk Management Basics' },
  stDev: { id: '0d1cbf33-c7be-4fb6-9d69-5ffa6bcee69f', title: 'St. Dev' },
  betaConstruction: { id: '298a0133-dd97-4c40-8217-867dfd0363a2', title: 'Beta & Portfolio Construction' },
  riskConstraints: { id: 'e7ef4af1-3429-4143-baec-d56bcafa990e', title: 'Risk Constraints' },
  assetAllocation: { id: '98431b6d-6a73-4acd-832a-44035cd0ecc9', title: 'Asset Allocation' },
  topDownPortfolio: { id: '71818dd3-9ebb-4ae4-9deb-9e4ad2f0def2', title: 'Building a Top Down Portfolio' },
  coreTech: { id: '37232365-50bc-4137-a56c-845a2fc9167f', title: 'Finding Core Tech Positions' },
  decisionFramework: { id: '250d5faf-82e5-4779-9e73-f557a46ddf1e', title: 'Decision Making Framework' },
  optimization: { id: '31c8eb37-d1ce-46ef-b048-f9b40a172de2', title: 'Portfolio Optimization' },
} as const;

export type AcademyLessonKey = keyof typeof ACADEMY_LESSONS;
