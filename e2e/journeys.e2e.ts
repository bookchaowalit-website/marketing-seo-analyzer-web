import { SAMPLE } from "../lib/seo";
import { EMPTY, FIELD_IDS } from "../lib/profit-check";
import { CONTACT } from "../lib/site";
import { sampleReport } from "../lib/store-sample";
import { expect, open, ready, test } from "./fixtures";

test("checks pasted HTML, then a shop by its link, and sees the earlier score on a second visit", async ({ page }) => {
  await open(page);
  const score = page.getByRole("list", { name: "Result at a glance" }).getByRole("listitem").first();
  const before = await score.innerText();
  await page.getByRole("textbox", { name: "HTML" }).fill("<title>Short</title>");
  await expect(score).not.toHaveText(before, { useInnerText: true });
  await page.getByRole("button", { name: "Reset sample" }).click();
  await expect(page.getByRole("textbox", { name: "HTML" })).toHaveValue(SAMPLE);

  // The check of a real shop needs the internet, so its answer is made here; what the page sends is checked.
  const sent: unknown[] = [];
  await page.route("**/api/store-check", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { report: { ...sampleReport(), url: "https://myshop.example/", more: [] } } });
  });
  await page.getByRole("link", { name: "Check it by link (in Thai)" }).click();
  await expect(page).toHaveURL(/\/store-check$/);
  await ready(page);
  await page.getByRole("button", { name: "ตรวจร้าน" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "ใส่ลิงก์ร้านก่อน" })).toBeVisible();
  expect(sent).toEqual([]);

  const check = async () => {
    await page.getByRole("textbox", { name: "ลิงก์ร้าน" }).fill("myshop.example");
    await page.getByRole("button", { name: "ตรวจร้าน" }).click();
    await expect(page.getByText("https://myshop.example/")).toBeVisible();
  };
  await check();
  await expect(page.getByText(/^ตรวจครั้งก่อน/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "ส่งผลมาคุย" })).toHaveAttribute("href", CONTACT);
  await page.reload();
  await ready(page);
  await check();
  await expect(page.getByText(/^ตรวจครั้งก่อน .*เท่าเดิม$/)).toBeVisible();
  expect(sent).toEqual([{ url: "myshop.example" }, { url: "myshop.example" }]);
});

test("works out the money left from one order without sending the numbers anywhere", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.method() !== "HEAD") sent.push(`${request.method()} ${request.url()}`);
  });
  await open(page, "/profit-check");
  for (const id of FIELD_IDS) await page.locator(`#profit-${id}`).fill(id === "sale" ? "500" : "0");
  await expect(page.getByRole("list", { name: "สรุปต่อออเดอร์" })).toContainText("500");
  await page.getByRole("button", { name: "ล้างตัวเลข" }).click();
  for (const id of FIELD_IDS) await expect(page.locator(`#profit-${id}`)).toHaveValue(EMPTY[id]);
  expect(sent).toEqual([]);
});
