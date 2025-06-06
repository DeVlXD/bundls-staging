// app/routes/app.products.$productId.jsx
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import shopify from "../shopify.server";

// Import the volume discount logic
import VolumeDiscountBanner from "../components/VolumeDiscountBanner";

export const loader = async ({ params, request }) => {
  const { admin } = await shopify.authenticate.admin(request);

  // Fetch product details
  const response = await admin.graphql(`
    #graphql
    query GetProduct($id: ID!) {
      product(id: $id) {
        id
        title
        // other product fields
      }
    }
  `, {
    variables: { id: `gid://shopify/Product/${params.productId}` }
  });

  const responseJson = await response.json();
  const product = responseJson.data.product;

  // Fetch volume discounts (you can move this to a separate function if needed)
  const discountsResponse = await admin.graphql(`
    #graphql
    query {
      discounts(first: 250, query: "status:ACTIVE") {
        edges {
          node {
            ... on DiscountAutomaticApp {
              id
              title
              startsAt
              endsAt
              metafields(first: 10, namespace: "$app:volume-discount") {
                edges {
                  node {
                    key
                    value
                  }
                }
              }
            }
          }
        }
      }
    }
  `);

  const discountsJson = await discountsResponse.json();
  const volumeDiscounts = discountsJson.data.discounts.edges
    .map(({ node }) => {
      const configField = node.metafields.edges
        .find(edge => edge.node.key === 'function-configuration');
      
      return {
        ...node,
        configuration: configField 
          ? JSON.parse(configField.node.value) 
          : null
      };
    })
    .filter(discount => discount.configuration);

  return json({ product, volumeDiscounts });
};

export default function ProductDetailPage() {
  const { product, volumeDiscounts } = useLoaderData();

  return (
    <div>
      <h1>{product.title}</h1>
      
      {/* Volume Discount Banner */}
      {volumeDiscounts.length > 0 && (
        <div className="volume-discount-section">
          <h2>Available Discounts</h2>
          {volumeDiscounts.map((discount, index) => (
            <div key={index} className="discount-details">
              <p>
                Buy {discount.configuration.quantity} or more and get{' '}
                {discount.configuration.percentage}% off
              </p>
              {discount.startsAt && discount.endsAt && (
                <p>
                  Valid from {new Date(discount.startsAt).toLocaleDateString()} 
                  {' '}to{' '}
                  {new Date(discount.endsAt).toLocaleDateString()}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Rest of your product page content */}
    </div>
  );
}