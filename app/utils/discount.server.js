export async function getAppDiscounts(admin) {
    const query = `
      query getDiscounts($first: Int!) {
        discountNodes(first: $first) {
          edges {
            node {
              id
              discount {
                __typename
                ... on DiscountCodeBasic {
                  title
                  codes(first: 1) {
                    edges {
                      node {
                        code
                      }
                    }
                  }
                  status
                  summary
                  startsAt
                  endsAt
                  usageLimit
                  appliesOncePerCustomer
                  asyncUsageCount
                }
                ... on DiscountCodeBxgy {
                  title
                  codes(first: 1) {
                    edges {
                      node {
                        code
                      }
                    }
                  }
                  status
                  summary
                  startsAt
                  endsAt
                  usageLimit
                  appliesOncePerCustomer
                  asyncUsageCount
                }
                ... on DiscountAutomaticBasic {
                  title
                  status
                  summary
                  startsAt
                  endsAt
                  asyncUsageCount
                }
                ... on DiscountAutomaticBxgy {
                  title
                  status
                  summary
                  startsAt
                  endsAt
                  asyncUsageCount
                }
                ... on DiscountCodeApp {
                  title
                  codes(first: 1) {
                    edges {
                      node {
                        code
                      }
                    }
                  }
                  status
                  startsAt
                  endsAt
                  usageLimit
                  appliesOncePerCustomer
                  asyncUsageCount
                }
                ... on DiscountAutomaticApp {
                  title
                  status
                  startsAt
                  endsAt
                  asyncUsageCount
                }
              }
              metafields(first: 10) {
                edges {
                  node {
                    id
                    namespace
                    key
                    value
                    type
                  }
                }
              }
            }
          }
        }
      }
    `;
  
    const response = await admin.graphql(query, {
      variables: { first: 50 }
    });
  
    const data = await response.json();
    
    // Filter discounts created by your app (have app metafields)
    const appDiscounts = data.data.discountNodes.edges
      .filter(edge => {
        const metafields = edge.node.metafields.edges;
        return metafields.some(mf => 
          mf.node.namespace.startsWith('$app:') || 
          mf.node.namespace.includes('bogo-discount') ||
          mf.node.namespace.includes('volume-discount')
        );
      })
      .map(edge => {
        const discount = edge.node.discount;
        const metafields = edge.node.metafields.edges.reduce((acc, mf) => {
          acc[mf.node.key] = {
            id: mf.node.id,
            value: mf.node.value,
            type: mf.node.type,
            namespace: mf.node.namespace
          };
          return acc;
        }, {});
  
        // Determine discount type from metafields
        let discountType = 'unknown';
        let configuration = {};
        
        if (metafields['function-configuration']) {
          try {
            configuration = JSON.parse(metafields['function-configuration'].value);
            if (configuration.discountType) {
              discountType = configuration.discountType.toLowerCase();
            } else if (configuration.tiers) {
              discountType = 'volume';
            } else {
              discountType = 'bogo';
            }
          } catch (e) {
            console.warn('Could not parse metafield configuration');
          }
        }
  
        // Check metafield namespaces for discount type
        Object.values(metafields).forEach(mf => {
          if (mf.namespace.includes('bogo-discount')) {
            discountType = 'bogo';
          } else if (mf.namespace.includes('volume-discount')) {
            discountType = 'volume';
          }
        });
  
        // Get discount code if it exists
        const code = discount.codes?.edges?.[0]?.node?.code || null;
        const isAutomatic = !code;
  
        // Generate a summary for App discounts since they don't have a summary field
        let summary = discount.summary;
        if (!summary) {
          if (discountType === 'volume') {
            const tierCount = configuration.tiers?.length || 0;
            summary = tierCount > 0 ? `Volume discount with ${tierCount} tier${tierCount !== 1 ? 's' : ''}` : 'Volume discount';
          } else if (discountType === 'bogo' || discountType === 'bxgy') {
            const buyQty = configuration.buyQuantity || 1;
            const getQty = configuration.getQuantity || 1;
            summary = `Buy ${buyQty} get ${getQty} discount`;
          } else {
            summary = 'App discount';
          }
        }
  
        return {
          id: edge.node.id,
          discountId: edge.node.id.split('/').pop(),
          title: discount.title,
          code,
          isAutomatic,
          status: discount.status,
          summary,
          startsAt: discount.startsAt,
          endsAt: discount.endsAt,
          usageLimit: discount.usageLimit,
          appliesOncePerCustomer: discount.appliesOncePerCustomer,
          usageCount: discount.asyncUsageCount || 0,
          discountType,
          configuration,
          metafields,
          __typename: discount.__typename
        };
      });
  
    return appDiscounts;
  }
  
  export async function deleteDiscount(admin, discountId) {
    const mutation = `
      mutation discountDelete($id: ID!) {
        discountDelete(id: $id) {
          deletedDiscountId
          userErrors {
            field
            message
          }
        }
      }
    `;
  
    const response = await admin.graphql(mutation, {
      variables: { id: discountId }
    });
  
    return response.json();
  }
  