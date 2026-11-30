# Hosting Main Street Kit on Cloudflare Pages

Five static sites, one Cloudflare Pages project each. None of them has a build step: each
folder is uploaded as it is. Nothing here has been hosted yet.

| Site | Folder to upload | Pages project | Planned URL | Network URL (what callers use) |
| --- | --- | --- | --- | --- |
| Kit (the wizard) | `kit/` | `msk-kit` | https://msk-kit.pages.dev | none (the wizard is not an agent site) |
| Hub (Ask Chattanooga) | `hub/` | `msk-hub` | https://msk-hub.pages.dev | https://msk-hub.pages.dev/ask_chattanooga |
| Barber | `shops/barber/` | `msk-barber` | https://msk-barber.pages.dev | https://msk-barber.pages.dev/riverside_barber_co |
| Lawn | `shops/lawn/` | `msk-lawn` | https://msk-lawn.pages.dev | https://msk-lawn.pages.dev/fern_field_landscaping |
| Tacos | `shops/tacos/` | `msk-tacos` | https://msk-tacos.pages.dev | https://msk-tacos.pages.dev/copper_comal_tacos |

Cloudflare gives the project name as the subdomain only when it is free. If a name is
taken, Pages adds a suffix: use the URL the dashboard shows in the map below.

## What each site already has

- **Shops** (made with `node kit/build-shop.mjs <example> shops/<name>`): a `_headers`
  file that sends `Access-Control-Allow-Origin: *` on the public agent files and the
  sandbox-worker Content-Security-Policy, as in the skill's `bundle_and_hosting.md`. The
  bridge (`bridge/action-bridge.html`) shares the three reads with every site and needs
  no CORS header. Do not add `X-Frame-Options` to any site: callers load the bridge in
  a hidden frame. The shops link to no other site, so they need no URL swap.
- **Hub**: `hub/_headers` with the same rules for `ask_chattanooga`. Its partner URLs
  are this machine's local servers until the swap below.
- **Kit**: plain static files. `kit/shop/` holds the template, the runtime and
  `files.json` that the wizard zips; run `node kit/sync-kit.mjs --skill
  vendor/agentic-web-repo/skills/agentify-website` before uploading so it is current.
- `tests/`, `build-shop.mjs` and `sync-kit.mjs` are harmless if uploaded, but can be
  left out of a staging copy.

## Rebuild the hub for the hosted URLs

The hub's `ask_chattanooga.hocon` (partner `tools` and `link_labels`),
`agent-manifest.json` (`allowed_peers`) and `hub-data.json` (the shop cards' links and
network URLs) name `http://localhost:8091`, `http://[::1]:8092` and
`http://localhost:8093`. `swap-urls.mjs` rewrites those origins and rebuilds the
network with the skill's `build_network.mjs`. The network path, and so each partner
tool's name and the concierge's "How to work" lines, stay the same.

1. Create the five Pages projects and note each `*.pages.dev` origin.
2. Copy `hosting-map.example.json` to `hosting-map.json` and put in the real origins
   (https, no path). `barber`, `lawn` and `tacos` swap the hub's partner URLs; `kit` swaps the hub's links to the kit (`hub/hub-data.json`, `hub/index.html`); `hub` swaps the kit's link to the hub (`kit/index.html`).
3. Preview, then swap and rebuild, from `agentic-web/`:

   ```shell
   node swap-urls.mjs hosting-map.json --dry-run
   node swap-urls.mjs hosting-map.json
   ```

   It prints each origin it replaces and how many times per file (2 in the hocon, 1 in
   the manifest and 2 in hub-data.json per shop), then the build's report, which must
   end with `OK`.
4. Test again: `node --test "hub/tests/*.test.mjs"` (the tests read the URLs from
   `hub-data.json`) and every shop's `node --test "shops/<name>/tests/*.test.mjs"`.
5. Upload the shops first, then the hub and the kit. With the Wrangler CLI that is
   `npx wrangler pages deploy shops/barber --project-name msk-barber`, and so on for each
   folder; the dashboard's direct upload works the same way. Publishing is the owner's
   call: nothing in this repo uploads by itself.
6. Check each hosted partner from the hub's origin, and as any caller:

   ```shell
   node vendor/agentic-web-repo/skills/agentify-website/scripts/check_partner.mjs https://msk-barber.pages.dev/riverside_barber_co --origin https://msk-hub.pages.dev
   node vendor/agentic-web-repo/skills/agentify-website/scripts/check_partner.mjs https://msk-barber.pages.dev/riverside_barber_co
   ```

   and the same for `msk-lawn` (`fern_field_landscaping`) and `msk-tacos`
   (`copper_comal_tacos`). Each must end with `OK`.
7. Open https://msk-hub.pages.dev, click the first sample question and check that a
   consent card appears before each shop is contacted (the browser's Network panel shows
   no request to a shop's origin until you press Allow), and that Decline gives an honest
   answer.

## Keyless demo on the hosted hub

`hub/demo.js` serves the hub's manifest to the runtime with the in-browser mock router
and answers its model calls with the scripted concierge, so the hosted hub works without
a key: real directory, real consent cards, real partner networks and their real shared
reads, scripted wording. A visitor who saves their own key in AI model settings moves to
the real router (`llm_router.byok_router`). `https://msk-hub.pages.dev/?live` loads the
published manifest unchanged. The shops' own pages have no demo mode: they need a key.

## To go back to local URLs

`local-map.json` holds the local origins (hub `http://127.0.0.1:8090`, shops
`http://localhost:8091`, `http://[::1]:8092`, `http://localhost:8093`, kit `http://localhost:8094`). `node swap-urls.mjs local-map.json` puts them back and
rebuilds; plain http is accepted only for loopback names.

## Licence

Our code is MIT (`LICENSE` at the root, and in `kit/`, `hub/` and `shop-template/`).
Each `runtime/` folder is the agentic web runtime and keeps its own `LICENSE.txt`.
The source link on both sites is a placeholder, https://github.com/gweezy-m/main-street-kit:
replace `REPLACE` in `kit/index.html` and `hub/hub-data.json` (and the fallback links in
`hub/index.html`) once the repository exists.
