// app/routes/api.active-discounts.tsx
import { json } from "@remix-run/node";
import { authenticate } from "~/shopify.server";

const ACTIVE_DISCOUNTS_QUERY = `
  query GetActiveDiscounts($first: Int!, $query: String!) {
    codeDiscountNodes(first: $first, query: $query) {
      edges {
        node {
          id
          codeDiscount {
            ... on DiscountCodeBasic {
              title
              codes(first: 1) {
                edges {
                  node {
                    code
                  }
                }
              }
              endsAt
              status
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
              endsAt
              status
            }
          }
        }
      }
    }
  }
`;

export async function loader({ request }) {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");
  
  if (!shop) {
    return json({ error: "Shop parameter required" }, { status: 400 });
  }

  try {
    const { admin } = await authenticate.public.appProxy(request);
    
    const response = await admin.graphql(ACTIVE_DISCOUNTS_QUERY, {
      variables: {
        first: 50,
        query: "status:active",
      },
    });

    const data = await response.json();
    const discountNodes = data.data.codeDiscountNodes.edges;

    const activeDiscounts = discountNodes
      .filter((edge) => {
        const discount = edge.node.codeDiscount;
        return discount.endsAt && new Date(discount.endsAt) > new Date();
      })
      .map((edge) => {
        const discount = edge.node.codeDiscount;
        const code = discount.codes.edges[0]?.node.code || "Automatic";
        
        return {
          id: edge.node.id,
          title: discount.title,
          code,
          endsAt: discount.endsAt,
          type: "Discount", // You can enhance this based on discount type
        };
      });

    return json({ 
      discounts: activeDiscounts 
    }, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET",
        "Access-Control-Allow-Headers": "Content-Type",
      }
    });

  } catch (error) {
    console.error("Error fetching discounts:", error);
    return json({ error: "Failed to fetch discounts" }, { status: 500 });
  }
}