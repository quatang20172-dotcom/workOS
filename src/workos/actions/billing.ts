import type * as S from '../server/actions/billing'
import { rpc } from '../rpc.functions'
export const listSalesInvoices: typeof S.listSalesInvoices = (...args) => rpc('billing', 'listSalesInvoices', args)
export const previewSalesBilling: typeof S.previewSalesBilling = (...args) => rpc('billing', 'previewSalesBilling', args)
export const issueSalesInvoice: typeof S.issueSalesInvoice = (...args) => rpc('billing', 'issueSalesInvoice', args)
export const markSalesInvoicePaid: typeof S.markSalesInvoicePaid = (...args) => rpc('billing', 'markSalesInvoicePaid', args)
export const listAgentCreditClosings: typeof S.listAgentCreditClosings = (...args) => rpc('billing', 'listAgentCreditClosings', args)
export const closeAgentCreditPeriod: typeof S.closeAgentCreditPeriod = (...args) => rpc('billing', 'closeAgentCreditPeriod', args)
