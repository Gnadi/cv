import { test, expect } from "@playwright/test";

test.describe("language routing", () => {
  test("/ serves the English CV itself, without a redirect", async ({
    request,
  }) => {
    const response = await request.get("/", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('lang="en"');
    expect(html).toContain("Professional Experience");
  });

  test("/en permanently redirects to /", async ({ request }) => {
    const response = await request.get("/en", { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe("/");
  });

  test("a German Accept-Language still lands on /de", async ({ request }) => {
    const response = await request.get("/", {
      maxRedirects: 0,
      headers: { "accept-language": "de-AT,de;q=0.9,en;q=0.8" },
    });
    expect(response.status()).toBe(307);
    expect(response.headers()["location"]).toBe("/de");
  });

  test("each language is server-rendered under its own URL", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(
      page.getByRole("heading", { name: "Professional Experience" }),
    ).toBeVisible();

    await page.goto("/de");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(
      page.getByRole("heading", { name: "Berufserfahrung" }),
    ).toBeVisible();
  });

  test("the German CV is in the HTML source, not applied by script", async ({
    request,
  }) => {
    const html = await (await request.get("/de")).text();
    expect(html).toContain("Berufserfahrung");
    expect(html).toContain('lang="de"');
  });

  test("the switcher is a link between the two languages", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /Deutsch/i }).click();
    await expect(page).toHaveURL(/\/de$/);
    await page.getByRole("link", { name: /English/i }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("an unknown language 404s", async ({ request }) => {
    expect((await request.get("/fr")).status()).toBe(404);
  });
});

test.describe("positioning", () => {
  // The tenure used to render as one combined "Full Stack Developer & Product
  // Owner" block, which buried the move into payments. Both phases have to
  // stay visible as separate roles with their own date ranges.
  test("the career phases are shown as two distinct roles", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Payments & Backend Engineer" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Full Stack Developer & Product Owner",
      }),
    ).toBeVisible();

    await expect(page.getByText("2023 - Present")).toBeVisible();
    await expect(page.getByText("2018 - 2022")).toBeVisible();
  });

  test("the headline states the positioning in both languages", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByText("Building reliable financial infrastructure"),
    ).toBeVisible();

    await page.goto("/de");
    await expect(
      page.getByText("Verlässliche Finanzinfrastruktur"),
    ).toBeVisible();
  });
});

test.describe("structured data", () => {
  const SAME_AS = [
    "https://www.gnadlinger.me/",
    "https://blog.gnadlinger.me/",
    "https://github.com/Gnadi",
    "https://www.linkedin.com/in/johannes-gnadlinger-842293271",
    "https://stackoverflow.com/users/6504152/johannes-gnadlinger",
  ];

  // The anchors the portfolio and the blog publish their own nodes under.
  // If these drift, the three hosts stop describing one person — which is the
  // whole reason this page carries structured data at all.
  const PERSON_ID = "https://www.gnadlinger.me/#person";
  const EMPLOYER_ID = "https://www.gnadlinger.me/#raiffeisen-software";

  for (const lang of ["en", "de"]) {
    test(`/${lang} ships valid schema.org/Person in the static HTML`, async ({
      request,
    }) => {
      const html = await (await request.get(`/${lang}`)).text();
      const match = html.match(
        /<script type="application\/ld\+json">(.*?)<\/script>/s,
      );
      expect(match, "no JSON-LD block in the prerendered HTML").not.toBeNull();

      const graph = JSON.parse(match![1]);
      const nodes = graph["@graph"];
      expect(Array.isArray(nodes), "JSON-LD is not a @graph").toBe(true);

      const person = nodes.find(
        (node: { "@type": string }) => node["@type"] === "Person",
      );
      const employer = nodes.find(
        (node: { "@type": string }) => node["@type"] === "Organization",
      );
      const profilePage = nodes.find(
        (node: { "@type": string }) => node["@type"] === "ProfilePage",
      );

      // The shared anchors are the point of the graph, so they are asserted
      // before anything else.
      expect(person["@id"]).toBe(PERSON_ID);
      expect(employer["@id"]).toBe(EMPLOYER_ID);
      expect(person.worksFor["@id"]).toBe(EMPLOYER_ID);
      expect(profilePage.mainEntity["@id"]).toBe(PERSON_ID);
      // The entity's home is the portfolio; this page is only a description
      // of it, carried by the ProfilePage node.
      expect(person.url).toBe("https://www.gnadlinger.me/");
      expect(profilePage.url).toMatch(
        new RegExp(lang === "en" ? "^https?://[^/]+/$" : "^https?://.+/de$"),
      );

      expect(person["@type"]).toBe("Person");
      expect(person.name).toBe("Johannes Gnadlinger");
      expect(person.jobTitle).toBe("Payments & Backend Engineer");
      expect(employer.name).toBe("Raiffeisen Software GmbH");
      expect(employer.url).toBe("https://r-software.at");
      expect(person.address.addressLocality).toBe("Linz");
      expect(person.address.addressCountry).toBe("AT");
      expect(person.image).toMatch(/^https?:\/\/.+\/avatar\.jpg$/);
      // The identity graph has to stay byte-identical across every property,
      // so this asserts the exact set rather than "contains".
      expect([...person.sameAs].sort()).toEqual([...SAME_AS].sort());
    });
  }

  test("the page title carries the canonical positioning", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(
      "Johannes Gnadlinger — Payments & Backend Engineer",
    );

    await page.goto("/de");
    await expect(page).toHaveTitle(
      "Johannes Gnadlinger — Payments & Backend Engineer",
    );
  });
});

test.describe("accessibility", () => {
  test("each social link has its own accessible name", async ({ page }) => {
    await page.goto("/");
    const names = await page
      .locator("header, main")
      .first()
      .getByRole("link")
      .evaluateAll((els) =>
        els
          .map((e) => e.getAttribute("aria-label"))
          .filter((n): n is string => !!n),
      );
    expect(new Set(names).size).toBe(names.length);
  });

  test("every new-tab link is safe against reverse tabnabbing", async ({
    page,
  }) => {
    await page.goto("/");
    const unsafe = await page
      .locator('a[target="_blank"]')
      .evaluateAll((els: HTMLAnchorElement[]) =>
        els.filter((e) => !e.rel.includes("noopener")).map((e) => e.href),
      );
    expect(unsafe).toEqual([]);
  });
});

test.describe("print output", () => {
  test("projects appear in the printed CV", async ({ page }) => {
    await page.goto("/");
    await page.emulateMedia({ media: "print" });

    await expect(
      page.getByRole("heading", { name: "Selected Projects" }),
    ).toBeVisible();
    // Regression guard: the section used to be print:hidden, so the projects
    // were missing from the PDF that actually gets sent to people.
    for (const project of ["Semmelpost", "myFAOS", "Kaydo", "Flexpoll"]) {
      await expect(page.getByText(project, { exact: true })).toBeVisible();
    }
    // The URL line only renders in print, and needs display, not visibility.
    await expect(page.getByText("myfaos.app", { exact: true })).toBeVisible();
  });

  // Both languages, because German runs materially longer than English: the
  // German CV silently spilled onto a second page while this test, which only
  // ever loaded /en, stayed green.
  for (const lang of ["en", "de"]) {
    test(`the printed ${lang.toUpperCase()} CV fits on one A4 page`, async ({
      page,
    }) => {
      // A4 at 96dpi, so the print layout is measured at the width it prints at.
      await page.setViewportSize({ width: 794, height: 1123 });
      await page.goto(`/${lang}`);
      await page.emulateMedia({ media: "print" });
      // A4 at 96dpi minus the 1.2cm page margins declared in globals.css.
      // Measured on <body>: documentElement.scrollHeight never reports less
      // than the viewport, which would mask a CV that already fits.
      const printableHeight = 1123 - 2 * 45;
      const height = await page.evaluate(() =>
        Math.ceil(document.body.getBoundingClientRect().height),
      );
      expect(height).toBeLessThanOrEqual(printableHeight);
    });
  }

  test("print stays light even in dark mode", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /dark mode/i }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.emulateMedia({ media: "print" });
    const bg = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor,
    );
    expect(bg).toBe("rgb(255, 255, 255)");
  });
});

test.describe("theme", () => {
  test("the choice survives a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /dark mode/i }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  // The portfolio and the blog are separate deployments on the same domain and
  // read the choice from a cookie, so switching sites keeps the theme.
  test("the choice is handed on through the shared cookie", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /dark mode/i }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    const cookie = (await context.cookies()).find((c) => c.name === "theme");
    expect(cookie?.value).toBe("dark");
  });

  test("a theme picked on a sibling site wins over the local copy", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("cv-theme", "light"));
    await context.addCookies([{ name: "theme", value: "dark", url: baseURL! }]);

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    // …and the per-site copy is brought in line rather than left to fight it.
    expect(await page.evaluate(() => localStorage.getItem("cv-theme"))).toBe(
      "dark",
    );
  });

  test("with nothing chosen, the system preference stays in charge", async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/dark/);
    // Nothing was persisted, so a later change of the system setting still wins.
    expect((await context.cookies()).find((c) => c.name === "theme")).toBe(
      undefined,
    );
  });
});
