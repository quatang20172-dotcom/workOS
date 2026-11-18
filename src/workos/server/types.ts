/* eslint-disable @typescript-eslint/no-explicit-any */
// Loose document types replacing Payload's generated types.
export type User = {
  id: string
  collection: 'users'
  email: string
  name: string
  role: 'customer' | 'specialist' | 'manager' | 'finance' | 'admin' | 'agent'
  permissions?: any[] | null
  active?: boolean | null
  [key: string]: any
}
export type Config = { collections: Record<string, any> }
