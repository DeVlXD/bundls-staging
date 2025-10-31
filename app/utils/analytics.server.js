// app/utils/analytics.server.js
import prisma from "../db.server";

// Track when a discount is CREATED in admin
export async function trackDiscountCreation({
  shopId,
  discountId,
  discountType,
  discountCode = null,
  discountTitle,
  configuration = {},
  session = null
}) {
  try {
    // Create a separate table or add a flag to distinguish creation vs application
    await prisma.discountAnalytics.create({
      data: {
        shopId,
        discountId: discountId || discountCode || discountTitle,
        discountType,
        discountCode,
        discountAmount: 0,
        originalPrice: 0,
        finalPrice: 0,
        cartValue: 0,
        cartSize: 0,
        productIds: '',
        deviceType: 'dashboard',
        appliedAt: new Date(),
        eventType: 'CREATION', // ✅ Add this field to distinguish creation vs application
        // OR use a separate field like isCreationEvent: true
      }
    });
    
    console.log(`✅ Tracked discount creation: ${discountType} - ${discountId || discountCode}`);
  } catch (error) {
    console.error('❌ Error tracking discount creation:', error);
  }
}

// Track when a discount is APPLIED by a customer (you'll need to implement this)
export async function trackDiscountApplication({
  shopId,
  discountId,
  discountType,
  discountCode = null,
  discountAmount,
  originalPrice,
  finalPrice,
  cartValue,
  cartSize,
  productIds = '',
  deviceType = 'unknown',
  country = null,
  conversionRate = 0,
  purchasedProductIds = ''
}) {
  try {
    await prisma.discountAnalytics.create({
      data: {
        shopId,
        discountId,
        discountType,
        discountCode,
        discountAmount,
        originalPrice,
        finalPrice,
        cartValue,
        cartSize,
        productIds,
        deviceType,
        country,
        conversionRate,
        purchasedProductIds,
        appliedAt: new Date(),
        eventType: 'APPLICATION', // ✅ This is an actual application
      }
    });
    
    console.log(`✅ Tracked discount application: ${discountType} - ${discountId}`);
  } catch (error) {
    console.error('❌ Error tracking discount application:', error);
  }
}

// Updated function to only get APPLICATION events, not CREATION events
export async function getDiscountAnalytics(shopId, filters = {}) {
  const {
    discountType = 'all',
    dateRange = 'last30',
    startDate,
    endDate
  } = filters;

  // Build date filter
  let dateFilter = {};
  if (dateRange === 'last7') {
    dateFilter = {
      appliedAt: {
        gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      }
    };
  } else if (dateRange === 'last30') {
    dateFilter = {
      appliedAt: {
        gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      }
    };
  } else if (dateRange === 'last90') {
    dateFilter = {
      appliedAt: {
        gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
      }
    };
  } else if (dateRange === 'custom' && startDate && endDate) {
    dateFilter = {
      appliedAt: {
        gte: new Date(startDate),
        lte: new Date(endDate)
      }
    };
  }

  // Build type filter
  let typeFilter = {};
  if (discountType !== 'all') {
    typeFilter = { discountType };
  }

  const analytics = await prisma.discountAnalytics.findMany({
    where: {
      shopId,
      ...dateFilter,
      ...typeFilter,
      eventType: 'APPLICATION', // ✅ Only get actual applications, not creations
      // OR if using boolean: isCreationEvent: false
    },
    orderBy: { appliedAt: 'desc' }
  });

  console.log(`📊 Found ${analytics.length} discount applications for shop ${shopId}`);
  return analytics;
}

// Get discount creation events (for admin insights)
export async function getDiscountCreations(shopId, filters = {}) {
  const analytics = await prisma.discountAnalytics.findMany({
    where: {
      shopId,
      eventType: 'CREATION' // Only creation events
    },
    orderBy: { appliedAt: 'desc' }
  });

  return analytics;
}

// Rest of your functions remain the same...
export async function trackDiscountError({
  shopId,
  errorType,
  errorMessage = null,
  discountType = null,
  metadata = {}
}) {
  try {
    await prisma.errorLogs.create({
      data: {
        shopId,
        errorType,
        errorMessage,
        metadata
      }
    });
    
    console.log(`📊 Tracked error: ${errorType} for shop: ${shopId}`);
  } catch (error) {
    console.error('❌ Error tracking error log:', error);
  }
}

export async function getTopPerformingDiscounts(shopId, limit = 10) {
  const discounts = await prisma.discountAnalytics.groupBy({
    by: ['discountId', 'discountType'],
    where: { 
      shopId,
      eventType: 'APPLICATION' // Only count applications, not creations
    },
    _sum: {
      discountAmount: true,
      cartValue: true
    },
    _count: {
      id: true
    },
    orderBy: {
      _sum: {
        discountAmount: 'desc'
      }
    },
    take: limit
  });

  return discounts;
}

export async function getErrorAnalytics(shopId, dateRange = 'last30') {
  let dateFilter = {};
  if (dateRange === 'last7') {
    dateFilter = {
      createdAt: {
        gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      }
    };
  } else if (dateRange === 'last30') {
    dateFilter = {
      createdAt: {
        gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      }
    };
  }

  const errors = await prisma.errorLogs.findMany({
    where: {
      shopId,
      ...dateFilter
    },
    orderBy: { createdAt: 'desc' }
  });

  return errors;
}

export async function getLocationAnalytics(shopId) {
  const locations = await prisma.discountAnalytics.groupBy({
    by: ['country'],
    where: { 
      shopId,
      country: {
        not: null
      },
      eventType: 'APPLICATION' // Only count applications
    },
    _count: {
      id: true
    },
    orderBy: {
      _count: {
        id: 'desc'
      }
    },
    take: 10
  });

  return locations.map(loc => ({
    name: loc.country,
    value: loc._count.id
  }));
}