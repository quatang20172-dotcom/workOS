import { AgentImprovements } from '@/workos/server/collections/AgentImprovements'
import { KnowledgeSources, KnowledgeAnswers } from '@/workos/server/collections/KnowledgeSources'
import { Workflows } from '@/workos/server/collections/Workflows'
import { NotificationOutbox } from '@/workos/server/collections/NotificationOutbox'
import { DataRequests } from '@/workos/server/collections/DataRequests'
import { PasswordAttempts, SecurityAudit } from '@/workos/server/collections/AccountSecurity'
import { BriefMedia } from '@/workos/server/collections/BriefMedia'
import { BrandKits, BrandMedia, BrandDefaults } from '@/workos/server/collections/BrandKits'
import { Payload } from '@/workos/server/payload-lite'
import { Users } from '@/workos/server/collections/Users'
import { Media } from '@/workos/server/collections/Media'
import { Services } from '@/workos/server/collections/Services'
import { Plans } from '@/workos/server/collections/Plans'
import { Orders } from '@/workos/server/collections/Orders'
import { Quotes } from '@/workos/server/collections/Quotes'
import { Payments } from '@/workos/server/collections/Payments'
import { Subscriptions } from '@/workos/server/collections/Subscriptions'
import { CreditTransactions } from '@/workos/server/collections/CreditTransactions'
import { Conversations } from '@/workos/server/collections/Conversations'
import { Messages } from '@/workos/server/collections/Messages'
import { ReviewMedia } from '@/workos/server/collections/ReviewMedia'
import { ReviewRounds } from '@/workos/server/collections/ReviewRounds'
import { ReviewComments } from '@/workos/server/collections/ReviewComments'
import { DigitalAssets } from '@/workos/server/collections/DigitalAssets'
import { DigitalProducts } from '@/workos/server/collections/DigitalProducts'
import { DigitalPurchases } from '@/workos/server/collections/DigitalPurchases'
import { CouponCodes } from '@/workos/server/collections/CouponCodes'
import { StudioSettings } from '@/workos/server/collections/StudioSettings'
import { ModuleCollections } from '@/workos/server/collections/Modules'
import { OrderAssets } from '@/workos/server/collections/OrderAssets'

let instance: Payload | null = null

export async function getPayloadClient() {
  instance ??= new Payload(
    [KnowledgeSources, KnowledgeAnswers, AgentImprovements, Workflows, NotificationOutbox, DataRequests, PasswordAttempts, SecurityAudit, BriefMedia, BrandKits, BrandMedia, BrandDefaults, Users, Media, Services, Plans, Orders, Quotes, Payments, Subscriptions, CreditTransactions, Conversations, Messages, ReviewMedia, ReviewComments, ReviewRounds, DigitalAssets, DigitalProducts, DigitalPurchases, CouponCodes, OrderAssets, ...ModuleCollections] as never,
    [StudioSettings] as never,
  )
  return instance
}
