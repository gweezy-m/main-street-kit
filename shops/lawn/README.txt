Fern & Field Landscaping: your agent-ready website
Made with Main Street Kit.

This folder is a complete static website. Visitors see your page; their AI
assistants (and the chat built into the page) read your services, prices and
hours from it, check if you're open, and draft booking requests by email.
Visitors bring their own AI key, so hosting costs you nothing.

PUT IT ONLINE (pick one, about 2 minutes each)

1. Cloudflare Pages: sign in at dash.cloudflare.com, go to Workers & Pages >
   Create > Pages > Upload assets, and drag this unzipped folder in. The _headers
   file sets the right headers for you.
2. Netlify Drop: open app.netlify.com/drop and drag this unzipped folder onto the
   page. The _headers file works there too.
3. GitHub Pages: make a new public repository, upload every file in this folder
   (keep .nojekyll and .well-known), then Settings > Pages > Deploy from branch.
   GitHub Pages ignores _headers but already allows other sites to read files.

Use the https address your host gives you. Change anything later in the kit
and upload the new folder over the old one.

YOUR AGENT NETWORK

Network name: fern_field_landscaping
Network URL:  https://<your site address>/fern_field_landscaping
Other agent websites and directories use that URL to call your assistant.
They get your public reads only (shop info, services, opening-hours check);
booking requests stay on your own page.

LINKING WITH OTHER SITES (optional)

- To let your assistant ask a partner site's assistant, add the partner's
  origin (such as https://partner.example) to "allowed_peers" in
  agent-manifest.json, and its network URL under your network in links.json.
  The partner also needs adding as a tool in the .hocon file, then a rebuild
  with the agentify-website skill's build_network.mjs. Keep peer_policy
  "closed": visitors are asked before any partner is contacted.
- Other sites can call yours without any change here.

Never put an API key or password in any of these files: they are public.
