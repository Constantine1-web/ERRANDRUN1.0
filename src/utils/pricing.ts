import type { ErrandCategory, ErrandPriority, PricingBreakdown } from '@/types';

// Queue complexity fee
const QUEUE_COMPLEXITY_FEE = 500;

// Bulky item surcharge
const BULKY_ITEM_SURCHARGE = 1000;

// Weather surge multiplier
const WEATHER_SURGE = 1.1;

// Rush hour surge multiplier
const RUSH_HOUR_SURGE = 1.5;

// Urgency multipliers
const URGENCY_MULTIPLIERS: Record<ErrandPriority, number> = {
  low: 0.9,
  normal: 1.0,
  high: 1.3,
  urgent: 1.6,
};

// Platform fee percentage (20% standard, 10% with CampusPass)
const PLATFORM_FEE_PERCENTAGE = 0.2;
const CAMPUS_PASS_PLATFORM_FEE_PERCENTAGE = 0.1;

export const CAMPUS_PASS_PLANS = {
  monthly: {
    code: 'monthly' as const,
    name: 'Monthly CampusPass',
    priceNgn: 1500,
    durationDays: 30,
    description: '0% weather & rush-hour surge + 10% platform fee for 30 days',
  },
  semester: {
    code: 'semester' as const,
    name: 'Semester CampusPass',
    priceNgn: 4000,
    durationDays: 120,
    description: '0% weather & rush-hour surge + 10% platform fee for 120 days (save ₦2,000)',
  },
};

export interface ErrandEscrowQuote {
  distanceKm: number;
  distanceFare: number;
  bulkySurcharge: number;
  expressSurge: number;
  deliveryFare: number;
  itemBudget: number;
  totalEscrow: number;
  platformFeeRate: number;
  platformFee: number;
  runnerPayoutPercent: number;
  runnerAmount: number;
}

/**
 * Single source of truth for the 5-step New Errand wizard and POST /api/errands/create.
 * Escrow total = Distance fare + Bulky surcharge + Express surge (₦200) + Item Purchase Budget.
 * CampusPass waives surge and lowers the platform fee from 20% to 10%.
 */
export function calculateErrandEscrowQuote(params: {
  distanceKm?: number;
  isBulky?: boolean;
  isExpress?: boolean;
  itemBudget?: number;
  hasCampusPass?: boolean;
}): ErrandEscrowQuote {
  const effectiveDistance = Math.max(1, Number.isFinite(params.distanceKm) ? Number(params.distanceKm) : 1);
  const distanceFare = Math.round(effectiveDistance * 800);
  const bulkySurcharge = params.isBulky ? BULKY_ITEM_SURCHARGE : 0;
  const expressSurge = !params.hasCampusPass && params.isExpress ? 200 : 0;
  const deliveryFare = distanceFare + bulkySurcharge + expressSurge;

  const rawBudget = Number(params.itemBudget || 0);
  const itemBudget = Number.isFinite(rawBudget) && rawBudget > 0 ? Math.min(100000, Math.round(rawBudget)) : 0;
  const totalEscrow = deliveryFare + itemBudget;

  const platformFeeRate = params.hasCampusPass ? CAMPUS_PASS_PLATFORM_FEE_PERCENTAGE : PLATFORM_FEE_PERCENTAGE;
  const platformFee = Math.round(deliveryFare * platformFeeRate);
  const runnerAmount = deliveryFare - platformFee;
  const runnerPayoutPercent = Math.round((1 - platformFeeRate) * 100);

  return {
    distanceKm: effectiveDistance,
    distanceFare,
    bulkySurcharge,
    expressSurge,
    deliveryFare,
    itemBudget,
    totalEscrow,
    platformFeeRate,
    platformFee,
    runnerPayoutPercent,
    runnerAmount,
  };
}

/**
 * Calculate pricing based on errand details
 */
export function calculatePricing(
  _category: ErrandCategory,
  priority: ErrandPriority = 'normal',
  distanceKm: number = 0,
  hasQueueComplexity: boolean = false,
  weatherSurgeApplied: boolean = false,
  isBulkyItem: boolean = false,
  hourOverride?: number, // Added to prevent SSR hydration mismatches
  hasCampusPass: boolean = false
): PricingBreakdown {
  const effectiveDistance = Math.max(1, distanceKm);
  const baseFee = Math.round(effectiveDistance * 800);
  const distanceSurcharge = 0;

  const queueComplexityFee = hasQueueComplexity ? QUEUE_COMPLEXITY_FEE : 0;
  const bulkyItemSurcharge = isBulkyItem ? BULKY_ITEM_SURCHARGE : 0;
  const weatherSurge = !hasCampusPass && weatherSurgeApplied ? Math.round(baseFee * (WEATHER_SURGE - 1)) : 0;

  const hour = hourOverride !== undefined ? hourOverride : new Date().getHours();
  const isRushHour = (hour >= 8 && hour < 10) || (hour >= 16 && hour < 18);
  const rushHourSurge = !hasCampusPass && isRushHour ? Math.round(baseFee * (RUSH_HOUR_SURGE - 1)) : 0;

  // Get urgency multiplier
  const urgencyMultiplier = URGENCY_MULTIPLIERS[priority];

  // Calculate subtotal before multiplier
  const subtotal = baseFee + distanceSurcharge + queueComplexityFee + bulkyItemSurcharge + weatherSurge + rushHourSurge;

  // Total customer pays
  const totalFee = Math.round(subtotal * urgencyMultiplier);

  // Platform fee (20% standard, 10% with CampusPass)
  const feeRate = hasCampusPass ? CAMPUS_PASS_PLATFORM_FEE_PERCENTAGE : PLATFORM_FEE_PERCENTAGE;
  const platformFee = Math.round(totalFee * feeRate);

  // Runner amount
  const runnerAmount = totalFee - platformFee;

  return {
    baseFee: Math.round(baseFee),
    distanceSurcharge: Math.round(distanceSurcharge),
    queueComplexityFee: Math.round(queueComplexityFee),
    weatherSurge: Math.round(weatherSurge),
    bulkyItemSurcharge: Math.round(bulkyItemSurcharge),
    rushHourSurge: Math.round(rushHourSurge),
    urgencyMultiplier,
    totalFee,
    platformFee,
    runnerAmount,
  };
}

/**
 * Calculate distance between two coordinates using Haversine formula
 */
export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Multiply straight-line distance by ~1.3 to approximate actual road/walking distance
  return R * c * 1.3;
}

/**
 * Format currency (Nigerian Naira)
 */
export function formatCurrency(amount: number): string {
  // Use en-US for reliable comma placement across all browsers/servers, and hardcode the Naira symbol
  // This prevents fatal text hydration mismatches on Vercel
  const numberPart = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `₦${numberPart}`;
}

/**
 * Calculate runner's earnings after platform fee
 */
export function calculateRunnerEarnings(totalFee: number): number {
  return Math.round(totalFee * (1 - PLATFORM_FEE_PERCENTAGE));
}

/**
 * Get color for priority badge
 */
export function getPriorityColor(priority: ErrandPriority): string {
  const colors: Record<ErrandPriority, string> = {
    low: '#6B7280',
    normal: '#3B82F6',
    high: '#F59E0B',
    urgent: '#EF4444',
  };
  return colors[priority];
}

/**
 * Get human-readable time estimate
 */
export function getTimeEstimate(priority: ErrandPriority): string {
  const estimates: Record<ErrandPriority, string> = {
    low: '2-3 hours',
    normal: '45 mins - 1 hour',
    high: '20-30 mins',
    urgent: '10-15 mins',
  };
  return estimates[priority];
}

/**
 * Calculate if errand qualifies for urgent pricing
 */
export function shouldApplyUrgentPricing(timeUntilDeadline: number): boolean {
  // If deadline is within 30 minutes, apply urgent pricing
  return timeUntilDeadline <= 30;
}

/**
 * Estimate queue complexity based on pickup location
 */
export function estimateQueueComplexity(location: string): boolean {
  // Queue-prone locations on campus
  const queueProneLocations = ['library', 'registrar', 'exam', 'clearance', 'bursary', 'admission'];
  return queueProneLocations.some((loc) => location.toLowerCase().includes(loc));
}
