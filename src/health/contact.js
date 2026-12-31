// Who a reader can reach, checked on each service's own page on 31 Dec 2026. Plain JavaScript: the server uses it too.
export const CONSULTANT = { phone: "+254115475543", shown: "+254 115 475 543", whatsapp: "254115475543" };
/** A WhatsApp chat with the student consultant, with the first line already written. Nothing is sent until the reader presses send. */
export const whatsapp = (text) => `https://wa.me/${CONSULTANT.whatsapp}?text=${encodeURIComponent(text)}`;
export const HELPLINES = [
  { id: "emergency", call: "999", shown: "999 or 112", en: ["Emergency", "Police, ambulance or fire. Free from any phone in Kenya."], sw: ["Dharura", "Polisi, ambulensi au zimamoto. Bila malipo kutoka simu yoyote Kenya."] },
  { id: "redcross", call: "1199", shown: "1199", en: ["Kenya Red Cross", "Toll-free line for emergencies and support."], sw: ["Msalaba Mwekundu Kenya", "Laini ya bure kwa dharura na msaada."] },
  { id: "befrienders", call: "+254722178177", shown: "0722 178 177", en: ["Befrienders Kenya", "Someone to talk to when life feels too heavy or you think of ending it. Phone, SMS or WhatsApp in working hours; at night call 999 or 1199."], sw: ["Befrienders Kenya", "Mtu wa kuzungumza naye maisha yanapokuwa mazito au ukifikiria kujiua. Simu, SMS au WhatsApp saa za kazi; usiku piga 999 au 1199."] },
  { id: "child", call: "116", shown: "116", en: ["Child Helpline", "For children, and for anyone worried about a child. Free, day and night."], sw: ["Simu ya Watoto", "Kwa watoto, na kwa yeyote mwenye wasiwasi kuhusu mtoto. Bure, usiku na mchana."] },
  { id: "gbv", call: "1195", shown: "1195", en: ["Violence helpline (HAK)", "For anyone hurt or threatened at home or elsewhere. Free, day and night."], sw: ["Simu ya ukatili (HAK)", "Kwa yeyote aliyeumizwa au kutishwa nyumbani au kwingine. Bure, usiku na mchana."] },
];
