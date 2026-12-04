import type * as S from '../server/actions/staff'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/staff'

export const listManagedStaff: typeof S.listManagedStaff = (...args: unknown[]) => rpc('staff', 'listManagedStaff', args) as never
export const saveManagedStaff: typeof S.saveManagedStaff = (...args: unknown[]) => rpc('staff', 'saveManagedStaff', args) as never
export const adjustManagedCredit: typeof S.adjustManagedCredit = (...args: unknown[]) => rpc('staff', 'adjustManagedCredit', args) as never
export const updateManagedOrder: typeof S.updateManagedOrder = (...args: unknown[]) => rpc('staff', 'updateManagedOrder', args) as never
export const updateManagedService: typeof S.updateManagedService = (...args: unknown[]) => rpc('staff', 'updateManagedService', args) as never
export const updateManagedSettings: typeof S.updateManagedSettings = (...args: unknown[]) => rpc('staff', 'updateManagedSettings', args) as never
export const updateManagedCustomer: typeof S.updateManagedCustomer = (...args: unknown[]) => rpc('staff', 'updateManagedCustomer', args) as never

export const createManagedService: typeof S.createManagedService = (...args) => rpc('staff', 'createManagedService', args)

export const initializeSmePackages: typeof S.initializeSmePackages = (...args) => rpc('staff', 'initializeSmePackages', args)
