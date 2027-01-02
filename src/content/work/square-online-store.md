---
slug: "square"
output: "work/square-online-store.html"
url: "/work/square-online-store.html"
legacyFrom: ["work/square.html", "square.html", "square-online-store.html"]
tag: "Square"
figure: "02"
years: "2015–2016"
role: "Product Designer"
responsibilities: "Product design · Research"
scope: "Online store · Retail POS · Square Dashboard"
accent: "var(--brand-square)"
accentText: "var(--brand-square-text)"
heroLead: "Online"
heroEm: "Store"
heroTitle: "Online Store"
heroLogo: "/media/logos/square.svg"
heroLogoW: 88
heroLogoH: 22
label: "Square Online Store"
posterName: "Online Store"
posterDesc: "Extending a Square merchant's capabilities beyond brick & mortar."
posterLogoW: 88
posterLogoH: 22
plateLabel: "FIG. 02 / SQUARE · ONLINE STORE"
plateAction: "Inspect →"
headline: "Extending a Square merchant's capabilities beyond brick & mortar."
cardTitle: "Online Store: extending a merchant's capabilities beyond brick & mortar."
cardImage: "/media/home/square.webp"
cardImageWidth: 2368
cardImageHeight: 1332
cardAlt: "Square Online Store product design case study by Josh Mateo"
sitemapPriority: "0.9"
title: "Square Online Store | Josh Mateo"
ogTitle: "Square Online Store | Josh Mateo"
ogDescription: "Extending a Square merchant's capabilities beyond brick & mortar with a customizable eCommerce and template ecosystem."
ogImage: "/media/square-online-store.png"
ogImageAlt: "Square Online Store case study preview by Josh Mateo"
---

## 00 / Overview
Lead: Square classically empowered merchants to sell in physical storefronts. As our base grew, merchants needed to bring inventory *online*, tied directly to the tools they already used.

This was my first project at Square, shipped on a rapid timeline with a small, largely remote team.

The beta focused on a simple, customized web editing UI while extending Square's offering from standard items to donation campaigns and ticketed events.

![Full-page Square Online Store storefront template showing hero photography, catalog grid, and live pricing](/media/square/01-template.webp){fig="FIG. 01" scroll=600}

## 01 / Context
Lead: Merchants were eager to reach customers outside their storefront and connect *online* without technical friction.

### Spread: Merchant Research {align=left}
Heading: Expanding storefront reach without hiring a developer.

Internal research showed merchants wanted to expand their reach in a financially responsible way, setting up an online presence without hiring an agency or learning web development.

![In-store Square POS merchant environment bridging physical inventory with an online storefront](/media/square/square-intro.webp){fig="FIG. 02"}

### Index: Research Highlights {cols=4}
- **01 / Inventory**: Seamless sync with existing Square in-store inventory.
- **02 / Offerings**: Native support for ticketed events and tax-deductible donations.
- **03 / Brand**: Customizable templates flexible enough to suit distinct businesses.
- **04 / Cost**: Low overhead and minimal setup time to start selling online.

## 02 / Challenges
Lead: Balancing technical constraints with *ease of use* for non-technical merchants.

### Spread: In-Page Editing vs. WYSIWYG {align=right}
Heading: Choosing structured in-page editing over brittle WYSIWYG.

Because most merchants were unfamiliar with web design and development, I initially explored a full WYSIWYG editor.

Given engineering constraints and the distinct data models behind items, events, and donations, structured in-page editing proved far more usable and reliable.

::specimen[square-editor]{fig="FIG. 03" alt="Interactive exploration of four early WYSIWYG and in-page editor concepts evaluated against structured item-model constraints"}

### Index: Three Merchant Offering Types {variant=principles cols=3}
- **Items** {glyph=items}: Standard in-store inventory surfaced online with live stock and pricing.
- **Events** {glyph=events}: Classes and guest speakers sold with native event metadata instead of generic SKUs.
- **Donations** {glyph=donations}: Nonprofit and community fundraisers able to capture donor Tax IDs cleanly.

### Gallery {cols=3}
![In-page Edit Item Section modal for managing inventory options, pricing, modifiers, and taxes](/media/square/04-editing-items.webp){fig="FIG. 04A"}
![In-page Edit Event Section modal supporting venue details, schedules, ticket tiers, and delivery options](/media/square/04-editing-events.webp){fig="FIG. 04B"}
![In-page Add New Donation Section modal with preset contribution tiers, custom amounts, and Tax ID capture](/media/square/04-editing-donations.webp){fig="FIG. 04C"}

## 03 / Outcome
Lead: A customizable template ecosystem taking merchants from *inventory management* to order fulfillment.

### Spread: Onboarding {align=left}
Heading: Getting a live storefront up in minutes, not days.

Uploading an entire catalog during onboarding is daunting. Instead, merchants pick a general layout that fits their brand, verify business details, select a few starter items from inventory, and connect a domain.

![End-to-end Square Online Store onboarding flow taking merchants from template choice to live storefront](/media/square/05-onboarding.webp){fig="FIG. 05A" scroll=520}
![Merchant business details, storefront verification, and custom domain configuration screen](/media/square/06-onboarding.webp){fig="FIG. 05B"}

::specimen[square-flow]{fig="FIG. 05C"}

### Spread: Theme-Agnostic Templates {align=right}
Heading: One shared item architecture powering distinct merchant brands.

Merchants have wildly different brand aesthetics. I explored roughly ten template directions and launched beta with three, built around a theme-agnostic system for rendering items, events, and donations.

![Visual explorations across ten theme-agnostic storefront template directions for distinct merchant brands](/media/square/03-explorations-templates.webp){fig="FIG. 06A" scroll=520}
![Beta launch template picker presenting three curated themes powered by one shared item architecture](/media/square/07-onboarding.webp){fig="FIG. 06B"}

### Gallery: Item Management {cols=2}
Intro: Using AJAX loading to bring structured form editing directly into the storefront without page reloads.
![In-page add-content module letting merchants insert items, events, or donations directly in context](/media/square/edit-item-01.webp){fig="FIG. 07A"}
![Structured inline item editor form loaded via AJAX without leaving the storefront canvas](/media/square/edit-item-02.webp){fig="FIG. 07B"}
![Inline media upload, inventory stock, and pricing controls inside the merchant item drawer](/media/square/edit-item-03.webp){fig="FIG. 07C"}
![Live storefront preview updating immediately after saving item changes](/media/square/edit-item-04.webp){fig="FIG. 07D"}

> “Was there a simpler way to construct checkout and allow customers to flow through with ease?”

### Gallery: Checkout & Order Management {cols=3}
Intro: Simplifying staggered form layouts into a clear checkout flow, paired with proactive email alerts so merchants never have to babysit the Dashboard.
![Streamlined Square checkout cart summary and customer shipping details form](/media/square/08-checkout-01.webp){fig="FIG. 08A"}
![Single-column payment entry and delivery review step reducing checkout friction](/media/square/08-checkout-02.webp){fig="FIG. 08B"}
![Clean order confirmation receipt summarizing items, totals, and merchant contact details](/media/square/08-checkout-03.webp){fig="FIG. 08C"}

### Gallery {cols=2}
![Square Dashboard order queue showing pending and fulfilled online purchases](/media/square/10-order-management.webp){fig="FIG. 09A"}
![Detailed order fulfillment panel with shipping status, buyer details, and receipt controls](/media/square/11-order-management.webp){fig="FIG. 09B"}

![Square Online Store full order management interface showing fulfillment status, customer details, and itemized receipts](/media/square/12-order-management.webp){bleed}

## 04 / Impact
Lead: Setting up an online store should only take *two minutes*.

### Spread: Platform Investment & Shared Systems {align=left}
Heading: Scaling Online Store adoption and prototyping shared tooling.

Online Store adoption surged and Square [continued investing](https://squareup.com/us/en/online-store) in it as a core merchant platform.

The project also catalyzed an early exploration into shared design systems, articulating a common visual language and prototyping Chrome extensions that let designers and engineers inspect live pages and jump directly into component documentation.

![Animated prototype of Square Online Store add-to-cart interaction and slide-out checkout drawer](/media/square/09-Add-To-Cart.gif){fig="FIG. 11"}

### Gallery: Design System & Tooling Explorations {cols=2}
![Early Square shared component style guide documenting typography, color, and UI primitives](/media/square/styleguide-01.webp){fig="FIG. 12A"}
![Component usage patterns, spacing specifications, and interactive states in the Square style guide](/media/square/styleguide-02.webp){fig="FIG. 12B"}
![Chrome browser extension concept highlighting live design system components directly on production pages](/media/square/exten-01.webp){fig="FIG. 12C"}
![In-browser component inspector linking live DOM elements directly to style guide documentation](/media/square/exten-02.webp){fig="FIG. 12D"}

### Gallery: Style Guide Search Extension {cols=3}
![Browser extension quick-search bar for instant Square component and token lookup](/media/square/search-01.webp){fig="FIG. 13A"}
![Filtered pattern search results showing live previews of matching Square UI components](/media/square/search-02.webp){fig="FIG. 13B"}
![Embedded code snippets and design token specifications surfaced directly in the search extension](/media/square/search-03.webp){fig="FIG. 13C"}
