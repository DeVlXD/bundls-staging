// This file would be included in your theme app extension
// or as a separate JavaScript file loaded on the cart page

document.addEventListener('DOMContentLoaded', function() {
    // Observe cart changes
    let cartObserver = new MutationObserver(processBogoItems);
    let cartSection = document.querySelector('section[data-cart-section]');
    
    if (cartSection) {
      cartObserver.observe(cartSection, { childList: true, subtree: true });
    }
    
    // Process BOGO items when the page loads
    processBogoItems();
    
    // Listen for cart updates via fetch
    (function(originalFetch) {
      window.fetch = function() {
        return originalFetch.apply(this, arguments).then(function(response) {
          if (arguments[0].includes('/cart/add') || arguments[0].includes('/cart/change') || arguments[0].includes('/cart/update')) {
            setTimeout(processBogoItems, 500);
          }
          return response;
        });
      };
    })(window.fetch);
    
    function processBogoItems() {
      // Fetch the current cart
      fetch('/cart.js')
        .then(response => response.json())
        .then(cart => {
          // Find BOGO eligible items
          let bogoItems = cart.items.filter(item => item.properties && item.properties._bogo_free_variant);
          
          if (bogoItems.length > 0) {
            // Process each BOGO eligible item
            bogoItems.forEach(item => {
              const requiredQuantity = 1; // This should come from your app's configuration
              const bonusQuantity = 1;    // This should come from your app's configuration
              const freeVariantId = item.properties._bogo_free_variant;
              
              // Calculate how many free items this line item should receive
              const eligibleSets = Math.floor(item.quantity / requiredQuantity);
              const freeItemsToAdd = eligibleSets * bonusQuantity;
              
              // Check if the free item is already in the cart
              const freeItemInCart = cart.items.find(cartItem => 
                cartItem.properties && 
                cartItem.properties._bogo_free_item && 
                cartItem.properties._bogo_parent_line === item.key
              );
              
              if (!freeItemInCart && freeItemsToAdd > 0) {
                // Add the free item to the cart
                let formData = {
                  'items': [{
                    'id': freeVariantId,
                    'quantity': freeItemsToAdd,
                    'properties': {
                      '_bogo_free_item': true,
                      '_bogo_parent_line': item.key
                    }
                  }]
                };
                
                fetch('/cart/add.js', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify(formData)
                })
                .then(response => response.json())
                .then(data => {
                  // Refresh the cart display
                  window.location.reload();
                })
                .catch(error => {
                  console.error('Error adding free item:', error);
                });
              }
            });
          }
        });
    }
  });