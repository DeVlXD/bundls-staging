// Create: app/utils/metafieldCleanup.server.js
// Cleanup utility with all latest fixes - no authentication, clean logging

export async function cleanupMetafieldsForDeletedDiscount(admin, deletedDiscountId) {
  console.log(`🧹 Starting cleanup for deleted discount: ${deletedDiscountId}`);
  
  try {
    // admin is already authenticated GraphQL client, use it directly
    
    // 1. Clean up shop metafield
    console.log("🏪 Cleaning shop metafield...");
    await cleanupShopMetafield(admin, deletedDiscountId);
    
    // 2. Clean up product metafields  
    console.log("📦 Cleaning product metafields...");
    await cleanupProductMetafields(admin, deletedDiscountId);
    
    console.log("✅ Metafield cleanup completed successfully");
    
  } catch (error) {
    console.error("❌ Error during metafield cleanup:", error);
    throw error;
  }
}

async function cleanupShopMetafield(admin, deletedDiscountId) {
  try {
    console.log("🔍 Fetching shop metafield...");
    
    const shopResponse = await admin.graphql(`
      query GetShopMetafield {
        shop {
          id
          metafield(namespace: "$app:volume-discount", key: "all-discounts") {
            id
            value
          }
        }
      }
    `);

    const shopData = await shopResponse.json();
    console.log("🏪 Shop metafield response received");
    
    const shop = shopData.data?.shop;
    const metafield = shop?.metafield;

    if (!metafield?.value) {
      console.log("ℹ️ No shop metafield found - nothing to clean");
      return;
    }

    try {
      const discounts = JSON.parse(metafield.value);
      console.log("📋 Current discounts in shop metafield:", discounts.length);
      console.log("🔍 Looking for discount ID:", deletedDiscountId);
      
      const originalCount = discounts.length;
      
      // Filter out the deleted discount
      const filteredDiscounts = discounts.filter(discount => {
        const matches = discount.discountId === deletedDiscountId;
        console.log(`Comparing: "${discount.discountId}" === "${deletedDiscountId}" ? ${matches}`);
        return !matches;
      });

      console.log(`📊 Filtered results: ${originalCount} → ${filteredDiscounts.length}`);

      if (filteredDiscounts.length < originalCount) {
        console.log(`✅ Found discount to remove! Updating shop metafield...`);
        
        if (filteredDiscounts.length === 0) {
          // Delete entire metafield if no discounts left
          console.log("🗑️ Deleting entire shop metafield (no discounts left)");
          
          const deleteResponse = await admin.graphql(`
            mutation {
              metafieldsDelete(metafields: [{
                ownerId: "${shop.id}",
                namespace: "$app:volume-discount", 
                key: "all-discounts"
              }]) {
                deletedMetafields { key }
                userErrors { field message }
              }
            }
          `);
          
          const deleteResult = await deleteResponse.json();
          console.log("🗑️ Delete successful:", deleteResult.data?.metafieldsDelete?.deletedMetafields?.length > 0);
          
        } else {
          // Update metafield with remaining discounts
          console.log("📝 Updating shop metafield with remaining discounts");
          
          const updateResponse = await admin.graphql(`
            mutation UpdateShopMetafield($input: MetafieldsSetInput!) {
              metafieldsSet(metafields: [$input]) {
                metafields { id }
                userErrors { field message }
              }
            }
          `, {
            variables: {
              input: {
                ownerId: shop.id,
                namespace: "$app:volume-discount",
                key: "all-discounts", 
                type: "json",
                value: JSON.stringify(filteredDiscounts)
              }
            }
          });
          
          const updateResult = await updateResponse.json();
          console.log("📝 Update successful:", updateResult.data?.metafieldsSet?.metafields?.length > 0);
        }
        
        console.log(`✅ Shop metafield cleanup completed: ${originalCount} → ${filteredDiscounts.length} discounts`);
      } else {
        console.log("ℹ️ Discount not found in shop metafield - may have been already removed");
      }

    } catch (parseError) {
      console.error("❌ Error parsing shop metafield JSON:", parseError);
      console.log("🔍 Raw metafield value:", metafield.value);
    }

  } catch (error) {
    console.error("❌ Error in cleanupShopMetafield:", error);
    throw error;
  }
}

async function cleanupProductMetafields(admin, deletedDiscountId) {
  try {
    console.log("🔍 Searching for product metafields to clean...");
    
    let hasNextPage = true;
    let cursor = null;
    let cleanedCount = 0;
    let checkedCount = 0;

    while (hasNextPage) {
      const response = await admin.graphql(`
        query GetProductsWithMetafields($first: Int!, $after: String) {
          products(first: $first, after: $after) {
            edges {
              node {
                id
                title
                metafields(namespace: "$app:volume-discount", first: 10) {
                  edges {
                    node {
                      id
                      key
                      value
                    }
                  }
                }
              }
            }
            pageInfo {
              hasNextPage
              endCursor
            }
          }
        }
      `, {
        variables: {
          first: 50,
          ...(cursor && { after: cursor })
        }
      });

      const data = await response.json();
      const products = data.data?.products?.edges || [];

      for (const productEdge of products) {
        const product = productEdge.node;
        const metafields = product.metafields?.edges || [];

        for (const metafieldEdge of metafields) {
          const metafield = metafieldEdge.node;
          checkedCount++;
          
          if (metafield.value) {
            try {
              const config = JSON.parse(metafield.value);
              
              console.log(`🔍 Product "${product.title}" has discount ID: ${config.discountId}`);
              
              // Check if this metafield references the deleted discount
              if (config.discountId === deletedDiscountId) {
                console.log(`🗑️ MATCH! Deleting metafield from product: ${product.title}`);
                
                const deleteResponse = await admin.graphql(`
                  mutation {
                    metafieldsDelete(metafields: [{
                      ownerId: "${product.id}",
                      namespace: "$app:volume-discount",
                      key: "${metafield.key}"
                    }]) {
                      deletedMetafields { key }
                      userErrors { field message }
                    }
                  }
                `);
                
                const deleteResult = await deleteResponse.json();
                console.log("🗑️ Product metafield deleted:", deleteResult.data?.metafieldsDelete?.deletedMetafields?.length > 0);
                
                cleanedCount++;
              }
            } catch (parseError) {
              console.warn(`⚠️ Could not parse metafield for ${product.title}:`, parseError);
            }
          }
        }
      }

      hasNextPage = data.data?.products?.pageInfo?.hasNextPage || false;
      cursor = data.data?.products?.pageInfo?.endCursor;
    }

    console.log(`✅ Product metafield cleanup completed: checked ${checkedCount}, cleaned ${cleanedCount}`);

  } catch (error) {
    console.error("❌ Error in cleanupProductMetafields:", error);
    throw error;
  }
}