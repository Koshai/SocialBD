export type ReplyIntent = {
  visual: boolean;
  latest: boolean;
  services: boolean;
  pricing: boolean;
  courses: boolean;
  contact: boolean;
  hours: boolean;
};

export function replyIntent(question: string): ReplyIntent {
  const visual = /image|photo|picture|graphic|poster|banner|screenshot|ছবি|পোস্টার/i.test(question);
  const latest = /latest|recent|newest|সাম্প্রতিক/i.test(question);
  const pricing = /price|pricing|cost|quote|charge|how much|what would it cost|দাম|মূল্য|কত|টাকা|খরচ/i.test(question);
  const services = /service|services|সার্ভিস|সেবা/i.test(question);
  const courses = /course|training|class|কোর্স|ট্রেনিং/i.test(question);
  const contact = /address|phone|email|contact|location|ঠিকানা|ফোন|ইমেইল/i.test(question);
  const hours = /hour|open|closing|সময়|খোলা/i.test(question);
  return { visual, latest, services, pricing, courses, contact, hours };
}

export function questionNeedsImage(question: string) {
  return replyIntent(question).visual;
}
