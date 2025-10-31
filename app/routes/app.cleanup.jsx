// app/routes/app.cleanup-metafields.jsx

import { json } from "@remix-run/node";
import { useActionData, useNavigation, Form } from "@remix-run/react";
import { Card, Page, Layout, Button, Banner, Text, BlockStack, InlineStack, Badge, Divider } from "@shopify/polaris";
import shopify from "../shopify.server";

export const loader = async ({ request }) => {
    await shopify.authenticate.admin(request);
    return json({ message: "Metafield cleanup tool loaded" });
};

export const action = async ({ request }) => {
    const { admin } = await shopify.authenticate.admin(request);
    const formData = await request.formData();
    const action = formData.get("action");

    switch (action) {
        case "debug":
            return await debugMetafields(admin);
        case "scan":
            return await scanForOrphanedMetafields(admin);
        case "cleanup":
            return await cleanupOrphanedMetafields(admin);
        case "force-cleanup-all":
            return await forceCleanupAllVolumeMetafields(admin);
        default:
            return json({ success: false, error: "Unknown action" });
    }
};

/**
 * 🔍 DEBUG: Show exactly what's in shop metafield vs active discounts
 */
async function debugMetafields(admin) {
    console.log("🔍 DEBUG: Analyzing metafields and discounts...");

    try {
        // 1. Get shop metafield content - FIXED KEY
        const shopResponse = await admin.graphql(`
            query GetShopMetafieldDebug {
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
        const metafield = shopData.data?.shop?.metafield;

        let shopDiscounts = [];
        if (metafield?.value) {
            try {
                shopDiscounts = JSON.parse(metafield.value);
                console.log("🏪 Shop metafield contains:", shopDiscounts);
            } catch (e) {
                console.error("❌ Invalid JSON in shop metafield");
            }
        }

        // 2. Get ALL discounts with pagination - ONLY APP DISCOUNTS
        const allDiscountIds = new Set();
        const activeDiscountIds = new Set();
        const discountDetails = [];

        // Get ALL code app discounts with pagination
        let hasNextPageCode = true;
        let cursorCode = null;

        while (hasNextPageCode) {
            const codeQuery = `
                query GetAllCodeAppDiscounts($first: Int!, $after: String) {
                    codeDiscountNodes(first: $first, after: $after) {
                        edges {
                            node {
                                id
                                codeDiscount {
                                    ... on DiscountCodeApp {
                                        title
                                        status
                                        appDiscountType {
                                            appKey
                                            functionId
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
            `;

            const codeResponse = await admin.graphql(codeQuery, {
                variables: {
                    first: 50,
                    ...(cursorCode && { after: cursorCode })
                }
            });

            const codeData = await codeResponse.json();
            const codeEdges = codeData.data?.codeDiscountNodes?.edges || [];

            codeEdges.forEach(edge => {
                const discount = edge.node.codeDiscount;
                const id = edge.node.id;
                
                // Only process app discounts (skip basic Shopify discounts)
                if (discount && discount.appDiscountType) {
                    allDiscountIds.add(id);
                    
                    if (discount.status === 'ACTIVE') {
                        activeDiscountIds.add(id);
                    }

                    discountDetails.push({
                        id,
                        title: discount.title,
                        status: discount.status,
                        type: 'code-app',
                        appKey: discount.appDiscountType.appKey
                    });
                }
            });

            const pageInfo = codeData.data?.codeDiscountNodes?.pageInfo;
            hasNextPageCode = pageInfo?.hasNextPage || false;
            cursorCode = pageInfo?.endCursor;
        }

        // Get ALL automatic app discounts with pagination
        let hasNextPageAuto = true;
        let cursorAuto = null;

        while (hasNextPageAuto) {
            const autoQuery = `
                query GetAllAutoAppDiscounts($first: Int!, $after: String) {
                    automaticDiscountNodes(first: $first, after: $after) {
                        edges {
                            node {
                                id
                                automaticDiscount {
                                    ... on DiscountAutomaticApp {
                                        title
                                        status
                                        appDiscountType {
                                            appKey
                                            functionId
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
            `;

            const autoResponse = await admin.graphql(autoQuery, {
                variables: {
                    first: 50,
                    ...(cursorAuto && { after: cursorAuto })
                }
            });

            const autoData = await autoResponse.json();
            const autoEdges = autoData.data?.automaticDiscountNodes?.edges || [];

            autoEdges.forEach(edge => {
                const discount = edge.node.automaticDiscount;
                const id = edge.node.id;

                // Only process app discounts (skip basic Shopify discounts)
                if (discount && discount.appDiscountType) {
                    allDiscountIds.add(id);
                    
                    if (discount.status === 'ACTIVE') {
                        activeDiscountIds.add(id);
                    }

                    discountDetails.push({
                        id,
                        title: discount.title,
                        status: discount.status,
                        type: 'auto-app',
                        appKey: discount.appDiscountType.appKey
                    });
                }
            });

            const pageInfo = autoData.data?.automaticDiscountNodes?.pageInfo;
            hasNextPageAuto = pageInfo?.hasNextPage || false;
            cursorAuto = pageInfo?.endCursor;
        }

        console.log(`🎯 Found ${allDiscountIds.size} total app discounts, ${activeDiscountIds.size} active app discounts`);

        // 3. Analyze orphaned entries - CHECK BOTH EXISTENCE AND STATUS
        const orphanedEntries = shopDiscounts.filter(shopDiscount => {
            const existsInShopify = allDiscountIds.has(shopDiscount.discountId);
            const isActive = activeDiscountIds.has(shopDiscount.discountId);
            
            console.log(`🔍 Shop discount "${shopDiscount.discountTitle}" (${shopDiscount.discountId}):`);
            console.log(`   - Exists in app discounts: ${existsInShopify}`);
            console.log(`   - Is active app discount: ${isActive}`);
            
            // Consider orphaned if it doesn't exist in app discounts OR is not active
            return !existsInShopify || !isActive;
        });

        return json({
            success: true,
            action: "debug",
            message: `Debug complete: Found ${orphanedEntries.length} orphaned entries out of ${shopDiscounts.length} total.`,
            summary: {
                shopMetafieldExists: !!metafield,
                shopDiscountCount: shopDiscounts.length,
                shopDiscounts: shopDiscounts,
                allDiscountCount: allDiscountIds.size,
                activeDiscountCount: activeDiscountIds.size,
                discountDetails: discountDetails,
                orphanedEntries: orphanedEntries,
                analysis: {
                    allDiscountIds: Array.from(allDiscountIds),
                    activeDiscountIds: Array.from(activeDiscountIds),
                    shopMetafieldIds: shopDiscounts.map(d => d.discountId)
                }
            }
        });

    } catch (error) {
        console.error("❌ Debug error:", error);
        return json({ success: false, error: error.message });
    }
}

/**
 * 🔍 Scan for orphaned metafields
 */
async function scanForOrphanedMetafields(admin) {
    console.log("🔍 Scanning for orphaned volume discount metafields...");

    try {
        // Get active discounts with simpler queries
        const activeDiscountIds = await getActiveVolumeDiscounts(admin);
        console.log("Active discount IDs:", Array.from(activeDiscountIds));

        // Find orphaned product metafields
        const orphanedProducts = await findOrphanedProductMetafields(admin, activeDiscountIds);
        
        // Find orphaned shop metafields
        const orphanedShopEntries = await findOrphanedShopMetafields(admin, activeDiscountIds);

        return json({
            success: true,
            action: "scan",
            message: `Found ${orphanedProducts.length} orphaned product metafields and ${orphanedShopEntries.length} orphaned shop entries.`,
            summary: {
                activeDiscounts: activeDiscountIds.size,
                orphanedProducts: orphanedProducts.length,
                orphanedShopEntries: orphanedShopEntries.length,
                productDetails: orphanedProducts,
                shopDetails: orphanedShopEntries,
                activeDiscountList: Array.from(activeDiscountIds)
            }
        });

    } catch (error) {
        console.error("❌ Scan error:", error);
        return json({ success: false, error: error.message });
    }
}

/**
 * 🧹 Clean up orphaned metafields
 */
async function cleanupOrphanedMetafields(admin) {
    console.log("🧹 Starting cleanup of orphaned metafields...");

    try {
        const activeDiscountIds = await getActiveVolumeDiscounts(admin);
        const orphanedProducts = await findOrphanedProductMetafields(admin, activeDiscountIds);
        const orphanedShopEntries = await findOrphanedShopMetafields(admin, activeDiscountIds);

        let cleanedCount = 0;
        const results = [];

        // Clean up orphaned product metafields
        for (const product of orphanedProducts) {
            try {
                await admin.graphql(`
                    mutation {
                        metafieldsDelete(metafields: [{
                            ownerId: "${product.productId}",
                            namespace: "$app:volume-discount",
                            key: "active-discount"
                        }]) {
                            deletedMetafields { key }
                            userErrors { field message }
                        }
                    }
                `);

                cleanedCount++;
                results.push({
                    type: "product",
                    name: product.productTitle,
                    status: "deleted"
                });
                console.log(`✅ Cleaned: ${product.productTitle}`);

            } catch (error) {
                console.error(`❌ Failed to clean ${product.productTitle}:`, error);
                results.push({
                    type: "product",
                    name: product.productTitle,
                    status: "failed",
                    error: error.message
                });
            }
        }

        // Clean up orphaned shop metafields
        if (orphanedShopEntries.length > 0) {
            const shopResult = await cleanupShopMetafields(admin, activeDiscountIds);
            if (shopResult.success) {
                cleanedCount += shopResult.cleaned;
                results.push(...shopResult.results);
            }
        }

        return json({
            success: true,
            action: "cleanup",
            message: `Cleanup complete: Removed ${cleanedCount} metafields.`,
            summary: { cleanedCount, results }
        });

    } catch (error) {
        console.error("❌ Cleanup error:", error);
        return json({ success: false, error: error.message });
    }
}

/**
 * 🚨 Force cleanup ALL volume discount metafields
 */
async function forceCleanupAllVolumeMetafields(admin) {
    console.log("🚨 Force cleanup starting...");

    try {
        let totalCleaned = 0;
        const results = [];

        // 1. COMPLETELY DELETE shop metafield first
        console.log("🏪 Step 1: Deleting shop metafield...");
        const shopResult = await forceDeleteShopMetafields(admin);
        if (shopResult.success) {
            totalCleaned++;
            results.push({
                type: "shop",
                name: "Shop metafields",
                status: "force-deleted"
            });
            console.log("✅ Shop metafield deleted");
        } else {
            console.log("⚠️ Shop metafield deletion failed or not found");
            results.push({
                type: "shop",
                name: "Shop metafields",
                status: "failed",
                error: shopResult.error || "Not found"
            });
        }

        // 2. Get and clean ALL product metafields
        console.log("📦 Step 2: Finding all product metafields...");
        const allProducts = await getAllVolumeProductMetafields(admin);
        console.log(`Found ${allProducts.length} products with volume metafields`);

        for (const product of allProducts) {
            try {
                console.log(`🗑️ Deleting metafield from: ${product.productTitle}`);
                
                const deleteResponse = await admin.graphql(`
                    mutation {
                        metafieldsDelete(metafields: [{
                            ownerId: "${product.productId}",
                            namespace: "$app:volume-discount",
                            key: "active-discount"
                        }]) {
                            deletedMetafields {
                                key
                            }
                            userErrors {
                                field
                                message
                            }
                        }
                    }
                `);

                const deleteResult = await deleteResponse.json();
                
                if (deleteResult.data?.metafieldsDelete?.userErrors?.length > 0) {
                    const errors = deleteResult.data.metafieldsDelete.userErrors;
                    console.error(`❌ Failed to delete ${product.productTitle}:`, errors);
                    results.push({
                        type: "product",
                        name: product.productTitle,
                        status: "failed",
                        error: errors.map(e => e.message).join(", ")
                    });
                } else if (deleteResult.data?.metafieldsDelete?.deletedMetafields?.length > 0) {
                    totalCleaned++;
                    results.push({
                        type: "product",
                        name: product.productTitle,
                        status: "force-deleted"
                    });
                    console.log(`✅ Deleted metafield from: ${product.productTitle}`);
                } else {
                    console.warn(`⚠️ No metafield found for: ${product.productTitle}`);
                    results.push({
                        type: "product",
                        name: product.productTitle,
                        status: "not-found"
                    });
                }

            } catch (error) {
                console.error(`❌ Exception deleting ${product.productTitle}:`, error);
                results.push({
                    type: "product",
                    name: product.productTitle,
                    status: "failed",
                    error: error.message
                });
            }
        }

        // 3. Also delete any other volume discount metafields we might have missed
        console.log("🔍 Step 3: Cleaning up any remaining volume metafields...");
        await cleanupAllVolumeNamespaceMetafields(admin, results);

        console.log(`🎯 Force cleanup complete: ${totalCleaned} items cleaned`);

        return json({
            success: true,
            action: "force-cleanup",
            message: `Force cleanup complete: Removed ${totalCleaned} metafields total.`,
            summary: { totalCleaned, results }
        });

    } catch (error) {
        console.error("❌ Force cleanup error:", error);
        return json({ success: false, error: error.message });
    }
}

/**
 * 🧹 Clean up ALL volume namespace metafields (comprehensive cleanup)
 */
async function cleanupAllVolumeNamespaceMetafields(admin, results) {
    try {
        // Delete shop metafield with all possible keys
        const shopKeys = ["all-discounts", "all-product-discounts", "volume-settings", "app-config"];
        
        for (const key of shopKeys) {
            try {
                const response = await admin.graphql(`
                    query CheckShopMetafield($namespace: String!, $key: String!) {
                        shop {
                            id
                            metafield(namespace: $namespace, key: $key) {
                                id
                            }
                        }
                    }
                `, {
                    variables: {
                        namespace: "$app:volume-discount",
                        key: key
                    }
                });

                const data = await response.json();
                const shop = data.data?.shop;

                if (shop?.metafield?.id) {
                    await admin.graphql(`
                        mutation {
                            metafieldsDelete(metafields: [{
                                ownerId: "${shop.id}",
                                namespace: "$app:volume-discount",
                                key: "${key}"
                            }]) {
                                deletedMetafields { key }
                                userErrors { field message }
                            }
                        }
                    `);

                    console.log(`✅ Deleted shop metafield: ${key}`);
                    results.push({
                        type: "shop",
                        name: `Shop metafield (${key})`,
                        status: "force-deleted"
                    });
                }
            } catch (error) {
                console.warn(`⚠️ Could not delete shop metafield ${key}:`, error.message);
            }
        }

        // Clean up product metafields with all possible keys
        const productKeys = ["active-discount", "discount-config", "volume-tiers"];
        
        for (const key of productKeys) {
            const products = await getAllProductsWithSpecificMetafield(admin, key);
            
            for (const product of products) {
                try {
                    await admin.graphql(`
                        mutation {
                            metafieldsDelete(metafields: [{
                                ownerId: "${product.productId}",
                                namespace: "$app:volume-discount",
                                key: "${key}"
                            }]) {
                                deletedMetafields { key }
                                userErrors { field message }
                            }
                        }
                    `);

                    console.log(`✅ Deleted product metafield ${key} from: ${product.productTitle}`);
                    results.push({
                        type: "product",
                        name: `${product.productTitle} (${key})`,
                        status: "force-deleted"
                    });
                } catch (error) {
                    console.warn(`⚠️ Could not delete product metafield ${key} from ${product.productTitle}`);
                }
            }
        }

    } catch (error) {
        console.error("❌ Error in comprehensive cleanup:", error);
    }
}

/**
 * 📋 Get products with specific metafield key
 */
async function getAllProductsWithSpecificMetafield(admin, key) {
    const products = [];

    try {
        let hasNextPage = true;
        let cursor = null;

        while (hasNextPage) {
            const response = await admin.graphql(`
                query GetProductsWithSpecificMetafield($first: Int!, $after: String, $namespace: String!, $key: String!) {
                    products(first: $first, after: $after) {
                        edges {
                            node {
                                id
                                title
                                metafield(namespace: $namespace, key: $key) {
                                    id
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
                    namespace: "$app:volume-discount",
                    key: key,
                    ...(cursor && { after: cursor })
                }
            });

            const data = await response.json();
            const productEdges = data.data?.products?.edges || [];

            productEdges.forEach(edge => {
                const product = edge.node;
                if (product.metafield?.id) {
                    products.push({
                        productId: product.id,
                        productTitle: product.title
                    });
                }
            });

            const pageInfo = data.data?.products?.pageInfo;
            hasNextPage = pageInfo?.hasNextPage || false;
            cursor = pageInfo?.endCursor;
        }

        return products;

    } catch (error) {
        console.error(`❌ Error getting products with metafield ${key}:`, error);
        return [];
    }
}

/**
 * 📋 Get active volume discount IDs - FIXED VERSION
 */
async function getActiveVolumeDiscounts(admin) {
    const activeIds = new Set();

    try {
        // Get code discounts with pagination - ONLY app discounts
        let hasNextPageCode = true;
        let cursorCode = null;

        while (hasNextPageCode) {
            const codeResponse = await admin.graphql(`
                query GetVolumeCodeDiscounts($first: Int!, $after: String) {
                    codeDiscountNodes(first: $first, after: $after) {
                        edges {
                            node {
                                id
                                codeDiscount {
                                    ... on DiscountCodeApp {
                                        title
                                        status
                                        appDiscountType {
                                            appKey
                                            functionId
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
                    first: 100,
                    ...(cursorCode && { after: cursorCode })
                }
            });

            const codeData = await codeResponse.json();
            codeData.data?.codeDiscountNodes?.edges?.forEach(edge => {
                const discount = edge.node.codeDiscount;
                // Only include if it's an app discount (not basic Shopify discounts)
                if (discount && discount.appDiscountType) {
                    if (discount.status === 'ACTIVE') {
                        activeIds.add(edge.node.id);
                    }
                    console.log(`Found volume code discount: ${edge.node.id} - ${discount.title} [${discount.status}]`);
                }
            });

            const pageInfo = codeData.data?.codeDiscountNodes?.pageInfo;
            hasNextPageCode = pageInfo?.hasNextPage || false;
            cursorCode = pageInfo?.endCursor;
        }

        // Get automatic discounts with pagination - ONLY app discounts
        let hasNextPageAuto = true;
        let cursorAuto = null;

        while (hasNextPageAuto) {
            const autoResponse = await admin.graphql(`
                query GetVolumeAutoDiscounts($first: Int!, $after: String) {
                    automaticDiscountNodes(first: $first, after: $after) {
                        edges {
                            node {
                                id
                                automaticDiscount {
                                    ... on DiscountAutomaticApp {
                                        title
                                        status
                                        appDiscountType {
                                            appKey
                                            functionId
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
                    first: 100,
                    ...(cursorAuto && { after: cursorAuto })
                }
            });

            const autoData = await autoResponse.json();
            autoData.data?.automaticDiscountNodes?.edges?.forEach(edge => {
                const discount = edge.node.automaticDiscount;
                // Only include if it's an app discount (not basic Shopify discounts)
                if (discount && discount.appDiscountType) {
                    if (discount.status === 'ACTIVE') {
                        activeIds.add(edge.node.id);
                    }
                    console.log(`Found volume auto discount: ${edge.node.id} - ${discount.title} [${discount.status}]`);
                }
            });

            const pageInfo = autoData.data?.automaticDiscountNodes?.pageInfo;
            hasNextPageAuto = pageInfo?.hasNextPage || false;
            cursorAuto = pageInfo?.endCursor;
        }

        console.log(`✅ Found ${activeIds.size} active volume discount app discounts`);
        return activeIds;

    } catch (error) {
        console.error("❌ Error getting active volume discounts:", error);
        return new Set();
    }
}

/**
 * 🔍 Find orphaned product metafields - FIXED VERSION
 */
async function findOrphanedProductMetafields(admin, activeDiscountIds) {
    const orphaned = [];

    try {
        let hasNextPage = true;
        let cursor = null;

        while (hasNextPage) {
            // Search for products with ANY metafields in our namespace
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
                                            namespace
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

            products.forEach(productEdge => {
                const product = productEdge.node;
                const metafields = product.metafields?.edges || [];

                metafields.forEach(metafieldEdge => {
                    const metafield = metafieldEdge.node;
                    
                    // Only process volume discount metafields
                    if (metafield.namespace === "$app:volume-discount") {
                        let isOrphaned = true;

                        if (metafield.value) {
                            try {
                                const config = JSON.parse(metafield.value);
                                if (config.discountId && activeDiscountIds.has(config.discountId)) {
                                    isOrphaned = false;
                                }
                            } catch (e) {
                                console.log(`Invalid JSON in metafield for ${product.title}`);
                            }
                        }

                        if (isOrphaned) {
                            orphaned.push({
                                productId: product.id,
                                productTitle: product.title,
                                metafieldId: metafield.id,
                                metafieldKey: metafield.key
                            });
                        }
                    }
                });
            });

            hasNextPage = data.data?.products?.pageInfo?.hasNextPage || false;
            cursor = data.data?.products?.pageInfo?.endCursor;
        }

        console.log(`🔍 Found ${orphaned.length} orphaned product metafields`);
        return orphaned;

    } catch (error) {
        console.error("❌ Error finding orphaned products:", error);
        return [];
    }
}

/**
 * 🔍 Find orphaned shop metafields
 */
async function findOrphanedShopMetafields(admin, activeDiscountIds) {
    try {
        const response = await admin.graphql(`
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

        const data = await response.json();
        const metafield = data.data?.shop?.metafield;

        if (!metafield?.value) {
            return [];
        }

        try {
            const discounts = JSON.parse(metafield.value);
            
            // Get ALL discount IDs (not just active ones) to check existence
            const allDiscountIds = await getAllDiscountIds(admin);
            
            const orphaned = discounts.filter(discount => {
                const existsInShopify = allDiscountIds.has(discount.discountId);
                const isActive = activeDiscountIds.has(discount.discountId);
                
                // Consider orphaned if it doesn't exist in Shopify OR is not active
                return !existsInShopify || !isActive;
            });

            console.log(`🔍 Found ${orphaned.length} orphaned shop entries`);
            return orphaned;

        } catch (e) {
            console.warn("⚠️ Invalid shop metafield JSON");
            return [{ discountId: 'invalid-json', discountTitle: 'Invalid Configuration' }];
        }

    } catch (error) {
        console.error("❌ Error finding orphaned shop metafields:", error);
        return [];
    }
}

/**
 * 📋 Get ALL discount IDs (helper function) - ONLY APP DISCOUNTS
 */
async function getAllDiscountIds(admin) {
    const allIds = new Set();

    try {
        // Get code app discounts with pagination
        let hasNextPageCode = true;
        let cursorCode = null;

        while (hasNextPageCode) {
            const codeResponse = await admin.graphql(`
                query GetCodeAppDiscountIds($first: Int!, $after: String) {
                    codeDiscountNodes(first: $first, after: $after) {
                        edges {
                            node {
                                id
                                codeDiscount {
                                    ... on DiscountCodeApp {
                                        title
                                        appDiscountType {
                                            appKey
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
                    first: 100,
                    ...(cursorCode && { after: cursorCode })
                }
            });

            const codeData = await codeResponse.json();
            codeData.data?.codeDiscountNodes?.edges?.forEach(edge => {
                const discount = edge.node.codeDiscount;
                // Only include app discounts (not basic Shopify discounts)
                if (discount && discount.appDiscountType) {
                    allIds.add(edge.node.id);
                }
            });

            const pageInfo = codeData.data?.codeDiscountNodes?.pageInfo;
            hasNextPageCode = pageInfo?.hasNextPage || false;
            cursorCode = pageInfo?.endCursor;
        }

        // Get auto app discounts with pagination
        let hasNextPageAuto = true;
        let cursorAuto = null;

        while (hasNextPageAuto) {
            const autoResponse = await admin.graphql(`
                query GetAutoAppDiscountIds($first: Int!, $after: String) {
                    automaticDiscountNodes(first: $first, after: $after) {
                        edges {
                            node {
                                id
                                automaticDiscount {
                                    ... on DiscountAutomaticApp {
                                        title
                                        appDiscountType {
                                            appKey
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
                    first: 100,
                    ...(cursorAuto && { after: cursorAuto })
                }
            });

            const autoData = await autoResponse.json();
            autoData.data?.automaticDiscountNodes?.edges?.forEach(edge => {
                const discount = edge.node.automaticDiscount;
                // Only include app discounts (not basic Shopify discounts)
                if (discount && discount.appDiscountType) {
                    allIds.add(edge.node.id);
                }
            });

            const pageInfo = autoData.data?.automaticDiscountNodes?.pageInfo;
            hasNextPageAuto = pageInfo?.hasNextPage || false;
            cursorAuto = pageInfo?.endCursor;
        }

        console.log(`📋 Found ${allIds.size} total app discounts`);
        return allIds;

    } catch (error) {
        console.error("❌ Error getting all app discount IDs:", error);
        return new Set();
    }
}

/**
 * 🧹 Clean up shop metafields
 */
async function cleanupShopMetafields(admin, activeDiscountIds) {
    try {
        const response = await admin.graphql(`
            query GetShopForCleanup {
                shop {
                    id
                    metafield(namespace: "$app:volume-discount", key: "all-discounts") {
                        id
                        value
                    }
                }
            }
        `);

        const data = await response.json();
        const shop = data.data?.shop;
        const metafield = shop?.metafield;

        if (!metafield?.value) {
            return { success: false, cleaned: 0, results: [] };
        }

        const discounts = JSON.parse(metafield.value);
        const validDiscounts = discounts.filter(discount => 
            activeDiscountIds.has(discount.discountId)
        );

        const cleanedCount = discounts.length - validDiscounts.length;

        if (cleanedCount > 0) {
            if (validDiscounts.length === 0) {
                // Delete entire metafield
                await admin.graphql(`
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
            } else {
                // Update with valid discounts only
                await admin.graphql(`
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
                            value: JSON.stringify(validDiscounts)
                        }
                    }
                });
            }

            return {
                success: true,
                cleaned: cleanedCount,
                results: [{
                    type: "shop",
                    name: `Shop metafield (${cleanedCount} entries removed)`,
                    status: "updated"
                }]
            };
        }

        return { success: true, cleaned: 0, results: [] };

    } catch (error) {
        console.error("❌ Error cleaning shop metafields:", error);
        return { success: false, cleaned: 0, results: [] };
    }
}

/**
 * 📋 Get ALL volume product metafields
 */
async function getAllVolumeProductMetafields(admin) {
    const allProducts = [];

    try {
        let hasNextPage = true;
        let cursor = null;

        while (hasNextPage) {
            const response = await admin.graphql(`
                query GetAllVolumeProducts($first: Int!, $after: String) {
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

            products.forEach(productEdge => {
                const product = productEdge.node;
                const metafields = product.metafields?.edges || [];

                if (metafields.length > 0) {
                    allProducts.push({
                        productId: product.id,
                        productTitle: product.title
                    });
                }
            });

            hasNextPage = data.data?.products?.pageInfo?.hasNextPage || false;
            cursor = data.data?.products?.pageInfo?.endCursor;
        }

        return allProducts;

    } catch (error) {
        console.error("❌ Error getting all volume products:", error);
        return [];
    }
}

/**
 * 🚨 Force delete shop metafields
 */
async function forceDeleteShopMetafields(admin) {
    try {
        const response = await admin.graphql(`
            query GetShopForDelete {
                shop {
                    id
                    metafield(namespace: "$app:volume-discount", key: "all-discounts") {
                        id
                    }
                }
            }
        `);

        const data = await response.json();
        const shop = data.data?.shop;

        if (shop?.metafield?.id) {
            await admin.graphql(`
                mutation {
                    metafieldsDelete(metafields: [{
                        ownerId: "${shop.id}",
                        namespace: "$app:volume-discount",
                        key: "all-product-discounts"
                    }]) {
                        deletedMetafields { key }
                        userErrors { field message }
                    }
                }
            `);

            return { success: true };
        }

        return { success: false, error: "No metafield found" };

    } catch (error) {
        console.error("❌ Error force deleting shop metafields:", error);
        return { success: false, error: error.message };
    }
}

export default function CleanupMetafields() {
    const actionData = useActionData();
    const navigation = useNavigation();
    const isLoading = navigation.state === "submitting";

    return (
        <Page title="Volume Discount Metafield Cleanup">
            <Layout>
                <Layout.Section>
                    <Card>
                        <BlockStack gap="400">
                            <Text variant="headingMd" as="h2">
                                🧹 Metafield Cleanup Tool
                            </Text>
                            <Text as="p" tone="subdued">
                                Clean up orphaned volume discount metafields from deleted discounts.
                            </Text>

                            <InlineStack gap="300">
                                <Form method="post">
                                    <input type="hidden" name="action" value="debug" />
                                    <Button submit loading={isLoading} variant="secondary">
                                        🔍 Debug Data
                                    </Button>
                                </Form>

                                <Form method="post">
                                    <input type="hidden" name="action" value="scan" />
                                    <Button submit loading={isLoading} variant="secondary">
                                        🔍 Scan for Issues
                                    </Button>
                                </Form>

                                <Form method="post">
                                    <input type="hidden" name="action" value="cleanup" />
                                    <Button submit loading={isLoading} variant="primary">
                                        🧹 Clean Up Orphaned
                                    </Button>
                                </Form>

                                <Form method="post">
                                    <input type="hidden" name="action" value="force-cleanup-all" />
                                    <Button submit loading={isLoading} variant="tertiary" tone="critical">
                                        🚨 Remove ALL
                                    </Button>
                                </Form>
                            </InlineStack>
                        </BlockStack>
                    </Card>
                </Layout.Section>

                {actionData && (
                    <Layout.Section>
                        <Card>
                            <BlockStack gap="400">
                                <InlineStack gap="200" alignment="center">
                                    <Badge tone={actionData.success ? "success" : "critical"}>
                                        {actionData.success ? "Success" : "Error"}
                                    </Badge>
                                    <Text variant="headingMd">{actionData.message}</Text>
                                </InlineStack>

                                {actionData.error && (
                                    <Banner tone="critical">
                                        <Text>{actionData.error}</Text>
                                    </Banner>
                                )}

                                {actionData.summary && (
                                    <BlockStack gap="300">
                                        {actionData.action === "debug" && (
                                            <BlockStack gap="400">
                                                <InlineStack gap="400">
                                                    <Badge tone="info">
                                                        {actionData.summary.shopDiscountCount} Shop Entries
                                                    </Badge>
                                                    <Badge tone="info">
                                                        {actionData.summary.allDiscountCount} Total Discounts
                                                    </Badge>
                                                    <Badge tone="success">
                                                        {actionData.summary.activeDiscountCount} Active Discounts
                                                    </Badge>
                                                    <Badge tone="warning">
                                                        {actionData.summary.orphanedEntries?.length || 0} Orphaned
                                                    </Badge>
                                                </InlineStack>

                                                {actionData.summary.shopDiscounts && (
                                                    <details>
                                                        <summary style={{ cursor: 'pointer', fontWeight: 'bold' }}>
                                                            🏪 Shop Metafield Contents ({actionData.summary.shopDiscounts.length})
                                                        </summary>
                                                        <div style={{ marginTop: '8px', paddingLeft: '16px', fontSize: '12px', fontFamily: 'monospace' }}>
                                                            {actionData.summary.shopDiscounts.map((discount, index) => (
                                                                <div key={index} style={{ marginBottom: '4px' }}>
                                                                    • {discount.discountTitle} (ID: {discount.discountId})
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </details>
                                                )}

                                                {actionData.summary.discountDetails && (
                                                    <details>
                                                        <summary style={{ cursor: 'pointer', fontWeight: 'bold' }}>
                                                            🎯 All Shopify Discounts ({actionData.summary.discountDetails.length})
                                                        </summary>
                                                        <div style={{ marginTop: '8px', paddingLeft: '16px', fontSize: '12px', fontFamily: 'monospace' }}>
                                                            {actionData.summary.discountDetails.map((discount, index) => (
                                                                <div key={index} style={{ marginBottom: '4px' }}>
                                                                    • {discount.title} [{discount.status}] ({discount.type}) - {discount.id}
                                                                    {discount.appKey && <div style={{ paddingLeft: '12px', color: '#666' }}>App: {discount.appKey}</div>}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </details>
                                                )}

                                                {actionData.summary.orphanedEntries && actionData.summary.orphanedEntries.length > 0 && (
                                                    <details>
                                                        <summary style={{ cursor: 'pointer', fontWeight: 'bold', color: '#d73502' }}>
                                                            ⚠️ Orphaned Entries ({actionData.summary.orphanedEntries.length})
                                                        </summary>
                                                        <div style={{ marginTop: '8px', paddingLeft: '16px', fontSize: '12px', fontFamily: 'monospace' }}>
                                                            {actionData.summary.orphanedEntries.map((entry, index) => (
                                                                <div key={index} style={{ marginBottom: '4px', color: '#d73502' }}>
                                                                    • {entry.discountTitle} (ID: {entry.discountId})
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </details>
                                                )}
                                            </BlockStack>
                                        )}

                                        {actionData.action === "scan" && (
                                            <InlineStack gap="400">
                                                <Badge tone="info">
                                                    {actionData.summary.activeDiscounts} Active Discounts
                                                </Badge>
                                                <Badge tone={actionData.summary.orphanedProducts > 0 ? "warning" : "success"}>
                                                    {actionData.summary.orphanedProducts} Orphaned Products
                                                </Badge>
                                                <Badge tone={actionData.summary.orphanedShopEntries > 0 ? "warning" : "success"}>
                                                    {actionData.summary.orphanedShopEntries} Orphaned Shop Entries
                                                </Badge>
                                            </InlineStack>
                                        )}

                                        {actionData.summary.results && (
                                            <details>
                                                <summary style={{ cursor: 'pointer', fontWeight: 'bold' }}>
                                                    📋 Details ({actionData.summary.results.length})
                                                </summary>
                                                <div style={{ marginTop: '8px', paddingLeft: '16px' }}>
                                                    {actionData.summary.results.slice(0, 10).map((result, index) => (
                                                        <Text key={index} as="p" variant="bodySm">
                                                            {result.status === "deleted" ? "✅" : 
                                                             result.status === "failed" ? "❌" : "🔄"} {result.name}
                                                        </Text>
                                                    ))}
                                                </div>
                                            </details>
                                        )}
                                    </BlockStack>
                                )}
                            </BlockStack>
                        </Card>
                    </Layout.Section>
                )}
            </Layout>
        </Page>
    );
}