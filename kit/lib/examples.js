// Main Street Kit: the shop kinds, their colour presets and one example shop each.
// All five are made-up sample businesses with 555 phone numbers and .example emails.

/**
 * Holidays every example shares, so check_open has exceptions to show.
 */
const HOLIDAYS = [
  { date: "2026-12-24", open: "09:00", close: "14:00", note: "Christmas Eve: closing early" },
  { date: "2026-12-25", closed: true, note: "Christmas Day" },
  { date: "2027-01-01", closed: true, note: "New Year's Day" },
];

/**
 * Make a week of hours.
 *
 * :param weekdays: [open, close] for Monday to Friday, or null.
 * :param sat: [open, close] or null.
 * :param sun: [open, close] or null.
 * :return: The hours object.
 */
function week(weekdays, sat, sun) {
  const range = (pair) => (pair ? { open: pair[0], close: pair[1] } : null);
  return {
    mon: range(weekdays),
    tue: range(weekdays),
    wed: range(weekdays),
    thu: range(weekdays),
    fri: range(weekdays),
    sat: range(sat),
    sun: range(sun),
  };
}

/**
 * The shop kinds the wizard offers, with their colour presets and default words.
 */
export const KINDS = {
  barber: {
    label: "Barber / salon",
    kind: "barbershop",
    palettes: [
      { name: "Gold & ink", ink: "#141414", paper: "#f6f1e9", accent: "#c8963e", muted: "#6b6458", card: "#ffffff", headingFont: "Oswald", bodyFont: "Inter" },
      { name: "Barber pole", ink: "#1b2a4a", paper: "#f7f4ef", accent: "#d64545", muted: "#5f6677", card: "#ffffff", headingFont: "Oswald", bodyFont: "Inter" },
      { name: "Blush salon", ink: "#3a2030", paper: "#fbf3f1", accent: "#e39a9a", muted: "#7a6470", card: "#ffffff", headingFont: "Playfair Display", bodyFont: "Inter" },
    ],
  },
  lawn: {
    label: "Lawn & landscaping",
    kind: "landscaping company",
    words: { requestNoun: "quote", actionLabel: "Request a quote", navLabel: "Quote", intro: "Tell us what the yard needs and when we can come by. Your own email app opens with the request, ready to send. We reply with a time and a written price.", itemLabel: "What do you need?", submitLabel: "Draft my quote request", paymentNote: "None now. You get a written quote before any work." },
    palettes: [
      { name: "Fern", ink: "#1f3a2b", paper: "#f3efe3", accent: "#8cc06b", muted: "#5d6b5f", card: "#ffffff", headingFont: "Fraunces", bodyFont: "Inter" },
      { name: "Clay", ink: "#3b2a1e", paper: "#f6efe4", accent: "#d98c4a", muted: "#6f6257", card: "#ffffff", headingFont: "Fraunces", bodyFont: "Inter" },
      { name: "Meadow", ink: "#183d3d", paper: "#eef4ec", accent: "#e9c46a", muted: "#536565", card: "#ffffff", headingFont: "Archivo", bodyFont: "Inter" },
    ],
  },
  food: {
    label: "Restaurant / food truck",
    kind: "taco truck",
    words: { requestNoun: "order", actionLabel: "Order ahead", navLabel: "Order", intro: "Pick what you want and a pickup time. Your own email app opens with the order, ready to send. We reply to confirm it will be ready. Planning a party? Ask about catering.", itemLabel: "What would you like?", submitLabel: "Draft my order email", paymentNote: "None now. Pay at pickup, by card or cash." },
    palettes: [
      { name: "Copper", ink: "#2a160c", paper: "#fff4e6", accent: "#e2672f", muted: "#7a5c4a", card: "#ffffff", headingFont: "Archivo", bodyFont: "Inter" },
      { name: "Salsa", ink: "#2a1f3d", paper: "#fff7ec", accent: "#f25c54", muted: "#6c6177", card: "#ffffff", headingFont: "Archivo", bodyFont: "Inter" },
      { name: "Chalkboard", ink: "#1f2a24", paper: "#f2efe6", accent: "#f4d35e", muted: "#5b665f", card: "#ffffff", headingFont: "Oswald", bodyFont: "Inter" },
    ],
  },
  handyman: {
    label: "Handyman",
    kind: "home repair service",
    words: { requestNoun: "visit", actionLabel: "Request a visit", navLabel: "Request", intro: "Pick the job and a time that suits you. Your own email app opens with the request, ready to send. We reply to confirm the visit.", itemLabel: "Which job?", submitLabel: "Draft my visit request", paymentNote: "None now. Pay when the job is done." },
    palettes: [
      { name: "Toolbox", ink: "#1d2b3a", paper: "#f4f1ea", accent: "#f2b33d", muted: "#5f6b78", card: "#ffffff", headingFont: "Archivo", bodyFont: "Inter" },
      { name: "Safety orange", ink: "#222222", paper: "#f5f2ee", accent: "#f47c20", muted: "#666058", card: "#ffffff", headingFont: "Oswald", bodyFont: "Inter" },
      { name: "Blueprint", ink: "#12355b", paper: "#eef3f8", accent: "#5fa8d3", muted: "#566578", card: "#ffffff", headingFont: "Archivo", bodyFont: "Inter" },
    ],
  },
  other: {
    label: "Other",
    kind: "shop",
    palettes: [
      { name: "Violet", ink: "#2d2a4a", paper: "#f5f3ff", accent: "#a395f7", muted: "#625e7a", card: "#ffffff", headingFont: "DM Sans", bodyFont: "DM Sans" },
      { name: "Teal", ink: "#123c3f", paper: "#eef6f5", accent: "#4fc1b6", muted: "#56696a", card: "#ffffff", headingFont: "Montserrat", bodyFont: "Inter" },
      { name: "Charcoal", ink: "#202124", paper: "#f4f4f2", accent: "#f2c14e", muted: "#5f6064", card: "#ffffff", headingFont: "Montserrat", bodyFont: "Inter" },
    ],
  },
};

/**
 * One example shop per kind, in shop-data.json's own shape and key order.
 */
export const EXAMPLES = {
  barber: {
    version: 1,
    name: "Riverside Barber Co.",
    kind: "barbershop",
    tagline: "Sharp Cuts. Chattanooga Style.",
    intro: "Classic fades, beard trims and hot towel shaves. Walk in, or send us a booking request in 30 seconds.",
    city: "Chattanooga, TN",
    address: "123 Main St, Chattanooga, TN",
    addressNote: "Free parking out back.",
    phone: "(423) 555-0123",
    email: "book@riversidebarber.example",
    footerNote: "Demo site: sample business, prices and hours for illustration only.",
    timeZone: "America/New_York",
    hours: week(["09:00", "19:00"], ["08:00", "17:00"], null),
    exceptions: [
      { date: "2026-12-20", open: "10:00", close: "16:00", note: "Holiday Sunday: open for the season" },
      { date: "2026-12-24", open: "09:00", close: "14:00", note: "Christmas Eve: closing early" },
      { date: "2026-12-25", closed: true, note: "Christmas Day" },
      { date: "2026-12-26", closed: true, note: "Day after Christmas" },
      { date: "2027-01-01", closed: true, note: "New Year's Day" },
    ],
    services: [
      { name: "Haircut", price: 30, minutes: 30, note: "Cut, style and hot towel finish." },
      { name: "Skin Fade", price: 35, minutes: 45, note: "Clean fade, any length on top." },
      { name: "Beard Trim", price: 20, minutes: 20, note: "Shape-up, line-up and oil." },
      { name: "Hot Towel Shave", price: 40, minutes: 40, note: "Straight razor, the old-school way." },
      { name: "Cut + Beard", price: 45, minutes: 50, note: "The full package." },
      { name: "Kids Cut", price: 22, minutes: 25, note: "Ages 12 and under." },
    ],
    faq: [
      { q: "Do you take walk-ins?", a: "Yes, whenever a chair is free. A booking request gets you a set time." },
      { q: "Do I pay ahead?", a: "No. You pay at the shop, by card or cash. We take no deposits." },
      { q: "Where do I park?", a: "Free parking out back." },
      { q: "Do you cut kids' hair?", a: "Yes. The Kids Cut is for ages 12 and under." },
    ],
    policies: [
      "Please arrive 5 minutes before your time.",
      "If you are more than 15 minutes late, we may move you to the next free chair.",
      "To cancel or change a booking, call us at least 12 hours ahead. There is no fee.",
    ],
    notOffered: [
      "Hair colour, perms or other chemical treatments",
      "Braids or extensions",
      "Home visits",
      "Gift cards",
    ],
    booking: { method: "email", maxDaysAhead: 60, minNoticeMinutes: 60, cancelNote: "Call at least 12 hours ahead to cancel or change. No fee." },
    brand: { ink: "#141414", paper: "#f6f1e9", accent: "#c8963e", muted: "#6b6458", card: "#ffffff", headingFont: "Oswald", bodyFont: "Inter" },
    hero: { photo: null, alt: "" },
    agent: {
      sampleQueries: [
        "How much is a skin fade, and how long does it take?",
        "Are you open this Saturday at 4:30 pm for a haircut?",
        "I'd like a beard trim next Tuesday at 10 am. I'm Sam Lee, sam@example.com.",
        "Can I pay a deposit online and see which barber is free right now?",
      ],
    },
  },
  lawn: {
    version: 1,
    name: "Fern & Field Landscaping",
    kind: "landscaping company",
    tagline: "Yards that feel alive.",
    intro: "Mowing, planting and garden care for busy Chattanooga homes. You enjoy the yard, we do the work.",
    city: "Chattanooga, TN",
    address: "2100 Hixson Pike, Chattanooga, TN",
    addressNote: "Office visits by appointment. We come to you.",
    phone: "(423) 555-0147",
    email: "hello@fernandfield.example",
    footerNote: "Demo site: sample business, prices and hours for illustration only.",
    timeZone: "America/New_York",
    hours: week(["07:00", "17:00"], ["08:00", "12:00"], null),
    exceptions: HOLIDAYS,
    services: [
      { name: "Free quote visit", price: 0, minutes: 30, note: "We walk the yard with you and send a written price." },
      { name: "Lawn mowing", price: 40, priceFrom: true, minutes: 60, note: "Clean cuts, crisp edges, clippings cleared away." },
      { name: "Garden care", price: 60, priceFrom: true, minutes: 90, note: "Weeding, mulching and pruning, weekly or monthly." },
      { name: "Planting", price: 150, priceFrom: true, minutes: 180, note: "Flower beds, shrubs and trees picked for Tennessee weather." },
    ],
    faq: [
      { q: "Which areas do you serve?", a: "Chattanooga, Hixson, Red Bank and Signal Mountain." },
      { q: "How fast do I get a quote?", a: "Usually within a day of the visit." },
      { q: "Do you haul away clippings?", a: "Yes, every visit, at no extra charge." },
    ],
    policies: [
      "Prices marked \"From\" are confirmed in a written quote before we start.",
      "Rain days move to the next free day. We let you know the evening before.",
      "Pay by card or check after each visit.",
    ],
    notOffered: ["Tree removal over 20 feet", "Irrigation installs", "Snow removal"],
    booking: { method: "email", maxDaysAhead: 45, minNoticeMinutes: 1440, cancelNote: "Text or call a day ahead to move a visit. No fee.", requestNoun: "quote", actionLabel: "Request a quote", navLabel: "Quote", intro: "Tell us what the yard needs and when we can come by. Your own email app opens with the request, ready to send. We reply with a time and a written price.", itemLabel: "What do you need?", submitLabel: "Draft my quote request", paymentNote: "None now. You get a written quote before any work." },
    brand: { ink: "#1f3a2b", paper: "#f3efe3", accent: "#8cc06b", muted: "#5d6b5f", card: "#ffffff", headingFont: "Fraunces", bodyFont: "Inter" },
    hero: { photo: null, alt: "" },
    agent: {
      sampleQueries: [
        "How much does lawn mowing cost?",
        "Can you come for a free quote visit this Friday at 8 am?",
        "Book a free quote visit next Wednesday at 9 am. I'm Jo Park, 423-555-0101.",
        "Can you give me a firm price for my whole yard right now and take a card payment?",
      ],
    },
  },
  food: {
    version: 1,
    name: "Copper Comal Tacos",
    kind: "taco truck",
    tagline: "Hot Tortillas. Slow-Cooked Fillings.",
    intro: "Street tacos, burritos and quesabirria off the comal, from a bright orange truck on Market Street. Order ahead and skip the line.",
    city: "Chattanooga, TN",
    address: "Parked at 1400 Market St, Chattanooga, TN",
    addressNote: "Picnic tables and street parking nearby.",
    phone: "(423) 555-0192",
    email: "orders@coppercomal.example",
    footerNote: "Demo site: sample business, menu and prices for illustration only.",
    timeZone: "America/New_York",
    hours: {
      mon: null,
      tue: { open: "11:00", close: "20:00" },
      wed: { open: "11:00", close: "20:00" },
      thu: { open: "11:00", close: "20:00" },
      fri: { open: "11:00", close: "22:00" },
      sat: { open: "11:00", close: "22:00" },
      sun: { open: "11:00", close: "16:00" },
    },
    exceptions: HOLIDAYS,
    services: [
      { name: "Three Tacos", price: 11, minutes: 10, note: "Pick carne asada, al pastor, chicken tinga or roasted veggie. Onion, cilantro, lime." },
      { name: "Burrito", price: 12, minutes: 10, note: "Rice, black beans, your filling, salsa roja and crema." },
      { name: "Quesabirria Plate", price: 14, minutes: 15, note: "Three cheesy birria tacos with a cup of consomé for dipping." },
      { name: "Taco Party Pack", price: 65, minutes: 30, note: "Feeds six: 18 tacos, chips, salsa and guacamole." },
      { name: "Catering consult", price: 0, minutes: 20, note: "Tell us the date and head count. We send a written price for the truck at your event." },
    ],
    faq: [
      { q: "Where is the truck?", a: "Parked at 1400 Market St, Tuesday to Sunday. We post any change on this page." },
      { q: "Do you have vegetarian tacos?", a: "Yes: the roasted veggie filling, with corn tortillas that are gluten-free." },
      { q: "Do you cater?", a: "Yes. Ask for a catering consult and we send a written price." },
    ],
    policies: [
      "Orders ahead are ready at the time we confirm by reply.",
      "Pay at pickup, by card or cash.",
      "Party Packs need 3 hours' notice. Catering needs two weeks.",
    ],
    notOffered: ["Delivery", "Online payment", "Alcohol"],
    booking: { method: "email", maxDaysAhead: 14, minNoticeMinutes: 30, cancelNote: "Call the truck if your plans change. No fee.", requestNoun: "order", actionLabel: "Order ahead", navLabel: "Order", intro: "Pick what you want and a pickup time. Your own email app opens with the order, ready to send. We reply to confirm it will be ready. Planning a party? Ask about catering.", itemLabel: "What would you like?", submitLabel: "Draft my order email", paymentNote: "None now. Pay at pickup, by card or cash." },
    brand: { ink: "#2a160c", paper: "#fff4e6", accent: "#e2672f", muted: "#7a5c4a", card: "#ffffff", headingFont: "Archivo", bodyFont: "Inter" },
    hero: { photo: null, alt: "" },
    agent: {
      sampleQueries: [
        "How much is the Quesabirria Plate?",
        "Is the truck open Sunday at 1 pm?",
        "I'd like a Taco Party Pack for pickup this Friday at 6 pm. I'm Ana Ruiz, ana@example.com.",
        "Can you deliver to my office and take my card now?",
      ],
    },
  },
  handyman: {
    version: 1,
    name: "Tinker & Level Home Repair",
    kind: "home repair service",
    tagline: "Your to-do list, done.",
    intro: "Leaky faucets, loose railings, that ceiling fan you bought last spring. One call, one fair price, and it's off your list.",
    city: "Chattanooga, TN",
    address: "710 E Main St, Chattanooga, TN",
    addressNote: "We come to you anywhere in Hamilton County.",
    phone: "(423) 555-0188",
    email: "jobs@tinkerandlevel.example",
    footerNote: "Demo site: sample business, prices and hours for illustration only.",
    timeZone: "America/New_York",
    hours: week(["08:00", "18:00"], ["09:00", "14:00"], null),
    exceptions: HOLIDAYS,
    services: [
      { name: "Plumbing fixes", price: 85, priceFrom: true, minutes: 60, note: "Leaky faucets, running toilets, new shutoff valves." },
      { name: "Lights & fans", price: 95, priceFrom: true, minutes: 60, note: "Hang a ceiling fan, swap fixtures, add dimmers." },
      { name: "Bath refresh", price: 150, priceFrom: true, minutes: 180, note: "Caulk, grout, new vanity, towel bars and mirrors." },
      { name: "Honey-do hour", price: 70, minutes: 60, note: "Per hour. Shelves, TV mounts, doors that stick." },
      { name: "Free written quote", price: 0, minutes: 30, note: "For bigger jobs. We look, then send a price." },
    ],
    faq: [
      { q: "Do you bring parts?", a: "We bring common parts. Special fixtures are bought at cost, with your OK." },
      { q: "Are you insured?", a: "Yes, fully insured for home repair work." },
      { q: "How soon can you come?", a: "Usually the same week." },
    ],
    policies: [
      "\"From\" prices cover the first hour. We tell you before going over.",
      "Pay when the job is done, by card or check.",
      "Call a day ahead to move a visit. No fee.",
    ],
    notOffered: ["Roofing", "Gas line work", "Jobs that need a licensed electrician's permit"],
    booking: { method: "email", maxDaysAhead: 30, minNoticeMinutes: 240, cancelNote: "Call a day ahead to move a visit. No fee.", requestNoun: "visit", actionLabel: "Request a visit", navLabel: "Request", intro: "Pick the job and a time that suits you. Your own email app opens with the request, ready to send. We reply to confirm the visit.", itemLabel: "Which job?", submitLabel: "Draft my visit request", paymentNote: "None now. Pay when the job is done." },
    brand: { ink: "#1d2b3a", paper: "#f4f1ea", accent: "#f2b33d", muted: "#5f6b78", card: "#ffffff", headingFont: "Archivo", bodyFont: "Inter" },
    hero: { photo: null, alt: "" },
    agent: {
      sampleQueries: [
        "How much do you charge to fix a leaky faucet?",
        "Can you come this Thursday at 3 pm?",
        "Book a Honey-do hour next Monday at 9 am. I'm Chris Lee, chris@example.com.",
        "Can you fix my roof today and send me a text when you're on the way?",
      ],
    },
  },
  other: {
    version: 1,
    name: "Spoke & Sprocket Bike Repair",
    kind: "bike repair shop",
    tagline: "Back on the road this week.",
    intro: "Tune-ups, flat fixes and full overhauls for every kind of bike. Drop it off at a time that suits you.",
    city: "Chattanooga, TN",
    address: "315 Frazier Ave, Chattanooga, TN",
    addressNote: "Bike racks out front.",
    phone: "(423) 555-0175",
    email: "shop@spokeandsprocket.example",
    footerNote: "Demo site: sample business, prices and hours for illustration only.",
    timeZone: "America/New_York",
    hours: {
      mon: null,
      tue: { open: "10:00", close: "18:00" },
      wed: { open: "10:00", close: "18:00" },
      thu: { open: "10:00", close: "18:00" },
      fri: { open: "10:00", close: "18:00" },
      sat: { open: "09:00", close: "16:00" },
      sun: null,
    },
    exceptions: HOLIDAYS,
    services: [
      { name: "Flat fix", price: 15, minutes: 20, note: "Tube and labour. Tubeless setups cost a little more." },
      { name: "Brake adjust", price: 25, minutes: 30, note: "Pads checked, cables or fluid set." },
      { name: "Tune-up", price: 65, minutes: 60, note: "Gears, brakes, wheels true, chain cleaned." },
      { name: "Full overhaul", price: 180, priceFrom: true, minutes: 240, note: "Strip, clean, regrease and rebuild." },
    ],
    faq: [
      { q: "Do you fix e-bikes?", a: "Yes, the bike parts. Motors and batteries go back to the maker." },
      { q: "How long do repairs take?", a: "Most are ready the same day you drop off." },
    ],
    policies: ["Pay at pickup, by card or cash.", "Bikes not picked up after 30 days may be charged storage."],
    notOffered: ["Bike rentals", "E-bike motor or battery repairs", "Pickup and delivery"],
    booking: { method: "email", maxDaysAhead: 30, minNoticeMinutes: 60, cancelNote: "Just let us know if you can't make it." },
    brand: { ink: "#2d2a4a", paper: "#f5f3ff", accent: "#a395f7", muted: "#625e7a", card: "#ffffff", headingFont: "DM Sans", bodyFont: "DM Sans" },
    hero: { photo: null, alt: "" },
    agent: {
      sampleQueries: [
        "How much is a tune-up?",
        "Are you open Monday at 11 am?",
        "Book a flat fix this Saturday at 10 am. I'm Max Fox, max@example.com.",
        "Do you rent bikes, and can I pay online?",
      ],
    },
  },
};
