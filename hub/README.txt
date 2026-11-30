Ask Chattanooga: one question, three local shops
================================================

A static concierge site. Its one agent, ask_chattanooga_concierge, reads the page's
directory (website_get_directory) and asks three partner shop networks for hours and
prices. The three shops are sample businesses made with Main Street Kit.

Linked sites
------------
Partner network URLs (local; hosting.md and swap-urls.mjs swap them for https ones):
  Riverside Barber Co.      http://localhost:8091/riverside_barber_co
  Fern & Field Landscaping  http://[::1]:8092/fern_field_landscaping
  Copper Comal Tacos        http://localhost:8093/copper_comal_tacos

Serve each on its own host name and port, so the hub's key cookie (on 127.0.0.1) never
reaches a shop. From agentic-web/, with SKILL_DIR = vendor/agentic-web-repo/skills/agentify-website:
  node SKILL_DIR/scripts/serve_site.mjs hub --port 8090 --open-as 127.0.0.1
  node SKILL_DIR/scripts/serve_site.mjs shops/barber --port 8091 --open-as localhost
  node SKILL_DIR/scripts/serve_site.mjs shops/lawn --host ::1 --port 8092
  node SKILL_DIR/scripts/serve_site.mjs shops/tacos --port 8093 --open-as localhost
  node SKILL_DIR/scripts/serve_site.mjs kit --port 8094 --open-as localhost   (the footer links to it)
There are only three loopback names, so the barber and the taco truck share
"localhost": their key cookie is shared with each other, never with the hub.

The consent card: before each shop is contacted, the chat shows a card with the shop's
name, its host, a token estimate and the request text. Allow sends it, Decline sends
nothing, and Always allow skips the card for every partner on that host until the page
is reloaded.

What a request holds: one short sentence with the day, the time and the service, such as
"On Sat, Dec 5 at 9 am: are you open, and what does a haircut cost?". The concierge is
told never to put names, emails, phone numbers or booking codes in it. The runtime does
not filter it, so the visitor checks it on the card.

Each partner's network runs in this browser on the visitor's key (or the demo model),
with only the three reads its bridge shares (get_shop_info, list_services, check_open).
A call costs more than the card's token estimate. The partners share no bookings or
orders: the visitor sends those from the shop's own page.

Demo mode
---------
demo.js runs the hub keyless: the in-browser mock router plus a scripted concierge
(lib/concierge-model.js) and the kit's scripted shop model (lib/demo-model.js, a copy of
kit/lib/demo-model.js) for the partners' turns. Every tool call, consent card and
partner read is real; only the wording is scripted. Saving a key in AI model settings
switches to the real model. Add ?live to the address to skip demo mode.

Tests: node --test "hub/tests/*.test.mjs" (from agentic-web/, with shops/ next to hub/).
