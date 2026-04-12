import { v4 as uuidv4 } from 'uuid'
import CloudResponseNormalizer from '../../services/CloudResponseNormalizer'
import { EntitlementManager } from '../../services/EntitlementManager'
import { createFreeLicenseDetails, createFreeUserEntitlements } from '../../config/defaultEntitlements'

class SubscriptionRepository {
  private db: any

  constructor(db: any) {
    this.db = db
  }

  // ============================================================
  // ✅ STATIC METHOD (no 'export' keyword - remove it)
  // ============================================================
  static hasValidPaidPlan(serverResponse: any): boolean {
    try {
      if (!serverResponse) {
        console.log('[SubscriptionRepo] ℹ️ No server response, using FREE tier')
        return false
      }

      const normalized = CloudResponseNormalizer.normalize(serverResponse)

      console.log('[SubscriptionRepo] 💳 Checking plan validity:', {
        planType: normalized.planType,
        planName: normalized.plan.name,
        hasServerEntitlements: normalized.hasServerEntitlements,
        isCouponUser: normalized.isCouponUser
      })

      return normalized.hasServerEntitlements
    } catch (err) {
      console.error('[SubscriptionRepo] ❌ Error checking plan validity:', err)
      return false
    }
  }

  // ============================================================
  // ✅ MISSING METHODS ADDED BACK
  // ============================================================

  /**
   * Save subscription data to user_profile_cache
   * Called after successful payment or during login
   */
  saveSubscriptionCache(data: {
    user_id: string;
    local_user_id: string;
    name: string;
    email: string;
    subscription_data: any;
    entitlements_data?: any;
  }): void {
    try {
      console.log('[SubscriptionRepo] 💾 Saving subscription cache for user:', data.user_id)

      const id = `cache_${data.user_id}_${Date.now()}`
      const subscriptionJson = JSON.stringify(data.subscription_data)
      const entitlementsJson = data.entitlements_data ? JSON.stringify(data.entitlements_data) : null
      const now = Date.now()

      // Check if record exists
      const existing = this.db.prepare(`
        SELECT id FROM user_profile_cache WHERE cloud_user_id = ? OR local_user_id = ?
      `).get(data.user_id, data.local_user_id)

      if (existing) {
        // Update existing
        this.db.prepare(`
          UPDATE user_profile_cache 
          SET name = ?, email = ?, subscription_data = ?, entitlements_data = ?, updated_at = ?
          WHERE cloud_user_id = ? OR local_user_id = ?
        `).run(
          data.name,
          data.email,
          subscriptionJson,
          entitlementsJson,
          now,
          data.user_id,
          data.local_user_id
        )
        console.log('[SubscriptionRepo] 🔄 Updated subscription cache')
      } else {
        // Insert new
        this.db.prepare(`
          INSERT INTO user_profile_cache 
          (id, local_user_id, cloud_user_id, name, email, role, status, subscription_data, entitlements_data, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          data.local_user_id,
          data.user_id,
          data.name,
          data.email,
          'user',
          'active',
          subscriptionJson,
          entitlementsJson,
          now,
          now
        )
        console.log('[SubscriptionRepo] ➕ Created new subscription cache')
      }
    } catch (error) {
      console.error('[SubscriptionRepo] ❌ Failed to save subscription cache:', error)
      throw error
    }
  }

  /**
   * Get subscription cache from user_profile_cache
   */
  getSubscriptionCache(userId: string): any | null {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM user_profile_cache WHERE cloud_user_id = ? OR local_user_id = ?
      `)
      return stmt.get(userId, userId) || null
    } catch (error) {
      console.error('[SubscriptionRepo] Failed to get subscription cache:', error)
      return null
    }
  }

  /**
   * Delete subscription cache
   */
  deleteSubscriptionCache(userId: string): void {
    try {
      this.db.prepare(`
        DELETE FROM user_profile_cache WHERE cloud_user_id = ? OR local_user_id = ?
      `).run(userId, userId)
      console.log('[SubscriptionRepo] ✅ Cache deleted for user:', userId)
    } catch (error) {
      console.warn('[SubscriptionRepo] ⚠️ Failed to delete cache:', error)
    }
  }

  /**
   * Get license details for a user
   */
  getLicenseDetails(userId: string): any | null {
    try {
      return this.db.prepare(`
        SELECT * FROM license_details WHERE user_id = ?
      `).get(userId) || null
    } catch (error) {
      console.error('[SubscriptionRepo] Failed to get license details:', error)
      return null
    }
  }

  /**
   * Check if user has active subscription
   */
  hasActiveSubscription(userId: string): boolean {
    try {
      const license = this.getLicenseDetails(userId)
      return license?.status === 'active' || license?.status === 'trial'
    } catch (error) {
      console.error('[SubscriptionRepo] Error checking active subscription:', error)
      return false
    }
  }

  // ============================================================
  // ✅ MIGRATION USING NORMALIZER
  // ============================================================
  migrateToLicenseDetails(userId: string): void {
    try {
      const cached = this.getSubscriptionCache(userId)
      if (!cached?.subscription_data) {
        console.log('[SubscriptionRepo] ℹ️ No cached data for migration')
        return
      }

      let subscriptionData = JSON.parse(cached.subscription_data)

      if (subscriptionData.data && !subscriptionData.plan) {
        subscriptionData = subscriptionData.data
      }

      const normalized = CloudResponseNormalizer.normalize(subscriptionData)

      if (!normalized.hasServerEntitlements) {
        console.log('[SubscriptionRepo] FREE tier detected during migration')
        return
      }

      const { plan, entitlements, subscription, user, isCouponUser } = normalized
      const finalUserId = user.id || userId

      this.ensureUserProfileExists(finalUserId, user)

      const now = Date.now()
      const licenseId = `lic_${finalUserId}_${now}`
      const featuresJson = JSON.stringify(plan.features || [])
      const recentPaymentJson = subscription.recentPayment
        ? JSON.stringify(subscription.recentPayment)
        : null

      const existing = this.db.prepare(
        `SELECT id FROM license_details WHERE user_id = ?`
      ).get(finalUserId)

      if (existing) {
        this.db.prepare(`
          UPDATE license_details
          SET status = ?, subscription_ends_at = ?, next_billing_date = ?,
              stripe_subscription_id = ?, stripe_customer_id = ?,
              plan_id = ?, plan_name = ?, plan_display_name = ?, plan_slug = ?,
              plan_category = ?, features = ?, entitlement = ?,
              is_coupon_member = ?, recent_payment = ?, updated_at = ?
          WHERE user_id = ?
        `).run(
          subscription.status,
          subscription.validUntil ? new Date(subscription.validUntil).getTime() : null,
          subscription.nextBillingDate ? new Date(subscription.nextBillingDate).getTime() : null,
          subscription.stripeSubscriptionId,
          subscription.stripeCustomerId,
          plan.id,
          plan.name,
          plan.display_name,
          plan.slug,
          plan.category || 'personal',
          featuresJson,
          JSON.stringify(entitlements),
          isCouponUser ? 1 : 0,
          recentPaymentJson,
          now,
          finalUserId
        )
      } else {
        this.db.prepare(`
          INSERT INTO license_details (
            id, user_id, status, subscription_ends_at, next_billing_date,
            stripe_subscription_id, stripe_customer_id,
            plan_id, plan_name, plan_display_name, plan_slug, plan_category,
            features, entitlement, is_coupon_member, recent_payment,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          licenseId,
          finalUserId,
          subscription.status,
          subscription.validUntil ? new Date(subscription.validUntil).getTime() : null,
          subscription.nextBillingDate ? new Date(subscription.nextBillingDate).getTime() : null,
          subscription.stripeSubscriptionId,
          subscription.stripeCustomerId,
          plan.id,
          plan.name,
          plan.display_name,
          plan.slug,
          plan.category || 'personal',
          featuresJson,
          JSON.stringify(entitlements),
          isCouponUser ? 1 : 0,
          recentPaymentJson,
          now,
          now
        )
      }

      this.updateUserEntitlements(finalUserId, plan, entitlements, subscription)
      this.deleteSubscriptionCache(userId)

      console.log('[SubscriptionRepo] ✅ Migration complete')
    } catch (error) {
      console.error('[SubscriptionRepo] ❌ Migration failed:', error)
      throw error
    }
  }

  // ============================================================
  // ✅ COUPON USING NORMALIZER
  // ============================================================
  updateFromCoupon(userId: string, apiResponse: any): void {
    try {
      const normalized = CloudResponseNormalizer.normalize(apiResponse)

      const { plan, entitlements, subscription, user, isCouponUser } = normalized

      this.ensureUserProfileExists(userId, {
        ...user,
        tags: [...(user.tags || []), 'coupon-user']
      })

      const now = Date.now()
      const licenseId = `lic_${userId}_${now}`
      const featuresJson = JSON.stringify(plan.features || [])
      const recentPaymentJson = subscription.recentPayment
        ? JSON.stringify(subscription.recentPayment)
        : null

      const existing = this.getLicenseDetails(userId)

      if (existing) {
        this.db.prepare(`
          UPDATE license_details
          SET status = ?, subscription_ends_at = ?, next_billing_date = ?,
              plan_id = ?, plan_name = ?, plan_display_name = ?, plan_slug = ?,
              plan_category = ?, features = ?, entitlement = ?,
              is_coupon_member = ?, recent_payment = ?, updated_at = ?
          WHERE user_id = ?
        `).run(
          subscription.status,
          subscription.validUntil ? new Date(subscription.validUntil).getTime() : null,
          subscription.nextBillingDate ? new Date(subscription.nextBillingDate).getTime() : null,
          plan.id,
          plan.name,
          plan.display_name,
          plan.slug,
          plan.category || 'personal',
          featuresJson,
          JSON.stringify(entitlements),
          1,
          recentPaymentJson,
          now,
          userId
        )
      } else {
        this.db.prepare(`
          INSERT INTO license_details (
            id, user_id, status, subscription_ends_at, next_billing_date,
            plan_id, plan_name, plan_display_name, plan_slug, plan_category,
            features, entitlement, is_coupon_member, recent_payment,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          licenseId,
          userId,
          subscription.status,
          subscription.validUntil ? new Date(subscription.validUntil).getTime() : null,
          subscription.nextBillingDate ? new Date(subscription.nextBillingDate).getTime() : null,
          plan.id,
          plan.name,
          plan.display_name,
          plan.slug,
          plan.category || 'personal',
          featuresJson,
          JSON.stringify(entitlements),
          1,
          recentPaymentJson,
          now,
          now
        )
      }

      this.updateUserEntitlements(userId, plan, entitlements, subscription)
      this.updateCacheFromCoupon(userId, apiResponse, normalized)

      console.log('[SubscriptionRepo] ✅ Coupon applied successfully')
    } catch (error) {
      console.error('[SubscriptionRepo] ❌ Coupon failed:', error)
      throw error
    }
  }

  // ============================================================
  // ✅ FREE TIER INITIALIZATION
  // ============================================================
  initializeFreeTierEntitlements(userId: string): void {
    try {
      console.log('[SubscriptionRepo] 🆓 Initializing FREE tier for user:', userId)

      const now = Date.now()

      // Create free license details
      const freeLicense = createFreeLicenseDetails(userId)

      // Insert into license_details
      this.db.prepare(`
        INSERT INTO license_details (
          id, user_id, status, subscription_ends_at,
          plan_id, plan_name, plan_display_name, plan_slug,
          is_contact_sales, price, price_monthly, price_yearly,
          currency, billing_period, features, entitlement, seats,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO NOTHING
      `).run(
        freeLicense.id,
        freeLicense.user_id,
        freeLicense.status,
        freeLicense.subscription_ends_at,
        freeLicense.plan_id,
        freeLicense.plan_name,
        freeLicense.plan_display_name,
        freeLicense.plan_slug,
        freeLicense.is_contact_sales,
        freeLicense.price,
        freeLicense.price_monthly,
        freeLicense.price_yearly,
        freeLicense.currency,
        freeLicense.billing_period,
        freeLicense.features,
        freeLicense.entitlement,
        freeLicense.seats,
        freeLicense.created_at,
        freeLicense.updated_at
      )

      // Create free user entitlements
      const freeUserEnt = createFreeUserEntitlements(userId)

      this.db.prepare(`
        INSERT INTO user_entitlements (
          user_id, plan_id, plan_name,
          capabilities, limits, resources, deployment, support,
          valid_until, offline_allowed, synced_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO NOTHING
      `).run(
        freeUserEnt.user_id,
        freeUserEnt.plan_id,
        freeUserEnt.plan_name,
        freeUserEnt.capabilities,
        freeUserEnt.limits,
        freeUserEnt.resources,
        freeUserEnt.deployment,
        freeUserEnt.support,
        freeUserEnt.valid_until,
        freeUserEnt.offline_allowed,
        freeUserEnt.synced_at,
        freeUserEnt.updated_at
      )

      console.log('[SubscriptionRepo] ✅ FREE tier initialized')
    } catch (error) {
      console.error('[SubscriptionRepo] ❌ Failed to initialize FREE tier:', error)
      throw error
    }
  }

  // ============================================================
  // ✅ UPDATE ENTITLEMENTS
  // ============================================================
  updateEntitlements(userId: string, entitlementsData: any, planData?: any): void {
    try {
      console.log('[SubscriptionRepo] 🔄 Updating entitlements for:', userId)

      const now = Date.now()
      const validUntil = planData?.validUntil
        ? new Date(planData.validUntil).getTime()
        : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).getTime()

      // Ensure records exist
      this.ensureLicenseRecordExists(userId)
      this.ensureEntitlementRecordExists(userId)

      // Check if free plan - skip if explicitly free
      const planNameStr = (planData?.plan_name || '').toLowerCase()
      if (planNameStr.includes('free')) {
        console.log('[SubscriptionRepo] ℹ️ Free plan detected, skipping update')
        this.db.prepare(`
          UPDATE user_entitlements 
          SET synced_at = ?, updated_at = ?
          WHERE user_id = ?
        `).run(now, now, userId)
        return
      }

      // Update license_details
      const fields: string[] = []
      const values: any[] = []

      if (entitlementsData) {
        fields.push('entitlement = ?')
        values.push(JSON.stringify(entitlementsData))
      }

      if (planData?.plan_id) {
        fields.push('plan_id = ?')
        values.push(planData.plan_id)
      }

      if (planData?.plan_name) {
        fields.push('plan_name = ?')
        values.push(planData.plan_name)
      }

      if (planData?.features) {
        fields.push('features = ?')
        values.push(JSON.stringify(planData.features))
      }

      fields.push('status = ?')
      values.push('active')

      fields.push('updated_at = ?')
      values.push(now)

      fields.push('subscription_ends_at = ?')
      values.push(validUntil)

      values.push(userId)

      if (fields.length > 0) {
        this.db.prepare(`
          UPDATE license_details 
          SET ${fields.join(', ')}
          WHERE user_id = ?
        `).run(...values)
      }

      // Update user_entitlements
      const entFields: string[] = []
      const entValues: any[] = []

      if (entitlementsData?.capabilities) {
        entFields.push('capabilities = ?')
        entValues.push(JSON.stringify(entitlementsData.capabilities))
      }

      if (entitlementsData?.limits) {
        entFields.push('limits = ?')
        entValues.push(JSON.stringify(entitlementsData.limits))
      }

      if (entitlementsData?.resources) {
        entFields.push('resources = ?')
        entValues.push(JSON.stringify(entitlementsData.resources))
      }

      if (entitlementsData?.deployment) {
        entFields.push('deployment = ?')
        entValues.push(JSON.stringify(entitlementsData.deployment))
      }

      if (entitlementsData?.support) {
        entFields.push('support = ?')
        entValues.push(JSON.stringify(entitlementsData.support))
      }

      entFields.push('valid_until = ?')
      entValues.push(validUntil)

      entFields.push('synced_at = ?')
      entValues.push(now)

      entFields.push('updated_at = ?')
      entValues.push(now)

      entValues.push(userId)

      this.db.prepare(`
        UPDATE user_entitlements 
        SET ${entFields.join(', ')}
        WHERE user_id = ?
      `).run(...entValues)

      console.log('[SubscriptionRepo] ✅ Entitlements updated')
    } catch (error) {
      console.error('[SubscriptionRepo] ❌ Failed to update entitlements:', error)
      throw error
    }
  }

  // ============================================================
  // ✅ HELPER METHODS
  // ============================================================

  private ensureLicenseRecordExists(userId: string): void {
    const exists = this.db.prepare('SELECT id FROM license_details WHERE user_id = ?').get(userId)
    if (!exists) {
      console.log('[SubscriptionRepo] 📝 Creating license record placeholder for:', userId)
      this.db.prepare(`
        INSERT INTO license_details (id, user_id, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(uuidv4(), userId, 'active', Date.now(), Date.now())
    }
  }

  private ensureEntitlementRecordExists(userId: string): void {
    const exists = this.db.prepare('SELECT user_id FROM user_entitlements WHERE user_id = ?').get(userId)
    if (!exists) {
      console.log('[SubscriptionRepo] 📝 Creating entitlement record placeholder for:', userId)
      this.db.prepare(`
        INSERT INTO user_entitlements (user_id, synced_at, updated_at)
        VALUES (?, ?, ?)
      `).run(userId, Date.now(), Date.now())
    }
  }

  private ensureUserProfileExists(userId: string, userData: any): void {
    const exists = this.db.prepare(
      `SELECT id FROM user_profile WHERE id = ?`
    ).get(userId)

    if (!exists) {
      this.db.prepare(`
        INSERT INTO user_profile (id, name, email, role, status, tags, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        userId,
        userData?.name || 'User',
        userData?.email || '',
        userData?.role || 'user',
        userData?.status || 'active',
        JSON.stringify(userData?.tags || ['new-user']),
        Date.now(),
        Date.now()
      )
    }
  }

  private updateUserEntitlements(
    userId: string,
    plan: any,
    entitlements: any,
    subscription: any
  ): void {
    const now = Date.now()

    const exists = this.db.prepare(
      `SELECT user_id FROM user_entitlements WHERE user_id = ?`
    ).get(userId)

    const payload = [
      plan.id,
      plan.name,
      JSON.stringify(entitlements.capabilities || {}),
      JSON.stringify(entitlements.limits || {}),
      JSON.stringify(entitlements.resources || {}),
      JSON.stringify(entitlements.deployment || {}),
      JSON.stringify(entitlements.support || {}),
      entitlements.valid_until
        ? new Date(entitlements.valid_until).getTime()
        : null,
      entitlements.offline_allowed ? 1 : 0,
      now,
      now,
      userId
    ]

    if (exists) {
      this.db.prepare(`
        UPDATE user_entitlements
        SET plan_id=?, plan_name=?, capabilities=?, limits=?, resources=?,
            deployment=?, support=?, valid_until=?, offline_allowed=?,
            synced_at=?, updated_at=?
        WHERE user_id=?
      `).run(...payload)
    } else {
      this.db.prepare(`
        INSERT INTO user_entitlements (
          plan_id, plan_name, capabilities, limits, resources,
          deployment, support, valid_until, offline_allowed,
          synced_at, updated_at, user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(...payload)
    }
  }

  private updateCacheFromCoupon(
    userId: string,
    apiResponse: any,
    normalized: any
  ): void {
    try {
      this.db.prepare(`
        UPDATE user_profile_cache
        SET subscription_data = ?, entitlements_data = ?, updated_at = ?
        WHERE cloud_user_id = ? OR local_user_id = ?
      `).run(
        JSON.stringify(apiResponse.data || apiResponse),
        JSON.stringify(normalized.entitlements),
        Date.now(),
        userId,
        userId
      )
    } catch (error) {
      console.warn('[SubscriptionRepo] Cache update failed:', error)
    }
  }
}

export default SubscriptionRepository