import { useEffect, useMemo, useState, useCallback } from "react";
import { json } from "@remix-run/node";
import { useForm, useField } from "@shopify/react-form";
import { CurrencyCode } from "@shopify/react-i18n";

import { getActivePlan } from "../utils/getPlan";
import { PLAN_LIMITS } from "../utils/planLimits";
import { getActiveAppDiscountCount } from "../utils/getActiveDiscountCount";

import {
  Form,
  useActionData,
  useNavigation,
  useSubmit,
} from "@remix-run/react";
import {
  ActiveDatesCard,
  CombinationCard,
  DiscountClass,
  DiscountMethod,
  MethodCard,
  DiscountStatus,
  RequirementType,
  SummaryCard,
  UsageLimitsCard,
} from "@shopify/discount-app-components";
import {
  Banner,
  Card,
  Text,
  Layout,
  Page,
  PageActions,
  TextField,
  BlockStack,
  Box,
  Frame,
  Toast,
  Loading,
} from "@shopify/polaris";

import { useAppBridge } from "@shopify/app-bridge-react";
import { Redirect } from "@shopify/app-bridge/actions";
import { Modal } from "@shopify/polaris";


import shopify from "../shopify.server";

export const action = async ({ params, request }) => {
  const { functionId } = params;
  const { admin, session } = await shopify.authenticate.admin(request);
  const formData = await request.formData();
  const {
    title,
    method,
    code,
    combinesWith,
    usageLimit,
    appliesOncePerCustomer,
    startsAt,
    endsAt,
    configuration,
  } = JSON.parse(formData.get("discount"));

  const plan = await getActivePlan(request);
  const { maxActiveCampaigns } = PLAN_LIMITS[plan] || { maxActiveCampaigns: 3 };

  const activeCount = await getActiveAppDiscountCount(admin);

  if (activeCount >= maxActiveCampaigns) {
    return json(
      {
        errors: [
          {
            message: `Limit reached: Only ${maxActiveCampaigns} active discounts allowed on the ${plan} plan.`,
            field: ["discount"],
          },
        ],
      },
      { status: 403 }
    );
  }

  const baseDiscount = {
    functionId,
    title,
    combinesWith,
    startsAt: new Date(startsAt),
    endsAt: endsAt && new Date(endsAt),
  };

  const metafields = [
    {
      namespace: "$app:volume-discount",
      key: "function-configuration",
      type: "json",
      value: JSON.stringify({
        quantity: configuration.quantity,
        percentage: configuration.percentage,
      }),
    },
  ];

  if (method === DiscountMethod.Code) {
    const baseCodeDiscount = {
      ...baseDiscount,
      title: code,
      code,
      usageLimit,
      appliesOncePerCustomer,
    };

    const response = await admin.graphql(`
      mutation CreateCodeDiscount($discount: DiscountCodeAppInput!) {
        discountCreate: discountCodeAppCreate(codeAppDiscount: $discount) {
          codeAppDiscount {
            discountId
          }
          userErrors {
            code
            message
            field
          }
        }
      }
    `, {
      variables: {
        discount: {
          ...baseCodeDiscount,
          metafields, // ✅ attaches to discount node
        }
      }
    });

    const responseJson = await response.json();

    // ✅ Log it to Remix terminal
    console.log("📦 Discount mutation result:", JSON.stringify(responseJson, null, 2));
    console.log("🔢 Active discount count:", activeCount);

    const errors = responseJson?.data?.discountCreate?.userErrors;
    const discount = responseJson?.data?.discountCreate?.codeAppDiscount;

    if (discount?.discountId) {
      const metafieldPayload = {
        metafields: [
          {
            ownerId: discount.discountId,
            namespace: "$app:volume-discount",
            key: "function-configuration",
            type: "json",
            value: JSON.stringify({
              quantity: configuration.quantity,
              percentage: configuration.percentage,
            }),
          }
        ]
      };

      const response = await admin.graphql(`
        mutation SetDiscountMetafield($metafields: [MetafieldsSetInput!]!) {
          metafieldsSet(metafields: $metafields) {
            metafields {
              id
              namespace
              key
              value
            }
            userErrors {
              field
              message
            }
          }
        }
      `, { variables: metafieldPayload });

      const json = await response.json();
      console.log("📦 Set metafield result:", JSON.stringify(json, null, 2));
    }

    if (errors?.length > 0) {
      return json({ errors }, { status: 400 });
    }

    return json({ discount: { ...discount, functionId } });
  } else {
    const response = await admin.graphql(
      `#graphql
          mutation CreateAutomaticDiscount($discount: DiscountAutomaticAppInput!) {
            discountCreate: discountAutomaticAppCreate(automaticAppDiscount: $discount) {
              automaticAppDiscount {
                discountId
              }
              userErrors {
                code
                message
                field
              }
            }
          }`,
      {
        variables: {
          discount: {
            ...baseDiscount,
            metafields,
          },
        },
      },
    );

    const responseJson = await response.json();
    const errors = responseJson.data.discountCreate?.userErrors;
    return json({ errors });
  }
};

export default function VolumeNew() {
  const submitForm = useSubmit();
  const actionData = useActionData();
  const navigation = useNavigation();
  const todaysDate = useMemo(() => new Date(), []);

  const app = useAppBridge();

  const goToPricing = () => {
    const redirect = Redirect.create(app);
    redirect.dispatch(Redirect.Action.ADMIN_PATH, `/apps/${process.env.APP_NAME}/app/pricing`);
  };


  const isLoading = navigation.state === "submitting";
  const currencyCode = CurrencyCode.Cad;
  const submitErrors = actionData?.errors || [];
  const returnToDiscounts = () => open("shopify://admin/discounts", "_top");

  // Toast state management
  const [toastActive, setToastActive] = useState(false);
  const toggleToastActive = useCallback(() => setToastActive((active) => !active), []);

  const [showLimitModal, setShowLimitModal] = useState(false);
  const [modalMessage, setModalMessage] = useState("");


  const toastMarkup = toastActive ? (
    <Toast content="Volume discount created successfully!" onDismiss={toggleToastActive} />
  ) : null;

  useEffect(() => {
    if (actionData?.errors?.length === 0 && actionData?.discount) {
      setToastActive(true);
      setTimeout(() => {
        window.open("shopify://admin/discounts", "_top");
      }, 3000);
    }

    // Show upgrade modal on campaign limits
    if (actionData?.errors?.length > 0) {
      const limitError = actionData.errors.find(err =>
        err.message.includes("Only") || err.message.includes("apply discounts to up to")
      );
      if (limitError) {
        setModalMessage(limitError.message);
        setShowLimitModal(true);
      }
    }
  }, [actionData]);

  const {
    fields: {
      discountTitle,
      discountCode,
      discountMethod,
      combinesWith,
      requirementType,
      requirementSubtotal,
      requirementQuantity,
      usageLimit,
      appliesOncePerCustomer,
      startDate,
      endDate,
      configuration,
    },
    submit,
  } = useForm({
    fields: {
      discountTitle: useField(""),
      discountMethod: useField(DiscountMethod.Code),
      discountCode: useField(""),
      combinesWith: useField({
        orderDiscounts: false,
        productDiscounts: false,
        shippingDiscounts: false,
      }),
      requirementType: useField(RequirementType.None),
      requirementSubtotal: useField("0"),
      requirementQuantity: useField("0"),
      usageLimit: useField(null),
      appliesOncePerCustomer: useField(false),
      startDate: useField(todaysDate),
      endDate: useField(null),
      configuration: {
        quantity: useField("1"),
        percentage: useField("0"),
      },
    },
    onSubmit: async (form) => {
      const discount = {
        title: form.discountTitle,
        method: form.discountMethod,
        code: form.discountCode,
        combinesWith: form.combinesWith,
        usageLimit: form.usageLimit == null ? null : parseInt(form.usageLimit),
        appliesOncePerCustomer: form.appliesOncePerCustomer,
        startsAt: form.startDate,
        endsAt: form.endDate,
        configuration: {
          quantity: parseInt(form.configuration.quantity),
          percentage: parseFloat(form.configuration.percentage),
        },
      };

      submitForm({ discount: JSON.stringify(discount) }, { method: "post" });

      return { status: "success" };
    },
  });

  const errorBanner =
    submitErrors.length > 0 ? (
      <Layout.Section>
        <Banner tone="critical">
          <p>There were some issues with your form submission:</p>
          <ul>
            {submitErrors.map(({ message, field }, index) => {
              return (
                <li key={`${message}${index}`}>
                  {field.join(".")} {message}
                </li>
              );
            })}
          </ul>
        </Banner>
      </Layout.Section>
    ) : null;

  return (
    <Frame>
      {toastMarkup}
      <Modal
        open={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title="Upgrade Required"
        primaryAction={{
          content: "View Plans",
          onAction: goToPricing,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setShowLimitModal(false),
          },
        ]}
      >
        <Modal.Section>
          <Text as="p">{modalMessage}</Text>
        </Modal.Section>
      </Modal>

      <Page>
        <ui-title-bar title="Create volume discount">
          <button variant="breadcrumb" onClick={returnToDiscounts}>
            Discounts
          </button>
          <button
            variant="primary"
            onClick={submit}
            disabled={isLoading}
          >
            {isLoading ? "Saving..." : "Save discount"}
          </button>
        </ui-title-bar>
        <Layout>
          {errorBanner}
          <Layout.Section>
            <Form method="post">
              <BlockStack align="space-around" gap="200">
                <MethodCard
                  title="Volume"
                  discountTitle={discountTitle}
                  discountClass={DiscountClass.Product}
                  discountCode={discountCode}
                  discountMethod={discountMethod}
                />
                <Box paddingBlockEnd="300">
                  <Card>
                    <BlockStack>
                      <Text variant="headingMd" as="h2">
                        Volume
                      </Text>
                      <TextField
                        label="Minimum quantity"
                        autoComplete="on"
                        {...configuration.quantity}
                        disabled={isLoading}
                      />
                      <TextField
                        label="Discount percentage"
                        autoComplete="on"
                        {...configuration.percentage}
                        suffix="%"
                        disabled={isLoading}
                      />
                    </BlockStack>
                  </Card>
                </Box>
                {discountMethod.value === DiscountMethod.Code && (
                  <UsageLimitsCard
                    totalUsageLimit={usageLimit}
                    oncePerCustomer={appliesOncePerCustomer}
                    disabled={isLoading}
                  />
                )}
                <CombinationCard
                  combinableDiscountTypes={combinesWith}
                  discountClass={DiscountClass.Product}
                  discountDescriptor={"Discount"}
                  disabled={isLoading}
                />
                <ActiveDatesCard
                  startDate={startDate}
                  endDate={endDate}
                  timezoneAbbreviation="EST"
                  disabled={isLoading}
                />
              </BlockStack>
            </Form>
          </Layout.Section>
          <Layout.Section variant="oneThird">
            <SummaryCard
              header={{
                discountMethod: discountMethod.value,
                discountDescriptor:
                  discountMethod.value === DiscountMethod.Automatic
                    ? discountTitle.value
                    : discountCode.value,
                appDiscountType: "Volume",
                isEditing: false,
              }}
              performance={{
                status: DiscountStatus.Scheduled,
                usageCount: 0,
                isEditing: false,
              }}
              minimumRequirements={{
                requirementType: requirementType.value,
                subtotal: requirementSubtotal.value,
                quantity: requirementQuantity.value,
                currencyCode: currencyCode,
              }}
              usageLimits={{
                oncePerCustomer: appliesOncePerCustomer.value,
                totalUsageLimit: usageLimit.value,
              }}
              activeDates={{
                startDate: startDate.value,
                endDate: endDate.value,
              }}
            />
          </Layout.Section>
          <Layout.Section>
            <PageActions
              primaryAction={{
                content: isLoading ? "Saving..." : "Save discount",
                onAction: submit,
                loading: isLoading,
                disabled: isLoading,
              }}
              secondaryActions={[
                {
                  content: "Discard",
                  onAction: returnToDiscounts,
                  disabled: isLoading,
                },
              ]}
            />
          </Layout.Section>
        </Layout>
      </Page>
      {isLoading && <Loading />}
    </Frame>
  );
}