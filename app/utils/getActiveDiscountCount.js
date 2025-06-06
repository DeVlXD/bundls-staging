// utils/getActiveDiscountCount.js
import shopify from "../shopify.server";

export async function getActiveAppDiscountCount(admin) {
  const query = `
    query GetAppDiscounts {
      discountNodes(first: 100) {
        nodes {
          id
          discount {
            __typename
            ... on DiscountCodeApp {
              status
            }
            ... on DiscountAutomaticApp {
              status
            }
          }
          metafields(first: 5) {
            edges {
              node {
                namespace
                key
              }
            }
          }
        }
      }
    }
  `;

  const response = await admin.graphql(query);
  const res = await response.json();
  const nodes = res?.data?.discountNodes?.nodes || [];

  const isAppDiscount = (node) => {
    const isActive = node.discount?.status === "ACTIVE";
    const hasAppMetafield = node.metafields?.edges?.some((edge) =>
      edge.node.namespace.endsWith("--volume-discount") ||
      edge.node.namespace.endsWith("--bogo-discount")
    );
    return isActive && hasAppMetafield;
  };

  const activeAppDiscounts = nodes.filter(isAppDiscount);
  return activeAppDiscounts.length;
}
