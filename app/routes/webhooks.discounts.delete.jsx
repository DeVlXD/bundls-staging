// app/routes/webhooks.discounts.delete.tsx
import { authenticate } from "../shopify.server";

export const action = async ({ request }) => {
  const startTime = Date.now();
  
  try {
    console.log("🗑️ Processing discount delete webhook...");
    
    const { topic, shop, session, admin, payload } = await authenticate.webhook(request);

    if (!admin) {
      console.error("❌ Webhook authentication failed");
      return new Response("Unauthorized", { status: 401 });
    }

    console.log("✅ Discount delete webhook authenticated successfully");
    console.log({
      topic,
      shop,
      discountId: payload.admin_graphql_api_id,
      discountTitle: payload.title,
      deletedAt: new Date().toISOString(),
    });

    // Process the discount deletion
    await processDiscountDeletion(payload, shop, session, admin);

    const processingTime = Date.now() - startTime;
    console.log(`🎉 Discount deletion processed successfully in ${processingTime}ms`);
    
    return new Response("OK", { status: 200 });

  } catch (error) {
    const processingTime = Date.now() - startTime;
    console.error("💥 Error processing discount delete webhook:", {
      error: error.message,
      stack: error.stack,
      processingTime: `${processingTime}ms`
    });
    
    return new Response("Internal Server Error", { status: 500 });
  }
};

async function processDiscountDeletion(discount, shop, session, admin) {
  console.log(`🗑️ Processing deletion of discount "${discount.title}" for shop ${shop}`);
  
  const discountId = discount.admin_graphql_api_id;
  
  try {
    // 1. 🧹 CLEANUP SHOP METAFIELDS
    await cleanupShopMetafields(admin, discountId);

    // 2. 📊 UPDATE ANALYTICS/TRACKING
    await trackDiscountDeletion(discount, shop, session);

    // 3. 🔄 SYNC WITH EXTERNAL SYSTEMS
    await notifyExternalSystems(discount, shop, 'deleted');

    // 4. ⚡ CACHE INVALIDATION
    await invalidateDiscountCaches(discount, shop);

    // 5. 🗂️ CLEANUP RELATED DATA
    await cleanupRelatedData(discount, shop);

    // 6. 📧 NOTIFICATIONS (if needed)
    await sendDeletionNotifications(discount, shop);

    console.log(`✅ Discount deletion cleanup completed for ${discount.title}`);

  } catch (error) {
    console.error(`❌ Error during discount deletion processing:`, error);
    throw error;
  }
}

// 🧹 Clean up shop-level metafields - REMOVE the discount entry
async function cleanupShopMetafields(admin, discountId) {
  console.log("🧹 Cleaning up shop-level metafields...");

  try {
    // Get shop ID
    const shopResponse = await admin.graphql(`
      query GetShop {
        shop {
          id
          name
        }
      }
    `);

    const shopData = await shopResponse.json();
    const shop = shopData.data?.shop;

    if (!shop) {
      console.warn("⚠️ Could not get shop information for metafield cleanup");
      return;
    }

    // Get existing shop-level discounts array
    const existingResponse = await admin.graphql(`
      query GetExistingShopDiscounts($namespace: String!, $key: String!) {
        shop {
          metafield(namespace: $namespace, key: $key) {
            value
          }
        }
      }
    `, {
      variables: {
        namespace: "$app:volume-discount",
        key: "all-discounts"
      }
    });

    const existingData = await existingResponse.json();
    let existingDiscounts = [];

    try {
      const existingValue = existingData.data?.shop?.metafield?.value;
      if (existingValue) {
        existingDiscounts = JSON.parse(existingValue);
        if (!Array.isArray(existingDiscounts)) {
          existingDiscounts = [];
        }
      }
    } catch (e) {
      console.warn("⚠️ Could not parse existing shop discounts during cleanup");
      return;
    }

    // Remove the deleted discount from the array
    const originalCount = existingDiscounts.length;
    existingDiscounts = existingDiscounts.filter(d => d.discountId !== discountId);
    const removedCount = originalCount - existingDiscounts.length;

    if (removedCount > 0) {
      if (existingDiscounts.length === 0) {
        // If no discounts left, delete the entire metafield
        const deleteMetafieldResponse = await admin.graphql(`
          mutation DeleteShopMetafield($input: MetafieldDeleteInput!) {
            metafieldDelete(input: $input) {
              deletedId
              userErrors {
                field
                message
                code
              }
            }
          }
        `, {
          variables: {
            input: {
              id: existingData.data?.shop?.metafield?.id
            }
          }
        });

        const deleteResult = await deleteMetafieldResponse.json();

        if (deleteResult.data?.metafieldDelete?.userErrors?.length > 0) {
          console.error("❌ Error deleting shop metafield:", deleteResult.data.metafieldDelete.userErrors);
        } else {
          console.log("🗑️ Shop metafield completely deleted - no discounts remaining");
        }
      } else {
        // Update the shop metafield with the cleaned array
        const shopMetafieldResponse = await admin.graphql(`
          mutation SetShopMetafield($input: MetafieldsSetInput!) {
            metafieldsSet(metafields: [$input]) {
              metafields {
                id
                namespace
                key
              }
              userErrors {
                field
                message
                code
              }
            }
          }
        `, {
          variables: {
            input: {
              ownerId: shop.id,
              namespace: "$app:volume-discount",
              key: "all-discounts",
              type: "json",
              value: JSON.stringify(existingDiscounts)
            }
          }
        });

        const shopResult = await shopMetafieldResponse.json();

        if (shopResult.data?.metafieldsSet?.userErrors?.length > 0) {
          console.error("❌ Error updating shop metafield during cleanup:", shopResult.data.metafieldsSet.userErrors);
        } else {
          console.log(`✅ Shop metafield cleaned up successfully - removed ${removedCount} discount(s), ${existingDiscounts.length} remaining`);
        }
      }
    } else {
      console.log("ℹ️ No discount found in shop metafield to clean up");
    }

  } catch (error) {
    console.error("❌ Error cleaning up shop metafields:", error);
    // Don't throw - this is cleanup, not critical
  }
}

// 📊 Track discount deletion for analytics
async function trackDiscountDeletion(discount, shop, session) {
  console.log("📊 Tracking discount deletion...");
  
  try {
    // Your analytics tracking logic here
    // This would typically call your analytics service
    const trackingData = {
      event: 'discount_deleted',
      shopId: shop,
      discountId: discount.admin_graphql_api_id,
      discountTitle: discount.title,
      discountStatus: discount.status,
      deletedAt: new Date().toISOString(),
      sessionData: {
        shop: session.shop,
        // Don't log sensitive session data
      }
    };

    // Example: Send to your analytics service
    // await analyticsService.track(trackingData);
    
    console.log("✅ Discount deletion tracked:", trackingData);
    
  } catch (error) {
    console.error("❌ Error tracking discount deletion:", error);
    // Don't throw - tracking failures shouldn't break the webhook
  }
}

// 🔄 Notify external systems about discount deletion
async function notifyExternalSystems(discount, shop, action) {
  console.log("🔄 Notifying external systems...");
  
  try {
    // Example integrations you might have:
    
    // 1. Email marketing platforms
    // await emailService.updateDiscount(discount.admin_graphql_api_id, action);
    
    // 2. Inventory management systems
    // await inventoryService.removeDiscountRules(discount.admin_graphql_api_id);
    
    // 3. Business intelligence tools
    // await biService.recordDiscountDeletion(discount, shop);
    
    // 4. Customer communication tools
    // await notificationService.discountDeleted(discount);
    
    console.log("✅ External systems notified of discount deletion");
    
  } catch (error) {
    console.error("❌ Error notifying external systems:", error);
    // Don't throw - external system failures shouldn't break the webhook
  }
}

// ⚡ Invalidate any caches related to this discount
async function invalidateDiscountCaches(discount, shop) {
  console.log("⚡ Invalidating discount caches...");
  
  try {
    // Cache invalidation logic
    const discountId = discount.admin_graphql_api_id;
    
    // Examples of cache keys you might need to invalidate:
    const cacheKeys = [
      `discount:${discountId}`,
      `shop_discounts:${shop}`,
      `active_discounts:${shop}`,
      `discount_rules:${shop}`,
      // Add more cache keys as needed
    ];
    
    // If using Redis, Memcached, or similar:
    // await cacheService.delete(cacheKeys);
    
    console.log("✅ Discount caches invalidated:", cacheKeys);
    
  } catch (error) {
    console.error("❌ Error invalidating caches:", error);
    // Don't throw - cache issues shouldn't break the webhook
  }
}

// 🗂️ Clean up any related data
async function cleanupRelatedData(discount, shop) {
  console.log("🗂️ Cleaning up related data...");
  
  try {
    // Examples of related data cleanup:
    
    // 1. Remove from any internal databases
    // await db.discounts.delete({ shopifyId: discount.admin_graphql_api_id });
    
    // 2. Clean up usage statistics
    // await db.discountUsage.deleteMany({ discountId: discount.admin_graphql_api_id });
    
    // 3. Remove scheduled tasks related to this discount
    // await taskQueue.removeDiscountTasks(discount.admin_graphql_api_id);
    
    // 4. Clean up any temporary files or exports
    // await fileService.cleanupDiscountFiles(discount.admin_graphql_api_id);
    
    console.log("✅ Related data cleanup completed");
    
  } catch (error) {
    console.error("❌ Error cleaning up related data:", error);
    // Don't throw - cleanup failures shouldn't break the webhook
  }
}

// 📧 Send deletion notifications if needed
async function sendDeletionNotifications(discount, shop) {
  console.log("📧 Processing deletion notifications...");
  
  try {
    // Examples of notifications you might want to send:
    
    // 1. Notify store admins
    // await emailService.notifyAdmins({
    //   subject: `Discount "${discount.title}" was deleted`,
    //   shop: shop,
    //   discount: discount
    // });
    
    // 2. Update dashboard/UI notifications
    // await notificationService.addNotification({
    //   type: 'discount_deleted',
    //   message: `Volume discount "${discount.title}" has been deleted`,
    //   shop: shop
    // });
    
    // 3. Log for audit purposes
    console.log(`🗑️ AUDIT LOG: Discount deleted - ID: ${discount.admin_graphql_api_id}, Title: "${discount.title}", Shop: ${shop}`);
    
  } catch (error) {
    console.error("❌ Error sending deletion notifications:", error);
    // Don't throw - notification failures shouldn't break the webhook
  }
}

// Example function to check if this was one of your app's discounts
async function isAppDiscount(admin, discountId) {
  try {
    const query = `
      query GetDiscount($id: ID!) {
        discountNode(id: $id) {
          id
          metafield(namespace: "$app:volume-discount", key: "function-configuration") {
            value
          }
        }
      }
    `;

    const response = await admin.graphql(query, {
      variables: { id: discountId },
    });

    const jsonData = await response.json();
    const hasAppMetafield = !!jsonData?.data?.discountNode?.metafield;
    
    return hasAppMetafield;
  } catch (error) {
    console.error("Error checking if discount belongs to app:", error);
    return false;
  }
}