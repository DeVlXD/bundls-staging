// Middleware to check subscription limits
export const checkSubscriptionLimits = async (req, res, next) => {
    try {
      const { shop } = req.query;
      
      // Get the store and its subscription from your database
      const store = await prisma.store.findUnique({
        where: { shop },
        include: { discounts: true }
      });
      
      if (!store) {
        return res.status(404).json({ error: "Store not found" });
      }
      
      // Define limits based on plan
      const limits = {
        FREE: { maxDiscounts: 1, maxProducts: 5 },
        STARTER: { maxDiscounts: 3, maxProducts: 30 },
        GROWTH: { maxDiscounts: 10, maxProducts: 100 },
        PRO: { maxDiscounts: Infinity, maxProducts: Infinity }
      };
      
      // Check if creating a new discount would exceed limits
      if (req.method === "POST" && 
          store.discounts.length >= limits[store.plan].maxDiscounts) {
        return res.status(403).json({ 
          error: "Subscription limit reached", 
          upgradeUrl: `/upgrade?shop=${shop}` 
        });
      }
      
      // Add limits to the request object for later use
      req.subscriptionLimits = limits[store.plan];
      req.store = store;
      
      next();
    } catch (error) {
      console.error("Error checking subscription:", error);
      return res.status(500).json({ error: error.message });
    }
  };