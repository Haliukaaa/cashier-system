/**
 * PROMO LOGIC
 * 
 * Funzels 2+1: every 2 paid units → 1 free unit
 * Tiers based on total purchase amount:
 *   - 10,000₮ or above → '10k' tier
 *   - 20,000₮ or above → '20k' tier
 */

/**
 * Calculate free units for buy2get1 promo
 * @param {number} quantity - paid quantity entered by cashier
 * @returns {number} free units to add
 */
export function calcFreeUnits(quantity) {
  return Math.floor(quantity / 2)
}

/**
 * Total stock deducted for a promo item
 * = quantity + free units
 */
export function calcStockDeducted(quantity, isPromo) {
  if (!isPromo) return quantity
  return quantity + calcFreeUnits(quantity)
}

/**
 * Determine promo tier from total amount
 * @param {number} totalAmount
 * @returns {string|null}
 */
export function getPromoTier(totalAmount) {
  if (totalAmount >= 20000) return '20k'
  if (totalAmount >= 10000) return '10k'
  return null
}

/**
 * Promo tier label in Mongolian
 */
export function promoTierLabel(tier) {
  if (tier === '20k') return '20,000₮-аас дээш'
  if (tier === '10k') return '10,000₮-аас дээш'
  return null
}
