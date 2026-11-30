import type { AcademyLessonKey } from './academyLinks';
import type { Band } from '@/lib/evaluation/types';

export interface GlossaryEntry {
  label: string;        // pro label
  plainLabel: string;   // beginner label
  definition: string;   // What is it?
  pmUsage: Record<Band, string>; // What would a PM do with it? (by band of the raw value vs peers)
  commonMistake?: string;
  lesson?: AcademyLessonKey;
}

// Single source of truth for metric explanations. Educational language only: how a PM thinks, never a recommendation.
export const METRIC_GLOSSARY = {
  pe: {
    label: 'P/E', plainLabel: 'Price vs. earnings',
    definition: 'How many dollars investors pay for each $1 of yearly profit.',
    pmUsage: {
      high: 'A high price means growth has to deliver. A PM checks the Growth grade before paying up.',
      typical: 'Valuation isn\'t the deciding factor here, so a PM leans on quality and growth instead.',
      low: 'A low price can be an opportunity, but a PM first checks whether profits are shrinking.',
    },
    commonMistake: 'A low P/E isn\'t automatically cheap. If earnings are falling, it can be a value trap.',
    lesson: 'comparativeAnalysis',
  },
  revenue_growth: {
    label: 'Revenue growth', plainLabel: 'Sales growth',
    definition: 'How much yearly sales grew compared with the year before.',
    pmUsage: {
      high: 'Fast growth can justify a higher price, if it lasts. A PM asks what keeps it going.',
      typical: 'Growth is in line with peers. A PM looks for another edge, like margins or a moat.',
      low: 'Slow growth means returns must come from price, dividends or buybacks.',
    },
    commonMistake: 'One strong year isn\'t a trend. Check several years before extrapolating.',
    lesson: 'findingGrowth',
  },
  eps_growth: {
    label: 'EPS growth', plainLabel: 'Profit growth per share',
    definition: 'How much profit per share grew compared with the year before.',
    pmUsage: {
      high: 'Rising profits support the price. A PM checks it comes from the business, not one-off items.',
      typical: 'Profit growth matches peers, so it doesn\'t set this stock apart.',
      low: 'Falling profit per share is a warning a PM wants explained before committing.',
    },
    commonMistake: 'Buybacks can lift EPS even when the business isn\'t growing.',
    lesson: 'earningsAnalysis',
  },
  net_margin: {
    label: 'Net margin', plainLabel: 'Profit per $1 of sales',
    definition: 'The share of each sales dollar left as profit after all costs.',
    pmUsage: {
      high: 'High margins often signal pricing power. A PM asks whether competitors can erode them.',
      typical: 'Margins are normal for the sector, so the business has no obvious cost edge.',
      low: 'Thin margins leave little room for mistakes when the economy slows.',
    },
    lesson: 'grossNetProfit',
  },
  roe: {
    label: 'ROE', plainLabel: 'Return on shareholder money',
    definition: 'Yearly profit as a share of the money shareholders have in the company.',
    pmUsage: {
      high: 'High ROE suggests a strong business. A PM checks it isn\'t inflated by heavy debt.',
      typical: 'Returns on capital are average for the sector.',
      low: 'Low ROE means the company struggles to turn capital into profit.',
    },
    commonMistake: 'Large buybacks or debt can make ROE look much higher than the business deserves.',
    lesson: 'moat',
  },
  momentum_6m: {
    label: '6-month return', plainLabel: 'Recent price trend',
    definition: 'How much the share price changed over the last six months.',
    pmUsage: {
      high: 'Strong trends tend to persist for a while. A PM still sizes carefully after a big run.',
      typical: 'The trend is in line with peers and isn\'t telling much either way.',
      low: 'Weak momentum often means the market doubts the story. A PM wants to know why before stepping in.',
    },
    commonMistake: 'Momentum describes the past six months. It isn\'t the reason to own a business.',
    lesson: 'buyTheDip',
  },
  volatility_1y: {
    label: 'Volatility (1Y)', plainLabel: 'How much it swings',
    definition: 'How widely the price moves day to day, scaled to a year.',
    pmUsage: {
      high: 'Bigger swings mean a PM holds a smaller position to keep total risk in check.',
      typical: 'Swings are normal for the sector, so standard sizing applies.',
      low: 'Calmer stocks can be held in larger size without adding much risk.',
    },
    lesson: 'stDev',
  },
  max_drawdown_1y: {
    label: 'Max drawdown (1Y)', plainLabel: 'Worst drop from a high',
    definition: 'The largest fall from a peak to a low over the past year.',
    pmUsage: {
      high: 'A shallow drawdown versus peers. A PM still plans for a worse one.',
      typical: 'Losses from peaks are normal for the sector.',
      low: 'A deep drawdown: a PM asks whether they could hold through a repeat without selling.',
    },
    commonMistake: 'Past drawdowns are not the worst case. The next one can be deeper.',
    lesson: 'riskBasics',
  },
  beta: {
    label: 'Beta', plainLabel: 'Sensitivity to the market',
    definition: 'How much the stock tends to move when the overall market moves 1%.',
    pmUsage: {
      high: 'High beta amplifies market moves, so a PM counts it as extra market exposure.',
      typical: 'Moves roughly with the market.',
      low: 'Low beta can steady a portfolio when markets fall.',
    },
    lesson: 'betaConstruction',
  },
  correlation: {
    label: 'Correlation', plainLabel: 'Moves together with your holdings',
    definition: 'How closely its daily moves track your portfolio, from -1 (opposite) to +1 (identical).',
    pmUsage: {
      high: 'High correlation adds more of what you already own, so diversification barely improves.',
      typical: 'Some overlap with your holdings, with partial diversification.',
      low: 'Low correlation is what diversification is made of: it can smooth your overall returns.',
    },
    commonMistake: 'Correlations jump toward 1 in a crash, just when you need diversification most.',
    lesson: 'optimization',
  },
  sector_concentration: {
    label: 'Sector weight', plainLabel: 'How much of you is in this sector',
    definition: 'The share of your portfolio in the same sector as this stock.',
    pmUsage: {
      high: 'Above the limit, one bad sector event hurts the whole portfolio. A PM trims or skips.',
      typical: 'Within limits, so there\'s room for this sector.',
      low: 'Little exposure today, so this would add a new area of the economy.',
    },
    lesson: 'assetAllocation',
  },
  position_size: {
    label: 'Suggested size', plainLabel: 'How much to put in',
    definition: 'A starting position size based on how risky this stock is compared with your portfolio.',
    pmUsage: {
      high: 'A larger size is only reasonable when the stock is calmer than your current holdings.',
      typical: 'An average-risk position.',
      low: 'A small starter position lets a PM learn about the stock before committing more.',
    },
    commonMistake: 'Sizing by conviction alone is how one position ends up sinking a portfolio.',
    lesson: 'riskConstraints',
  },
  portfolio_volatility: {
    label: 'Portfolio volatility', plainLabel: 'How much your whole portfolio swings',
    definition: 'How widely your total portfolio value moves, scaled to a year.',
    pmUsage: {
      high: 'If this addition raises overall swings, a PM asks whether the extra return is worth it.',
      typical: 'Little change to overall risk.',
      low: 'Lowering total swings without giving up return is the goal of diversification.',
    },
    lesson: 'stDev',
  },
  role: {
    label: 'Core vs. satellite', plainLabel: 'Base holding or side bet',
    definition: 'Core holdings are large, steady positions; satellites are smaller, higher-risk ideas around them.',
    pmUsage: {
      high: 'Core positions can be larger and held for years.',
      typical: 'Fits either role depending on your plan.',
      low: 'Satellites stay small so a miss doesn\'t derail the plan.',
    },
    lesson: 'topDownPortfolio',
  },
} satisfies Record<string, GlossaryEntry>;

export type GlossaryId = keyof typeof METRIC_GLOSSARY;

export function getGlossary(id: GlossaryId): GlossaryEntry {
  return METRIC_GLOSSARY[id];
}
