// The places the news desk watches. "official" sites may support a report on their own; for the others two separate sites must carry the story, or one health newsroom (newsRules.js).
// A site that fails is skipped and named in the run's summary, so a dead address is noticed and never stops the desk.
export const SOURCES = [
  // Kenya
  { id: "moh-ke", name: "Ministry of Health, Kenya", region: "kenya", official: true, url: "https://www.health.go.ke/rss.xml" },
  { id: "kmpdc", name: "Kenya Medical Practitioners and Dentists Council", region: "kenya", official: true, url: "https://kmpdc.go.ke/feed/" },
  { id: "kemri", name: "Kenya Medical Research Institute", region: "kenya", official: true, url: "https://www.kemri.go.ke/feed/" },
  { id: "kna", name: "Kenya News Agency", region: "kenya", official: true, url: "https://www.kenyanews.go.ke/feed/" },
  { id: "nation", name: "Daily Nation", region: "kenya", url: "https://nation.africa/kenya/rss.xml" },
  { id: "peopledaily", name: "People Daily", region: "kenya", url: "https://peopledaily.digital/feed" },
  { id: "standard", name: "The Standard", region: "kenya", kind: "sitemap", url: "https://www.standardmedia.co.ke/health/healthsitemap" },
  { id: "star", name: "The Star, Kenya", region: "kenya", url: "https://www.the-star.co.ke/rss" },
  { id: "capital", name: "Capital FM", region: "kenya", url: "https://www.capitalfm.co.ke/news/feed/" },
  { id: "citizen", name: "Citizen Digital", region: "kenya", url: "https://www.citizen.digital/feed" },
  { id: "eastleigh", name: "The Eastleigh Voice", region: "kenya", url: "https://eastleighvoice.co.ke/rss" },
  { id: "kenyans", name: "Kenyans.co.ke", region: "kenya", url: "https://www.kenyans.co.ke/feeds/news" },
  { id: "willow", name: "Willow Health Media", region: "kenya", url: "https://willowhealthmedia.org/feed/" },
  { id: "allafrica-kenya", name: "allAfrica Kenya", region: "kenya", url: "https://allafrica.com/tools/headlines/rdf/kenya/headlines.rdf" },
  // Africa
  { id: "who-afro", name: "WHO Regional Office for Africa", region: "africa", official: true, url: "https://www.afro.who.int/rss/featured-news.xml" },
  { id: "africa-cdc", name: "Africa CDC", region: "africa", official: true, url: "https://africacdc.org/feed/" },
  { id: "conversation-africa", name: "The Conversation Africa", region: "africa", url: "https://theconversation.com/africa/health/articles.atom" },
  { id: "allafrica", name: "allAfrica", region: "africa", url: "https://allafrica.com/tools/headlines/rdf/health/headlines.rdf" },
  { id: "health-policy-watch", name: "Health Policy Watch", region: "africa", url: "https://healthpolicy-watch.news/feed/" },
  // World
  { id: "who-don", name: "World Health Organization, outbreak notices", region: "world", official: true, kind: "who", url: "https://www.who.int/api/news/diseaseoutbreaknews?sf_culture=en&$orderby=PublicationDateAndTime%20desc&$top=20" },
  { id: "who-news", name: "World Health Organization", region: "world", official: true, url: "https://www.who.int/rss-feeds/news-english.xml" },
  { id: "cdc-mmwr", name: "US CDC weekly report", region: "world", official: true, url: "https://tools.cdc.gov/api/v2/resources/media/342778.rss" },
  { id: "ecdc", name: "European Centre for Disease Prevention and Control", region: "world", official: true, url: "https://www.ecdc.europa.eu/en/taxonomy/term/1307/feed" },
  { id: "un-health", name: "UN News", region: "world", official: true, url: "https://news.un.org/feed/subscribe/en/news/topic/health/feed/rss.xml" },
  { id: "nih", name: "US National Institutes of Health", region: "world", official: true, url: "https://www.nih.gov/news-releases/feed.xml" },
  { id: "fda", name: "US Food and Drug Administration", region: "world", official: true, url: "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/press-releases/rss.xml" },
  { id: "cidrap", name: "CIDRAP", region: "world", url: "https://www.cidrap.umn.edu/news/feed" },
  { id: "bbc", name: "BBC News", region: "world", url: "https://feeds.bbci.co.uk/news/health/rss.xml" },
  { id: "guardian", name: "The Guardian", region: "world", url: "https://www.theguardian.com/society/health/rss" },
  { id: "aljazeera", name: "Al Jazeera", region: "world", url: "https://www.aljazeera.com/xml/rss/all.xml" },
  { id: "stat", name: "STAT", region: "world", url: "https://www.statnews.com/feed/" },
  { id: "medicalxpress", name: "Medical Xpress", region: "world", url: "https://medicalxpress.com/rss-feed/" },
];
