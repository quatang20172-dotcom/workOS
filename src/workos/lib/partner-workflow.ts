import type { PartnerOffer, PartnerProfile } from './modules'

export function assignmentTerms(offer: Pick<PartnerOffer, 'budget'>, partner: Pick<PartnerProfile, 'share'>, at: string) {
  return { share: partner.share, amount: Math.round(offer.budget * partner.share), assignedAt: at }
}
export function partnerAmount(offer: PartnerOffer, share = 0) {
  return offer.payout?.amount ?? offer.terms?.amount ?? Math.round(offer.budget * share)
}
export function deliveryHistory(offer: PartnerOffer) {
  return offer.deliveries?.length ? offer.deliveries : offer.delivery ? [{ ...offer.delivery, version: 1 }] : []
}
export function nextDelivery(offer: PartnerOffer, url: string, note: string, at: string) {
  const previous = deliveryHistory(offer)
  const delivery = { url, note, at, version: previous.length + 1 }
  return { delivery, deliveries: [...previous, delivery] }
}