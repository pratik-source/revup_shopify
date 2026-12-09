import {
  Outlet,
  useLoaderData,
  useNavigate,
  useLocation,
} from "@remix-run/react";
import type { LoaderFunctionArgs } from "@remix-run/node";
import { authenticate, registerWebhooks } from "../shopify.server";
import { Page, Tabs, Box } from "@shopify/polaris";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);

  try {
    console.log("[REVUP ADMIN LOADER]", {
      shop: session.shop,
      appUrl:
        process.env.SHOPIFY_APP_URL || process.env.APP_URL || process.env.HOST,
    });
    const reg = await registerWebhooks({ session });
    console.log("[REVUP REGISTER WEBHOOKS]", JSON.stringify(reg));
  } catch (err) {
    console.error("[REVUP REGISTER WEBHOOKS ERROR]", err);
  }

  return { ok: true };
}

export default function AppLayout() {
  useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const location = useLocation();
  const tabs = [
    {
      id: "dashboard",
      content: "Dashboard",
      accessibilityLabel: "Dashboard",
      panelID: "dashboard-panel",
      path: "/admin",
    },
    {
      id: "products",
      content: "Products",
      accessibilityLabel: "Products",
      panelID: "products-panel",
      path: "/admin/products",
    },
    {
      id: "commissions",
      content: "Commissions",
      accessibilityLabel: "Commissions",
      panelID: "commissions-panel",
      path: "/admin/commissions",
    },
    {
      id: "withdrawals",
      content: "Withdraw Requests",
      accessibilityLabel: "Withdraw Requests",
      panelID: "withdrawals-panel",
      path: "/admin/withdrawals",
    },
  ];
  const currentTab = tabs.findIndex(
    (tab) =>
      location.pathname === tab.path ||
      (tab.path !== "/admin" && location.pathname.startsWith(tab.path)),
  );
  const selectedTab = currentTab === -1 ? 0 : currentTab;
  const handleTabChange = (selectedTabIndex: number) => {
    navigate(tabs[selectedTabIndex].path);
  };
  return (
    <Page
      title="Revup Social"
      subtitle="Referral-chain sharing and commission tracking"
    >
      <Tabs tabs={tabs} selected={selectedTab} onSelect={handleTabChange}>
        <Box paddingBlockStart="400">
          <Outlet />
        </Box>
      </Tabs>
    </Page>
  );
}
